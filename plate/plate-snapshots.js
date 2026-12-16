import {farBoundsInsideField} from './plate-display.js';
import {tileSources} from './scenery-lod.js';

export function snapshotPlateId(object) {
  for(let part=object;part;part=part.parent){
    if(part.userData?.plateId)return part.userData.plateId;
    if(part.userData?.citySource)return part.userData.citySource;
    if(part.userData?.landmarkId)return part.userData.landmarkId.replace(/^restaurant-/,'');
  }
  return null;
}

// Bound texture memory independently of how many plates and viewpoints exist.
const maxPixels=2*1024*1024,maxTiles=96;
const captureSide=span=>Math.max(8,Math.ceil((span+2)/8)*8);

// Shared by captured cards and the empty program description. Preserve the
// same precision, depth reprojection and eye cut in both paths.
export function snapshotMaterial(T,eyeDepth,depthPrecision,glass,uniforms){
  const material=new T.ShaderMaterial({uniforms,toneMapped:false,transparent:glass,depthWrite:!glass,
      premultipliedAlpha:glass,extensions:{fragDepth:true,derivatives:true},
      vertexShader:`varying vec2 sampleUv;varying vec3 cardPoint;
        void main(){sampleUv=uv;vec4 point=modelMatrix*vec4(position,1.);cardPoint=point.xyz;
        gl_Position=projectionMatrix*viewMatrix*point;}`,
      fragmentShader:`varying vec2 sampleUv;varying vec3 cardPoint;
        uniform sampler2D image;uniform ${depthPrecision} sampler2D depthImage;
        uniform mat4 captureInverse,displayProjection;
        vec3 surfacePoint(){
          float depth=texture2D(depthImage,sampleUv).r;
          if(depth>=1.)return cardPoint;
          vec4 world=captureInverse*vec4(sampleUv*2.-1.,depth*2.-1.,1.);
          return world.xyz/world.w;
        }
        void main(){
          vec4 color=texture2D(image,sampleUv);
          if(color.a<=.001)discard;
          vec4 point=displayProjection*vec4(surfacePoint(),1.);
          if(point.w<=0. || abs(point.z)>point.w)discard;
          gl_FragDepthEXT=.5+.5*point.z/point.w;
          gl_FragColor=color;
        }`});
  if(eyeDepth)material.onBeforeCompile=shader=>eyeDepth.patchShader(shader,'surfacePoint()');
  return material;
}

export function createPlateSnapshots(T,renderer,scene,lights,submit,eyeDepth) {
  const groups=new Map(),active=new Map(),tiles=new Set();
  const captureScene=new T.Scene(),lens=new T.PerspectiveCamera();
  captureScene.autoUpdate=false;lens.layers.enableAll();
  const geometry=new T.PlaneGeometry(1,1);
  const center=new T.Vector3(),size=new T.Vector3(),corner=new T.Vector3(),shift=new T.Vector3();
  const previousColor=new T.Color(),translation=new T.Matrix4();
  const restore=[];
  let pixels=0,captures=0,hits=0,frame=0,sourceTriangles=0,drawTriangles=0;
  function release(tile){
    tiles.delete(tile);tile.group.views.delete(tile);
    for(const proxy of tile.proxies){
      scene.remove(proxy);
      if(!eyeDepth?.retire?.(proxy.material,true))proxy.material.dispose();
    }
    tile.target.dispose();pixels-=tile.width*tile.height;
  }
  function invalidateViews(){
    for(const tile of tiles)release(tile);
    active.clear();
  }
  function clear(){invalidateViews();groups.clear();}
  function add(entry){
    const id=snapshotPlateId(entry.object);
    if(!id)return;
    if(!groups.has(id))groups.set(id,{id,entries:[],bounds:new T.Box3(),views:new Set()});
    const group=groups.get(id);
    entry.snapshotGroup=group;
    group.entries.push(entry);
    // A ramp and its edge marks need the original inclined plane at the
    // deck joint. A sampled card has no continuous normal across texels.
    if(entry.object.userData.terrainGrade && !entry.object.material.transparent)group.graded=true;
  }
  function remove(entry){
    const group=entry.snapshotGroup;
    if(!group)return;
    for(const view of group.views)release(view);
    active.delete(group.id);
    group.entries.splice(group.entries.indexOf(entry),1);
    if(!group.entries.length)groups.delete(group.id);
    else {
      group.sources=null;
      if(group.graded)group.graded=group.entries.some(e=>e.object.userData.terrainGrade && !e.object.material.transparent);
    }
    entry.snapshotGroup=null;
  }
  // Snapshot the authored surfaces when a component already has its own LOD.
  const sourceMaterial=o=>o.environmentLod?.material??o.material;
  const sourceGeometry=o=>o.environmentLod?.geometry??o.geometry;
  function classify(entry){
    let type=null,triangles=0;
    const parts=[];
    entry.object.traverse(o=>{
      if(!o.material)return;
      // Pickable labels, animated shaders, alpha cutouts and special blending
      // retain their own native passes and never become snapshot occluders.
      const m=sourceMaterial(o),g=sourceGeometry(o);
      const supported=o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !o.morphTargetInfluences?.length &&
        !Array.isArray(m) && m.color && !m.isShaderMaterial && !m.map && !m.alphaMap && !m.displacementMap &&
        !m.wireframe && m.visible && m.depthTest && m.colorWrite && m.alphaTest===0 &&
        m.blending===T.NormalBlending;
      const kind=!supported?'live':!m.transparent && m.depthWrite?'opaque':
        m.transparent && !m.depthWrite?'glass':'live';
      if(type===null)type=kind;
      else if(type!==kind)type='live';
      if(supported){triangles+=Math.floor((g.index?.count??g.attributes.position.count)/3);parts.push(o);}
    });
    return {entry,parts,triangles,type};
  }
  function configure(g){
    const members=g.entries.filter(e=>e.shown!==false).map(classify);
    g.type=members.some(m=>m.type==='opaque')?'opaque':'glass';
    g.sources=members.filter(m=>m.type===g.type);
    g.triangles=g.sources.reduce((sum,m)=>sum+m.triangles,0);
    return g.triangles>=6;
  }
  function finishIndex(){
    for(const g of groups.values()){
      for(const e of g.entries)e.snapshotGroup=g;
    }
  }
  // Only a rigid translation leaves an existing texture valid. Authored
  // reindexing resets the cache; verify the cheaper mutable state on reuse.
  function unchanged(tile,offset){
    for(const p of tile.parts){
      const o=p.object,m=sourceMaterial(o),g=sourceGeometry(o),e=o.matrixWorld.elements;
      if(o.visible!==p.visible || m!==p.material || !m.visible || g!==p.geometry || g.index!==p.index || g.index?.version!==p.indexVersion ||
          g.attributes.position!==p.positions || g.attributes.normal!==p.normals || g.attributes.color!==p.colors ||
          g.drawRange.start!==p.start || g.drawRange.count!==p.count || m.side!==p.side ||
          g.attributes.position.version!==p.position || g.attributes.color?.version!==p.colorAttribute ||
          g.attributes.normal?.version!==p.normal || m.color.getHex()!==p.tint || m.opacity!==p.alpha ||
          m.emissive?.getHex()!==p.emissive || m.transparent!==p.glass || m.depthWrite!==p.writes)return false;
      for(let i=0;i<12;i++)if(e[i]!==p.matrix[i])return false;
      if(Math.abs(e[12]-p.matrix[12]-offset.x)>1e-5 || Math.abs(e[13]-p.matrix[13]-offset.y)>1e-5 ||
         Math.abs(e[14]-p.matrix[14]-offset.z)>1e-5)return false;
    }
    return true;
  }
  // Use the target's real depth in the displayed camera. Empty texels never
  // erase live actors. Captured translucent color composites in the glass pass.
  const depthPrecision=renderer.capabilities?.precision??'highp';
  function makeProxy(tile){
    const glass=tile.group.type==='glass';
    const uniforms={image:{value:tile.target.texture},depthImage:{value:tile.target.depthTexture},
      captureInverse:{value:tile.inverseViewProjection},displayProjection:{value:new T.Matrix4()}};
    const material=snapshotMaterial(T,eyeDepth,depthPrecision,glass,uniforms);
    const proxy=new T.Mesh(geometry,material);
    proxy.name='Plate snapshot '+tile.group.id;
    // Depth comes from the captured surface, but only fragments inside the card
    // can write it. Each main or cropped replay lens may cull its projected quad.
    proxy.visible=false;
    proxy.onBeforeRender=(_renderer,_scene,camera)=>{
      uniforms.displayProjection.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      material.uniformsNeedUpdate=true;
    };
    scene.add(proxy);
    return proxy;
  }
  function capture(group,camera,focalPixels,limit){
    const bounds=group.bounds;
    bounds.getCenter(center);
    lens.position.copy(camera.position);lens.up.copy(camera.up);lens.lookAt(center);lens.updateMatrixWorld();
    let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,front=Infinity,back=0;
    for(let i=0;i<8;i++){
      corner.set(i&1?bounds.max.x:bounds.min.x,i&2?bounds.max.y:bounds.min.y,i&4?bounds.max.z:bounds.min.z).applyMatrix4(lens.matrixWorldInverse);
      const d=-corner.z;
      if(d<=.1)return null;
      front=Math.min(front,d);back=Math.max(back,d);
      x0=Math.min(x0,corner.x/d);x1=Math.max(x1,corner.x/d);
      y0=Math.min(y0,corner.y/d);y1=Math.max(y1,corner.y/d);
    }
    const width=captureSide((x1-x0)*focalPixels),height=captureSide((y1-y0)*focalPixels);
    if(width>limit || height>limit)return null;
    const dx=Math.max(.000001,(x1-x0)/(width-2)),dy=Math.max(.000001,(y1-y0)/(height-2));
    x0-=dx;x1+=dx;y0-=dy;y1+=dy;
    const near=Math.max(.01,front-.1),far=back+.1;
    lens.near=near;lens.far=far;lens.projectionMatrix.makePerspective(x0*near,x1*near,y1*near,y0*near,near,far);
    lens.projectionMatrixInverse.copy(lens.projectionMatrix).invert();
    while(pixels+width*height>maxPixels || tiles.size>=maxTiles){
      let oldest;
      for(const tile of tiles)if(tile.used!==frame && (!oldest || tile.used<oldest.used))oldest=tile;
      if(!oldest)return null;
      release(oldest);
    }
    const target=new T.WebGLRenderTarget(width,height,{minFilter:T.NearestFilter,magFilter:T.NearestFilter,
      generateMipmaps:false,format:T.RGBAFormat,depthBuffer:true,stencilBuffer:false});
    target.texture.encoding=renderer.outputEncoding??T.LinearEncoding;
    target.depthTexture=new T.DepthTexture(width,height,T.UnsignedShortType);
    captureScene.children.push(...lights);
    let success=false;
    const parts=[],glassMaterials=new Set(),displayVariants=[];
    for(const source of group.sources){
      captureScene.children.push(source.entry.object);
      for(const o of source.parts){
        const m=sourceMaterial(o),g=sourceGeometry(o);
        if(m!==o.material || g!==o.geometry)displayVariants.push({object:o,material:o.material,geometry:o.geometry});
        if(group.type==='glass')glassMaterials.add(m);
        parts.push({object:o,visible:o.visible,material:m,geometry:g,index:g.index,indexVersion:g.index?.version,positions:g.attributes.position,
          normals:g.attributes.normal,colors:g.attributes.color,start:g.drawRange.start,count:g.drawRange.count,side:m.side,position:g.attributes.position.version,
          normal:g.attributes.normal?.version,colorAttribute:g.attributes.color?.version,tint:m.color.getHex(),
          alpha:m.opacity,emissive:m.emissive?.getHex(),glass:m.transparent,writes:m.depthWrite,matrix:o.matrixWorld.elements.slice()});
      }
    }
    const previous=renderer.getRenderTarget(),face=renderer.getActiveCubeFace?.()??0,mip=renderer.getActiveMipmapLevel?.()??0;
    const alpha=renderer.getClearAlpha(),auto=renderer.autoClear;
    renderer.getClearColor(previousColor);
    try{
      for(const {object} of displayVariants){object.material=sourceMaterial(object);object.geometry=sourceGeometry(object);}
      renderer.setRenderTarget(target);renderer.setClearColor(0,0);renderer.autoClear=false;
      renderer.clear();submit(captureScene,lens);
      if(glassMaterials.size){
        // Glass composites normally during color capture. A second depth-only
        // pass records its nearest surface for testing against live actors.
        for(const m of glassMaterials){m.colorWrite=false;m.depthWrite=true;}
        try{submit(captureScene,lens);}
        finally{for(const m of glassMaterials){m.colorWrite=true;m.depthWrite=false;}}
      }
      success=true;
    }finally{
      for(const {object,material,geometry} of displayVariants){object.material=material;object.geometry=geometry;}
      captureScene.children.length=0;
      renderer.setRenderTarget(previous,face,mip);renderer.setClearColor(previousColor,alpha);renderer.autoClear=auto;
      if(!success)target.dispose();
    }
    const origin=bounds.min.clone(),distance=lens.position.distanceTo(center);
    const vp=new T.Matrix4().multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse);
    const tile={group,target,width,height,captureOrigin:origin,captureEye:lens.position.clone(),appliedShift:new T.Vector3(),used:frame,
      radius:bounds.getSize(size).length()/2,distance,focalPixels:1/Math.max(dx,dy),baseProjection:vp,
      viewProjection:vp.clone(),inverseViewProjection:vp.clone().invert(),bounds,parts,proxies:[]};
    tile.proxies.push(makeProxy(tile));
    tile.anchor=new T.Vector3((x0+x1)*distance/2,(y0+y1)*distance/2,-distance).applyMatrix4(lens.matrixWorld);
    for(const proxy of tile.proxies){
      proxy.position.copy(tile.anchor);proxy.quaternion.copy(lens.quaternion);
      proxy.scale.set((x1-x0)*distance,(y1-y0)*distance,1);proxy.updateMatrixWorld();
    }
    tiles.add(tile);group.views.add(tile);pixels+=width*height;captures++;
    return tile;
  }
  function activate(group,tile){
    shift.subVectors(group.bounds.min,tile.captureOrigin);
    // The display eye can move while the cached surface stays in the same world position.
    if(!shift.equals(tile.appliedShift)){
      tile.viewProjection.multiplyMatrices(tile.baseProjection,translation.makeTranslation(-shift.x,-shift.y,-shift.z));
      tile.inverseViewProjection.copy(tile.viewProjection).invert();
      for(const proxy of tile.proxies){proxy.position.copy(tile.anchor).add(shift);proxy.updateMatrixWorld();}
      tile.appliedShift.copy(shift);
    }
    tile.used=frame;active.set(group.id,tile);
    sourceTriangles+=group.triangles;drawTriangles+=2*tile.proxies.length;
  }
  function update(camera,focalPixels,volume,borders,spendBudget,limit,scopeId){
    frame++;active.clear();sourceTriangles=drawTriangles=0;
    if(!camera || !(focalPixels>0))return;
    let job=null,best=0,jobFocal=0;
    for(const g of groups.values()){
      if(g.graded || g.id===scopeId)continue;
      let admitted=false,entire=true,changed=false;
      g.bounds.makeEmpty();
      for(const e of g.entries){
        if(tileSources.has(e.object)){entire=false;break;}
        if(e.snapshotShown!==e.shown){e.snapshotShown=e.shown;changed=true;}
        if(!e.shown)continue;
        if(e.band!=='far')entire=false;
        g.bounds.union(borders.bounds(e.object));admitted ||= borders.admits(e.object);
      }
      if(changed){
        for(const tile of g.views)release(tile);
        g.sources=null;
      }
      if(!entire || !admitted || !farBoundsInsideField(g.bounds,volume))continue;
      if(!g.sources)configure(g);
      if(g.triangles<6)continue;
      g.bounds.getCenter(center);
      const radius=g.bounds.getSize(size).length()/2,distance=center.distanceTo(camera.position);
      const nearest=distance-radius;
      if(nearest<=0)continue;
      // The display's gnomonic projection stretches angular differences by
      // up to sec(theta)^2 near a screen corner. Size and retire captures in
      // display pixels there too, including ultrawide or off-center views.
      const v=camera.matrixWorldInverse.elements,b=g.bounds;
      const front=-v[2]*(v[2]>=0?b.max.x:b.min.x)-v[6]*(v[6]>=0?b.max.y:b.min.y)-
        v[10]*(v[10]>=0?b.max.z:b.min.z)-v[14];
      if(front<=0)continue;
      // The target looks at the plate centre. In a centred view that lens
      // has the display's exact angular grid, whatever the plate's depth.
      // For a rotation R between lenses, the projection derivative is
      // (A - screenSlope * Rz.xy) / W, where ||A|| <= 1. Bound its two
      // factors over the visible box. This avoids charging depth as tilt.
      const axial=-(v[2]*center.x+v[6]*center.y+v[10]*center.z+v[14]);
      const lateral=Math.sqrt(Math.max(0,distance*distance-axial*axial));
      const stretch=(lateral+radius)/front*(lateral/distance);
      const sampleFocal=focalPixels*Math.max(1,(axial/distance+stretch)*(1+stretch));
      // Bound live angular size and parallax in physical display pixels. Once
      // an angle no longer agrees within one pixel, draw the original until a
      // replacement exists. Translating all members together reuses the tile.
      let bestTile,bestError=Infinity;
      for(const tile of g.views){
        shift.subVectors(g.bounds.min,tile.captureOrigin).add(tile.captureEye);
        const baseline=shift.distanceTo(camera.position);
        const error=sampleFocal*baseline*radius/(nearest*Math.max(1,tile.distance-radius));
        const magnification=(sampleFocal/nearest)/(tile.focalPixels/(tile.distance-tile.radius));
        if(error<=.75 && error<bestError && magnification<=1+1e-8){bestError=error;bestTile=tile;}
      }
      if(bestTile){
        shift.subVectors(g.bounds.min,bestTile.captureOrigin);
        if(unchanged(bestTile,shift)){hits++;activate(g,bestTile);continue;}
        for(const tile of g.views)release(tile);
        if(!configure(g))continue;
      }
      const projected=2*sampleFocal*radius/nearest;
      // A bounding sphere projects at least as wide as every view of the box.
      // Check actual corner extents in capture() for long edge-on sections.
      if(projected>limit*4)continue;
      const score=(g.entries.length+g.triangles/12)/(1+projected/limit);
      if(score>best && (g.retryAfter??0)<=frame){best=score;job=g;jobFocal=sampleFocal;}
    }
    if(job)spendBudget(()=>{
      const tile=capture(job,camera,jobFocal,limit);
      if(tile)activate(job,tile);else job.retryAfter=frame+15;
    });
  }
  function draw(paint){
    try{
      for(const tile of active.values()){
        for(const {entry} of tile.group.sources){restore.push(entry.object);entry.object.visible=false;}
        for(const proxy of tile.proxies)proxy.visible=true;
      }
      return paint();
    }finally{
      for(const o of restore)o.visible=true;
      restore.length=0;
      for(const tile of active.values())for(const proxy of tile.proxies)proxy.visible=false;
    }
  }
  return {add,remove,finishIndex,update,draw,active,clear,invalidateViews,dispose(){clear();geometry.dispose();},
    allocations(visit){
      visit.geometry(geometry);
      for(const tile of tiles)visit.target('snapshots',tile.target,2);
    },
    inspect:()=>({captures,hits,plates:active.size,views:tiles.size,pixels,sourceTriangles,drawTriangles})};
}
