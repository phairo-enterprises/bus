// The first-person observer owns visibility. A cubemap stores the distance to
// the first solid surface along each ray, independent of the inspection lens.
const lookupShader=`
uniform samplerCube avatarDepthMap;
uniform vec3 avatarDepthEye;
uniform float avatarDepthFar, avatarDepthSize;
uniform bool avatarDepthEnabled;
vec2 avatarTexelCenter(vec2 uv){
  return (clamp(floor((uv*.5+.5)*avatarDepthSize),0.0,avatarDepthSize-1.0)+.5)*(2.0/avatarDepthSize)-1.0;
}
vec3 avatarDepthSampleRay(vec3 ray){
  vec3 a=abs(ray);
  // Snap in each cube face's texture coordinates. Flipping an axis after
  // rounding can otherwise select the other texel at an exact boundary.
  if(a.x>=a.y && a.x>=a.z){
    float s=sign(ray.x);
    vec2 uv=avatarTexelCenter(vec2(-s*ray.z,-ray.y)/a.x);
    return vec3(s,-uv.y,-s*uv.x);
  }
  if(a.y>=a.z){
    float s=sign(ray.y);
    vec2 uv=avatarTexelCenter(vec2(ray.x,s*ray.z)/a.y);
    return vec3(uv.x,s,s*uv.y);
  }
  float s=sign(ray.z);
  vec2 uv=avatarTexelCenter(vec2(s*ray.x,-ray.y)/a.z);
  return vec3(s*uv.x,-uv.y,s);
}
bool avatarOccluded(vec3 world) {
  vec3 delta=world-avatarDepthEye;
  float distanceToEye=length(delta);
  if(distanceToEye<0.001)return false;
  vec3 ray=delta/distanceToEye;
  vec3 sampleRay=ray;
  float expected=distanceToEye;
  // Compare at the center of the captured texel, on the visible fragment's
  // own plane. A constant depth bias makes grazing floors stripe or vanish.
#if __VERSION__ >= 300 || defined(GL_OES_standard_derivatives)
  vec3 normal=cross(dFdx(world),dFdy(world));
  sampleRay=avatarDepthSampleRay(ray);
  float divisor=dot(normal,normalize(sampleRay));
  float numerator=dot(normal,delta);
  if(numerator*divisor>0.0)expected=min(expected,numerator/divisor);
#else
  expected-=distanceToEye*2.0/avatarDepthSize;
#endif
  float stored=avatarDepthFar*dot(textureCube(avatarDepthMap,sampleRay),
    (255.0/256.0)/vec4(16777216.0,65536.0,256.0,1.0));
  return stored<avatarDepthFar*.999999 && expected>stored+max(.035,stored*.00008);
}`;

const depthProperties=['map','alphaMap','displacementMap','displacementScale','displacementBias','alphaTest','skinning','morphTargets'];

// Custom surface shaders can discard texels and deform vertices themselves.
// Run their original main first, then encode radial distance from the actual
// depth and position of this fragment in a 90-degree cube face.
function packedFragment(source) {
  const renamed=source.replace(/\bvoid\s+main\s*\(\s*(?:void\s*)?\)/,'void avatarSurface()');
  return renamed+`
uniform float avatarDepthFar, avatarDepthSize;
void main(){
  avatarSurface();
  vec2 face=gl_FragCoord.xy*(2.0/avatarDepthSize)-1.0;
  float depth=clamp(length(vec3(face,1.0))/(gl_FragCoord.w*avatarDepthFar),0.0,1.0);
  vec4 bits=vec4(fract(depth*vec3(16777216.0,65536.0,256.0)),depth);
  bits.yzw-=bits.xyz/256.0;
  gl_FragDepthEXT=depth;
  gl_FragColor=bits*(256.0/255.0);
}`;
}

export function createAvatarDepth(T,renderer,stage,size=512) {
  size=Math.min(size,renderer.capabilities.maxCubemapSize);
  const target=new T.WebGLCubeRenderTarget(size,{minFilter:T.NearestFilter,magFilter:T.NearestFilter,
    generateMipmaps:false,format:T.RGBAFormat,depthBuffer:true,stencilBuffer:false});
  const captureScene=new T.Scene(),camera=new T.CubeCamera(.05,10000,target);
  captureScene.autoUpdate=false;
  const unused=new T.MeshBasicMaterial({visible:false});
  const actors=new Map(),materials=new Map(),previousColor=new T.Color();
  const uniforms={avatarDepthMap:{value:target.texture},avatarDepthEye:{value:new T.Vector3()},
    avatarDepthFar:{value:0},avatarDepthEnabled:{value:false},avatarDepthSize:{value:size}};
  let frame=0,dirty=true,validFaces=0;
  const invalidate=()=>{dirty=true;};
  renderer.domElement?.addEventListener('webglcontextrestored',invalidate);

  function depthFor(source){
    if(!source?.visible || !source.depthTest || !source.depthWrite || source.wireframe)return unused;
    const cutout=source.alphaTest>0 || source.uniforms?.alphaCutoff?.value>0;
    if(source.transparent && (!cutout || source.opacity<1))return unused;
    let record=materials.get(source);
    if(!record){
      const custom=source.isShaderMaterial;
      const depth=custom?new T.ShaderMaterial({vertexShader:source.vertexShader,
        fragmentShader:packedFragment(source.fragmentShader),defines:{...source.defines},extensions:{...source.extensions,fragDepth:true},
        uniforms:{...source.uniforms,avatarDepthFar:uniforms.avatarDepthFar,avatarDepthSize:uniforms.avatarDepthSize}}):new T.MeshDistanceMaterial();
      if(!custom){
        // A tiny eye near plane and city-scale far plane quantize ordinary
        // perspective depth aggressively at a distance. Select the nearest
        // writer using the same linear distance stored in the color target.
        depth.extensions={fragDepth:true};
        depth.onBeforeCompile=shader=>{
          shader.fragmentShader=shader.fragmentShader.replace('gl_FragColor = packDepthToRGBA( dist );',
            'gl_FragDepthEXT=dist; gl_FragColor = packDepthToRGBA( dist );');
        };
      }
      depth.blending=T.NoBlending;depth.toneMapped=false;
      record={depth,version:-1,frame:0};materials.set(source,record);
      dirty=true;
    }
    if(record.frame===frame)return record.depth;
    record.frame=frame;
    const {depth}=record;
    if(source.isShaderMaterial){
      // The author may animate a discard threshold or vertex uniform in place.
      dirty=true;
      if(record.version!==source.version){
        depth.vertexShader=source.vertexShader;depth.fragmentShader=packedFragment(source.fragmentShader);
        depth.defines={...source.defines};
      }
    }else{
      depth.referencePosition=uniforms.avatarDepthEye.value;depth.nearDistance=0;depth.farDistance=uniforms.avatarDepthFar.value;
      for(const key of depthProperties){
        if(!(key in source))continue;
        const value=source[key];
        if(value!==depth[key]){depth[key]=value;depth.needsUpdate=true;dirty=true;}
      }
      for(const [key,texture] of [['alpha',depth.alphaMap??(depth.alphaTest?depth.map:null)],['height',depth.displacementMap]]){
        if(!texture)continue;
        if(texture.matrixAutoUpdate)texture.updateMatrix();
        if(record[key+'Version']!==texture.version || !record[key]?.equals(texture.matrix)){
          (record[key]??=new T.Matrix3()).copy(texture.matrix);record[key+'Version']=texture.version;dirty=true;
        }
      }
    }
    const side=source.side;
    if(depth.side!==side || record.version!==source.version){
      depth.side=side;depth.needsUpdate=true;record.version=source.version;dirty=true;
    }
    return depth;
  }

  function sync(object){
    if(!object.isMesh)return;
    const source=object.material;
    let record=actors.get(object);
    let depth;
    if(Array.isArray(source)){
      depth=record?.groupMaterials??[];
      if(depth.length!==source.length){depth.length=source.length;dirty=true;}
      let solid=false;
      for(let i=0;i<source.length;i++){
        const next=depthFor(source[i]);solid ||= next!==unused;
        if(depth[i]!==next){depth[i]=next;dirty=true;}
      }
      if(!solid)return;
    }else{depth=depthFor(source);if(depth===unused)return;}
    if(!record){
      const proxy=object.isSkinnedMesh?new T.SkinnedMesh(object.geometry,depth):object.isInstancedMesh?
        new T.InstancedMesh(object.geometry,depth,0):new T.Mesh(object.geometry,depth);
      proxy.matrixAutoUpdate=false;
      record={proxy,frame:0};actors.set(object,record);captureScene.add(proxy);dirty=true;
    }
    const {proxy}=record,geometry=object.geometry;
    record.frame=frame;
    if(Array.isArray(source))record.groupMaterials=depth;
    if(proxy.material!==depth || proxy.geometry!==geometry || !proxy.matrixWorld.equals(object.matrixWorld))dirty=true;
    proxy.material=depth;proxy.geometry=geometry;proxy.frustumCulled=object.frustumCulled;
    proxy.matrixWorld.copy(object.matrixWorld);
    const revision=geometry.attributes.position?.version,indexRevision=geometry.index?.version;
    if(record.revision!==revision || record.indexRevision!==indexRevision || record.start!==geometry.drawRange.start || record.count!==geometry.drawRange.count)dirty=true;
    record.revision=revision;record.indexRevision=indexRevision;record.start=geometry.drawRange.start;record.count=geometry.drawRange.count;
    if(object.isInstancedMesh){
      if(proxy.instanceMatrix!==object.instanceMatrix || record.instances!==object.instanceMatrix.version || proxy.count!==object.count)dirty=true;
      proxy.instanceMatrix=object.instanceMatrix;proxy.count=object.count;record.instances=object.instanceMatrix.version;
    }
    if(object.isSkinnedMesh){
      proxy.skeleton=object.skeleton;proxy.bindMatrix.copy(object.bindMatrix);proxy.bindMatrixInverse.copy(object.bindMatrixInverse);dirty=true;
    }
    if(object.morphTargetInfluences){proxy.morphTargetInfluences=object.morphTargetInfluences;dirty=true;}
  }

  function capture(eye,far,forward){
    frame++;
    if(!uniforms.avatarDepthEye.value.equals(eye) || far!==uniforms.avatarDepthFar.value)dirty=true;
    uniforms.avatarDepthEye.value.copy(eye);uniforms.avatarDepthFar.value=far;
    stage.updateWorldMatrix(true,true);stage.traverseVisible(sync);
    for(const [object,record] of actors)if(record.frame!==frame){captureScene.remove(record.proxy);actors.delete(object);dirty=true;}
    for(const [source,record] of materials)if(record.frame!==frame){record.depth.dispose();materials.delete(source);}
    uniforms.avatarDepthEnabled.value=actors.size>0;
    if(dirty)validFaces=0;
    let needed=63;
    if(forward){
      // A face can be skipped only when all four of its corner rays lie on
      // or behind the avatar plane. Inspection-camera orientation is irrelevant.
      const {x,y,z}=forward,ax=Math.abs(x),ay=Math.abs(y),az=Math.abs(z);
      needed=(x+ay+az>0?1:0)|(-x+ay+az>0?2:0)|(y+ax+az>0?4:0)|
        (-y+ax+az>0?8:0)|(z+ax+ay>0?16:0)|(-z+ax+ay>0?32:0);
    }
    needed &= ~validFaces;
    if(!needed || !actors.size)return;
    camera.position.copy(eye);camera.updateMatrixWorld();
    const previous=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel();
    const alpha=renderer.getClearAlpha(),auto=renderer.autoClear,xr=renderer.xr.enabled,planes=renderer.clippingPlanes,local=renderer.localClippingEnabled;
    renderer.getClearColor(previousColor);
    try{
      renderer.xr.enabled=false;renderer.autoClear=false;renderer.setClearColor(0xffffff,1);
      renderer.clippingPlanes=[];renderer.localClippingEnabled=false;
      for(const [i,lens] of camera.children.entries()){
        if(!(needed & (1<<i)))continue;
        if(lens.far!==far){lens.far=far;lens.updateProjectionMatrix();}
        renderer.setRenderTarget(target,i);renderer.clear(true,true,false);renderer.render(captureScene,lens);
      }
      validFaces|=needed;dirty=false;
    }finally{
      renderer.setRenderTarget(previous,face,level);renderer.setClearColor(previousColor,alpha);
      renderer.xr.enabled=xr;renderer.autoClear=auto;renderer.clippingPlanes=planes;renderer.localClippingEnabled=local;
    }
  }
  function patchShader(shader,worldPositionExpression){
    Object.assign(shader.uniforms,uniforms);
    shader.fragmentShader=shader.fragmentShader.replace(/\bvoid\s+main\s*\(\s*(?:void\s*)?\)\s*\{/,
      `${lookupShader}\nvoid main(){\nif(avatarDepthEnabled && avatarOccluded(${worldPositionExpression}))discard;`);
  }
  function dispose(){
    renderer.domElement?.removeEventListener('webglcontextrestored',invalidate);
    for(const record of materials.values())record.depth.dispose();
    actors.clear();materials.clear();captureScene.clear();unused.dispose();target.dispose();
  }
  return {capture,patchShader,setEnabled(value){uniforms.avatarDepthEnabled.value=value && actors.size>0;},dispose};
}
