import {startingStyles,addStartingOutline} from './starting-outline.js';
import {createPeerSpriteBatch} from './peer-sprite-batch.js';
import {centerBufferSize,playerPitchShader,centerPitchAt,centerPixelPitch,centerSoftEdges,worldPixelRatio} from './plate-display.js';
import {usesTerrainDrawRange} from './terrain-preview.js';
import {updateDisplayProgram} from './avatar-depth.js';

// Stage objects select this layer from the observing avatar's position. The
// display camera only projects them. Far-cube captures use a separate layer.
export const NEAR_FIELD_LAYER = 3;
export const NEAR_RIM_LAYER = 6;
const peerLayers={near:1<<NEAR_FIELD_LAYER,rim:1<<NEAR_RIM_LAYER};
// The field's shader hooks add clipping and visibility tests while retaining
// the previous vertex and depth program. Unknown hooks keep the complete replay.
const depthHookParents=new WeakMap();
const surfaceHookParents=new WeakMap();
export function depthPreservingHook(hook,parent){
  depthHookParents.set(hook,parent);
  return hook;
}
// A cloned authored material will be bound to the new object's eye and rim
// on its next draw. Carry its original customization across without binding
// a second copy of the old display uniforms.
export function surfacePassHook(hook,compile,key){
  surfaceHookParents.set(hook,{compile,key});
  return depthPreservingHook(hook,()=>compile);
}
export function authoredSurfaceProgram(material){
  let program={compile:material.onBeforeCompile,key:material.customProgramCacheKey()};
  while(surfaceHookParents.has(program.compile))program=surfaceHookParents.get(program.compile);
  return program;
}
const transparentOrder=(a,b)=>a.groupOrder-b.groupOrder || a.object.renderOrder-b.object.renderOrder || b.z-a.z || a.object.id-b.object.id;

// Both halves of a spanning surface consult the same captured depth at the
// same destination pixel. Comparing a full-resolution fragment with a
// reduced-depth sample independently would leave gaps or double-blend glass.
const partitionShader=precision=>`
  uniform vec2 centerScreenScale,centerPitch,centerGrid;
  uniform vec4 centerRegion;
  uniform mat4 centerInverse;
  uniform vec3 centerEyes[2];
  uniform float centerRadius;
  uniform vec2 centerSourceStep;
  uniform bool holdCenter;
  ${playerPitchShader}
  float centerCellSize(float pitch){
    return centerGrid.x/max(1.,floor(centerGrid.x/max(1.,pitch)+.5));
  }
  vec2 centerCell(vec2 pixel,float stepSize){
    vec2 tile=floor(pixel/centerGrid.x)*centerGrid.x;
    return tile+(floor((pixel-tile)/stepSize)+.5)*stepSize;
  }
  vec2 centerSampleGrid(vec2 pixel,float pitch){
    return clamp((centerCell(pixel,centerCellSize(pitch))-centerRegion.xy)/centerRegion.zw,0.,1.);
  }
  float centerPixelSpan(${precision} sampler2D depths,vec2 pixel){
    vec2 location=(pixel-centerRegion.xy)/centerRegion.zw;
    if(any(lessThan(location,vec2(0.))) || any(greaterThan(location,vec2(1.))))return 1.;
    float face=holdCenter?portraitPitch(pixel):0.;
    float depth=texture2D(depths,location).r;
    if(depth>=1.){
      location=centerSampleGrid(pixel,face>0.?face:max(centerPitch.x,centerPitch.y));
      depth=texture2D(depths,location).r;
      if(depth>=1.)return 1.;
    }
    vec4 view=centerInverse*vec4(location*2.-1.,depth-1.,1.);
    vec3 p=view.xyz/view.w;
    vec2 r=vec2(distance(p,centerEyes[0]),distance(p,centerEyes[1]))/centerRadius;
    if(face>0.)return face/(1.+(face-1.)*clamp(r.x,0.,1.));
    if(holdCenter)return playerPitch(centerPitch.x,r.x);
    vec2 pitch=centerPitch/(1.+(centerPitch-1.)*clamp(r,0.,1.));
    return max(pitch.x,pitch.y);
  }
  // A fine cell can reuse a captured sample if its centre lies inside that
  // cell. Otherwise use the original fragments for the entire cell. This
  // keeps a straight moving edge intact even on a coarse, bounded crop.
  bool centerUsesCapture(float pitch,vec2 pixel){
    if(pitch<=centerGrid.y)return false;
    if(pitch>=max(centerSourceStep.x,centerSourceStep.y))return true;
    float stepSize=centerCellSize(pitch);
    vec2 cell=centerCell(pixel,stepSize);
    vec2 source=(floor((cell-centerRegion.xy)/centerSourceStep)+.5)*centerSourceStep;
    vec2 delta=clamp(source,.5*centerSourceStep,centerRegion.zw-.5*centerSourceStep)+centerRegion.xy-cell;
    return all(greaterThanEqual(delta,vec2(-.5*stepSize))) && all(lessThan(delta,vec2(.5*stepSize)));
  }`;

export function createNearFieldPass(T, renderer, submit=(scene,lens)=>renderer.render(scene,lens),stage=null) {
  const precision=renderer.capabilities?.precision??'highp';
  const partitionSource=partitionShader(precision);
  const size = new T.Vector2(), clearColor = new T.Color();
  const projected = new T.Vector3(), projection = new T.Matrix4(), frustum = new T.Frustum();
  const fieldEyes=[new T.Vector3(),new T.Vector3()],pitches=new T.Vector2();
  const crop=new T.PerspectiveCamera(),cropTransform=new T.Matrix4(),bounds=new T.Box3(),corners=new T.Vector4();
  const spriteScale=new T.Vector3();
  const region=new T.Vector4(),grid=new T.Vector2();
  const patched=new WeakSet();
  const peerBatch=createPeerSpriteBatch(T,renderer,m=>{
    if(!patched.has(m) || !m.userData?.centerPeerMaterial)return false;
    let hook=m.onBeforeCompile;
    for(let i=0;i<8 && depthHookParents.has(hook);i++)hook=depthHookParents.get(hook)(m);
    return hook===T.Material.prototype.onBeforeCompile;
  });
  const portraits=Array.from({length:4},()=>new T.Vector4(0,0,0,0));
  const partition={playerPortrait:{value:portraits},centerScreenScale:{value:new T.Vector2()},centerRegion:{value:region},centerGrid:{value:grid},
    centerInverse:{value:new T.Matrix4()},centerEyes:{value:fieldEyes},
    holdCenter:{value:false},centerPitch:{value:pitches},centerRadius:{value:1},centerSourceStep:{value:new T.Vector2(1,1)}};
  const rimUniforms={...partition,centerRimOnly:{value:false},centerSelectionDepth:{value:null}};
  // The glass replay masks color writes. Only the depth texture is sampled.
  const depthColor=renderer.capabilities?.isWebGL2?T.RedFormat:T.RGBAFormat;
  let target, alphaDepth, quad, overlay, lens;

  // Install before the regular eye-surface and floor hooks. The same program
  // serves the normal draw and the native end of a surface spanning the rim.
  function bindRimMaterial(material){
    if(!material || patched.has(material))return;
    patched.add(material);
    const marks=startingStyles.get(material);
    const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>key+'/center-rim'+(material.isSpriteMaterial && peerBatch?'/peer-origin':'')+(marks?'/mark':'');
    material.onBeforeCompile=surfacePassHook(function(shader,gl){
      compile.call(this,shader,gl);
      peerBatch?.compile(shader,material);
      Object.assign(shader.uniforms,rimUniforms);
      const declarations=`uniform bool centerRimOnly;uniform ${precision} sampler2D centerSelectionDepth;\n`+partitionSource+'\n';
      shader.fragmentShader=declarations+shader.fragmentShader.replace(/\bvoid\s+main\s*\(\s*(?:void\s*)?\)\s*\{/,main=>main+`
        if(centerRimOnly){
          vec2 pixel=gl_FragCoord.xy*centerScreenScale;
          if(centerUsesCapture(centerPixelSpan(centerSelectionDepth,pixel),pixel))discard;
        }`);
      if(marks)addStartingOutline(shader,marks,{get value(){return !!target && renderer.getRenderTarget()===target;}});
    },compile,key);
    updateDisplayProgram(material);
  }

  function compositeMaterial(colorMap=null,depthMap=null){
    return new T.ShaderMaterial({
      uniforms:{...partition,opaqueProjection:{value:false},colorMap:{value:colorMap},depthMap:{value:depthMap},
        sourceSize:{value:new T.Vector2()},compositeRegion:{value:new T.Vector4()},softEdges:{value:false}},
      extensions:{fragDepth:true}, transparent:true, premultipliedAlpha:true,
      depthTest:true, depthWrite:false, toneMapped:false,
      vertexShader:`uniform vec2 sourceSize;uniform vec4 compositeRegion;
        void main(){gl_Position=vec4((compositeRegion.xy+uv*compositeRegion.zw)/sourceSize*2.-1.,0.,1.);}`,
      fragmentShader:`uniform sampler2D colorMap;uniform ${precision} sampler2D depthMap;uniform bool softEdges,opaqueProjection;\n`+partitionSource+`
        vec4 matchingColor(vec4 base,vec4 neighbor,vec2 uv,float depth){
          // Preserve depth boundaries. Only coplanar samples may contribute
          // neighboring color; an empty neighbor softens alpha on this side.
          if(neighbor.a<=0. || abs(texture2D(depthMap,uv).r-depth)>0.00000012)return base;
          return neighbor;
        }
        void main(){
          vec2 pixel=gl_FragCoord.xy*centerScreenScale;
          float pitch=centerPixelSpan(depthMap,pixel);
          if(!centerUsesCapture(pitch,pixel))discard;
          vec2 uv=centerSampleGrid(pixel,pitch);
          vec4 color=texture2D(colorMap,uv);
          float depth=texture2D(depthMap,uv).r;
          // An empty cell has clear depth. A transparent aperture on a real
          // foreground face must replace farther color and transfer its depth.
          if(color.a<=0.){
            if(!opaqueProjection || depth>=1.)discard;
            gl_FragColor=vec4(0.);gl_FragDepthEXT=depth;return;
          }
          if(softEdges && pitch>2.){
            float stepSize=centerCellSize(pitch);
            vec2 cell=centerCell(pixel,stepSize),phase=(pixel-cell)/stepSize;
            vec2 edge=smoothstep(vec2(.22),vec2(.5),abs(phase));
            vec2 shift=sign(phase)*stepSize/centerRegion.zw;
            vec2 u=uv+vec2(shift.x,0.),v=uv+vec2(0.,shift.y);
            vec4 x=texture2D(colorMap,u),y=texture2D(colorMap,v),xy=texture2D(colorMap,uv+shift);
            vec2 empty=vec2(x.a<=0.?1.:0.,y.a<=0.?1.:0.);
            float coverage=1.-min(1.,length(edge*empty));
            if(coverage<=0.)discard;
            vec4 a=mix(color,matchingColor(color,x,u,depth),edge.x*.5);
            vec4 b=mix(matchingColor(color,y,v,depth),matchingColor(color,xy,uv+shift,depth),edge.x*.5);
            color=mix(a,b,edge.y*.5)*coverage;
          }
          gl_FragDepthEXT=depth;
          gl_FragColor=color;
        }`
    });
  }
  function prepare(w,h) {
    if (target) {
      if (target.width !== w || target.height !== h) {target.setSize(w, h); alphaDepth.setSize(w, h);}
      return;
    }
    target = new T.WebGLRenderTarget(w, h, {
      format:T.RGBAFormat, minFilter:T.NearestFilter, magFilter:T.NearestFilter,
      depthBuffer:true, stencilBuffer:false, depthTexture:new T.DepthTexture(w, h, T.UnsignedIntType)
    });
    target.texture.generateMipmaps = false;
    alphaDepth = new T.WebGLRenderTarget(w,h,{format:depthColor,depthBuffer:true,stencilBuffer:false,
      depthTexture:new T.DepthTexture(w,h,T.UnsignedIntType)});
    alphaDepth.texture.generateMipmaps=false;
    // Match the authored materials' output to the native pass. The quad
    // transfers these encoded values directly to the same destination.
    target.texture.encoding = renderer.outputEncoding;
    const material=compositeMaterial(target.texture,target.depthTexture);
    quad = new T.Mesh(new T.PlaneGeometry(2,2), material);
    quad.frustumCulled = false;
    overlay = new T.Scene();
    overlay.add(quad);
    lens = new T.Camera();
  }

  // Use the same transparent ordering as Three r128. Each consecutive run at
  // one resolution blends in that order; normal glass never writes color-pass depth.
  function renderItems(scene,camera,mask) {
    camera.updateMatrixWorld();
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projection);
    const opaque=[], transparent=[];
    let multipleMaterials=false;
    function collect(object,groupOrder) {
      if (!object.visible) return;
      if (object.isGroup) groupOrder=object.renderOrder;
      const material=object.material, layers=object.layers.mask;
      if(Array.isArray(material) && (layers & mask))multipleMaterials=true;
      if (material?.visible && (layers & mask) && (!object.frustumCulled ||
          (object.isSprite ? frustum.intersectsSprite(object) : object.geometry && frustum.intersectsObject(object)))) {
        const entry={object,material,layers,original:layers,near:Boolean(layers & (1<<NEAR_FIELD_LAYER)),groupOrder};
        if (material.transparent) {
          entry.z=projected.setFromMatrixPosition(object.matrixWorld).applyMatrix4(projection).z;
          transparent.push(entry);
        } else opaque.push(entry);
      }
      for(const child of object.children) collect(child,groupOrder);
    }
    collect(scene,0);
    transparent.sort(transparentOrder);
    return {opaque,transparent,multipleMaterials};
  }

  function onlyDepth(items, force, paint) {
    const previous = new Map();
    for(const {material} of items) {
      if(previous.has(material)) continue;
      previous.set(material,[material.colorWrite,material.depthWrite]);
      material.colorWrite=false;
      if(force && material.depthTest && material.opacity>0) material.depthWrite=true;
    }
    try { paint(); }
    finally { for(const [m,[color,depth]] of previous) {m.colorWrite=color; m.depthWrite=depth;} }
  }

  // Once all scheduled surfaces are masked out, only the next glass run
  // and unscheduled near/rim objects can participate in its three passes.
  // Index stage roots once per paint. Keep compound roots intact so nested
  // transforms, group order and lights follow Three's ordinary traversal.
  function glassRoots(){
    const roots=stage.children,keep=[],order=new Map(),mask=(1<<NEAR_FIELD_LAYER)|(1<<NEAR_RIM_LAYER);
    function needed(o){
      if(!o.visible)return false;
      if(o.isLOD || (!o.isGroup && (o.layers.mask&mask)))return true;
      for(const child of o.children)if(needed(child))return true;
      return false;
    }
    for(let i=0;i<roots.length;i++){
      const root=roots[i];
      if(!root.visible)continue;
      order.set(root,i);
      if(needed(root))keep.push(i);
    }
    return batch=>{
      const indices=keep.slice();
      for(const {object} of batch){
        let root=object;
        while(root.parent && root.parent!==stage)root=root.parent;
        if(order.has(root))indices.push(order.get(root));
      }
      indices.sort((a,b)=>a-b);
      const active=[];
      for(let i=0;i<indices.length;i++)if(!i || indices[i]!==indices[i-1])active.push(roots[indices[i]]);
      return active;
    };
  }

  const geometryBounds=new WeakMap(),modelView=new T.Matrix4();
  function opticalLimit(item,camera,farthest){
    const {object,material}=item,unknown=farthest?Infinity:-Infinity;
    if((!object.isMesh && !object.isSprite && !object.isLine && !object.isPoints) ||
       object.isSkinnedMesh || object.isInstancedMesh || object.morphTargetInfluences?.length ||
       object.customDepthMaterial || material.isShaderMaterial || material.displacementMap ||
       ((object.onBeforeRender!==T.Object3D.prototype.onBeforeRender || object.onAfterRender!==T.Object3D.prototype.onAfterRender) &&
         !usesTerrainDrawRange(object)) ||
       material.onBeforeRender || material.stencilWrite)return unknown;
    let hook=material.onBeforeCompile;
    for(let i=0;i<8 && depthHookParents.has(hook);i++)hook=depthHookParents.get(hook)(material);
    if(hook!==T.Material.prototype.onBeforeCompile)return unknown;
    // A negative offset can only bring glass closer. A positive offset can
    // only push an occluder away. Other signs need the actual rasterized slope.
    const sign=farthest?1:-1;
    if(material.polygonOffset && (sign*material.polygonOffsetFactor>0 || sign*material.polygonOffsetUnits>0))return unknown;
    const m=modelView.multiplyMatrices(camera.matrixWorldInverse,object.matrixWorld).elements;
    if(m[3]!==0 || m[7]!==0 || m[11]!==0 || m[15]!==1 || !Number.isFinite(m[14]))return unknown;
    // The stock sprite shader expands in view XY at constant optical depth.
    if(object.isSprite)return -m[14]+sign*1e-6*Math.max(1,Math.abs(m[14]));
    const position=object.geometry?.attributes.position;
    if(!position || position.isInterleavedBufferAttribute || position.usage!==T.StaticDrawUsage ||
       position.normalized || !(position.array instanceof Float32Array))return unknown;
    let saved=geometryBounds.get(object.geometry);
    if(!saved || saved.position!==position || saved.version!==position.version){
      saved={position,version:position.version,box:new T.Box3().setFromBufferAttribute(position)};
      geometryBounds.set(object.geometry,saved);
    }
    const {min,max}=saved.box;
    const value=-m[14]-m[2]*(sign*m[2]<0?max.x:min.x)
      -m[6]*(sign*m[6]<0?max.y:min.y)-m[10]*(sign*m[10]<0?max.z:min.z);
    const error=1e-6*(1+Math.abs(m[14])+Math.abs(m[2])*Math.max(Math.abs(min.x),Math.abs(max.x))+
      Math.abs(m[6])*Math.max(Math.abs(min.y),Math.abs(max.y))+Math.abs(m[10])*Math.max(Math.abs(min.z),Math.abs(max.z)));
    return Number.isFinite(value)&&Number.isFinite(error)?value+sign*error:unknown;
  }

  // The native lens and the Center crop differ by a positive XY scale and
  // offset. A complete clockwise glass quad contributes to neither pass.
  // Use projected positions, never shading normals or the avatar viewpoint.
  const panePoints=Array.from({length:4},()=>new T.Vector4());
  function backFacingPane(item,camera,width,height){
    const {object,material}=item;
    if(!object.isMesh || material.constructor!==T.MeshBasicMaterial || material.wireframe ||
       material.side!==T.FrontSide || material.depthWrite || material.map || material.alphaMap ||
       material.skinning || material.morphTargets || (material.precision && material.precision!=='highp') ||
       material.alphaTest || object.onBeforeRender!==T.Object3D.prototype.onBeforeRender ||
       object.onAfterRender!==T.Object3D.prototype.onAfterRender)return false;
    const {attributes,index,groups,drawRange}=object.geometry,pos=attributes.position;
    if(pos?.count!==4 || pos.itemSize!==3 || index?.count!==6 || index.itemSize!==1 ||
       index.normalized || index.usage!==T.StaticDrawUsage || groups.length ||
       drawRange.start!==0 || drawRange.count<6 || !(object.matrixWorld.determinant()>0))return false;
    // A finite optical limit verifies the stock vertex path and supplies
    // the mesh's model-view matrix, in the same multiplication order as r128.
    if(!Number.isFinite(opticalLimit(item,camera,true)))return false;
    const step=partition.centerSourceStep.value;
    for(let i=0;i<4;i++){
      const p=panePoints[i].set(pos.getX(i),pos.getY(i),pos.getZ(i),1)
        .applyMatrix4(modelView).applyMatrix4(camera.projectionMatrix);
      if(!(Math.abs(p.x)<p.w && Math.abs(p.y)<p.w && Math.abs(p.z)<p.w))return false;
      p.x=(p.x/p.w+1)*width*.5;
      p.y=(p.y/p.w+1)*height*.5;
      if(item.near && (p.x<=region.x || p.y<=region.y || p.x>=region.x+region.z || p.y>=region.y+region.w))return false;
      p.x/=step.x;p.y/=step.y;
    }
    for(let i=0;i<6;i+=3){
      const a=panePoints[index.getX(i)],b=panePoints[index.getX(i+1)],c=panePoints[index.getX(i+2)];
      if(!a || !b || !c)return false;
      const x=b.x-a.x,y=b.y-a.y,u=c.x-a.x,v=c.y-a.y;
      // Keep nearly edge-on triangles on the ordinary rasterization path.
      if(!(x*v-y*u<-.5*(1+Math.abs(x)+Math.abs(y)+Math.abs(u)+Math.abs(v))))return false;
    }
    return true;
  }

  function replayDepthLimit(camera,glass){
    const p=camera.projectionMatrix.elements;
    if(!camera.isPerspectiveCamera || camera.isArrayCamera || renderer.capabilities?.logarithmicDepthBuffer ||
       renderer.xr?.isPresenting || !(camera.near>0 && camera.far>camera.near) ||
       p[2] || p[3] || p[6] || p[7] || p[11]!==-1 || p[15]!==0 || !(p[14]<0))return Infinity;
    let limit=0;
    for(const item of glass){
      if(!item.material.depthTest || (!item.near && !item.material.depthWrite))continue;
      if(item.material.depthFunc!==T.LessDepth && item.material.depthFunc!==T.LessEqualDepth)return Infinity;
      if(!item.near)continue;
      limit=Math.max(limit,opticalLimit(item,camera,true));
      if(!Number.isFinite(limit))return Infinity;
    }
    // Keep two 16-bit window-depth codes of separation, including equality
    // under a strict LESS test. Perspective window depth is a + p[14]/(2*z).
    const inverse=1/Math.max(camera.near,limit)+4/(65535*p[14]);
    return inverse>0?1/inverse:Infinity;
  }

  // Project the tangents to a physical field sphere, including off-axis
  // lenses. A slab can cover the display while only a small disk of that slab
  // can contribute coarse samples. Its native rim is drawn independently.
  function fieldCrop(eyes,optical,radius,width,height){
    let left=width,bottom=height,right=0,top=0;
    const projection=optical.projectionMatrix.elements;
    for(const [i,eye] of eyes.entries()){
      if(pitches.getComponent(i)<=grid.y)continue;
      const p=projected.copy(eye).applyMatrix4(optical.matrixWorldInverse);
      const depth=-p.z;
      if(depth+radius<=0)continue;
      if(depth<=radius)return [0,0,width,height];
      const denominator=(depth-radius)*(depth+radius);
      const cx=p.x*depth/denominator,cy=p.y*depth/denominator;
      const dx=radius*Math.sqrt(p.x*p.x+denominator)/denominator;
      const dy=radius*Math.sqrt(p.y*p.y+denominator)/denominator;
      left=Math.min(left,width*.5*(1-projection[8]+projection[0]*(cx-dx)));
      right=Math.max(right,width*.5*(1-projection[8]+projection[0]*(cx+dx)));
      bottom=Math.min(bottom,height*.5*(1-projection[9]+projection[5]*(cy-dy)));
      top=Math.max(top,height*.5*(1-projection[9]+projection[5]*(cy+dy)));
    }
    return [left,bottom,right,top];
  }

  function draw(scene, camera, hasNear = true, selectPlanes,field,optical=camera,apertures=false,prepared) {
    if (!hasNear && !selectPlanes) {submit(scene,camera);return;}
    // All color and depth passes present the same simulation pose. Three r128
    // otherwise recomputes every world transform for each glass composite.
    if(prepared!==scene || stage?.parent!==scene)scene.updateMatrixWorld();
    const autoUpdate=scene.autoUpdate;
    scene.autoUpdate=false;
    try {drawSurfaces(scene,camera,hasNear,selectPlanes,field,optical,apertures);}
    finally {scene.autoUpdate=autoUpdate;}
  }

  function drawSurfaces(scene,camera,hasNear,selectPlanes,field,optical,apertures) {
    const originalMask=camera.layers.mask;
    const batches=renderItems(scene,camera,hasNear?originalMask | (1<<NEAR_FIELD_LAYER):originalMask);
    if(selectPlanes && !batches.multipleMaterials)renderer.clippingPlanes=selectPlanes(batches.opaque,batches.transparent,camera);
    const profile=field?.sampling;
    if (!hasNear) { submit(scene, camera); return; }
    const previousTarget = renderer.getRenderTarget();
    const face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel();
    renderer.getDrawingBufferSize(size);
    const {clientWidth:w,clientHeight:h}=renderer.domElement;
    const reference=worldPixelRatio(w,h,globalThis.devicePixelRatio);
    const width=previousTarget?.width??Math.max(1,Math.round(Math.min(w*reference,size.x)));
    const height=previousTarget?.height??Math.max(1,Math.round(Math.min(h*reference,size.y)));
    const budget=centerBufferSize(width,height);
    // Conservative until the crop bounds are known. Only objects whose far
    // end may need a finer grid require a second draw on the native layer.
    const finestCropPitch=Math.max(1,width/(2*budget.width),height/(2*budget.height));
    const fullPitch=Math.max(width/budget.width,height/budget.height);
    const period=fullPitch<=16?64:Math.ceil(8*fullPitch);
    // Retire the separate pass when rounding already puts one source cell
    // on each reference pixel. Larger low-tier cells keep eight per tile.
    grid.set(period,period/(period-.5));
    const eyes=[field.primary,field.secondary??field.primary];
    for(let i=0;i<eyes.length;i++){
      const eye=fieldEyes[i].copy(eyes[i]).applyMatrix4(optical.matrixWorldInverse);
      const projection=optical.projectionMatrix.elements[5];
      pitches.setComponent(i,profile?.core??centerPixelPitch(width,height,projection,-eye.z,field.radius));
      eye.copy(eyes[i]).applyMatrix4(camera.matrixWorldInverse);
    }
    partition.holdCenter.value=Boolean(profile);
    // When both projected grids fit one sample, draw every near surface
    // straight into the normal scene, preserving native glass sort order.
    const largest=Math.max(pitches.x,pitches.y);
    if(largest<=grid.y){
      camera.layers.enable(NEAR_FIELD_LAYER);
      try{submit(scene,camera);}finally{camera.layers.mask=originalMask;}
      return;
    }
    // The field occupies a shrinking rectangle as the lens retreats. Restrict
    // both coarse attachments to the projected near draws, including their
    // real mesh extents. A rim object with native pitch uses the native pass.
    let left=width,bottom=height,right=0,top=0,coarse=false;
    const {opaque,transparent}=batches;
    // A resident shares this color/depth crop with the pavement. Retain
    // its original address in both halves of the split, including one
    // cell of padding. Merge overflow with the nearest disk, never drop
    // a resident or submit a second pass over the covered pixels.
    let count=0;
    if(profile){
      profile.portraits=portraits;
      for(const v of portraits)v.w=0;
      for(const items of [opaque,transparent])for(const item of items){
        const o=item.object;
        if(!item.near || !(o.isSprite && item.material.userData.centerPeerMaterial ||
           field.racerGeometry && o.geometry===field.racerGeometry))continue;
        const p=projected.setFromMatrixPosition(o.matrixWorld);
        const v=corners.set(p.x,p.y,p.z,1).applyMatrix4(projection);
        if(v.w<=camera.near)continue;
        spriteScale.setFromMatrixScale(o.matrixWorld);
        const x=(1+v.x/v.w)*width/2,y=(1+v.y/v.w)*height/2;
        const k=Math.max(spriteScale.x,spriteScale.y)*(o.isSprite ? .5 : 1);
        const focal=height*.5*camera.projectionMatrix.elements[5];
        const size=o.isSprite?k*focal/v.w:k*(focal+Math.hypot(x-width/2,y-height/2))/Math.max(camera.near,v.w-k);
        const r=size+largest+1;
        if(count<portraits.length)portraits[count++].set(x,y,r,profile.floor);
        else{
          const dist=p=>Math.hypot(p.x-x,p.y-y);
          const disk=portraits.reduce((a,b)=>dist(a)<dist(b)?a:b);
          const d=dist(disk);
          if(disk.z>=d+r)continue;
          if(r>=d+disk.z){disk.set(x,y,r,profile.floor);continue;}
          const radius=(d+r+disk.z)/2,t=(radius-disk.z)/d;
          disk.set(disk.x+t*(x-disk.x),disk.y+t*(y-disk.y),radius,profile.floor);
        }
      }
    }
    const peers=[];
    if(centerSoftEdges()){
      for(const items of [transparent,opaque])for(let j=items.length-1;j>=0;j--){
        const item=items[j],{object,material}=item;
        if(!item.near || !object.isSprite || !material.userData.centerPeerMaterial)continue;
        const position=projected.setFromMatrixPosition(object.matrixWorld);
        spriteScale.setFromMatrixScale(object.matrixWorld);
        const depth=-corners.set(position.x,position.y,position.z,1).applyMatrix4(optical.matrixWorldInverse).z;
        if(depth<=optical.near)continue;
        const diameter=Math.max(spriteScale.x,spriteScale.y)*height*.5*optical.projectionMatrix.elements[5]/depth;
        const pitch=Math.max(...eyes.map((eye,i)=>centerPitchAt(pitches.getComponent(i),eye.distanceTo(position)/field.radius)));
        if(pitch<=2 || diameter>2.3*pitch)continue;
        // At ~one field cell, point-sampling can miss a visible sphere for
        // an entire frame. Draw its integrated color at the body's position
        // and let ordinary depth tests and glass ordering supply occlusion.
        item.sourceMaterial=material;item.material=material.userData.centerPeerMaterial();
        item.near=false;item.layers=1;peers.push(item);
        if(items===opaque){
          opaque.splice(j,1);item.z=position.applyMatrix4(projection).z;
          transparent.push(item);
        }
      }
      if(peers.length)transparent.sort(transparentOrder);
    }
    function peerMaterials(sampling){
      for(const item of peers)item.object.material=sampling?item.material:item.sourceMaterial;
    }
    for(const items of [opaque,transparent])for(const item of items){
      const {object}=item;
      if(!item.near)continue;
      const bounded=object.isSprite || (object.geometry && !object.isSkinnedMesh && !object.isInstancedMesh);
      if(bounded){
        if(object.isSprite){
          const position=projected.setFromMatrixPosition(object.matrixWorld);
          spriteScale.setFromMatrixScale(object.matrixWorld);
          const {x,y}=object.center;
          const extent=Math.hypot(Math.max(x,1-x)*spriteScale.x,Math.max(y,1-y)*spriteScale.y);
          const depth=object.material.sizeAttenuation===false?
            Math.abs(corners.set(position.x,position.y,position.z,1).applyMatrix4(camera.matrixWorldInverse).z):1;
          bounds.set(position,position).expandByScalar(extent*depth);
        }else{
          if(!object.geometry.boundingBox)object.geometry.computeBoundingBox();
          bounds.copy(object.geometry.boundingBox).applyMatrix4(object.matrixWorld);
        }
        const outside=eyes.every((eye,i)=>centerPitchAt(pitches.getComponent(i),bounds.distanceToPoint(eye)/field.radius,profile)<=grid.y);
        if(outside){item.near=false;item.layers=1;continue;}
      }
      coarse=true;
      // A compound entry can straddle the ring. Decide actual drawable
      // extents here; only a crossing primitive is partitioned per fragment.
      item.spanning=!bounded || eyes.every((eye,i)=>{
        const dx=Math.max(Math.abs(bounds.min.x-eye.x),Math.abs(bounds.max.x-eye.x));
        const dy=Math.max(Math.abs(bounds.min.y-eye.y),Math.abs(bounds.max.y-eye.y));
        const dz=Math.max(Math.abs(bounds.min.z-eye.z),Math.abs(bounds.max.z-eye.z));
        const distance=Math.hypot(dx,dy,dz)/field.radius;
        // A neighboring portrait can still request the fine native rim.
        const step=count?centerPitchAt(profile.floor,distance):centerPitchAt(pitches.getComponent(i),distance,profile);
        return step<=Math.max(grid.y,finestCropPitch);
      });
      if(item.spanning){item.layers|=1<<NEAR_RIM_LAYER;bindRimMaterial(item.material);}
      // Disjoint transparent draws can share a color/depth capture and one
      // destination composite. Keep a guard for the depth lookup, snapped
      // cell and soft neighbor taps. Unknown vertex deformation stays alone.
      const canCrop=item.material.transparent && bounded && !item.material.isShaderMaterial &&
        !item.material.displacementMap && !object.morphTargetInfluences?.length && (object.isMesh || object.isSprite || object.isLine);
      if(!canCrop && left<=0 && bottom<=0 && right>=width && top>=height)continue;
      if(!bounded){left=bottom=0;right=width;top=height;continue;}
      let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
      for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z]){
        corners.set(x,y,z,1).applyMatrix4(projection);
        if(corners.w<=camera.near){x0=y0=-Infinity;x1=y1=Infinity;break;}
        const px=(1+corners.x/corners.w)*width/2,py=(1+corners.y/corners.w)*height/2;
        x0=Math.min(x0,px);x1=Math.max(x1,px);y0=Math.min(y0,py);y1=Math.max(y1,py);
      }
      left=Math.min(left,x0);right=Math.max(right,x1);bottom=Math.min(bottom,y0);top=Math.max(top,y1);
      if(canCrop && Number.isFinite(x0)){
        const stroke=object.isLine?(item.material.linewidth||1)*Math.max(finestCropPitch,renderer.getPixelRatio?.()||1):0;
        const guard=(centerSoftEdges()?3:2)*Math.max(largest,finestCropPitch)+2+stroke;
        item.sampleRect={left:x0-guard,right:x1+guard,bottom:y0-guard,top:y1+guard};
        if(item.spanning)item.rimRect=item.sampleRect;
      }
    }
    const [fieldLeft,fieldBottom,fieldRight,fieldTop]=fieldCrop(eyes,optical,field.radius,width,height);
    left=Math.max(left,fieldLeft);right=Math.min(right,fieldRight);
    bottom=Math.max(bottom,fieldBottom);top=Math.min(top,fieldTop);
    if(!coarse || right<=left || top<=bottom){
      camera.layers.enable(NEAR_FIELD_LAYER);
      peerMaterials(true);
      try{submit(scene,camera);}finally{peerMaterials(false);camera.layers.mask=originalMask;}
      return;
    }
    // Round the crop out to a stable tile boundary to avoid reallocations
    // for each tiny walk step. Keep both attachments below four times the
    // selected Center sample budget even when a foreground slab fills 4K.
    left=Math.max(0,Math.floor((left-largest)/64)*64);
    bottom=Math.max(0,Math.floor((bottom-largest)/64)*64);
    right=Math.min(width,Math.ceil((right+largest)/64)*64);
    top=Math.min(height,Math.ceil((top+largest)/64)*64);
    if(right<=left || top<=bottom){left=bottom=0;right=width;top=height;}
    region.set(left,bottom,right-left,top-bottom);
    const targetWidth=Math.max(1,Math.min(region.z,2*budget.width));
    const targetHeight=Math.max(1,Math.min(region.w,2*budget.height));
    partition.centerSourceStep.value.set(region.z/targetWidth,region.w/targetHeight);
    prepare(targetWidth,targetHeight);
    crop.copy(camera,false);
    cropTransform.makeScale(width/region.z,height/region.w,1);
    cropTransform.setPosition((width-2*left-region.z)/region.z,(height-2*bottom-region.w)/region.w,0);
    crop.projectionMatrix.premultiply(cropTransform);
    crop.projectionMatrixInverse.copy(crop.projectionMatrix).invert();
    const sampling=quad.material.uniforms;
    sampling.softEdges.value=centerSoftEdges();
    sampling.sourceSize.value.set(width,height);
    // Rebase the depth coordinate at the far plane before float32 upload.
    // C2*(2*d-1)+C3 = (2*C2)*(d-1)+(C3+C2). A cancellation in view.w
    // can otherwise give the rim and composite different cell counts.
    const inverse=partition.centerInverse.value.copy(crop.projectionMatrixInverse).elements;
    for(let i=8;i<12;i++){
      inverse[i+4]+=inverse[i];
      inverse[i]*=2;
    }
    partition.centerRadius.value=field.radius;
    partition.centerScreenScale.value.set(width/(previousTarget?.width??size.x),height/(previousTarget?.height??size.y));
    const previousBackground = scene.background, previousAutoClear = renderer.autoClear;
    const previousAlpha = renderer.getClearAlpha();
    renderer.getClearColor(clearColor);
    const destination=()=>renderer.setRenderTarget(previousTarget,face,mip);
    const minimumRun=64;
    let nearBillboards=0,rimBillboards=0;
    function drawCrop(){crop.layers.mask=camera.layers.mask;submit(scene,crop);}
    function drawRim(depth,drawPeers){
      destination();
      camera.layers.set(NEAR_RIM_LAYER);
      rimUniforms.centerSelectionDepth.value=depth;
      rimUniforms.centerRimOnly.value=true;
      try{
        // A partial rim has a shorter sorted list and needs its own origins.
        if(drawPeers && rimBillboards<nearBillboards && rimBillboards>=minimumRun)
          drawPeers=peerBatch.plan(opaque,scene,camera,minimumRun,peerLayers);
        if(drawPeers)drawPeers(scene,camera,submit);
        else submit(scene,camera);
      }finally{
        rimUniforms.centerRimOnly.value=false;rimUniforms.centerSelectionDepth.value=null;
      }
    }
    function composite(depth,writesDepth,batch) {
      const output=sampling.compositeRegion.value.copy(region);
      if(batch && batch.every(item=>item.sampleRect)){
        // Sampling still uses the full captured color/depth coordinate system.
        // Limit fragment execution to the union of expanded primitive bounds.
        let x0=right,y0=top,x1=left,y1=bottom;
        for(const {sampleRect:rect} of batch){
          x0=Math.min(x0,rect.left);y0=Math.min(y0,rect.bottom);
          x1=Math.max(x1,rect.right);y1=Math.max(y1,rect.top);
        }
        x0=Math.max(left,Math.floor(x0));y0=Math.max(bottom,Math.floor(y0));
        x1=Math.min(right,Math.ceil(x1));y1=Math.min(top,Math.ceil(y1));
        if(x0>=x1 || y0>=y1)return;
        output.set(x0,y0,x1-x0,y1-y0);
      }
      destination();
      quad.material.uniforms.depthMap.value=depth;
      quad.material.depthWrite=writesDepth;
      const replace=apertures && !batch;
      sampling.opaqueProjection.value=replace;
      quad.material.blending=replace?T.NoBlending:T.NormalBlending;
      submit(overlay,lens);
    }
    // Material arrays are submitted as geometry groups by r128. Keep the full
    // pass schedule when the object-level lists cannot account for each group.
    const grouped=batches.multipleMaterials;
    let lastCoarseGlass=-1;
    for(let i=transparent.length-1;i>=0;i--){
      if(transparent[i].near){lastCoarseGlass=i;break;}
    }
    const previousSceneUpdate=scene.autoUpdate;
    try {
      // renderItems updated the world matrices. These synchronous color and
      // depth passes only change layers, material flags and render targets.
      scene.autoUpdate=false;
      peerMaterials(true);
      // Tiny groups cost more in matrix checks and uploads than individual draws.
      let billboards=0;
      for(const item of opaque){
        item.object.layers.mask=item.layers;
        if(item.object.isSprite){
          if(item.layers===1)billboards++;
          else if(item.near){nearBillboards++;if(item.spanning)rimBillboards++;}
        }
      }
      for(const item of transparent) item.object.layers.mask=0;
      camera.layers.mask=originalMask;
      camera.layers.disable(NEAR_FIELD_LAYER);
      const drawPeers=!grouped && billboards>=minimumRun && peerBatch?.plan(opaque,scene,camera,minimumRun);
      if(drawPeers)drawPeers(scene,camera,submit);
      else submit(scene,camera);
      scene.background=null;
      renderer.autoClear=false;
      renderer.setClearColor(0,0);
      camera.layers.set(NEAR_FIELD_LAYER);
      renderer.setRenderTarget(target);
      renderer.clear(true,true,false);
      if(grouped || opaque.some(item=>item.near)){
        // The ordinary plan may still be needed for a glass depth replay.
        // Otherwise reuse the carrier for the crop and its matching rim.
        const drawNear=originalMask===1 && !grouped && !drawPeers && nearBillboards>=minimumRun &&
          peerBatch?.plan(opaque,scene,camera,minimumRun,peerLayers);
        if(drawNear){crop.layers.mask=camera.layers.mask;drawNear(scene,crop,submit);}
        else drawCrop();
        if(opaque.some(item=>item.spanning))drawRim(target.depthTexture,drawNear);
        composite(target.depthTexture,true);
      }
      if (!transparent.length) return;

      const ordinary=!grouped && lastCoarseGlass>=0 && !scene.overrideMaterial &&
        opaque.every(({material:m})=>!m.depthWrite || !m.depthTest ||
          m.depthFunc===T.LessDepth || m.depthFunc===T.LessEqualDepth);
      const limit=ordinary?replayDepthLimit(camera,transparent):Infinity;
      function needsReplay(item){
        const m=item.material;
        return m.depthWrite && (item.near || !Number.isFinite(limit) ||
          (m.depthFunc!==T.LessDepth && m.depthFunc!==T.LessEqualDepth) || opticalLimit(item,camera,false)<=limit);
      }
      // The coarse color buffer must reject glass behind real opaque objects
      // from either field, including the area behind a transparent logo.
      if(grouped || (lastCoarseGlass>=0 && opaque.some(item=>!item.near && item.material.depthWrite))){
        renderer.setRenderTarget(target);
        camera.layers.mask=originalMask;
        camera.layers.disable(NEAR_FIELD_LAYER);
        if(!grouped){
          for(const item of opaque){
            if(!needsReplay(item))item.object.layers.mask=0;
          }
        }
        onlyDepth(opaque,false,drawPeers?()=>{
          crop.layers.mask=camera.layers.mask;drawPeers(scene,crop,submit);
        }:drawCrop);
      }
      for(const item of opaque) item.object.layers.mask=0;
      const subset=stage?.parent===scene && !grouped && !renderer.shadowMap?.enabled &&
        !renderer.xr?.isPresenting && lastCoarseGlass>=0 ? glassRoots() : null;
      const cullPanes=!grouped && !scene.overrideMaterial && !renderer.shadowMap?.enabled &&
        !renderer.xr?.isPresenting && precision==='highp' && camera.isPerspectiveCamera && !camera.isArrayCamera;
      for(let first=0;first<transparent.length;) {
        const {near,material}=transparent[first];
        let end=first+1;
        while(!transparent[first].spanning && end<transparent.length && !transparent[end].spanning && transparent[end].near===near &&
          (!near || transparent[end].material.depthWrite===material.depthWrite)) end++;
        if(transparent[first].rimRect){
          while(end<transparent.length && transparent[end].rimRect && transparent[end].material.depthWrite===material.depthWrite){
            const candidate=transparent[end].rimRect;
            let overlaps=false;
            for(let i=first;i<end && !overlaps;i++){
              const rect=transparent[i].rimRect;
              overlaps=candidate.left<=rect.right && candidate.right>=rect.left &&
                candidate.bottom<=rect.top && candidate.top>=rect.bottom;
            }
            if(overlaps)break;
            end++;
          }
        }
        const batch=transparent.slice(first,end);
        // Preserve the crop, ordering, sample bounds and run boundaries.
        for(const item of batch)item.object.layers.mask=cullPanes && item.object.glassLod &&
          backFacingPane(item,camera,width,height)?0:item.layers;
        if(near) {
          const roots=stage?.children;
          if(subset)stage.children=subset(batch);
          try{
            camera.layers.set(NEAR_FIELD_LAYER);
            renderer.setRenderTarget(target);
            renderer.clear(true,false,false);
            drawCrop();
            // Capture the depth of contributing glass fragments separately so a
            // depthWrite:false wire can still be composited over a distant screen.
            renderer.setRenderTarget(alphaDepth);
            renderer.clear(false,true,false);
            onlyDepth(batch,true,drawCrop);
            if(transparent[first].spanning)drawRim(alphaDepth.depthTexture);
          }finally{if(subset)stage.children=roots;}
          composite(alphaDepth.depthTexture,material.depthWrite,batch);
        } else {
          camera.layers.mask=originalMask;
          camera.layers.disable(NEAR_FIELD_LAYER);
          destination();
          submit(scene,camera);
          // Depth-writing native cutouts must also occlude later coarse draws.
          if(grouped || end<=lastCoarseGlass) {
            let any=false;
            for(const item of batch){
              if(grouped?item.material.depthWrite:needsReplay(item))any=true;
              else if(!grouped)item.object.layers.mask=0;
            }
            if(any){
              renderer.setRenderTarget(target);
              onlyDepth(batch,false,drawCrop);
            }
          }
        }
        for(const item of batch) item.object.layers.mask=0;
        first=end;
      }
    } finally {
      scene.autoUpdate=previousSceneUpdate;
      peerBatch?.end();
      peerMaterials(false);
      for(const item of [...opaque,...transparent]) item.object.layers.mask=item.original;
      scene.background=previousBackground;
      destination(); renderer.setClearColor(clearColor,previousAlpha);
      renderer.autoClear=previousAutoClear;
      camera.layers.mask=originalMask;
    }
  }

  function dispose() {
    peerBatch?.dispose();
    if (!target) return;
    target.dispose();
    alphaDepth.dispose();
    quad.geometry.dispose();
    quad.material.dispose();
  }
  return {draw,dispose,bindRimMaterial,compositeMaterial,allocations(visit){
    visit.target('targets',target,4);visit.target('targets',alphaDepth,4,depthColor===T.RedFormat?1:4);
    visit.geometry(quad?.geometry);
    peerBatch?.allocations(visit);
  }};
}
