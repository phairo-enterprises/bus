import {FOOT_CLEARANCE_RADIUS} from './vision-volume.js';
import {usesTerrainDrawRange} from './terrain-preview.js';

const deckJoint=`
  // At a rising joint the nearest cube texel can hit the flat approach
  // well before the visible ramp. Never relax the general depth bias.
  // Confirm the deck on two rays, the incline on the next ray, and test
  // that the actual fragment clears the deck before accepting the join.
  float deckY=stored*centerRay.y;
  float stepY=2.0/avatarDepthSize;
  if(stored<avatarDepthFar*.999999 && expected>stored+max(.035,stored*.00008)
     && face.y>sampleRay.y && sampleRay.y>stepY-1.0 && face.y<0.0
     && delta.y>=deckY-.001 && normal.y>0.0 && dot(normal.xz,normal.xz)>0.0){
    vec3 lower=normalize(sampleRay-vec3(0.0,stepY,0.0));
    float low=avatarRange(lower);
    if(low<avatarDepthFar*.999999 && abs(low*lower.y-deckY)<.01){
      vec3 upper=normalize(sampleRay+vec3(0.0,stepY,0.0));
      float high=avatarRange(upper);
      if(high<avatarDepthFar*.999999 && high*upper.y>deckY
         && abs(dot(normal,high*upper)-numerator)<.035*length(normal))return false;
    }
  }`;

// The first-person observer owns visibility. A cubemap stores the distance to
// the first solid surface along each ray, independent of the inspection lens.
const lookupShader=(precision,{ground=false,plane=false,shared=false}={})=>`
uniform ${precision} samplerCube avatarDepthMap;
uniform vec3 avatarDepthEye;
uniform float avatarDepthFar, avatarDepthSize;
uniform bool avatarDepthEnabled;${shared?'\nuniform bool avatarGround;':''}
float avatarRange(vec3 ray){
  return avatarDepthFar*dot(textureCube(avatarDepthMap,ray),
    (255.0/256.0)/vec4(16777216.0,65536.0,256.0,1.0));
}
bool avatarOccluded(vec3 world${plane?',vec3 normal':''}) {
  vec3 delta=world-avatarDepthEye;
  float distanceToEye=length(delta);
  if(distanceToEye<0.001)return false;
  vec3 ray=delta/distanceToEye;
  float stored=avatarRange(ray);
  float expected=distanceToEye;
  // Compare at the center of the captured texel, on the visible fragment's
  // own plane. A constant depth bias makes grazing floors stripe or vanish.
#if __VERSION__ >= 300 || defined(GL_OES_standard_derivatives)
  ${plane?'':'vec3 normal=cross(dFdx(world),dFdy(world));'}
  vec3 a=abs(ray);float major=max(a.x,max(a.y,a.z));
  vec3 face=ray/major;
  vec3 sampleRay=(clamp(floor((face*.5+.5)*avatarDepthSize),0.0,avatarDepthSize-1.0)+.5)*(2.0/avatarDepthSize)-1.0;
  if(a.x>=a.y && a.x>=a.z)sampleRay.x=sign(ray.x);
  else if(a.y>=a.z)sampleRay.y=sign(ray.y);
  else sampleRay.z=sign(ray.z);
  vec3 centerRay=normalize(sampleRay);
  float divisor=dot(normal,centerRay);
  float numerator=dot(normal,delta);
  if(numerator*divisor>0.0)expected=min(expected,numerator/divisor);
${shared?`\n  if(avatarGround){${deckJoint}\n  }`:ground?deckJoint:''}
#else
  expected-=distanceToEye*2.0/avatarDepthSize;
#endif
  return stored<avatarDepthFar*.999999 && expected>stored+max(.035,stored*.00008);
}`;

// Rasterization snaps projected edges to a subpixel grid. At a grazing
// angle the interpolated point can land ahead of the same face sampled
// by the display shader. Intersect the plane with the exact cube-texel
// center. The six cube lenses have a 90 degree square projection.
const writerCenter=`
  vec3 planeNormal=cross(dFdx(vWorldPosition),dFdy(vWorldPosition));
  vec3 cubeRay=vec3(gl_FragCoord.xy*(2.0/avatarDepthSize)-1.0,-1.0);
  float numerator=dot(planeNormal,vWorldPosition);
  float divisor=dot(planeNormal,cubeRay);
  float avatarRange=numerator*divisor>0.0?length(cubeRay)*(numerator/divisor):length(vWorldPosition);
`;

const depthProperties=['map','alphaMap','displacementMap','displacementScale','displacementBias','alphaTest','skinning','morphTargets'];

// Each 90-degree face supplies its world clipping plane in face coordinates.
// Multiplying by reciprocal depth keeps the test valid for displaced vertices
// and custom shaders using their final projected fragment position.
// Each cube lens looks down a world axis. Its reciprocal W is the inverse of
// the fragment's greatest absolute axis offset from the eye.
const writerNearGuard=`if(gl_FragCoord.w*${FOOT_CLEARANCE_RADIUS.toFixed(1)}>=1.0 &&
  dot(avatarWriterNear,vec4(gl_FragCoord.xy*(2.0/avatarDepthSize)-1.0,1.0,gl_FragCoord.w))<0.0)discard;`;

// Three increments one version for all program updates. The packed-distance
// material has its own program; changing a display-only hook leaves its inputs
// intact. Keep the last ordinary revision even across several display changes.
const displayUpdates=new WeakMap();
function packedDepthVersion(material){
  const updates=displayUpdates.get(material);
  return updates && updates.display===material.version?updates.depth:material.version;
}
export function updateDisplayProgram(material){
  const depth=packedDepthVersion(material);
  material.needsUpdate=true;
  displayUpdates.set(material,{depth,display:material.version});
}

// Custom surface shaders can discard texels and deform vertices themselves.
// Run their original main first, then encode radial distance from the actual
// depth and position of this fragment in a 90-degree cube face.
function packedFragment(source) {
  const renamed=source.replace(/\bvoid\s+main\s*\(\s*(?:void\s*)?\)/,'void avatarSurface()');
  return renamed+`
uniform float avatarDepthFar, avatarDepthSize;
uniform vec4 avatarWriterNear;
void main(){
  ${writerNearGuard}
  avatarSurface();
  vec2 face=gl_FragCoord.xy*(2.0/avatarDepthSize)-1.0;
  float depth=clamp(length(vec3(face,1.0))/(gl_FragCoord.w*avatarDepthFar),0.0,1.0);
  vec4 bits=vec4(fract(depth*vec3(16777216.0,65536.0,256.0)),depth);
  bits.yzw-=bits.xyz/256.0;
  gl_FragDepthEXT=depth;
  gl_FragColor=bits*(256.0/255.0);
}`;
}

// A ray reaches a cube face when its signed major coordinate is at least
// the magnitudes of the other two. Compare the box's largest major coordinate
// with its closest point to each other axis. Include both faces at a seam.
export function cubeFaces(box,eye){
  const {min,max}=box;
  const fringe=1e-6*Math.max(1,Math.abs(eye.x),Math.abs(eye.y),Math.abs(eye.z),
    Math.abs(min.x),Math.abs(min.y),Math.abs(min.z),Math.abs(max.x),Math.abs(max.y),Math.abs(max.z));
  if(!Number.isFinite(fringe))return 63;
  const dx=Math.max(0,min.x-eye.x,eye.x-max.x),dy=Math.max(0,min.y-eye.y,eye.y-max.y),
    dz=Math.max(0,min.z-eye.z,eye.z-max.z);
  const x=Math.max(dy,dz)-fringe,y=Math.max(dx,dz)-fringe,z=Math.max(dx,dy)-fringe;
  return (max.x-eye.x>=x?1:0)|(eye.x-min.x>=x?2:0)|(max.y-eye.y>=y?4:0)|
    (eye.y-min.y>=y?8:0)|(max.z-eye.z>=z?16:0)|(eye.z-min.z>=z?32:0);
}

export function createAvatarDepth(T,renderer,stage,size=512,submit=(scene,lens)=>renderer.render(scene,lens),batches=null,retire) {
  // A low-precision lookup rounds the normalized bytes before depth decoding.
  // Use the precision supported by both shader stages on this device.
  const precision=renderer.capabilities.precision??'highp';
  const lookup=lookupShader(precision),groundLookup=lookupShader(precision,{ground:true});
  const solidLookup=lookupShader(precision,{plane:true}),solidGroundLookup=lookupShader(precision,{plane:true,ground:true});
  let sharedLookup;
  size=Math.min(size,renderer.capabilities.maxCubemapSize);
  const target=new T.WebGLCubeRenderTarget(size,{minFilter:T.NearestFilter,magFilter:T.NearestFilter,
    generateMipmaps:false,format:T.RGBAFormat,depthBuffer:true,stencilBuffer:false});
  const captureScene=new T.Scene(),camera=new T.CubeCamera(.05,10000,target);
  const faceWriters=Array.from({length:6},()=>[]);
  captureScene.autoUpdate=false;
  // Three r128 shares one Layers object between its six cube cameras.
  for(const [face,lens] of camera.children.entries()){
    lens.layers=new T.Layers();lens.layers.set(face);
  }
  const unused=new T.MeshBasicMaterial({visible:false});
  const actors=new Map(),materials=new Map(),previousColor=new T.Color();
  const uniforms={avatarDepthMap:{value:target.texture},avatarDepthEye:{value:new T.Vector3()},
    avatarDepthFar:{value:0},avatarDepthEnabled:{value:false},avatarDepthSize:{value:size}};
  const geometryBounds=new WeakMap();
  let frame=0,eyeMoved=false,validFaces=0;
  const viewBounds=new T.Frustum(),viewProjection=new T.Matrix4(),displayOrigin=new T.Vector3();
  const capturePlanes=[],rearPlane=new T.Plane();
  // Six display planes plus the rear cut. Keep value copies because the
  // lens and its clipping planes are updated in place between captures.
  const priorPlanes=Array.from({length:7},()=>new T.Plane());
  let sameCuts=false,priorCount=-1;
  const writerPlane=new T.Plane(),facePlane=new T.Plane(),writerNear={value:new T.Vector4(0,0,0,0)};
  const clearanceBox=new T.Box3(),overlap=new T.Box3();
  let writerClipped=false,writerChanged=false;
  const invalidate=()=>{validFaces=0;};
  renderer.domElement?.addEventListener('webglcontextrestored',invalidate);

  function plainWriter(side=T.FrontSide){
    const depth=new T.MeshDistanceMaterial();
    depth.side=side;depth.blending=T.NoBlending;depth.toneMapped=false;
    // A tiny eye near plane and city-scale far plane quantize ordinary
    // perspective depth aggressively at a distance. Select the nearest
    // writer using the same linear distance stored in the color target.
    depth.extensions={fragDepth:true};
    depth.onBeforeCompile=shader=>{
      shader.uniforms.avatarWriterNear=writerNear;shader.uniforms.avatarDepthSize=uniforms.avatarDepthSize;
      const center=precision==='highp' && renderer.capabilities.isWebGL2;
      if(center){
        shader.vertexShader=shader.vertexShader.replace('vWorldPosition = worldPosition.xyz;','vWorldPosition = mvPosition.xyz;');
        shader.fragmentShader=shader.fragmentShader.replace('length( vWorldPosition - referencePosition )','avatarRange');
      }
      shader.fragmentShader=shader.fragmentShader.replace('void main () {',
        'uniform vec4 avatarWriterNear;\nuniform float avatarDepthSize;\nvoid main () {\n'+(center?writerCenter:'')+writerNearGuard)
        .replace('gl_FragColor = packDepthToRGBA( dist );',
        'gl_FragDepthEXT=dist; gl_FragColor = packDepthToRGBA( dist );');
    };
    return depth;
  }

  function depthFor(source){
    if(!source?.visible || !source.depthTest || !source.depthWrite || source.wireframe)return unused;
    const cutout=source.alphaTest>0 || source.uniforms?.alphaCutoff?.value>0;
    if(source.transparent && (!cutout || source.opacity<1))return unused;
    let record=materials.get(source);
    if(!record){
      const custom=source.isShaderMaterial;
      const depth=custom?new T.ShaderMaterial({vertexShader:source.vertexShader,
        fragmentShader:packedFragment(source.fragmentShader),defines:{...source.defines},extensions:{...source.extensions,fragDepth:true},
        uniforms:{...source.uniforms,avatarDepthFar:uniforms.avatarDepthFar,avatarDepthSize:uniforms.avatarDepthSize,
          avatarWriterNear:writerNear}}):plainWriter();
      if(custom){depth.blending=T.NoBlending;depth.toneMapped=false;}
      record={depth,version:-1,frame:0};materials.set(source,record);
    }
    if(record.frame===frame)return record.depth;
    record.frame=frame;
    const {depth}=record;
    if(source.isShaderMaterial){
      // The author may animate a discard threshold or vertex uniform in place.
      record.changed=frame;
      if(record.version!==source.version){
        depth.vertexShader=source.vertexShader;depth.fragmentShader=packedFragment(source.fragmentShader);
        depth.defines={...source.defines};
      }
    }else{
      depth.referencePosition=uniforms.avatarDepthEye.value;depth.nearDistance=0;depth.farDistance=uniforms.avatarDepthFar.value;
      // r128 replaces diffuseColor with packed distance after alpha testing.
      // A color map can still select the UV transform for displacement.
      const skipMaps=!source.alphaTest && !source.displacementMap;
      for(const key of depthProperties){
        if(!(key in source))continue;
        const value=skipMaps && (key==='map' || key==='alphaMap')?null:source[key];
        if(value!==depth[key]){depth[key]=value;depth.needsUpdate=true;record.changed=frame;}
      }
      for(const [key,texture] of [['alpha',depth.alphaMap??(depth.alphaTest?depth.map:null)],['height',depth.displacementMap]]){
        if(!texture)continue;
        if(texture.matrixAutoUpdate)texture.updateMatrix();
        if(record[key+'Version']!==texture.version || !record[key]?.equals(texture.matrix)){
          (record[key]??=new T.Matrix3()).copy(texture.matrix);record[key+'Version']=texture.version;record.changed=frame;
        }
      }
    }
    const side=source.side;
    const version=source.isShaderMaterial?source.version:packedDepthVersion(source);
    if(depth.side!==side || record.version!==version){
      depth.side=side;depth.needsUpdate=true;record.version=version;record.changed=frame;
    }
    return depth;
  }

  function beyondView(record){
    // The side cube faces straddle the avatar's rear clipping plane. A
    // solid entirely behind it cannot occlude a displayed fragment. Retain
    // a cube texel of angular margin at the plane for nearest filtering.
    const {min,max}=record.box,eye=uniforms.avatarDepthEye.value;
    const farthest=Math.max(Math.abs(min.x-eye.x),Math.abs(max.x-eye.x),Math.abs(min.y-eye.y),
      Math.abs(max.y-eye.y),Math.abs(min.z-eye.z),Math.abs(max.z-eye.z));
    const fringe=2*farthest/size;
    for(const p of capturePlanes){
      const n=p.normal;
      const support=n.x*(n.x>=0?max.x:min.x)+n.y*(n.y>=0?max.y:min.y)+n.z*(n.z>=0?max.z:min.z)+p.constant;
      if(support < -fringe*(Math.abs(n.x)+Math.abs(n.y)+Math.abs(n.z)))return true;
    }
    return false;
  }

  function sync(object){
    if(!object.isMesh)return;
    const source=object.material;
    let record=actors.get(object);
    let depth,changed=!record,deformed=object.isInstancedMesh || object.isSkinnedMesh || object.morphTargetInfluences?.length;
    if(Array.isArray(source)){
      depth=record?.groupMaterials??[];
      if(depth.length!==source.length){depth.length=source.length;changed=true;}
      let solid=false;
      for(let i=0;i<source.length;i++){
        const next=depthFor(source[i]);solid ||= next!==unused;
        if(next!==unused){
          changed||=materials.get(source[i]).changed===frame;
          deformed||=source[i].isShaderMaterial || source[i].displacementMap;
        }
        if(depth[i]!==next){depth[i]=next;changed=true;}
      }
      if(!solid)return;
    }else{
      depth=depthFor(source);if(depth===unused)return;
      changed||=materials.get(source).changed===frame;
      deformed||=source.isShaderMaterial || source.displacementMap;
    }
    if(!record){
      const proxy=object.isSkinnedMesh?new T.SkinnedMesh(object.geometry,depth):object.isInstancedMesh?
        new T.InstancedMesh(object.geometry,depth,0):new T.Mesh(object.geometry,depth);
      proxy.matrixAutoUpdate=false;
      // The cubemap has six independent lenses. Resolve the authored terrain
      // faces for the active cube lens and restore the index before the next
      // pass, just as the live surface does for the display camera.
      if(object.previewRange){
        proxy.onBeforeRender=object.onBeforeRender;
        proxy.onAfterRender=object.onAfterRender;
      }
      record={proxy,faces:0};actors.set(object,record);captureScene.add(proxy);batches?.writer(object,proxy);
    }
    const {proxy}=record,geometry=object.geometry;
    record.frame=frame;
    if(Array.isArray(source))record.groupMaterials=depth;
    const attribute=geometry.attributes.position,revision=attribute?.version??attribute?.data?.version;
    const shapeChanged=record.attribute!==attribute || record.revision!==revision || proxy.geometry!==geometry;
    const moved=!proxy.matrixWorld.equals(object.matrixWorld);
    changed||=shapeChanged || moved || proxy.material!==depth || proxy.frustumCulled!==object.frustumCulled;
    const uncertain=deformed || !attribute || attribute.itemSize<3 || attribute.normalized ||
      attribute.isGLBufferAttribute || attribute.isFloat16BufferAttribute;
    // Recheck excluded writers against the current planes before updating
    // index and UV state. An unchanged box can stay out even as the eye
    // moves. Rebuild cube membership on return, including a stationary turn.
    if(!changed && !sameCuts && !uncertain && record.faces===0 && record.box &&
       !Array.isArray(source) && capturePlanes.length && beyondView(record)){
      proxy.layers.mask=0;
      record.allFaces=null;
      return;
    }
    const indexRevision=geometry.index?.version;
    changed||=record.index!==geometry.index || record.indexRevision!==indexRevision ||
      record.start!==geometry.drawRange.start || record.count!==geometry.drawRange.count;
    const uv=geometry.attributes.uv,uvRevision=uv?.version??uv?.data?.version;
    changed||=record.uv!==uv || record.uvRevision!==uvRevision;
    proxy.matrixWorld.copy(object.matrixWorld);
    // Material and geometry revisions are still live. Reuse just the box's
    // face membership, including zero, after proving all cuts identical.
    if(!changed && sameCuts && !uncertain && record.box && !Array.isArray(source)){
      proxy.layers.mask=record.faces;
      return;
    }
    proxy.material=depth;proxy.geometry=geometry;proxy.frustumCulled=object.frustumCulled;
    record.attribute=attribute;record.revision=revision;record.index=geometry.index;record.indexRevision=indexRevision;
    record.start=geometry.drawRange.start;record.count=geometry.drawRange.count;
    if(Array.isArray(source)){
      const groups=record.groups??=[],expected=geometry.groups.length*3;
      if(groups.length!==expected){groups.length=expected;changed=true;}
      for(let i=0;i<geometry.groups.length;i++){
        const {start,count,materialIndex}=geometry.groups[i],j=i*3;
        if(groups[j]!==start || groups[j+1]!==count || groups[j+2]!==materialIndex)changed=true;
        groups[j]=start;groups[j+1]=count;groups[j+2]=materialIndex;
      }
    }
    record.uv=uv;record.uvRevision=uvRevision;
    if(object.isInstancedMesh){
      if(proxy.instanceMatrix!==object.instanceMatrix || record.instances!==object.instanceMatrix.version || proxy.count!==object.count)changed=true;
      proxy.instanceMatrix=object.instanceMatrix;proxy.count=object.count;record.instances=object.instanceMatrix.version;
    }
    if(object.isSkinnedMesh){
      proxy.skeleton=object.skeleton;proxy.bindMatrix.copy(object.bindMatrix);proxy.bindMatrixInverse.copy(object.bindMatrixInverse);changed=true;
    }
    if(object.morphTargetInfluences?.length){proxy.morphTargetInfluences=object.morphTargetInfluences;changed=true;}

    const previous=record.faces;
    if(uncertain){
      record.allFaces=63;record.box=null;
    }else{
      if(shapeChanged || moved || !record.box){
        // Compute from current CPU positions. An in-place BufferAttribute edit
        // may leave geometry.boundingBox at the previous revision.
        let local=geometryBounds.get(geometry);
        if(!local || local.attribute!==attribute || local.revision!==revision){
          local={attribute,revision,box:new T.Box3().setFromBufferAttribute(attribute)};
          geometryBounds.set(geometry,local);
        }
        (record.box??=new T.Box3()).copy(local.box).applyMatrix4(object.matrixWorld);
        record.allFaces=cubeFaces(record.box,uniforms.avatarDepthEye.value);
      }else if(eyeMoved || record.allFaces===null)record.allFaces=cubeFaces(record.box,uniforms.avatarDepthEye.value);
    }
    record.faces=record.allFaces;
    // Classify only the portion of this writer inside the clearance box.
    // A plane can cross all of that portion without touching the rest.
    let cut='none';
    if(writerClipped){
      if(!record.box)cut='partial';
      else if(clearanceBox.intersectsBox(record.box)){
        overlap.copy(record.box).intersect(clearanceBox);
        if(overlap.intersectsPlane(writerPlane))cut='partial';
        else if(writerPlane.distanceToPoint(overlap.min)<0){
          cut='full';
          if(clearanceBox.containsBox(record.box))record.faces=0;
        }
      }
    }
    if(writerChanged && (cut==='partial' || cut!==record.cut))changed=true;
    record.cut=cut;
    if(record.box && capturePlanes.length && beyondView(record))record.faces=0;
    proxy.layers.mask=record.faces;
    if(changed || previous!==record.faces)validFaces &= ~(previous|record.faces);
  }

  // r128's root update forces the same world products as the stage walk.
  // Check even hidden descendants each frame. A skinned mesh, custom matrix
  // method or unrecognized depth callback can change the pose between passes.
  const base=T.Object3D.prototype;
  function canSharePose(object){
    if(object.updateMatrixWorld!==base.updateMatrixWorld || object.updateWorldMatrix!==base.updateWorldMatrix ||
       object.updateMatrix!==base.updateMatrix || object.previewRange && !usesTerrainDrawRange(object))return false;
    const children=object.children;
    for(let i=0;i<children.length;i++)if(!canSharePose(children[i]))return false;
    return true;
  }

  function releaseStaleWriters(){
    for(const [source,record] of materials)if(record.frame!==frame){
      if(!retire?.(record.depth))record.depth.dispose();
      materials.delete(source);
    }
  }
  function capture(eye,far,forward,displayCamera,near=null,scene){
    frame++;
    writerChanged=Boolean(near)!==writerClipped || Boolean(near && !writerPlane.equals(near));
    const previousCount=priorCount;
    priorCount=-1; // An interrupted writer walk cannot certify the next capture.
    writerClipped=Boolean(near);
    if(near){
      writerPlane.copy(near);
      clearanceBox.min.copy(eye).addScalar(-FOOT_CLEARANCE_RADIUS);
      clearanceBox.max.copy(eye).addScalar(FOOT_CLEARANCE_RADIUS);
    }
    capturePlanes.length=0;
    if(forward)capturePlanes.push(rearPlane.set(forward,-eye.dot(forward)));
    if(displayCamera){
      // A blocker of a displayed point lies on its segment to the avatar.
      // Expand every display-frustum plane to include that eye, so a blocker
      // outside a detached lens remains eligible along the shared sightline.
      viewProjection.multiplyMatrices(displayCamera.projectionMatrix,displayCamera.matrixWorldInverse);
      displayOrigin.setFromMatrixPosition(displayCamera.matrixWorld);
      for(const p of viewBounds.setFromProjectionMatrix(viewProjection).planes){
        // r128 does not upload cameraPosition for Basic/Lambert without an
        // environment map. Their existing eye shader can sample P - camera
        // as well as P. Lines can sample the origin. Keep intervening writers
        // for all three, including when the display camera is detached.
        p.constant=Math.max(p.constant,p.constant+p.normal.dot(displayOrigin),0,-p.normal.dot(eye));
        capturePlanes.push(p);
      }
    }
    eyeMoved=!uniforms.avatarDepthEye.value.equals(eye);
    const stationary=!eyeMoved && !writerChanged;
    sameCuts=stationary && previousCount===capturePlanes.length;
    if(stationary)for(let i=0;i<capturePlanes.length;i++){
      const plane=capturePlanes[i],prior=priorPlanes[i];
      if(!sameCuts || !plane.equals(prior)){sameCuts=false;prior.copy(plane);}
    }
    if(eyeMoved || far!==uniforms.avatarDepthFar.value)invalidate();
    uniforms.avatarDepthEye.value.copy(eye);uniforms.avatarDepthFar.value=far;
    const prepared=scene && stage.parent===scene && !scene.parent && scene.matrixAutoUpdate &&
      scene.autoUpdate && canSharePose(scene) ? scene : undefined;
    if(prepared)scene.updateMatrixWorld();
    else stage.updateWorldMatrix(true,true);
    stage.traverseVisible(sync);
    if(stationary)priorCount=capturePlanes.length;
    for(const [object,record] of actors)if(record.frame!==frame){
      validFaces &= ~record.faces;captureScene.remove(record.proxy);actors.delete(object);batches?.remove(object);
    }
    uniforms.avatarDepthEnabled.value=actors.size>0;
    let needed=63;
    if(forward){
      // A face can be skipped only when all four of its corner rays lie on
      // or behind the avatar plane. Inspection-camera orientation is irrelevant.
      const {x,y,z}=forward,ax=Math.abs(x),ay=Math.abs(y),az=Math.abs(z);
      needed=(x+ay+az>0?1:0)|(-x+ay+az>0?2:0)|(y+ax+az>0?4:0)|
        (-y+ax+az>0?8:0)|(z+ax+ay>0?16:0)|(-z+ax+ay>0?32:0);
    }
    needed &= ~validFaces;
    if(!needed || !actors.size){releaseStaleWriters();return prepared;}
    // The cube faces already have exact conservative writer masks. Submit each
    // face's list directly so WebGL does not walk the entire city six times.
    const allWriters=captureScene.children;
    for(const writer of allWriters){
      let faces=writer.layers.mask & needed;
      while(faces){
        const bit=faces & -faces;
        faceWriters[31-Math.clz32(bit)].push(writer);
        faces^=bit;
      }
    }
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
        if(near){
          facePlane.copy(near).applyMatrix4(lens.matrixWorldInverse);
          const n=facePlane.normal,p=lens.projectionMatrix.elements;
          writerNear.value.set(n.x/p[0],n.y/p[5],-n.z,facePlane.constant);
        }else writerNear.value.set(0,0,0,0);
        captureScene.children=faceWriters[i];
        renderer.setRenderTarget(target,i);renderer.clear(true,true,false);
        if(batches)batches.draw(captureScene,lens,submit,true);
        else submit(captureScene,lens);
      }
      validFaces|=needed;
    }finally{
      captureScene.children=allWriters;
      for(const writers of faceWriters)writers.length=0;
      renderer.setRenderTarget(previous,face,level);renderer.setClearColor(previousColor,alpha);
      renderer.xr.enabled=xr;renderer.autoClear=auto;renderer.clippingPlanes=planes;renderer.localClippingEnabled=local;
      releaseStaleWriters();
    }
    return prepared;
  }
  function patchShader(shader,worldPositionExpression,ground=false,faceNormal=null,groundFlag=null){
    Object.assign(shader.uniforms,uniforms);
    let source=ground?groundLookup:lookup;
    let begin=`if(avatarDepthEnabled && avatarOccluded(${worldPositionExpression}))discard;`;
    if(faceNormal){
      // The display pass already took both derivatives before the rim cut.
      // Test the cubemap only for front faces inside every active clip.
      if(groundFlag){
        shader.uniforms.avatarGround=groundFlag;
        source=sharedLookup??=lookupShader(precision,{plane:true,shared:true});
      }else source=ground?solidGroundLookup:solidLookup;
      begin='bool avatarRejected=false;';
      const clip='#include <clipping_planes_fragment>';
      shader.fragmentShader=shader.fragmentShader.replace(clip,clip+`
        if(!avatarRejected && avatarDepthEnabled && avatarOccluded(${worldPositionExpression},${faceNormal}))avatarRejected=true;`);
    }
    shader.fragmentShader=shader.fragmentShader.replace(/\bvoid\s+main\s*\(\s*(?:void\s*)?\)\s*\{/,
      `${source}\nvoid main(){\n${begin}`);
  }
  function dispose(){
    renderer.domElement?.removeEventListener('webglcontextrestored',invalidate);
    for(const record of materials.values())record.depth.dispose();
    actors.clear();materials.clear();captureScene.clear();unused.dispose();target.dispose();
  }
  return {allocations:visit=>visit.target('targets',target),capture,patchShader,plainWriter,retire,setEnabled(value){uniforms.avatarDepthEnabled.value=value && actors.size>0;},dispose};
}
