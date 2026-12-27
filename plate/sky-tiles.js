import {appendScenery,indexScenery,moveProp,propMotion,sameScenerySource,sceneryDetail,sceneryRangeSq,tileSources} from './scenery-lod.js';
import {atAvatarEye,avatarCrownHeight,hasFollowHeight} from './plate-camera.js';
import {cubeFaces} from './avatar-depth.js';

// Flat triangles on a fixed angular grid. The texture coordinate is the
// *original* ray through the triangle, never the direction to the viewer.
// A pulled-back camera sees the physical shell, including its parallax.
export const SKY_DIVISIONS=16;
export function skyTileGeometry(T){
  const n=SKY_DIVISIONS,g=new T.BoxGeometry(2,2,2,n,n,n);
  const a=g.attributes.position,point=new T.Vector3();
  for(let i=0;i<a.count;i++){
    point.fromBufferAttribute(a,i).normalize();
    a.setXYZ(i,point.x,point.y,point.z);
  }
  g.clearGroups();g.deleteAttribute('normal');g.deleteAttribute('uv');
  g.computeBoundingBox();g.computeBoundingSphere();
  return g;
}

function tileShell(T){
  const material=new T.ShaderMaterial({
    uniforms:{image:{value:null}},clipping:true,toneMapped:false,
    side:T.BackSide,depthWrite:false,depthTest:false,
    vertexShader:`#include <clipping_planes_pars_vertex>
      varying vec3 ray;
      void main(){
        ray=position;
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader:`#include <clipping_planes_pars_fragment>
      uniform samplerCube image;
      varying vec3 ray;
      void main(){
        #include <clipping_planes_fragment>
        vec4 sampleColor=textureCube(image,ray);
        if(sampleColor.a<.5)discard;
        gl_FragColor=vec4(sampleColor.rgb/sampleColor.a,1.);
      }`
  });
  const shell=new T.Mesh(skyTileGeometry(T),material);
  shell.name='World sky tiles';shell.renderOrder=-1998;shell.userData.cachedSky=true;
  return shell;
}

function paint(family){
  const m=family.material.clone();
  m.color.setHex(0xffffff);m.vertexColors=true;
  return m;
}

// One corner of a long deck can be local while its far end passes behind
// other scenery on the tiles. Split the display skin only, at capture time.
// The six axis and eight diagonal tangent planes enclose the whole middle
// sphere and meet at most sqrt(1+(sqrt(3)-1)^2) radii out, inside the shell.
const shellScale=1.25;
// Keep a live edge on long surfaces across one ordinary capture interval.
const captureShift=.055;
const tangents=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1])
  tangents.push([x/Math.sqrt(3),y/Math.sqrt(3),z/Math.sqrt(3)]);

function fan(target,poly){
  for(let j=2;j<poly.length;j++)target.push(poly[0],poly[j-1],poly[j]);
}

function splitSkin(part,origin,eye,outer,next){
  const family=part.source.family,{kind,positions,colors,normals,planes,far}=family;
  if(kind!=='stone' && kind!=='glass')return;
  const dx=Math.max(part.x1-origin.x,origin.x-part.x0),dy=Math.max(part.y1-origin.y,origin.y-part.y0);
  const dz=Math.max(part.z1-origin.z,origin.z-part.z0);
  if(dx*dx+dy*dy+dz*dz<=(shellScale*outer)**2)return;
  const spill=[],whole=[];
  for(let k=part.first;k<part.end;k+=3){
    const at=k/3*4;
    const facing=planes[at]*eye.x+planes[at+1]*eye.y+planes[at+2]*eye.z+planes[at+3];
    const bake=far && facing>0;
    // A walk sheet has just its cap pair. Base the cut on the triangle
    // itself so the stone and sheet get the same edge, even on a tall wall.
    let crosses=false;
    for(let j=3*k;j<3*k+9;j+=3){
      const x=positions[j]-origin.x,y=positions[j+1]-origin.y,z=positions[j+2]-origin.z;
      if(x*x+y*y+z*z>(shellScale*outer)**2){crosses=true;break;}
    }
    if(!crosses)continue;
    let poly=[];
    for(let j=3*k;j<3*k+9;j+=3){
      const p=[positions[j],positions[j+1],positions[j+2],colors[j],colors[j+1],colors[j+2]];
      if(normals)p.push(normals[j],normals[j+1],normals[j+2]);
      poly.push(p);
    }
    const original=poly;
    // A shared bit identifies a cut segment. An original outside edge or
    // the diagonal of a clipped polygon is never a handoff.
    const texel=2*outer/next.size;
    for(let axis=0;axis<tangents.length;axis++){
      const [x,y,z]=tangents[axis],bit=1<<axis;
      const limit=outer+x*origin.x+y*origin.y+z*origin.z;
      const distance=p=>x*p[0]+y*p[1]+z*p[2]-limit;
      if(poly.every(p=>distance(p)<=0))continue;
      if(poly===original && poly.every(p=>distance(p)>=0)){
        if(bake)whole.push(k,k+1,k+2);
        poly=[];break;
      }
      let margin=texel;
      if(bake && next.affineFootprint){
        // On this face, the signed cut distance equals (axis + t*normal)
        // dotted with the ray from the eye to the point. A cube sample
        // varies in two coordinates. Use the widest pair across seams.
        const t=(limit-x*eye.x-y*eye.y-z*eye.z)/facing;
        const u=Math.abs(x+t*planes[at]),v=Math.abs(y+t*planes[at+1]),w=Math.abs(z+t*planes[at+2]);
        const reach=next.affineFootprint*(u+v+w-Math.min(u,v,w));
        margin=Math.max(texel,Math.min(reach,next.maxOverlap));
      }
      const keep=[],cut=[];
      let a=poly.at(-1),da=distance(a);
      for(const b of poly){
        const db=distance(b);
        if(da*db<0){
          const t=da/(da-db),p=a.map((v,i)=>v+t*(b[i]-v));
          p.cutMask=(a.cutMask&b.cutMask)|bit;
          keep.push(p);
        }
        if(db===0)b.cutMask|=bit;
        if(db<=0)keep.push(b);
        // Bake the filter support on the original face. Keep the live
        // vertices, collision and physical tile radius unchanged.
        if(bake){
          if((da+margin)*(db+margin)<0){
            const t=(da+margin)/(da-db);
            cut.push(a.map((v,i)=>v+t*(b[i]-v)));
          }
          if(db>=-margin)cut.push(b);
        }
        a=b;da=db;
      }
      if(bake)fan(spill,cut);
      poly=keep;
      if(poly.length<3)break;
    }
    if(poly===original)continue;
    const inside=[];
    fan(inside,poly);
    if(bake)for(let j=0;j<inside.length;j+=3){
      for(let edge=0;edge<3;edge++){
        const a=inside[j+edge],b=inside[j+(edge+1)%3];
        if(!(a.cutMask&b.cutMask))continue;
        (inside.joins??=[])[j/3]|=1<<edge;
        (next.cuts.joins??=[]).push(a,b,inside[j+(edge+2)%3]);
      }
    }
    (next.cuts[kind]??=new Map()).set(k,inside);
  }
  if(spill.length || whole.length){
    far.spill(part,eye,whole,spill);
    next.triangles+=(spill.length+whole.length)/3;
  }
}

function writeSkin(values,start,vertices,channel){
  let j=3*start;
  for(const p of vertices){
    values[j++]=p[channel];values[j++]=p[channel+1];values[j++]=p[channel+2];
  }
}

// Keep compact live buffers. The eye-depth writer takes bounds from the
// position attribute itself. A full map buffer with a tiny draw range would
// still make every live piece overlap all six eye faces.
function liveBatch(T,family,layer,stage){
  const marks=family.kind==='marks';
  const material=marks?family.material:paint(family),mesh=new T.Mesh(new T.BufferGeometry(),material);
  mesh.name='Local '+family.kind;mesh.layers.set(layer);
  mesh.userData.staticGround=true;mesh.userData.surveySurface=true;
  if(family.kind==='glass')mesh.userData.surveyWalkGlass=true;
  mesh.parent=stage;mesh.matrixAutoUpdate=false;
  let previous=[],packed=[],previousCuts;
  const ids=[];
  function update(cuts){
    const faces=cuts[family.kind];
    if(faces===previousCuts && previous.length===ids.length && ids.every((v,i)=>v===previous[i]))return;
    previousCuts=faces;previous=ids.slice();
    // Keep the original face indices for Canvas contact and plane lookups.
    const pieces=[];
    packed=previous;
    if(faces){
      packed=[];
      for(let i=0;i<ids.length;i+=3){
        const k=ids[i],fragment=faces.get(k);
        if(!fragment){packed.push(k,k+1,k+2);continue;}
        if(!fragment.length)continue;
        pieces.push([packed.length,fragment]);
        for(let j=0;j<fragment.length;j+=3)packed.push(k,k+1,k+2);
      }
    }
    if(!packed.length)return;
    const geometry=new T.BufferGeometry();
    for(const [start,fragment] of pieces)if(fragment.joins){
      const joins=geometry.userData.tileJoins??=new Uint8Array(packed.length/3);
      joins.set(fragment.joins,start/3);
    }
    function write(name,source,channel){
      if(!source)return;
      const values=new Float32Array(packed.length*3);
      for(let i=0;i<packed.length;i++){
        const src=packed[i]*3;
        values[i*3]=source[src];values[i*3+1]=source[src+1];values[i*3+2]=source[src+2];
      }
      for(const [start,fragment] of pieces)writeSkin(values,start,fragment,channel);
      geometry.setAttribute(name,new T.BufferAttribute(values,3));
    }
    write('position',family.positions,0);write('color',family.colors,3);write('normal',family.normals,6);
    if(marks){
      const {g}=family.records[0];
      for(const key of ['markLocal','markX','markY']){
        const attr=g.attributes[key];
        if(!attr)continue;
        const values=new attr.array.constructor(ids.length*4);
        for(let i=0;i<ids.length;i++){
          const start=g.index.getX(ids[i])*4;
          for(let j=0;j<4;j++)values[i*4+j]=attr.array[start+j];
        }
        geometry.setAttribute(key,new T.BufferAttribute(values,4,attr.normalized));
      }
    }
    geometry.computeBoundingBox();geometry.computeBoundingSphere();
    mesh.geometry.dispose();mesh.geometry=geometry;
  }
  return {input:ids,get ids(){return packed;},mesh,update,dispose(){mesh.parent=null;mesh.geometry.dispose();if(!marks)material.dispose();}};
}

function distantBatch(T,family){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(family.positions,3));
  g.setAttribute('color',new T.BufferAttribute(family.colors,3));
  if(family.normals)g.setAttribute('normal',new T.BufferAttribute(family.normals,3));
  const Index=family.kind==='stone' || family.count>65535?Uint32Array:Uint16Array;
  const mesh=new T.Mesh(g,family.kind==='prop'?new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}):paint(family));
  mesh.frustumCulled=false;mesh.matrixAutoUpdate=false;
  // Reuse the six index lists. Clearing and regrowing ordinary arrays for
  // every capture discarded tens of thousands of slots on a moving frame.
  const starts=new Uint32Array(6),lengths=new Uint32Array(6);
  const capacity=Math.min(family.count,Math.max(128,Math.ceil(family.count/8)));
  const buffers=Array.from({length:6},()=>new Index(capacity)),faces=[];
  // The fixed prefix always holds the original survey. A reusable tail
  // holds only the clipped outer faces for the pending cube capture.
  const tail=[],box=new T.Box3();
  function writeTail(name,key,channel,capacity){
    let attr=g.attributes[name];
    if(capacity>attr.count){
      const values=new Float32Array(capacity*3);
      values.set(family[key].subarray(0,3*family.count));
      family[key]=values;
      g.setAttribute(name,attr=new T.BufferAttribute(values,3).setUsage(T.DynamicDrawUsage));
    }
    writeSkin(attr.array,family.count,tail,channel);
    attr.updateRange.offset=family.count*3;attr.updateRange.count=tail.length*3;
    attr.needsUpdate=true;
  }
  return {family,faces,mesh,reset(){lengths.fill(0);tail.length=0;},spill(part,eye,extra,vertices){
    for(const p of vertices){extra.push(family.count+tail.length);tail.push(p);}
    box.min.set(part.x0,part.y0,part.z0);box.max.set(part.x1,part.y1,part.z1);
    this.store(cubeFaces(box,eye),extra);
  },store(mask,ids){
    for(let i=0;i<6;i++)if(mask & (1<<i)){
      const offset=lengths[i],end=offset+ids.length;
      if(end>buffers[i].length){
        const grown=new Index(Math.min(family.count+tail.length,Math.max(end,buffers[i].length*2)));
        grown.set(buffers[i]);buffers[i]=grown;
      }
      const target=buffers[i];
      for(let k=0;k<ids.length;k++)target[offset+k]=ids[k];
      lengths[i]=end;
    }
  },select(face){
    mesh.visible=faces[face].length>0;
    g.setDrawRange(starts[face],faces[face].length);
  },update(){
    if(tail.length){
      const count=g.attributes.position.count,needed=family.count+tail.length;
      const capacity=needed>count?family.count+2*tail.length:count;
      if(capacity>count)g.dispose();
      writeTail('position','positions',0,capacity);
      writeTail('color','colors',3,capacity);
      writeTail('normal','normals',6,capacity);
    }
    if(family.moved){g.attributes.position.needsUpdate=true;family.moved=false;}
    let count=0;
    for(let i=0;i<6;i++){
      starts[i]=count;count+=lengths[i];
      faces[i]=buffers[i].subarray(0,lengths[i]);
    }
    if(!count)return;
    if(!g.index || g.index.count<count){
      if(g.index)g.dispose();
      g.setIndex(new T.BufferAttribute(new Index(Math.max(family.count,count)),1).setUsage(T.DynamicDrawUsage));
    }
    for(let i=0;i<6;i++)g.index.array.set(faces[i],starts[i]);
    g.index.updateRange.offset=0;g.index.updateRange.count=count;
    g.index.needsUpdate=true;
  },dispose(){g.dispose();mesh.material.dispose();}};
}

export function createSkyTiles(T,renderer,stage,roots,lights,submit,nearLayer){
  return createTileField(T,stage,roots,nearLayer,casts=>{
    const screen=tileShell(T),bake=new T.Scene(),clear=new T.Color();
    for(const light of lights)bake.add(light.clone());
    for(const batch of casts)bake.add(batch.mesh);
    let target,rig;
    function capture(eye,size,outer){
      if(!target || target.width!==size){
        target?.dispose();
        target=new T.WebGLCubeRenderTarget(size,{format:T.RGBAFormat,depthBuffer:true,stencilBuffer:false,
          generateMipmaps:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter});
        screen.material.uniforms.image.value=target.texture;
        rig=new T.CubeCamera(1,1e6,target);
      }
      const previous=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),mip=renderer.getActiveMipmapLevel();
      const alpha=renderer.getClearAlpha(),auto=renderer.autoClear,xr=renderer.xr.enabled;
      renderer.getClearColor(clear);
      rig.position.copy(eye);rig.updateMatrixWorld(true);
      try{
        renderer.xr.enabled=false;renderer.autoClear=false;renderer.setClearColor(0,0);
        for(let i=0;i<6;i++){
          const lens=rig.children[i];
          // A distant point's major component is at least range / sqrt(3).
          lens.near=Math.max(.01,outer*.25);lens.updateProjectionMatrix();
          renderer.setRenderTarget(target,i);renderer.clear(true,true,false);
          for(const b of casts)b.select(i);
          submit(bake,lens);
        }
      }finally{
        renderer.setRenderTarget(previous,face,mip);renderer.setClearColor(clear,alpha);
        renderer.autoClear=auto;renderer.xr.enabled=xr;
      }
    }
    return {screen,capture,limit:renderer.capabilities.maxCubemapSize,
      allocations(visit){
        if(target)visit.target('panoramas',target,4);
        visit.geometry(screen.geometry);
      },
      dispose(){
        target?.dispose();screen.geometry.dispose();screen.material.dispose();bake.clear();
      }};
  });
}

export function keepDonutWhole(view,zoom,options,carLens,detached=false,state){
  if(options.program || options.scoped || options.compareFrame)return false;
  if(carLens){
    // View Car moves the upper Follow lens to the LA car while the tile
    // capture stays at the resident. Keep the shelf and basin on their
    // surveyed planes. Other car views retain the existing split.
    if(carLens.view!=='follow' || !state?.map?.laCabinet || state.mode!=='play' || state.demoSource ||
       state.drivingBodies?.mounted!==false || options.openingCamera || atAvatarEye(view,zoom))return false;
  }else if(zoom<1 && hasFollowHeight(view))return true;
  // The benchmark uses source planes for ordinary third-person Follow.
  // Even at 100% its lens leaves the capture eye. The default upper fill
  // supplies drawBackdrop alone. A selected map or dock supplies drawMap.
  return detached && view==='follow' && !options.opticalEye && !options.newsroomExpanded &&
    !options.drawMap && (!options.projection || Boolean(options.drawBackdrop));
}

// Bind only to a mounted display. A survey, a second observer or the paired
// reference image still has the original scene and existing range controls.
export function withSkyTiles(T,renderer,stage,fields,lights,submit,nearLayer,unit,volume){
  let tiles;
  const eye=new T.Vector3(),origin=new T.Vector3();
  const invalidate=()=>tiles?.invalidate();
  renderer.domElement?.addEventListener('webglcontextrestored',invalidate);
  return {...fields,
    indexStage(layout,roots,mapId){
      tiles?.dispose();tiles=null;
      fields.indexStage(layout,roots,mapId);
      if(roots && renderer.capabilities.isWebGL2 && renderer.capabilities.maxCubemapSize && renderer.setRenderTarget)
        tiles=createSkyTiles(T,renderer,stage,roots,lights,submit,nearLayer);
    },
    update(actor,time,camera,scope,wall,view=volume,reference=fields.outerComparison(),lock=false,wholeDonut=false,carView=false){
      fields.update(actor,time,camera,scope,wall,view,reference,lock);
      if(!tiles)return;
      origin.set(actor.x,16-actor.y,actor.z??0);
      if(view?.opticalEye)eye.copy(view.opticalEye);
      else eye.set(actor.x,avatarCrownHeight-actor.y,actor.z??0);
      tiles.prepare(origin,eye,fields.centerProjection().radius,fields.farStartMetres()*unit,
        fields.farResolution(),Boolean(camera && !reference && !scope),wholeDonut,carView);
    },
    centerProjection(){
      const projection=fields.centerProjection();
      projection.tileJoins=tiles?.joins();
      return projection;
    },
    hasVisibleNear:()=>tiles?.hasNear() || fields.hasVisibleNear(),
    drawRoots:roots=>tiles?.drawRoots(roots)??roots,
    onSky:object=>Boolean(tiles?.owns(object)),
    allocations(visit){fields.allocations(visit);tiles?.allocations(visit);},
    inspect:()=>({...fields.inspect(),tiles:tiles?.inspect()}),
    renderCache(){
      const cache=fields.renderCache();
      return {...cache,clearPanorama(){invalidate();return cache.clearPanorama();}};
    },
    dispose(){
      renderer.domElement?.removeEventListener('webglcontextrestored',invalidate);
      tiles?.dispose();tiles=null;fields.dispose();
    }
  };
}

// Share the actual asset partition, tier choices, capture scheduling and
// rollback path between WebGL and the software canvas.
export function createTileField(T,stage,roots,nearLayer,makeBackend){
  if(![...roots].some(o=>o.geometry?.surveyStride || o.userData.spiralBoard || o.userData.startingEnds))return null;
  const inventory=indexScenery(T,roots,stage);
  if(!inventory.parts.length)return null;
  const {sources,groups,parts,props}=inventory;
  const members=new Map();
  for(const prop of props.values())prop.root.traverse(o=>members.set(o,prop));
  const anchor=new T.Vector3(),lastRangeCheck=new T.Vector3();
  const live=[],display=[],casts=[],maps=[],ids=[],bounds=new T.Box3();
  let local=[],cuts={},pending=null,coverage;
  for(const group of groups){
    if(group.kind!=='prop'){
      group.near=liveBatch(T,group,nearLayer,stage);group.middle=liveBatch(T,group,0,stage);
      live.push(group.near,group.middle);
    }
    if(group.kind==='stone'){
      group.map=liveBatch(T,group,0,stage);maps.push(group.map);
    }
    if(group.kind!=='glass'){
      group.far=distantBatch(T,group);casts.push(group.far);
    }
  }
  const backend=makeBackend(casts),screen=backend.screen;
  for(const o of sources.keys())tileSources.add(o);
  for(const o of members.keys())tileSources.add(o);
  let side=0,outerRadius=0,generation=0,frame=0,lastCapture=-Infinity,invalid=true;
  let active=false,failed=false,reuses=0,farTriangles=0,nearTriangles=0,middleTriangles=0,reason,cachedMedium=0;
  let counts=[0,0,0,0];
  function invalidate(){invalid=true;failed=false;reason=undefined;pending=null;}
  // The cube eye can move independently of the body. Measure live coverage
  // from the body at capture, including clear sheets omitted from the bake.
  // Never use the next capture's mutable part.live as the displayed set.
  function needsLive(origin){
    if(!coverage)return false;
    const shift=coverage.origin.distanceToSquared(origin);
    if(shift>coverage.edge**2)return true;
    return shift>coverage.clearance**2 &&
      coverage.outside.some(p=>sceneryRangeSq(p,origin)<outerRadius**2);
  }
  function advance(immediate){
    if(pending.steps){
      while(!pending.steps.next().done)if(!immediate)return;
    }
    const next=pending;
    pending=null;
    local=next.local;cuts=next.cuts;counts=next.counts;cachedMedium=counts[1];farTriangles=next.triangles;
    coverage=next.coverage;
    for(const prop of props.values())prop.cached=prop.far;
    generation++;lastCapture=frame;invalid=false;
    side=next.size;outerRadius=next.outer;anchor.copy(next.eye);
  }
  function prepare(origin,eye,center,outer,resolution,enabled=true,wholeDonut=false,carView=false){
    frame++;active=false;display.length=0;
    // In the benchmark the main follow view draws the original world
    // meshes. At pullback the camera leaves the capture eye. Even a
    // wholly distant straight deck bends if projected onto the fixed
    // spherical shell. Return all roots to the normal field selection
    // together, including glass, props and the far ends of long decks.
    // Both backends consult active before submitting any cached image.
    if(wholeDonut && !carView)return;
    // LA Follow keeps only crossing stone and glass whole, as in #313.
    // Wholly distant surfaces still supply the original sky and palette.
    if(!enabled || failed || !Number.isFinite(outer) || !(outer>center && center>0))return;
    const size=Math.min(resolution||256,backend.limit);
    if(!(size>=16))return;
    let changed=false;
    for(const s of sources.values()){
      if(s.object.parent!==stage || !sameScenerySource(s)){invalid=true;return;}
      if(s.shown!==s.object.visible){s.shown=s.object.visible;changed=true;}
    }
    let drift=false;
    for(const prop of props.values()){
      const o=prop.root;
      const motion=propMotion(prop);
      const eligible=o.visible && o.parent===stage && !o.userData.liveFeed &&
        prop.records.length===prop.meshes.length && prop.records.every(sameScenerySource) && Number.isFinite(motion);
      const distance=sceneryRangeSq(prop,origin);
      // A district near the handoff may move faster than the texture.
      // Refresh its bounds before deciding whether to return it to live.
      if(eligible && motion && distance<(outer+Math.sqrt(motion))**2)moveProp(prop);
      const far=eligible && sceneryRangeSq(prop,origin)>=outer*outer;
      if(far && motion*size*size>distance*4)drift=true;
      if(prop.far!==far){prop.far=far;changed=true;}
    }
    const shift=anchor.distanceToSquared(eye);
    // Change the live planes and all six cached faces together.
    const recut=(coverage?.wholeDonut??wholeDonut)!==wholeDonut ||
      (pending?.coverage.wholeDonut??wholeDonut)!==wholeDonut;
    const must=invalid || changed || side!==size || outer!==outerRadius || recut;
    const moved=shift>(outer*captureShift)**2;
    const due=frame-lastCapture>=6 || shift>(outer*.35)**2;
    if(must || pending && pending.eye.distanceToSquared(eye)>(outer*.65)**2)pending=null;
    const previous=coverage,entering=!must && needsLive(origin);
    let refresh=!pending && (must || entering || (drift || moved) && due);
    if(!pending && !refresh && due && !origin.equals(lastRangeCheck)){
      lastRangeCheck.copy(origin);
      for(const p of parts)if(!p.source.owner && p.source.shown &&
          p.live!==(sceneryRangeSq(p,origin)<outer*outer)){refresh=true;break;}
    }
    if(refresh){
      const range={origin:origin.clone(),outside:[],clearance:Infinity,edge:Infinity,wholeDonut};
      const liveEdge=outer*(1+captureShift);
      pending={eye:eye.clone(),size,outer,local:[],cuts:{},counts:[0,0,0,0],triangles:0,coverage:range};
      if(backend.affine){
        // One texel for bilinear filtering and one for the affine chart.
        // Even at a grazing angle keep the extra paint out of the Center.
        const extent=liveEdge+Math.max(Math.abs(eye.x-origin.x),Math.abs(eye.y-origin.y),Math.abs(eye.z-origin.z));
        pending.affineFootprint=4*extent/size;
        pending.maxOverlap=outer-center;
      }
      for(const prop of props.values())if(prop.far && propMotion(prop))moveProp(prop);
      lastRangeCheck.copy(origin);
      for(const b of casts)b.reset();
      for(const part of parts){
        const {source}=part;
        if(source.owner?!source.owner.far:!source.shown)continue;
        if(source.owner?.root.userData.walkGlass)continue;
        const distance=Math.sqrt(sceneryRangeSq(part,origin));
        part.live=!source.owner && distance<outer;
        if(part.live){
          pending.local.push(part);
          if(!wholeDonut)splitSkin(part,origin,eye,liveEdge,pending);
          continue;
        }
        if(!source.owner){
          range.outside.push(part);
          range.clearance=Math.min(range.clearance,distance-outer);
        }
        const batch=source.family.far;
        if(!batch)continue; // Walk glass is applied only to live surfaces.
        const detail=sceneryDetail(distance,part.span,center,outer,size);
        pending.counts[detail]++;
        ids.length=0;
        appendScenery(ids,part,eye,detail,size,distance);
        pending.triangles+=ids.length/3;
        // Most pieces touch just one of the six capture frusta. Keep
        // intersections on both sides of a seam, using the eye writer's
        // conservative box test. One index upload serves all six views.
        bounds.min.set(part.x0,part.y0,part.z0);bounds.max.set(part.x1,part.y1,part.z1);
        batch.store(cubeFaces(bounds,eye),ids);
      }
      if(pending.cuts.stone || pending.cuts.glass)range.edge=outer*captureShift;
      for(const b of casts)b.update();
    }
    if(pending){
      try{
        if(refresh)pending.steps=backend.capture(pending.eye,size,outer);
        advance(must || shift>(outer*.65)**2);
        if(pending)reuses++;
      }
      catch(error){
        // The originals are still attached and available for this frame.
        pending=null;failed=true;reason=String(error);return;
      }
    }else reuses++;
    // A software capture can span six frames. Return to the mounted meshes
    // while the old cube contains a surface that has entered live range.
    // Keep the capture in progress and publish its six faces together.
    if(coverage===previous?entering:needsLive(origin))return;
    screen.position.copy(eye);screen.scale.setScalar(outer*shellScale);
    screen.updateMatrixWorld(true);
    for(const batch of live)batch.input.length=0;
    for(const batch of maps)batch.input.length=0;
    nearTriangles=middleTriangles=0;
    let nearPieces=0;
    for(const part of local){
      const family=part.source.family,near=sceneryRangeSq(part,origin)<center*center;
      if(near)nearPieces++;
      appendScenery((near?family.near:family.middle).input,part,origin,near?0:1);
      if(!near && family.map)appendScenery(family.map.input,part,origin,0);
    }
    counts[1]=cachedMedium+local.length-nearPieces;
    counts[0]=nearPieces;
    for(const group of groups)if(group.map){
      group.map.update(cuts);
      group.middle.mesh.userData.mapGeometry=group.map.mesh.geometry;
    }
    for(const batch of live){
      batch.update(cuts);
      if(!batch.ids.length)continue;
      display.push(batch.mesh);
      if(batch.mesh.layers.mask===1)middleTriangles+=batch.ids.length/3;
      else nearTriangles+=batch.ids.length/3;
    }
    if(farTriangles)display.push(screen);
    active=true;
  }
  function drawRoots(roots){
    if(!active)return roots;
    const result=[];
    for(const o of roots)if(!sources.has(o) && !props.get(o)?.cached)result.push(o);
    for(const mesh of display)result.push(mesh);
    return result;
  }
  function dispose(){
    for(const o of sources.keys())tileSources.delete(o);
    for(const o of members.keys())tileSources.delete(o);
    backend.dispose();
    for(const b of [...casts,...live,...maps])b.dispose();
    display.length=0;local.length=0;pending=null;coverage=null;
  }
  return {prepare,drawRoots,dispose,invalidate,
    joins:()=>active?cuts.joins:undefined,
    forEachLocal(visit){
      if(!active)return;
      // Canvas uses the full map geometry for middle stone. Pass the matching
      // packed vertex indices so it can retain the original face order keys.
      for(const group of groups){
        const {near,middle,map}=group;
        if(near?.ids.length)visit(near.mesh,near.ids,group);
        if(middle?.ids.length)visit(middle.mesh,(map??middle).ids,group);
      }
    },
    drawSky(...args){if(active && farTriangles)backend.draw(...args);},
    contains:object=>sources.has(object) || members.has(object),
    owns:object=>active && (sources.has(object) || members.get(object)?.cached),hasNear:()=>active && nearTriangles>0,
    allocations(visit){
      backend.allocations(visit);
      for(const b of [...casts,...live,...maps])visit.geometry(b.mesh.geometry);
    },
    inspect:()=>({active,reason,generation,reuses,pending:Boolean(pending),side,divisions:SKY_DIVISIONS,
      anchor:anchor.toArray(),position:screen.position.toArray(),radius:screen.scale.x,
      sources:sources.size,props:[...props.values()].filter(p=>p.cached).length,pieces:parts.length,local:local.length,
      tiers:counts.slice(),nearTriangles,middleTriangles,farTriangles})};
}
