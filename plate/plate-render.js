import {projector} from './rat-course/hologram.js';
import {mountRatTerrain} from './rat-course/terrain-mesh.js';
import {mountRegisteredSurvey} from './survey-stage.js';
import {renderingResources} from './rendering-resources.js';
import {createCourtBatches} from './court-batches.js';
import {dockEye} from './dock-views.js';
import {createAvatarHud} from './avatar-hud.js';
import {createMarbleMotion,hasMarbleShell,peerFinish} from './marble-motion.js';
import {createShellDisplay,shellWorld,shellPeer,singleShellInk} from './marble-surface.js';
import {createCourtyardStage} from './courtyard-stage.js';
import {createTerrainMarkBatch} from './terrain-mark-batch.js';
import {createBounceLighting} from './bounce-lighting.js';
import {createGeometryOutline} from './geometry-outline.js';
import {createDrawSubmissions} from './draw-submissions.js';
import {createSphereComparison} from './sphere-comparison.js';
import {createSphereSourceRevision} from './sphere-source-revision.js';
import {courseSignMaterial} from './course-sign.js';
import {buildNewsroomTable} from './newsroom-table.js';
import {forEachDrivingBody,drivingLens,followDrivingTarget,createCarDirector} from './driving-avatars.js';
import {createPlateOccupants} from './plate-occupants.js';
import {createDistantActorView} from './distant-actor-view.js';
import {eyeHeading,bankFromDrag} from './avatar-eye.js';
import {bindLookPointers} from './look-lock.js';
import {createCommaRoadLines} from './comma-road-lines.js';
import {createScenePrograms,createExteriorPrograms} from './scene-programs.js';
import {createDrivingTrailPass} from './driving-trail-pass.js';
import {pixelPose,applyCameraFraction,defaultFollowLift,cameraModes,createCameraViewState,createFollowCameraHeight,applyNearEndpoint,shoulderZoomPivot,stabilizeFollowFrame,setSecondViewEye,secondViewZoom,hasFollowHeight,atAvatarEye,avatarCrownHeight,projectSpeechPoint,setAvatarClip,zoomAbout,avatarScreenAnchor,avatarScreenFootprint,createDrawingCamera,cameraBasis} from './plate-camera.js';
import {actorInks} from './actor-inks.js';
import {ZERO_CAST} from './zero-cast.js';
import {buildTeleportPads} from './zero-pad-mesh.js';
import {avatarMaterial,preloadResidentArt,createGravyAvatar,makePickupMesh,createAvatarEyeMesh,avatarEyeOpacity,avatarDisplayScale,peerTint,pickupLook} from './gravy-avatar.js';
import {equipmentSite} from './zero-equipment.js';
import {plateTint} from './sandbox-plates.js';
import {createHousingScene} from './housing-scene.js';
import {mountCabinetExhibit,exhibitScreenMaterial} from './cabinet-exhibit.js';
import {addCourseSlope,addDepthCourse,finishCoursePlatform} from './course-slope.js';
import {addJungleTree} from './jungle-monkey.js';
import {gravyGlobs} from './gravy-run.js';
import {createPixelSurfaceMaterial} from './pixel-surface.js';
import {createPlateMaterials,createCabinetGlassFinish,finishWorldMarkers} from './plate-materials.js?v=a2b309878af7';
import {worldPixelRatio} from './plate-display.js';
import {gpuPreference,webglDevice} from './graphics-settings.js';
import {graphicsEdition} from './graphics-edition.js';
import {createPlateFields, PLATE_UNITS_PER_METRE} from './plate-fields.js?v=void-20261202-1';
import {createNearFieldPass,authoredSurfaceProgram,depthPreservingHook,surfacePassHook, NEAR_FIELD_LAYER} from './near-field-pass.js?v=bd36c08648c5';
import {PLATE_HZ, BASIS_SCALE} from './plate-movement.js?v=void-20261202-1';
import {buildCourt} from './arcade-court.js?v=void-20261202-1';
import {buildWorkshopMeshes} from './workshop-geometry.js';
import {buildWorldLandmarks,isWorldFoundation,foundationCabinets} from './world-landmarks.js?v=void-20261202-1';
import {buildAxiomWorld} from './axiom-world.js';
import {buildTutorialScene,buildTutorialGate} from './tutorial-scene.js';
import {buildWaitRoomScene} from './wait-room-scene.js';
import {buildWorldActivity} from './activities-world.js?v=local-world-20261202-2';
import {createSessionBadges} from './session-badges.js';
import {cabinetArtwork, courtLabels} from './court-signage.js?v=hollow-cabinet-1';
import {cabinetBodies,cabinetGlass,mountCabinetBody,cabinetScreenAspect as logoAspect,cabinetScreenFrame,createCabinetScreenView} from './cabinet-shell.js';
import {buildArcadeDistrict,cockpitBody} from './arcade-district.js';
import {createVehicleFleet,seatedShell,focusedCar,passengerScale} from './comma-vehicles.js';
import {arcadeColors,arcadeFinish,courtyardFinish,originalCourtyard,courseColors,sceneColors,stageColors,tesseractLook} from './arcade-palette.js';
import {cameraStations,createCinematicCamera,cinematicFov} from './cinematic-camera.js';
import {createCameraAim} from './camera-aim.js';
import {createObservationCamera,createProofCourseCamera,pullBackToOverview} from './observation-camera.js';
import {createVisionVolume,visionWallRadius} from './vision-volume.js';
import {createAvatarDepth,updateDisplayProgram} from './avatar-depth.js';
import {createLocalMap,drawMappedRear} from './local-map.js';
import {withSkyTiles} from './sky-tiles.js';
import {createVoidSky,dataVoid} from './world-stars.js';
import {addHollowSoulFloor} from './hollow-soul-floor.js';
import {createHollowSoulTraveler} from './hollow-soul-traveler.js';
import {buildBonusScene,buildBonusEntrance,createBonusTraveler} from './bonus-scene.js';
import {bonusEntrance} from './bonus-gallery.js';
import {supportBelow} from './tectonic-plates.js?v=void-20261202-1';

// Plate maps supply positions in world pixels, with positive y downward.
// Height is negative map y. The plate also carries feet and vision origins
// in z. Authored side-view courses keep their own movement rules.
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const secretColor = tesseractLook?actorInks.secret:0x9bf5d8;
const activeColor = tesseractLook?actorInks.coin:0xffdb92;

// The sky is the boundary of the global field. It only needs the floor cut.
const skyFloorClip=`#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
  bool hidden=true;
  #pragma unroll_loop_start
  for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
    hidden=hidden && dot(vClipPosition,clippingPlanes[i].xyz)>clippingPlanes[i].w;
  }
  #pragma unroll_loop_end
  if(hidden) discard;
#endif`;

const groupSize=8,groupCount=4;
function fixedClipCapacity(renderer,extra=0){
  return renderer.capabilities.isWebGL2 && renderer.capabilities.maxFragmentUniforms>=232+extra;
}

// Three projects the global field and the local planes into each draw camera.
// Its stock intersection clips one convex floor shadow. At a seam, each slab
// must discard its own shadow independently, leaving the space between open.
export function createAvatarClipPass(T,renderer,scene,volume) {
  const floor=[],materials=new Map(),lastLayout=new WeakMap();
  const starFloor=[],openPlane=new T.Plane(new T.Vector3(),0);
  // r128 puts both the global plane count and the intersection plane count in
  // every shader key. Under a rotating eye, keep those capacities constant and
  // vary the active prefix/group lengths as data. Small WebGL1 implementations
  // and larger authored convex supports retain the compact variable-size path.
  const stableHardware=fixedClipCapacity(renderer);
  if(stableHardware)for(const planes of [floor,starFloor])Object.defineProperty(planes,'maxFixedFloor',{value:true});
  const shareSprites=fixedClipCapacity(renderer,1),spriteHooks=new WeakMap();
  const worldSlots=volume.planes.slice(),worldCount={value:worldSlots.length},groupLengths={value:new T.Vector4()};
  // WebGL2 supports uniform loop bounds. Keep the active prefixes small
  // and evaluate each convex floor cut independently, in authored order.
  const steadyFloor=`#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
    for(int group=0;group<${groupCount};group++){
      int count=int(avatarFloorLengths[group]);
      bool hidden=count>0;
      for(int i=0;i<count;i++){
        vec4 p=clippingPlanes[UNION_CLIPPING_PLANES+group*${groupSize}+i];
        if(dot(vClipPosition,p.xyz)<=p.w){hidden=false;break;}
      }
      if(hidden)discard;
    }
    #endif`;
  const steadyWorld=`#if NUM_CLIPPING_PLANES > 0
    for(int i=0;i<avatarWorldCount;i++){
      vec4 p=clippingPlanes[i];
      if(dot(vClipPosition,p.xyz)>p.w)discard;
    }
    #endif\n${steadyFloor}`;
  let stable=false;
  let layout='',floorClip='',worldClip='';
  function bindLengths(uniforms){
    uniforms.avatarWorldCount=worldCount;
    uniforms.avatarFloorLengths=groupLengths;
  }
  function compile(shader,renderer){
    const state=materials.get(this);
    state.compile.call(this,shader,renderer);
    if(state.cutoff!==undefined){
      // One-cell peers delegate the portrait hook but keep the proxy's own
      // native alpha test. Only use the uniform without a native threshold.
      shader.uniforms.avatarSpriteCutoff={value:state.cutoff};
      shader.fragmentShader='uniform float avatarSpriteCutoff;\n'+shader.fragmentShader.replace('#include <alphatest_fragment>',
        `#include <alphatest_fragment>
#ifndef ALPHATEST
  if(avatarSpriteCutoff>0.0 && diffuseColor.a<avatarSpriteCutoff)discard;
#endif`);
    }
    if(stable){
      bindLengths(shader.uniforms);
      shader.fragmentShader='uniform int avatarWorldCount;\nuniform vec4 avatarFloorLengths;\n'+shader.fragmentShader;
    }
    shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>',worldClip)
      .replace(skyFloorClip,floorClip);
  }
  function programKey(){
    const state=materials.get(this);
    return (state.cutoff===undefined?'':'cutoff/')+state.key+'/floor:'+layout;
  }
  function keepScriptedThreshold(material){
    // A scripted sprite can share a material already seen on a stock sprite.
    spriteHooks.set(material,null);
    const state=materials.get(material);
    if(state?.cutoff===undefined)return;
    material.alphaTest=state.cutoff;state.cutoff=undefined;
    updateDisplayProgram(material);lastLayout.set(material,layout);
  }
  depthPreservingHook(compile,material=>materials.get(material)?.compile);
  function selectPlanes(active){
    if(!stable)return active;
    worldCount.value=Math.min(active.length,worldSlots.length);
    for(let i=0;i<worldSlots.length;i++)worldSlots[i]=active[i]??active[0];
    return worldSlots;
  }
  function draw(camera,paint,extraPlanes){
    const previousPlanes=renderer.clippingPlanes,previousLocal=renderer.localClippingEnabled;
    const shadows=volume.floorShadows;
    stable=!extraPlanes?.length && stableHardware && shadows.length<=groupCount && shadows.every(shadow=>shadow.length<=groupSize);
    const grouped=stable || shadows.length>1;
    let n=0;
    if(stable){
      for(let group=0;group<groupCount;group++){
        const shadow=shadows[group];
        groupLengths.value.setComponent(group,shadow?.length??0);
        for(let side=0;side<groupSize;side++){
          const plane=floor[n++]??=new T.Plane();
          if(shadow?.[side])plane.copy(shadow[side]).negate();
        }
      }
    }else for(const shadow of shadows)for(const plane of shadow)(floor[n++]??=new T.Plane()).copy(plane).negate();
    floor.length=n;
    const starShadows=volume.starShadows??shadows;
    const glassFloor=starShadows.length!==shadows.length;
    if(glassFloor){
      // A zero plane cannot contain a point in its positive half-space.
      // Disable glass groups only on stars, retaining this view's shader layout.
      let at=0;
      for(const shadow of shadows){
        const count=stable?groupSize:shadow.length;
        const opaque=starShadows.includes(shadow);
        for(let i=0;i<count;i++,at++)starFloor[at]=opaque?floor[at]:openPlane;
      }
      while(at<n)starFloor[at++]=openPlane;
      starFloor.length=n;
    }
    const nextLayout=stable?'fixed':grouped?shadows.map(shadow=>shadow.length).join(','):'';
    if(stable){floorClip=steadyFloor;worldClip=steadyWorld;}
    else if(grouped && layout!==nextLayout){
      let index=0;
      const cuts=shadows.map(shadow=>{
        const sides=shadow.map(()=>{
          const p='clippingPlanes[UNION_CLIPPING_PLANES+'+(index++)+']';
          return 'dot(vClipPosition,'+p+'.xyz)>'+p+'.w';
        });
        return 'if('+sides.join(' && ')+') discard;';
      });
      floorClip='#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES\n'+cuts.join('\n')+'\n#endif';
      worldClip=`#if NUM_CLIPPING_PLANES > 0
        #pragma unroll_loop_start
        for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
          if(dot(vClipPosition,clippingPlanes[i].xyz)>clippingPlanes[i].w) discard;
        }
        #pragma unroll_loop_end
        #endif
        ${floorClip}`;
    }
    layout=nextLayout;
    const mask=camera.layers.mask | (1<<NEAR_FIELD_LAYER);
    function bind(material){
      if(!material.visible || materials.has(material))return;
      if(material.terrainMarkBatch)bind(material.terrainMarkBatch);
      // r128 caches several programs but keeps only the most recently
      // compiled material uniforms. Returning from a map or optical face
      // can reuse the world program without calling onBeforeCompile.
      const state={planes:material.clippingPlanes,intersection:material.clipIntersection};
      materials.set(material,state);
      if(stable){
        const uniforms=renderer.properties?.get?.(material)?.uniforms;
        if(uniforms && uniforms.avatarFloorLengths!==groupLengths)bindLengths(uniforms);
        // r128 otherwise keys each numeric alpha threshold as a separate shader.
        // Only stock sprites use the uniform, and only during the clipped draw.
        if(shareSprites && material.isSpriteMaterial && material.map && !material.alphaMap &&
           !material.onBeforeRender && !material.onAfterRender && material.alphaTest>=0 && material.alphaTest<=1){
          const known=spriteHooks.get(material),hook=material.onBeforeCompile;
          if(known===hook || known!==null && authoredSurfaceProgram(material).compile===T.Material.prototype.onBeforeCompile){
            if(known!==hook)spriteHooks.set(material,hook);
            state.cutoff=material.alphaTest;material.alphaTest=0;
            if(uniforms)(uniforms.avatarSpriteCutoff??={}).value=state.cutoff;
          }
        }
      }
      if(grouped){
        state.compile=material.onBeforeCompile;
        state.keyFunction=material.customProgramCacheKey;
        state.key=material.customProgramCacheKey();
        material.onBeforeCompile=compile;
        material.customProgramCacheKey=programKey;
      }
      // r128 notices a plane count change. Two different groupings can have
      // the same total, so invalidate that material's program selection too.
      const signature=state.cutoff===undefined?layout:'fixed-sprite';
      if(lastLayout.get(material)!==signature){
        if(grouped || lastLayout.has(material))updateDisplayProgram(material);
        lastLayout.set(material,signature);
      }
      material.clippingPlanes=glassFloor && material.userData?.voidStars?starFloor:floor;material.clipIntersection=true;
    }
    try{
      renderer.clippingPlanes=extraPlanes?.length ? [...volume.planes,...extraPlanes] : selectPlanes(volume.planes);
      renderer.localClippingEnabled=floor.length>0;
      if(floor.length)scene.traverseVisible(object=>{
        if(!object.material || !(object.layers.mask & mask))return;
        if(object.isSprite && (object.onBeforeRender!==T.Object3D.prototype.onBeforeRender ||
           object.onAfterRender!==T.Object3D.prototype.onAfterRender))keepScriptedThreshold(object.material);
        if(Array.isArray(object.material))object.material.forEach(bind);
        else bind(object.material);
      });
      return paint();
    }finally{
      for(const [m,state] of materials){
        m.clippingPlanes=state.planes;m.clipIntersection=state.intersection;
        if(state.cutoff!==undefined)m.alphaTest=state.cutoff;
        if(state.compile){m.onBeforeCompile=state.compile;m.customProgramCacheKey=state.keyFunction;}
      }
      materials.clear();
      renderer.clippingPlanes=previousPlanes;renderer.localClippingEnabled=previousLocal;
    }
  }
  draw.selectPlanes=selectPlanes;
  return draw;
}

// Material hooks survive the different near/middle drawing passes. The eye
// uniforms only apply to the displayed world, never a minimap or cache capture.
export function createEyeSurfacePass(T,stage,depth,eye,bindRimMaterial,shareGround=false){
  const installed=new WeakSet(),enabled={value:false},drawToWorld={value:new T.Matrix4()};
  const barrier={value:0},eyeOffset={value:new T.Vector3()};
  function bind(material,face,ground){
    if(!material || installed.has(material))return;
    if(material.terrainMarkBatch)bind(material.terrainMarkBatch,face,ground);
    installed.add(material);
    // Only a real solid can hide the geometry behind its rejected face.
    // Custom shaders, cutouts and glass retain their own discard rules.
    const solid=face && (material.isMeshBasicMaterial || material.isMeshStandardMaterial ||
      material.isMeshPhongMaterial || material.isMeshLambertMaterial) && !material.transparent &&
      material.depthWrite && material.depthTest && material.colorWrite && material.opacity===1 &&
      !material.wireframe && !material.map && !material.alphaMap && !material.alphaTest &&
      !material.polygonOffset && material.blending===T.NormalBlending &&
      authoredSurfaceProgram(material).compile===T.Material.prototype.onBeforeCompile;
    bindRimMaterial(material);
    const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
    // Front-facing decks and ordinary solids use the same shader families.
    // Share the compiled shader while keeping the extra deck rays opt-in.
    const groundFlag=shareGround && solid && material.side===T.FrontSide && !material.displacementMap &&
      (material.isMeshStandardMaterial && material.flatShading && !material.isMeshPhysicalMaterial ||
       material.isMeshBasicMaterial && material.vertexColors)?{value:ground}:null;
    const surface=groundFlag?'/slope':ground?'/ground':'';
    material.customProgramCacheKey=()=>key+'/avatar-surface/'+Number(face)+surface+(solid?'/barrier':'');
    material.extensions??={};
    if(face)material.extensions.derivatives=true;
    material.onBeforeCompile=surfacePassHook(function(shader,renderer){
      compile.call(this,shader,renderer);
      const vertexHook='#include <clipping_planes_vertex>';
      if(!shader.vertexShader.includes(vertexHook))return;
      shader.uniforms.avatarSurfaceTest=enabled;
      // Keep the axes of the World, with the drawing lens as origin. Adding
      // city-scale coordinates before dFdx/dFdy loses the low bits of a
      // sloping surface and rejects visible ground at grazing angles.
      // mvPosition includes instance transforms, skinning and billboarding.
      shader.uniforms.avatarDrawToWorld=drawToWorld;
      shader.vertexShader='varying vec3 avatarWorldPoint;\nuniform mat4 avatarDrawToWorld;\n'+shader.vertexShader.replace(vertexHook,
        'avatarWorldPoint=mat3(avatarDrawToWorld)*mvPosition.xyz;\n'+vertexHook);
      shader.fragmentShader='varying vec3 avatarWorldPoint;\nuniform bool avatarSurfaceTest;\n'+shader.fragmentShader;
      const clip='#include <clipping_planes_fragment>';
      const hold=solid && shader.fragmentShader.includes(clip);
      if(face){
        shader.fragmentShader=shader.fragmentShader.replace(/void\s+main\s*\(\s*\)\s*\{/,main=>main+`
          #if __VERSION__ >= 300 || defined(GL_OES_standard_derivatives)
          vec3 eyeFace=cross(dFdx(avatarWorldPoint),dFdy(avatarWorldPoint));
          if(avatarSurfaceTest && dot(eyeFace,avatarDepthEye-avatarWorldPoint)<0.0) ${hold?'avatarRejected=true;':'discard;'}
          #else
          vec3 eyeFace=vec3(0.);
          #endif
        `);
      }
      if(hold){
        // Apply the rim, avatar and floor clips first. A rejected foreground
        // pixel writes its own depth, with black ink or an aperture into the
        // cinematic projection. No proxy geometry or second world draw.
        shader.uniforms.avatarBarrier=barrier;
        shader.fragmentShader='uniform float avatarBarrier;\n'+shader.fragmentShader.replace(clip,clip+`
          if(avatarRejected){
            if(opacity<1. || dot(avatarWorldPoint,avatarWorldPoint)>=abs(avatarBarrier))discard;
            gl_FragColor=vec4(0.,0.,0.,step(0.,avatarBarrier));
            return;
          }`);
      }
      depth.patchShader(shader,'avatarWorldPoint',ground,hold?'eyeFace':null,groundFlag);
      // Rebase this display reader only. Other readers, including retained
      // snapshots, and the six writers still use absolute world coordinates.
      shader.uniforms.avatarDepthEye=eyeOffset;
      // A discard in a neighboring pixel can zero the late derivatives
      // used for flat lighting. Recover only a collapsed normal, using
      // the same face in view space before the visibility cuts.
      if(hold && material.isMeshStandardMaterial && material.flatShading){
        const chunk=T.ShaderChunk?.normal_fragment_begin;
        const flat='vec3 normal = normalize( cross( fdx, fdy ) );';
        if(chunk?.includes(flat)){
          shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',chunk.replace(flat,`
            vec3 lightingFace=cross(fdx,fdy);
            if(dot(lightingFace,lightingFace)==0. && dot(eyeFace,eyeFace)>0.)
              lightingFace=mat3(viewMatrix)*eyeFace;
            vec3 normal=normalize(lightingFace);
          `));
        }
      }
    },compile,key);
    updateDisplayProgram(material);
  }
  return (test,paint,lens,radius=0,projection=false)=>{
    drawToWorld.value=lens.matrixWorld;
    if(test){
      const m=lens.matrixWorld.elements;
      eyeOffset.value.set(eye.x-m[12],eye.y-m[13],eye.z-m[14]);
    }
    barrier.value=test && radius>0?(projection?-1:1)*radius*radius:0;
    stage.traverseVisible(o=>{
      if(!o.material || o.userData.cachedSky)return;
      const face=o.isMesh===true;
      const ground=Boolean(o.userData.staticGround && (o.userData.terrainPreview || o.userData.surveySurface));
      if(Array.isArray(o.material))o.material.forEach(m=>bind(m,face,ground && !m.transparent));
      else bind(o.material,face,ground && !o.material.transparent);
    });
    enabled.value=test;depth.setEnabled(test);
    try{return paint();}finally{enabled.value=false;depth.setEnabled(false);}
  };
}

// Three r128 selects the program before checking for an empty position buffer.
// A no-vertex pass primes the real world and floor clipping variants without
// clearing the frame, uploading chart pixels or drawing hidden surfaces.
// renderer.compile alone omits local clipping and primes different programs.
export function preloadCourtyardPrograms(T,renderer,scene,stage,camera,volume,depth,bindRim,own){
  if(!fixedClipCapacity(renderer) || volume.environment.floorShadows.length>groupCount ||
      volume.environment.floorShadows.some(group=>group.length>groupSize))return false;
  const samples=new T.Scene(),picked=new Set();
  const {dots}=createPlateOccupants(T);
  const empty=own(dots.geometry);
  // r128 distinguishes an absent color attribute from an RGB buffer in
  // the program key, even with zero vertices.
  empty.setAttribute('color',new T.Float32BufferAttribute([],3));
  own(dots.material);dots.visible=true;samples.add(dots);
  for(const child of scene.children)if(child.isLight)samples.add(child.clone());
  samples.fog=scene.fog;
  samples.environment=scene.environment;
  stage.traverse(object=>{
    const m=object.material,d=object.userData;
    if(picked.size===5 || !m || Array.isArray(m) || object.isInstancedMesh)return;
    const key=m.isMeshStandardMaterial && d.staticGround && !d.surveySurface && !d.terrainPreview && m.flatShading && !m.vertexColors && m.side===T.DoubleSide?'ramp':
      object.isSprite && d.hitUv && m.map && !m.depthWrite && !m.alphaTest?'label':
      d.newsroomChart && m.map && !m.transparent?'chart':
      m.isMeshLambertMaterial && object.parent?.userData?.landmarkId && m.transparent && !m.depthWrite &&
        m.side===T.DoubleSide && !m.map && !m.vertexColors && !m.alphaMap && !m.alphaTest?'landmark':
      d.spiralBoard && m.isMeshBasicMaterial && !m.map?'board':null;
    if(!key || picked.has(key))return;
    picked.add(key);
    // Retain program references across tile changes, independent of the
    // lifetimes of the original meshes, images and streaming materials.
    const material=own(m.clone()),sample=object.isSprite?new T.Sprite(material):new T.Mesh(empty,material);
    if(material.map){
      material.map=own(new T.Texture());
      material.map.encoding=m.map.encoding;
    }
    sample.geometry=empty;sample.frustumCulled=false;
    if(key==='board')sample.userData={staticGround:true,surveySurface:true};
    samples.add(sample);
  });
  const surface=createEyeSurfacePass(T,samples,depth,volume.origin,bindRim,fixedClipCapacity(renderer,1));
  const clip=createAvatarClipPass(T,renderer,samples,volume.environment);
  const clear=renderer.autoClear;
  renderer.autoClear=false;
  try{surface(false,()=>clip(camera,()=>renderer.render(samples,camera)),camera);}
  finally{renderer.autoClear=clear;}
  return true;
}

// r128 registers a disposal listener per renderer on a global Sprite quad.
// A private quad per view releases the retired renderer and context without
// touching an active game or replay.
function spriteLibrary(three,own){
  let quad;
  class Sprite extends three.Sprite {
    constructor(material){
      super(material);
      this.geometry=quad??=own(this.geometry.clone());
    }
  }
  return Object.create(three,{Sprite:{value:Sprite}});
}

export function createPlateRenderer(canvas, {onCabinet, onLandmark, onScreen, canControl=()=>true, mouseTurn=()=>1,cameraSmoothing=()=>false,inspectHologram,turnAvatar,controlsRacer,orbitCar,eyeBasis,zoomControl,onFrameVertices,transientView,lookStrip,hudRoot}={}) {
  const three = globalThis.THREE;
  if (!three) return null;
  const preference=gpuPreference();
  const requireHardware=preference!=='low-power';
  let renderer;
  try {
    renderer = new three.WebGLRenderer({canvas,antialias:true,alpha:true,stencil:true,powerPreference:preference,
      failIfMajorPerformanceCaveat:requireHardware});
  } catch (error) {
    if (/creating WebGL context/i.test(error.message)) return null;
    throw error;
  }
  const gl=renderer.getContext();
  const device=webglDevice(gl,renderer.capabilities.isWebGL2);
  // Repeated depth and transparency passes can stall pointer input when the
  // driver performs them on the CPU. The software scene has its own renderer.
  if(requireHardware && /swiftshader|llvmpipe|softpipe|microsoft basic render driver|software rasterizer/i.test(device)){
    renderer.dispose();
    return null;
  }
  if(!renderer.capabilities.isWebGL2 &&
    !(renderer.extensions.has('WEBGL_depth_texture') && renderer.extensions.has('EXT_frag_depth'))){
    // The Canvas renderer also separates the Center from the Donut on
    // devices without the depth support needed to composite the GPU passes.
    renderer.dispose();
    return null;
  }
  const fixed=new Set(),transient=new Set(),retired=[];
  const own = value => { fixed.add(value); return value; };
  const perMap = value => { transient.add(value); return value; };
  const T=spriteLibrary(three,own);
  canvas.style.imageRendering='auto';
  const scene = new T.Scene();
  let androidView=null;
  function mountAndroidWorld(view){
    androidView?.close();
    androidView=view;
    scene.add(view.root);
    return ()=>{
      scene.remove(view.root);
      if(androidView===view)androidView=null;
    };
  }
  scene.background = new T.Color(sceneColors.void);
  const camera = new T.PerspectiveCamera(46,1,1,18000);
  const screenView=createCabinetScreenView(T);
  const portraitView=new T.Frustum(),portraitMatrix=new T.Matrix4();
  const cinema=createCinematicCamera(),carShot=createCarDirector();
  const aimCamera = createCameraAim(T,camera);
  const aimNewsroom = createCameraAim(T,camera);
  const drawingCamera=createDrawingCamera(T),zoomAnchor=new T.Vector3();
  const stage = new T.Group();
  const characterLighting=renderer.capabilities.isWebGL2 && gpuPreference()==='high-performance' &&
    !/swiftshader|llvmpipe|software|basic render driver/i.test(device);
  const localTracer=globalThis.chrome?.webview && globalThis.location?.hostname==='127.0.0.1';
  const bounceLighting=createBounceLighting(T,{actorLighting:characterLighting,fetchNative:localTracer?globalThis.fetch.bind(globalThis):null});
  const characterMaterials=new WeakMap();
  scene.add(stage);
  const volume=createVisionVolume(T);
  const submissions=createDrawSubmissions(renderer,onFrameVertices);
  let programsPrepared=false;
  let sphereComparison=null,sourceRevision=null,hudSourceRevision=null,carSourceRevision=null;
  function releaseComparison(){
    sphereComparison?.dispose();sphereComparison=null;sourceRevision=hudSourceRevision=carSourceRevision=null;
  }
  const batches=renderer.capabilities.isWebGL2?createCourtBatches(T,stage):null;
  const exteriorPrograms=createExteriorPrograms(T,renderer);
  const eyeDepth=createAvatarDepth(T,renderer,stage,undefined,submissions.eye,batches,exteriorPrograms.retire);
  const localMap=renderer.capabilities.isWebGL2 && createLocalMap(T,renderer,stage,volume,eyeDepth,submissions.world);
  const submitCourt=(scene,camera)=>batches.draw(scene,camera,submissions.world);
  let submitWorld=submissions.world,submitBase=submitWorld;
  const terrainPasses=new Map();
  function linkTerrainPasses(){
    submitWorld=submitBase;
    for(const pass of terrainPasses.values()){pass.next=submitWorld;submitWorld=pass.draw;}
  }
  function batchMarks(own,submit,objects){
    return createTerrainMarkBatch(T,stage,own,submit,
      renderer.capabilities.isWebGL2 || renderer.extensions.has('OES_element_index_uint'),
      renderer.capabilities.floatVertexTextures?renderer.capabilities.maxTextureSize:0,objects);
  }
  const outline=createGeometryOutline(T,renderer,submissions.world);
  const nearPass=createNearFieldPass(T,renderer,(pass,lens)=>submitWorld(pass,lens),stage);
  const drawEyeSurfaces=createEyeSurfacePass(T,stage,eyeDepth,volume.origin,nearPass.bindRimMaterial,fixedClipCapacity(renderer,1));
  const drawAvatarField=createAvatarClipPass(T,renderer,scene,volume.environment);
  const cutScene=new T.Scene();
  const avatarHud=hudRoot && createAvatarHud(T,hudRoot,cutScene);
  const cut=new T.Mesh(own(volume.cutGeometry),own(new T.MeshBasicMaterial({color:sceneColors.void,side:T.BackSide,depthWrite:false,toneMapped:false})));
  cut.frustumCulled=false;cutScene.add(cut);
  const deckGeometry=own(new T.BufferGeometry());
  const deckPosition=new T.Float32BufferAttribute(new Float32Array(12),3);
  deckGeometry.setAttribute('position',deckPosition);
  deckGeometry.setIndex([0,1,2,0,2,3]);
  const deck=new T.Mesh(deckGeometry,own(new T.MeshBasicMaterial({color:sceneColors.void,depthWrite:false,toneMapped:false})));
  deck.name='Rear blind spot';deck.frustumCulled=false;cutScene.add(deck);
  const visiblePoint=p=>volume.visibleFrom(camera.position,p);
  const sky=new T.Mesh(own(volume.geometry),own(new T.ShaderMaterial({
    clipping:true,side:T.BackSide,depthTest:false,depthWrite:false,
    uniforms:{upper:{value:new T.Color(sceneColors.skyUpper)},mist:{value:new T.Color(sceneColors.skyHorizon)},
      lower:{value:new T.Color(sceneColors.skyLower)}},
    vertexShader:`#include <clipping_planes_pars_vertex>
      varying vec3 direction; void main(){
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        direction=position;gl_Position=projectionMatrix*mvPosition;
        // At full World scale the tip of this depthless sky can round one
        // float past the far plane. Retain the near and sightline cuts.
        gl_Position.z=min(gl_Position.z,gl_Position.w);
        #include <clipping_planes_vertex>
      }`,
    fragmentShader:`#include <clipping_planes_pars_fragment>
      varying vec3 direction;uniform vec3 upper,mist,lower;
      void main(){
        ${skyFloorClip}
        float altitude=normalize(direction).y;
        vec3 skyColor=mix(mist,upper,smoothstep(-.025,.44,altitude));
        gl_FragColor=vec4(mix(skyColor,lower,smoothstep(.0,.48,-altitude)),1.);
      }`
  })));
  sky.frustumCulled=false;sky.renderOrder=-2000; sky.matrixAutoUpdate=false; scene.add(sky);
  const starSky=createVoidSky(T,own,volume);scene.add(starSky.points);
  const programs=createScenePrograms(T,renderer,scene,volume,
    {sky,stars:starSky.points,depth:eyeDepth,outline},preparePrograms);
  function preparePrograms({samples,shapes,raw,link:request},lens){
    const surface=shapes && createEyeSurfacePass(T,shapes,eyeDepth,volume.origin,nearPass.bindRimMaterial,true);
    const clip=!raw && createAvatarClipPass(T,renderer,samples,volume.environment);
    let links;
    const link=()=>{links=request(renderer,samples,lens);};
    const run=raw?link:()=>clip(lens,link);
    if(surface)surface(false,run,lens);
    else run();
    return links;
  }
  function prelinkOpening(){
    if(!disposed && tesseractLook)programs.start(camera,add=>{
      // First-person startup does not wait for any detached program.
      const first=lensState.view==='first';
      if(!first)add(eyeBody.sampleMaterial(marbleMotion(null,{})));
      add(nearPass.compositeMaterial(),volume.environment.planes);
      add(outline.outlineMaterial());
      if(first)return;
      add(eyeDepth.plainWriter(T.DoubleSide));
      add(eyeDepth.plainWriter());
      add(deck.material.clone());
      if(localMap)add(localMap.sampleMaterial());
    });
  }
  function prelinkDemo(){
    if(!disposed && tesseractLook && builtFoundation)programs.present(camera);
  }
  const selectWorldPlanes=(opaque,transparent,lens)=>drawAvatarField.selectPlanes(volume.gpuPlanes(opaque,transparent,lens,starSky.points,volume.environment.planes));
  const skyLight = new T.HemisphereLight(sceneColors.skyLight,sceneColors.groundLight,1.0);
  scene.add(skyLight);
  const sun = new T.DirectionalLight(sceneColors.keyLight,1.15);
  sun.position.set(-.35,1,.65);
  scene.add(sun);
  const lights=[skyLight,sun];
  const fields=withSkyTiles(T,renderer,stage,
    createPlateFields(T,renderer,scene,stage,lights,submissions.panorama,eyeDepth,volume),
    lights,submissions.panorama,NEAR_FIELD_LAYER,PLATE_UNITS_PER_METRE,volume);
  const selectComparison=fields.setOuterComparison;
  fields.setOuterComparison=enabled=>{
    const active=selectComparison(enabled);
    if(enabled===false)releaseComparison();
    return active;
  };
  canvas.addEventListener('webglcontextrestored',releaseComparison);
  const graphicsDevice=()=>device;
  const maxDisplaySide = Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), ...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
  const box = own(new T.BoxGeometry(1,1,1));
  const webEndpoints=new T.BufferAttribute(new Float32Array(6),3);
  const webGeometry=own(new T.BufferGeometry());
  webGeometry.setAttribute('position',webEndpoints);
  const webLine=new T.Line(webGeometry,own(new T.LineBasicMaterial({color:0xffe5cb})));
  webLine.frustumCulled=false;webLine.visible=false;scene.add(webLine);
  const boxEdges = own(new T.EdgesGeometry(box));
  const panel = own(new T.PlaneGeometry(1,1));
  const pickupShape = own(new T.OctahedronGeometry(1));
  const ratBallShape=own(new T.SphereGeometry(1,12,8));
  const pickups=Object.fromEntries(Object.keys(pickupLook).map(kind=>[kind,makePickupMesh(T,own,kind)]));
  const globObjects=new Map();
  let lastGlobs;
  const coinShape = own(new T.CylinderGeometry(1,1,.38,8));
  coinShape.rotateX(Math.PI/2);
  const material = createPlateMaterials(T,own);
  const finishCabinetGlass=createCabinetGlassFinish(T,own,material);
  const cabinetBody=cabinetBodies(T,own);
  const backing = own(new T.MeshBasicMaterial({color:tesseractLook?sceneColors.void:0x101820,side:T.DoubleSide,depthTest:true,depthWrite:true}));
  const markerEdges = new Map([[coinShape,own(new T.EdgesGeometry(coinShape))],
    [pickupShape,own(new T.EdgesGeometry(pickupShape))]]);
  function block(parent,x,y,z,w,h,d,face,edge=0xffffff,role='face') {
    const mesh=new T.Mesh(box,material(face,role));
    mesh.position.set(x,y,z);
    mesh.scale.set(w,h,d);
    if (edge !== null) mesh.add(new T.LineSegments(boxEdges,material(edge,'line')));
    parent.add(mesh);
    return mesh;
  }
  function plane(parent,x,y,z,w,h,mat) {
    const mesh=new T.Mesh(panel,mat);
    mesh.position.set(x,y,z);
    mesh.scale.set(w,h,1);
    parent.add(mesh);
    return mesh;
  }
  const floorEdges = new Map(), floorFaces = new Map(), platformProfiles = new Map();
  function addFloor(x,y,width,height,depth,z,windows) {
    // Split long platforms for sight tests while retaining only their original
    // perimeter edges. The same platform still supplies the collision surface.
    const cells=Math.ceil(width/(PLATE_UNITS_PER_METRE*2)), size=width/cells;
    for (let i=0;i<cells;i++) {
      const tile=block(stage,x+(i+.5)*size,-y-height/2,z,size,height,depth,stagePaint.platform,null,'platform');
      const ends=(i===0?1:0)|(i===cells-1?2:0);
      if (!floorEdges.has(ends)) {
        // Internal end caps would show through the glass as extra vertical
        // panels. Keep only +X at the right endpoint and -X at the left.
        const faces=box.clone(), indices=[];
        for(const part of box.groups) {
          if (part.materialIndex===3 || (part.materialIndex===0 && !(ends&2)) ||
              (part.materialIndex===1 && !(ends&1))) continue;
          indices.push(...box.index.array.subarray(part.start,part.start+part.count));
        }
        faces.setIndex(indices); faces.clearGroups();
        floorFaces.set(ends,own(faces));
        const points=[];
        for(const a of [-.5,.5]) for(const b of [-.5,.5]) points.push(-.5,a,b,.5,a,b);
        for(const [bit,end] of [[1,-.5],[2,.5]]) if(ends&bit) {
          for(const side of [-.5,.5]) points.push(end,-.5,side,end,.5,side,end,side,-.5,end,side,.5);
        }
        const geometry=new T.BufferGeometry();
        geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
        floorEdges.set(ends,own(geometry));
      }
      tile.geometry=floorFaces.get(ends);
      const pane=finishCoursePlatform(T,tile,own,platformProfiles,ends,stagePaint.slope,i?0:cells);
      if(pane && !pane.parent)windows.push(pane);
      tile.add(new T.LineSegments(floorEdges.get(ends),material(stagePaint.wire,'line')));
    }
  }
  function sign(parent,text,x,y,z,w,h,checkpoint=false) {
    return plane(parent,x,y,z,w,h,courseSignMaterial(T,canvas.ownerDocument,perMap,text,checkpoint));
  }
  const avatar=createGravyAvatar(T,own);
  const subjectMaterials=new WeakSet();
  function attachSubject(group,layer=NEAR_FIELD_LAYER){
    // The rear vision plane passes through the subject. Keep the full body
    // visible in the near pass while depth-testing its parts against the room.
    const drawSubject=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>','');
    };
    depthPreservingHook(drawSubject,()=>T.Material.prototype.onBeforeCompile);
    group.traverse(part=>{
      part.layers.set(layer);
      if(part.isMesh && !subjectMaterials.has(part.material)){
        subjectMaterials.add(part.material);
        part.material.onBeforeCompile=drawSubject;
        if(layer===NEAR_FIELD_LAYER)nearPass.bindRimMaterial(part.material);
      }
    });
    const colors=new Map();
    group.traverse(part=>{if(part.material?.color && !colors.has(part.material))colors.set(part.material,part.material.color.clone());});
    characterMaterials.set(group,colors);
    scene.add(group);
  }
  const eyeBody=createAvatarEyeMesh(T,own);
  // The opaque blind spot is composited after the main field. Blend the local
  // shell over that backing with the existing world depth still available.
  cutScene.add(eyeBody.mesh);
  const traveler=createHollowSoulTraveler(T,attachSubject);
  const bonusTraveler=createBonusTraveler(T,attachSubject);
  const avatarPoint=new T.Vector3();
  let insetAnchor=null,physicalFootprint=null;
  let scopeBody = null, scopeAvatar = null;
  function toggleObserver(state) {
    if (scopeBody) { scopeBody=null; return false; }
    if (state?.map?.id !== stageId || !state.actor) return false;
    const {x,y,z,lookX,lookZ,facing}=state.actor;
    scopeBody = {mapId:stageId,x,y,z,lookX,lookZ,facing:facing < 0 ? -1 : 1};
    return true;
  }
  let disposed=false, logoMaterial=null;
  own(new T.TextureLoader().load(new URL('./plate-logo.png',import.meta.url).href, texture => {
    if (!disposed) {
      logoMaterial=own(createPixelSurfaceMaterial(T,texture));
      logoMaterial.polygonOffset=true;
      logoMaterial.polygonOffsetFactor=logoMaterial.polygonOffsetUnits=-1;
    }
  }));
  const screenMaterials = new Map();
  const signage=courtLabels(T,canvas);
  let stageId=null, roomLayout=null, plateLayout=null, spatialStage=false, updateActivity=null, coinObjects=[], gateObjects=[], screens=[];
  let updateArcade=null,updateCities=null,updateTutorial=null,updateAxiom=null,updateNewsroom=null;
  let updateBonus=null;
  const peers=new Map();
  const occupants=createPlateOccupants(T);
  const distantActors=createDistantActorView();
  let residentArtReady=false;
  const marbleMotion=createMarbleMotion();
  const shellDisplay=createShellDisplay(T,own),peerActors=new WeakMap();
  const attached=[];
  let playerShell,emptyPortrait;
  function nearPart(part){part.layers.set(NEAR_FIELD_LAYER);}
  function showShells(state,shell,opacity,radius){
    shellDisplay.begin(camera,radius);
    const ink=eyeBody.mesh.material;
    playerShell=shellDisplay.player(state,shell,zoomAnchor,ink.color,opacity);
    if(playerShell){
      if(playerShell.id)ink.visible=false;
      else singleShellInk(T,ink); // The unnamed World keeps its original sphere.
      playerShell.root.position.copy(zoomAnchor);
      cutScene.add(playerShell.root);
    }
    if(!peers.size)return;
    portraitView.setFromProjectionMatrix(portraitMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(const body of peers.values()){
      const sprite=body.children[0],actor=peerActors.get(body);
      if(!actor || !body.visible || !sprite.visible || !(sprite.layers.mask & (1<<NEAR_FIELD_LAYER)) ||
          !portraitView.intersectsSprite(sprite))continue;
      const {tint,finish}=body.userData.plateOccupant;
      const slot=shellDisplay.resident(actor,tint,finish);
      // Preserve child zero and its exact fine-grid disk. No portrait pixels
      // or batch instance are drawn while the real mesh is attached.
      if(!emptyPortrait){
        emptyPortrait=own(sprite.geometry.clone());
        emptyPortrait.setDrawRange(0,0);
      }
      slot.portrait=sprite.geometry;
      sprite.geometry=emptyPortrait;
      sprite.add(slot.root);
      attached.push(slot);
      slot.root.scale.set(1/sprite.scale.x,1/sprite.scale.y,1/sprite.scale.z);
      slot.root.traverse(nearPart);
      slot.root.updateWorldMatrix(true,true);
    }
  }
  function hideShells(){
    if(playerShell){
      cutScene.remove(playerShell.root);playerShell=null;
      eyeBody.mesh.material.visible=true;
      eyeBody.mesh.material.stencilWrite=false;
      renderer.state.buffers.stencil.setMask(255);
    }
    for(const slot of attached){
      const sprite=slot.root.parent;
      sprite.remove(slot.root);
      sprite.geometry=slot.portrait;
    }
    attached.length=0;
  }
  const roomMarkers=new Map();
  const mobileMeshes=new Map();
  let drawHousing;
  function mobileScene(plates) {
    for(const p of plates) {
      let mesh=mobileMeshes.get(p.id);
      if(!mesh){
        mesh=block(stage,p.x,-p.floor-p.thickness/2,p.z,p.size,p.thickness,p.size,plateTint(p),null);
        fields.trackObject(mesh);mobileMeshes.set(p.id,mesh);
      }
      mesh.position.set(p.x,-p.floor-p.thickness/2,p.z);
      mesh.visible=p.hp>0;mesh.material=material(plateTint(p));
    }
  }
  const markerStyle={loot:[actorInks.loot,7,10],drop:[actorInks.drop,7,10],shot:[actorInks.shot,3,17],zeroShot:[actorInks.zeroShot,3,0],
    localRegion:[actorInks.localRegion,9,24],ratRival:[actorInks.drop,16,16],
    ratAlly:[actorInks.localRegion,16,16],ratGuest:[0xa990c7,16,16],ratCoin:[activeColor,6,14]};
  const badges=createSessionBadges(T,canvas.ownerDocument);
  const transports=createVehicleFleet(T,own),rides=new WeakMap();
  let measuredCar;
  function placeCar(car,bearing,subject){
    measuredCar??=transports.create('car');
    measuredCar.position.set(car.x,-car.y,car.z);
    measuredCar.rotation.y=bearing;
    // The occupied or selected adjacent shell is a subject like the
    // resident. Draw its outward faces against the same World depth.
    const parent=subject?cutScene:stage;
    if(measuredCar.parent!==parent){
      if(measuredCar.parent)fields.untrackObject(measuredCar);
      measuredCar.renderOrder=subject?1:0;
      parent.add(measuredCar);fields.trackObject(measuredCar);
    }
    badges.update(measuredCar,car);
  }
  function placePeers(poses,state,firstPerson,carLens) {
    const present=new Set();
    function place(peer) {
      if (peer.id==null || ![peer.x,peer.y,peer.z].every(Number.isFinite)) return;
      present.add(peer.id);
      let body=peers.get(peer.id);
      let ride=body && rides.get(body);
      const form=peer.vehicle?.form==='car'?undefined:peer.vehicle?.form;
      const changed=!body || form!==ride?.userData.residentVehicle;
      if(body && changed)fields.untrackObject(body);
      if (!body) {
        body=avatar.clone();
        body.userData.plateOccupant={};
        body.visible=true;
        stage.add(body);
        peers.set(peer.id,body);
      }
      if(changed){
        if(ride){body.remove(ride);rides.delete(body);}
        body.children[0].scale.copy(avatar.children[0].scale).multiplyScalar(passengerScale(form));
        ride=form && transports.create(form);
        if(ride){body.add(ride);rides.set(body,ride);}
      }
      if(ride)transports.pose(ride,peer.vehicle);
      peerActors.set(body,shellPeer(peer)?peer:null);
      const tint=peerTint(peer),ghost=Boolean(peer.ghost);
      Object.assign(body.userData.plateOccupant,{plateId:peer.plateId,tint,ghost,
        finish:state.mapId==='backup-strats'?peerFinish(peer):undefined});
      body.children[0].material=avatarMaterial(T,own,tint,ghost);
      body.position.set(peer.x,-peer.y,peer.z);
      if(changed)fields.trackObject(body);
      badges.update(body,peer);
    }
    for(const peer of poses)place(peer);
    let shown=false;
    forEachDrivingBody(state,firstPerson,(car,bearing)=>{
      placeCar(car,bearing,focusedCar(state,carLens));shown=true;
    });
    if(!shown && measuredCar?.parent){
      badges.remove(measuredCar);
      fields.untrackObject(measuredCar);measuredCar.parent.remove(measuredCar);
    }
    for (const [id,body] of peers) {
      if (present.has(id)) continue;
      badges.remove(body);
      fields.untrackObject(body);
      stage.remove(body);
      peers.delete(id);
    }
  }
  function placeRoomMarkers(markers) {
    const present=new Set();
    for (const {id,kind,x,y,z} of markers) {
      const style=markerStyle[kind];
      if (!style) continue;
      present.add(id);
      const [color,size,height]=style;
      let mesh=roomMarkers.get(id);
      if (!mesh) {
        const racer=kind==='ratRival'||kind==='ratAlly'||kind==='ratGuest';
        mesh=new T.Mesh(kind==='ratCoin'?coinShape:racer?ratBallShape:pickupShape,material(color));
        mesh.scale.setScalar(size);
        stage.add(mesh);
        fields.trackObject(mesh);
        roomMarkers.set(id,mesh);
      }
      mesh.position.set(x,-y+height,z);
    }
    for (const [id,mesh] of roomMarkers) {
      if (present.has(id)) continue;
      fields.untrackObject(mesh);
      stage.remove(mesh);
      roomMarkers.delete(id);
    }
  }
  let secret=null, dash=null, sweeper=null, tag=null, recruitTag=null, recruit=null;
  let gearMarker=null;
  function stagePickup(kind,x,y,height){
    const mesh=pickups[kind].clone();
    mesh.position.set(x,-y+height,0);
    mesh.scale.setScalar(pickupLook[kind].radius/16);
    stage.add(mesh);return mesh;
  }
  const outlineColor=courseColors.wire;
  let stagePaint=courseColors;
  function cabinet(device,live) {
    const group=new T.Group();
    group.userData.cabinetId=device.id;group.userData.enamelAccent=device.color;
    group.position.set(device.x,-device.y,device.z);
    group.rotation.y=device.yaw;
    stage.add(group);
    const small=device.kind==='handheld';
    const pane=cabinetScreenFrame(device),w=small?56:48,displayWidth=pane.width;
    const finish=courtyardFinish(device.color);
    for(const [i,dimensions] of cabinetGlass(small).entries())
      block(group,...dimensions,small && i===0?finish.dark:finish.enamel,outlineColor);
    const shell=group.children.slice();
    for(const part of shell)finishCabinetGlass(part,true);
    group.selectCabinetBody=mountCabinetBody(group,device,cabinetBody,shell);
    if(device.form==='cockpit')group.add(cockpitBody(T,perMap,device));
    const screen=plane(group,0,pane.y+device.y,12.22,displayWidth,pane.height,backing);
    screen.userData.cabinetPane={width:pane.width,height:pane.height};
    const idle=cabinetArtwork(T,canvas.ownerDocument,device,perMap);
    signage.build(device);
    const focus = block(group,0,2,0,w+5,2,small?27:40,activeColor);
    const monitor={id:device.id,slot:device.slot,screen,pane,width:displayWidth,focus,shell,selected:null,device,group,idle};
    if(live){
      group.userData.prepareFarCapture=()=>updateScreen(monitor);
      group.userData.prepareHologram=group.userData.prepareFarCapture;
    }
    screens.push(monitor);
  }
  function gate(x,y,label,checkpoint=false,z=0,reverse=false) {
    const group=new T.Group();
    group.position.set(x,-y,z-6);
    stage.add(group);
    const body=stagePaint.gate;
    block(group,-19,26,0,3,52,6,body);
    block(group,19,26,0,3,52,6,body);
    const lintel=block(group,0,55,0,42,8,6,body);
    if(label){
      const face=sign(group,label,0,55,reverse?-3.1:3.1,40,7,checkpoint);
      if(reverse)face.rotation.y=Math.PI;
    }
    return lintel;
  }
  function marker(shape,color,x,y,size,height=14) {
    const mesh=new T.Mesh(shape,material(color));
    mesh.add(new T.LineSegments(markerEdges.get(shape),material(color,'line')));
    mesh.position.set(x,-y+height,0);
    mesh.scale.setScalar(size);
    stage.add(mesh);
    return mesh;
  }
  const avatarCameraModes=new Set(['follow','close','wide','first']);
  const cameraStore='max.plate.camera.v1';
  let stored={mode:transientView};
  if(!transientView)try {stored=JSON.parse(localStorage.getItem(cameraStore)) || {};} catch {}
  let resetFraming=false,overviewProgress;
  const pins=Object.assign(Object.create(null),stored.slots);
  let shot=null;
  let observer=createObservationCamera();
  function saveView(mode){
    if(transientView || courseCamera.active)return;
    try {localStorage.setItem(cameraStore,JSON.stringify({mode,slots:pins}));} catch {}
  }
  let lensState=createCameraViewState(stored.mode,mode=>{observer.reset();shot=null;saveView(mode);});
  const courseCamera=createProofCourseCamera(
    ()=>({lensState,observer,yaw,pitch}),
    camera=>{({lensState,observer,yaw,pitch}=camera);shot=null;}
  );
  let cameraInputRevision=0;
  function setZoom(value){
    if(!lensState.vehicle && lensState.view==='director' && shot && !shot.adjustable)return;
    const before=lensState.zoom;
    lensState.setZoom(value);
    if(before!==lensState.zoom)cameraInputRevision++;
  }
  const inputZoom=zoomControl??{read:()=>lensState.zoom,set:setZoom};
  const followHeight=createFollowCameraHeight(transientView?{getItem:()=>null,setItem(){}}:undefined);
  const setCameraHeight=value=>followHeight.set(lensState.view,lensState.zoom,value);
  function viewState(){
    const {view,zoom,minZoom}=lensState;
    return {modes:cameraModes,view,get slots(){return cinema.choices(pins[stageId]);},slot:pins[stageId] || 'auto',active:shot?.name || '',zoom,minZoom,cameraHeight:followHeight.at(zoom),levelFollow:followHeight.level,sightline:followHeight.sightline,nearEndpoint:followHeight.nearEndpoint};
  }
  function setView(mode,slot){
    if(!cameraModes.some(([id])=>id===mode))return;
    if(mode!=='free' && courseCamera.restoreSelectionView())cameraInputRevision++;
    const previousMode=lensState.view,previousSlot=pins[stageId];
    if(slot==='auto' || cinema.has(slot)){
      pins[stageId]=slot;
      if(mode===lensState.view)saveView(mode);
    }
    lensState.select(mode);
    if(previousMode!==lensState.view || previousSlot!==pins[stageId]){
      cinema.release();shot=null;cameraInputRevision++;
    }
  }
  function resetView() {
    setView('follow');
    setZoom(1);
    resetFraming=true;
  }

  let builtFoundation=null,builtEdition,courtyardStage,priorResidency,jungle;
  // A visibility change keeps tile residency, actor poses, materials and the
  // camera intact. Restore only previously visible roots before animation so
  // streamed tiles and moving city objects can join or leave while hidden.
  const hiddenExterior=[];
  function maskExterior(){
    for(const root of stage.children){
      if(!root.visible || jungle.inside.has(root) || root.userData.plateOccupant || root===measuredCar || root===occupants.dots)continue;
      root.visible=false;
      hiddenExterior.push(root);
    }
  }
  function build(state,stills) {
    exteriorPrograms.clear();
    builtEdition=graphicsEdition();
    const priorFoundation=Boolean(builtFoundation);
    builtFoundation=isWorldFoundation(state.map)?foundationCabinets(state.devices):null;
    bounceLighting.clear();
    courtyardStage?.clear();courtyardStage=null;
    if(measuredCar?.parent===cutScene)cutScene.remove(measuredCar);
    stage.clear();
    signage.clear();
    // A same-map layout replacement draws new materials with the old
    // programs. Release old program references after the replacement draw.
    const {map}=state,hub=map.id==='backup-strats' || !!map.sharedJungle, exhibit=map.cabinetExhibit;
    // Wait rooms render shared colliders as local architecture, without trial art.
    const course=map.waitRoom && map.sharedJungle?{}:map.sharedJungle??map;
    // Pave only the native World. The survey draws the measured plates once.
    const exterior=map.jungleGround?.exterior??map.space;
    const refresh=(priorResidency && hub && !map.waitRoom && exterior?.courtyardResidency) ||
      (priorFoundation && (builtFoundation || map.id==='rat-002'));
    for(const resource of transient){
      if(refresh && resource.isMaterial)retired.push(resource);
      else resource.dispose();
    }
    transient.clear();
    jungle=map.sharedJungle?{course:map.sharedJungle,inside:new Set(),gates:[]}:null;
    stagePaint=stageColors(course.depthCourse?.style);
    spatialStage=Boolean(map.space || map.room);
    sky.visible=Boolean(map.space);
    const cosmic=hub || Boolean(map.bonus);
    starSky.points.visible=cosmic && !map.ratWorld;
    const skyPaint=sky.material.uniforms;
    const sea=hub && originalCourtyard?arcadeColors.cave:dataVoid.sea;
    skyPaint.upper.value.setHex(cosmic?sea:sceneColors.skyUpper);
    skyPaint.mist.value.setHex(cosmic?sea:sceneColors.skyHorizon);
    skyPaint.lower.value.setHex(cosmic?sea:sceneColors.skyLower);
    scene.background.setHex(cosmic?dataVoid.exterior:sceneColors.void);
    cut.material.color.copy(scene.background);
    deck.material.color.copy(scene.background);
    skyLight.color.setHex(hub && originalCourtyard?arcadeColors.wire:hub || tesseractLook?sceneColors.skyLight:0xc8e4ff);
    skyLight.groundColor.setHex(hub && originalCourtyard?arcadeColors.ambient:sceneColors.groundLight);
    sun.color.setHex(hub && originalCourtyard?arcadeColors.wire:hub || tesseractLook?sceneColors.keyLight:0xfff0da);
    updateArcade=null;updateCities=null;updateTutorial=null;updateAxiom=null;updateNewsroom=null;
    updateBonus=map.bonus?buildBonusScene(T,stage,perMap,map):null;
    priorResidency=hub && !map.waitRoom ? exterior?.courtyardResidency : null;
    if(priorResidency && !residentArtReady && renderer.initTexture){
      preloadResidentArt(T,own,renderer);
      residentArtReady=true;
    }
    if(priorResidency)courtyardStage=createCourtyardStage(T,stage,exterior,{
      addTerrain(key,objects,own,cached){
        fields.addTerrain(key,objects);
        const tile=batches?.attach(objects,own,cached?.tile);
        if(cached){
          if(cached.draw){terrainPasses.set(key,cached);linkTerrainPasses();}
          return cached;
        }
        const pass={tile};
        const forward=(scene,camera)=>pass.next(scene,camera);
        pass.draw=batchMarks(own,forward,objects);
        if(pass.draw===forward)return {tile};
        terrainPasses.set(key,pass);linkTerrainPasses();return pass;
      },
      removeTerrain(key,objects,pass){
        if(pass.tile)batches.detach(pass.tile);
        pass.next=null;
        fields.removeTerrain(key,objects);
        if(terrainPasses.delete(key))linkTerrainPasses();
      }
    },bounceLighting);
    const paving=courtyardStage?.plan(exterior);
    if(map.engineTutorial)updateTutorial=buildTutorialScene(T,stage,perMap,map,canvas.ownerDocument);
    else if(map.waitRoom)buildWaitRoomScene(T,stage,perMap,box,map);
    else if (hub || exhibit) {
      if(!builtFoundation){
        buildCourt(T,stage,perMap,box,exterior);
        updateArcade=buildArcadeDistrict(T,stage,perMap);
      }
      updateCities=buildWorldLandmarks(T,stage,perMap,exhibit ? {...exhibit.sourceLayout,space:{plates:exhibit.sourcePlates}} : map.worldLayout,
        paving?.fixed,builtFoundation?exterior:null);
      if(!exhibit)finishWorldMarkers(stage,exterior);
      if(!exhibit && !builtFoundation){
        updateAxiom=buildAxiomWorld(T,stage,perMap,canvas.ownerDocument);
        updateNewsroom=buildNewsroomTable(T,stage,perMap,canvas.ownerDocument,map);
        buildTutorialGate(T,stage,perMap,canvas.ownerDocument);
        buildBonusEntrance(T,stage,perMap,bonusEntrance);
      }
      if(!exhibit)buildWorkshopMeshes(T,stage,perMap,map.worldLayout,state.devices,canvas.ownerDocument);
    }
    const authoredTerrain=new Set(stage.children);
    for(const part of authoredTerrain)if(part.userData.translatedActivity||part.userData.driftingCity||part.userData.bonusMotion)authoredTerrain.delete(part);
    badges.clear();
    peers.clear();
    roomMarkers.clear();
    mobileMeshes.clear();
    drawHousing=hub && !map.waitRoom ? createHousingScene(T,stage,perMap,fields.trackObject,fields.untrackObject) : null;
    updateActivity=map.worldActivity ? buildWorldActivity(T,stage,perMap,box,map,canvas.ownerDocument) : null;
    if (!hub || stageId!==map.id) scopeBody=null;
    cinema.mount(map,cameraStations(state));
    shot=null;
    const beforeTerrain=stage.children.length,floorWindows=[];
    if (map.room) {
      const {floor,width,depth,landmarks,barriers}=map.room;
      if (!addHollowSoulFloor(T,stage,perMap,map.room,material)) {
        block(stage,width/2,-floor-6,depth/2,width,12,depth,courseColors.roomFloor,null,'platform').userData.staticGround=true;
      }
      for (const mark of landmarks) {
        block(stage,mark.x,-floor+12,mark.z,6,24,6,courseColors.roomMark,null);
        if (mark.label) sign(stage,mark.label,mark.x,-floor+34,mark.z,112,19);
      }
      for (const {from,to} of barriers) {
        const x=to.x-from.x, z=to.z-from.z;
        if (x || z) block(stage,from.x+x/2,-floor+18,from.z+z/2,Math.hypot(x,z),6,6,courseColors.barrier,null)
          .rotation.y=Math.atan2(-z,x);
      }
    } else if (!map.space) for(const [x,y,width] of map.platforms) addFloor(x,y,width,12,48,0,floorWindows);
    // The registered World uses the surveyed vertex colors in both displays.
    if((jungle && !map.waitRoom) || course.surveyRevision)mountRegisteredSurvey(T,stage,perMap,course,!builtFoundation,!!builtFoundation);
    if(map.ratWorld)mountRatTerrain(T,stage,perMap,map.ratWorld);
    for(const slope of course.slopes??[])addCourseSlope(T,stage,perMap,slope,material(stagePaint.slope,'platform'));
    addDepthCourse(T,stage,perMap,course.depthCourse);
    addJungleTree(T,stage,perMap,course);
    for(const object of stage.children.slice(beforeTerrain)){
      outline.startingMarks(object,course.lineup?.seats);
      authoredTerrain.add(object);
      jungle?.inside.add(object);
    }
    screens=[]; gateObjects=[]; coinObjects=[];
    globObjects.clear();lastGlobs=null;
    if(hub || exhibit) for(const device of exhibit?.devices ?? state.devices) cabinet(device,!exhibit);
    if(exhibit){
      for(const monitor of screens){
        monitor.selected=monitor.id===exhibit.selected;monitor.focus.visible=monitor.selected;updateScreen(monitor);
        for(const part of monitor.shell)finishCabinetGlass(part,monitor.selected);
        const image=stills?.get(monitor.id);
        if(image){
          const aspect=image.width/image.height;
          monitor.screen.material=exhibitScreenMaterial(T,perMap,image);
          monitor.screen.scale.x=Math.min(monitor.width,monitor.width/logoAspect*aspect);
          monitor.screen.scale.y=monitor.screen.scale.x/aspect;
        }
      }
      mountCabinetExhibit(T,stage,perMap,box,map);
      screens=[];signage.clear();authoredTerrain.clear();
      for(const object of stage.children)authoredTerrain.add(object);
    }
    const gateStart=stage.children.length;
    for(const checkpoint of course.checkpoints||[])gateObjects.push(gate(checkpoint.x,checkpoint.y,checkpoint.label,true,
      checkpoint.z,course.id==='rat-001' && !!course.surveyRevision));
    if(course.exit)gate(course.exit[0],course.exit[1],'Finish',false,course.exit[2],!!course.surveyRevision).material=material(activeColor);
    if(jungle){
      jungle.gates=stage.children.slice(gateStart);
      for(const group of jungle.gates)jungle.inside.add(group);
    }
    buildTeleportPads(T,stage,perMap,map,{batchPips:true});
    tag=map.tagPad?block(stage,0,0,0,30,3,19,actorInks.tag,tesseractLook?arcadeColors.wire:0xffefe3):null;
    recruitTag=map.recruit?block(stage,0,0,0,30,3,19,actorInks.tag,tesseractLook?arcadeColors.wire:0xffefe3):null;
    recruit=null;
    if(map.recruit){
      recruit=createGravyAvatar(T,own,ZERO_CAST[map.recruit.id].color);
      recruit.position.set(map.recruit.position[0],-map.recruit.position[1],0);
      stage.add(recruit);
      sign(recruit,ZERO_CAST[map.recruit.id].name,0,39,0,68,12);
    }
    for(const p of map.passages || []) gate(p.x,p.y,p.label);
    for(const coin of course.coins||[]){
      const member=ZERO_CAST[coin.component];
      const object=marker(coinShape,member?.color??activeColor,coin.x,coin.y,member?9:6);
      if(member)sign(object,member.name,0,2.1,0,6,1.2);
      object.position.z=coin.z??0;
      jungle?.inside.add(object);
      coinObjects.push({x:coin.x,y:coin.y,z:coin.z??0,object});
    }
    for(const glob of gravyGlobs(map)) {
      globObjects.set(glob.id,stagePickup('glob',glob.x,glob.y,4));
    }
    secret=map.secret?marker(pickupShape,secretColor,...map.secret,7):null;
    dash=map.pickup?stagePickup('move',...map.pickup.position,14):null;
    const equipment=equipmentSite(map);
    gearMarker=equipment?stagePickup(equipment.kind,equipment.x,equipment.y,14):null;
    sweeper=map.sweeper?block(stage,0,0,0,32,14,22,tesseractLook?actorInks.sweeper:0xb56049,tesseractLook?arcadeFinish(arcadeColors.red).shine:0xf4ad7e):null;
    // Keep the established root order used by saved scenery LOD selections.
    for(const pane of floorWindows){stage.add(pane);authoredTerrain.add(pane);}
    const layoutKey=JSON.stringify([map.id,map.room?.signature,map.worldLayout?.signature,builtEdition,
      skyLight.color.getHex(),sun.color.getHex(),...(builtFoundation?['foundation',builtFoundation.slots,course.surveyRevision]:[]),
      ...(map.cabinetExhibit?[map.cabinetExhibit.signature]:[])]);
    fields.indexStage(layoutKey,authoredTerrain,map.id);
    batches?.clear();
    submitBase=batchMarks(perMap,priorResidency && batches?submitCourt:submissions.world);submitWorld=submitBase;
    if(priorResidency)batches?.build();
    courtyardStage?.sync(paving,exterior);
    stage.add(occupants.dots);
    stageId=map.id;
    roomLayout=map.room?.signature ?? map.worldLayout?.signature;
    plateLayout=exterior?.plates;
  }
  function feedMaterial({image,frame}) {
    let entry=screenMaterials.get(image);
    if(!entry) {
      const texture=image.tagName==='VIDEO' ? new T.VideoTexture(image) : new T.CanvasTexture(image);
      const screenMaterial=new T.MeshBasicMaterial({map:texture,polygonOffset:true,
        polygonOffsetFactor:-1,polygonOffsetUnits:-1});
      entry={texture,material:screenMaterial,frame};
      screenMaterials.set(image,entry);
    } else if(entry.frame!==frame) {
      entry.texture.needsUpdate=true;
      entry.frame=frame;
    }
    return entry.material;
  }
  function releaseScreenMaterials(active) {
    for(const [image,entry] of screenMaterials) if(!active.has(image)) {
      entry.material.dispose();
      entry.texture.dispose();
      screenMaterials.delete(image);
    }
  }
  function updateScreen(monitor) {
    const source=monitor.feed?.(monitor.id);
    monitor.image=source?.image;
    const aspect=source ? (source.image.videoWidth || source.image.width)/(source.image.videoHeight || source.image.height) : logoAspect;
    const content=(source && feedMaterial(source)) || (monitor.selected && monitor.slot===0 && logoMaterial) || monitor.idle;
    monitor.screen.visible=Boolean(content);
    monitor.screen.userData.liveScreen=Boolean(source && !source.destination);
    if(content)monitor.screen.material=content;
    monitor.screen.scale.x=Math.min(monitor.width,monitor.width/logoAspect*aspect);
    monitor.screen.scale.y=monitor.screen.scale.x/aspect;
  }
  let yaw=.32,pitch=.20,arrival=null;
  const right={rightX:BASIS_SCALE,rightZ:0};
  let basisYaw;
  function movementBasis(mapId,gameArrival) {
    if(eyeBasis)return eyeBasis(mapId,gameArrival);
    // A cabinet arrival can precede its first display frame. Keep the new
    // cabinet-facing body heading until the camera has caught up with it.
    if (mapId!==stageId || gameArrival!==arrival || !avatarCameraModes.has(lensState.view)) return null;
    if (basisYaw!==yaw) {
      right.rightX=Math.round(Math.cos(yaw)*BASIS_SCALE);
      right.rightZ=Math.round(-Math.sin(yaw)*BASIS_SCALE);
      basisYaw=yaw;
    }
    return right;
  }
  const center=new T.Vector3();
  let previousWidth=0,previousHeight=0,previousScale=0,framed=false;
  function orbit(dx,dy,body=false,bank=0) {
    if(!dx && !dy && !bank)return;
    if(inspectHologram?.(dx,dy))return;
    cameraInputRevision++;
    // The cabinet borrows the racer's view without changing the saved exterior camera.
    if(controlsRacer?.())body=true;
    if(!body && orbitCar?.(dx,dy))return;
    if((body || avatarCameraModes.has(lensState.view)) && turnAvatar?.(dx,dy,bank))return;
    if(lensState.view==='director'){cinema.orbit(dx,dy);return;}
    if(lensState.view==='free'){observer.orbit(dx,dy);return;}
    if (Number.isFinite(dx)) yaw=(yaw-dx*.008)%(Math.PI*2);
    if (Number.isFinite(dy)) pitch=(pitch+dy*.006)%(Math.PI*2);
  }
  const ratProjector=projector(T,scene);
  const raycaster=new T.Raycaster();
  raycaster.layers.enable(NEAR_FIELD_LAYER);
  const ndc=new T.Vector2();
  function pickCabinet(x,y,chartOnly=false,screenOnly=false) {
    if ((!chartOnly && !(onCabinet || onLandmark)) || (stageId!=='backup-strats' && stageId!=='engine-tutorial' && stageId!=='la-cabinet')) return;
    const bounds=canvas.getBoundingClientRect();
    if (x<bounds.left || x>=bounds.right || y<bounds.top || y>=bounds.bottom) return;
    if(canvas.style.opacity==='0')return;
    if(!chartOnly&&ratProjector.device){
      const p=ratProjector.hit((x-bounds.left)/bounds.width,(y-bounds.top)/bounds.height);
      if(p)return onCabinet?.(ratProjector.device,p);
    }
    const labelId=signage.pick(x,y);
    if (labelId) {if(!chartOnly && !screenOnly)onCabinet?.(labelId); return;}
    ndc.set((x-bounds.left)*2/bounds.width-1,1-(y-bounds.top)*2/bounds.height);
    raycaster.setFromCamera(ndc,camera);
    const roots=fields.pickRoots(raycaster.ray);
    if (scopeAvatar) roots.push(scopeAvatar);
    for (const {object,uv,point} of raycaster.intersectObjects(roots,true)) {
      // Respect live observation layers and the frontmost visible surface.
      // A panorama capture is an image and cannot reveal a live station.
      if (!object.material?.visible || !visiblePoint(point) || avatarPoint.copy(point).applyMatrix4(camera.matrixWorldInverse).z > -camera.near) continue;
      if (object.isSprite) {
        const ink=object.userData.hitUv;
        if (!ink || !uv || uv.x<ink[0] || uv.x>ink[1] || uv.y<ink[2] || uv.y>ink[3]) continue;
      } else if (!object.isMesh) continue;
      let id=null, landmark=null, visible=true;
      for (let node=object;node;node=node.parent) {
        if (!node.visible) {visible=false; break;}
        if (node.userData.cabinetId) id=node.userData.cabinetId;
        if (node.userData.landmarkId) landmark=node.userData.landmarkId;
      }
      if (!visible) continue;
      if(chartOnly){
        if(object.userData.newsroomChartBase && uv)return {u:uv.x,v:1-uv.y};
        // Raised transparent relief belongs to the map. Continue to the
        // ink-bearing base beneath it, stopping at any other visible face.
        if(object.userData.newsroomChart || object.userData.newsroomRelief)continue;
        return;
      }
      if(screenOnly && (id!=='la-cabinet' || !object.userData.cabinetPane || !uv))return;
      if (id) {
        if(id==='la-cabinet' && object.userData.cabinetPane && uv)onCabinet?.(id,{u:uv.x,v:1-uv.y});
        else if (object.userData.liveScreen && onScreen) onScreen(id);
        else onCabinet?.(id);
      } else if (landmark) onLandmark?.(landmark);
      return;
    }
  }
  const contacts=new Map();
  let pinch=null;
  const span=() => {
    const [a,b]=contacts.values();
    return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
  };
  function down(event,pick) {
    if (![0,2].includes(event.button) || contacts.has(event.pointerId) || !canControl()) return;
    contacts.set(event.pointerId,{startX:event.clientX,startY:event.clientY,x:event.clientX,y:event.clientY,dragged:false,body:event.button===2,
      pick});
    if (contacts.size>=2) {
      for (const contact of contacts.values()) contact.dragged=true;
      pinch={span:span(),zoom:inputZoom.read()};
    }
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Bumper-relayed pointer. */ }
  }
  function move(event) {
    const contact=contacts.get(event.pointerId);
    if (!contact) return;
    let dx=event.clientX-contact.x,dy=event.clientY-contact.y;
    contact.x=event.clientX; contact.y=event.clientY;
    if (!canControl()) {contact.dragged=true; return;}
    if (pinch) {inputZoom.set(pinch.zoom*span()/pinch.span);return;}
    if (!contact.dragged) {
      dx=contact.x-contact.startX;dy=contact.y-contact.startY;
      if (Math.hypot(dx,dy)<6) return;
      contact.dragged=true;
    }
    if(event.shiftKey && (contact.body || controlsRacer?.() || avatarCameraModes.has(lensState.view))){
      orbit(0,0,true,bankFromDrag(canvas,insetAnchor,event.clientX,event.clientY,dx,dy));
    } else if(event.shiftKey && lensState.view==='free'){
      if(dx || dy){observer.pan(dx,dy);cameraInputRevision++;}
    } else orbit(event.pointerType==='mouse'?dx*mouseTurn():dx,dy,contact.body);
  }
  function release(event) {
    const contact=contacts.get(event.pointerId);
    if (!contact) return;
    contacts.delete(event.pointerId);
    pinch=contacts.size>=2?{span:span(),zoom:inputZoom.read()}:null;
    if (event.type==='pointerup' && contact.pick && !contact.body && !contact.dragged && canControl() &&
      Math.hypot(event.clientX-contact.startX,event.clientY-contact.startY)<6) pickCabinet(event.clientX,event.clientY,false,contact.pick==='la-cabinet');
  }
  function wheel(event) {
    if (!canControl()) return;
    event.preventDefault();
    const unit=event.deltaMode===1?16:event.deltaMode===2?canvas.clientHeight:1;
    inputZoom.set(inputZoom.read()*Math.exp(clamp(-event.deltaY*unit*.0018,-2,2)));
  }
  function clearContacts() {contacts.clear();pinch=null;}
  function contextMenu(event){if(canControl())event.preventDefault();}
  // Sample the already assembled scene once per dock refresh. A scissored
  // pass before the main clear avoids a second world, context or CPU readback.
  let dockLens,dockBitmap;
  function drawDockEye(slot,actor,map,support,mainEye,worldNear){
    const {width,height}=slot;
    if(!width || !height)return;
    const scale=Math.min(1,320/Math.max(width,height),canvas.width/width,canvas.height/height);
    const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
    const lens=dockLens??=new T.PerspectiveCamera();
    const image=dockBitmap??=canvas.ownerDocument.createElement('canvas');
    if(image.width!==w)image.width=w;
    if(image.height!==h)image.height=h;
    const eye=dockEye(actor,w/h<.85?58:46);
    lens.position.set(eye.x,16-eye.y,eye.z);
    lens.up.copy(eye.up);
    lens.lookAt(eye.x+eye.lookX,16-eye.y+eye.lookY,eye.z+eye.lookZ);
    lens.aspect=w/h;lens.fov=eye.fov;lens.updateProjectionMatrix();
    lens.layers.enable(NEAR_FIELD_LAYER);
    const rect=renderer.getViewport(new T.Vector4()),clip=renderer.getScissor(new T.Vector4());
    const scissor=renderer.getScissorTest(),ratio=renderer.getPixelRatio();
    function place(origin,near){
      volume.update(actor,map,support,actor.lookPitch??0,actor.lookRoll??0,undefined,16,origin);
      volume.setWorldNear(-actor.y,near);
      sky.matrix.copy(volume.transform);sky.matrixWorldNeedsUpdate=true;
    }
    try{
      place(lens.position,true);
      setAvatarClip(lens,eye.x,16-eye.y,eye.z,visionWallRadius(map),volume.rearDeck);
      renderer.setViewport(0,0,w/ratio,h/ratio);
      renderer.setScissor(0,0,w/ratio,h/ratio);renderer.setScissorTest(true);
      drawEyeSurfaces(false,()=>drawAvatarField(lens,()=>submitWorld(scene,lens)),lens);
      const ctx=image.getContext('2d');
      ctx.drawImage(canvas,0,canvas.height-h,w,h,0,0,w,h);
      slot.frame=image;
    }finally{
      renderer.setViewport(rect);renderer.setScissor(clip);renderer.setScissorTest(scissor);
      place(mainEye,worldNear);
    }
  }
  window.addEventListener('blur',clearContacts);
  canvas.addEventListener('contextmenu',contextMenu);
  const unbindLook=bindLookPointers(canvas,lookStrip,down,move,release,wheel);
  function draw(state,options={}) {
    if(disposed || !state?.map || !state.actor) return;
    const {map,actor:source}=state;
    const actor=fields.outerComparison() || options.newsroomExpanded ? source : pixelPose(source);
    const smooth=cameraSmoothing();
    if(actor!==source)state={...state,actor};
    if(state.commaRoad && !commaRoad)commaRoad=createCommaRoadLines(T,scene);
    commaRoad?.update(state.commaRoad?.actor,state.commaRoad?.preview);
    courseCamera.selectMap(map);
    const inspecting=Boolean(options.newsroomExpanded);
    if(!inspecting)lensState.setCinematic(!options.scoped && (actor.eyeManeuver || options.openingCamera),options.openingCamera);
    const carLens=drivingLens(state,options);
    const {view,zoom}=options.newsroomExpanded?{view:'first',zoom:1}:carLens??state.demoCamera??lensState;
    const sightline=state.demoCamera?.sightline??followHeight.sightline;
    webLine.visible=state.web?.mode==='swing' || state.web?.mode==='zip';
    if(webLine.visible){
      const anchor=state.web.anchor;
      webEndpoints.setXYZ(0,actor.x,16-actor.y,actor.z);
      webEndpoints.setXYZ(1,anchor.x,-anchor.y,anchor.z);
      webEndpoints.needsUpdate=true;
    }
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w || !h) return;
    programs.poll();
    submissions.begin();
    fields.beginFrame(undefined,options.displayGap);
    try{
    for(const root of hiddenExterior)root.visible=true;
    hiddenExterior.length=0;
    const sameJungle=jungle && jungle.course===map.sharedJungle;
    const reset=stageId!==map.id && !sameJungle;
    const exterior=map.jungleGround?.exterior??map.space;
    const residency=exterior?.courtyardResidency;
    const layout=map.room?.signature ?? map.worldLayout?.signature;
    const changedLayout=roomLayout!==layout || plateLayout!==exterior?.plates;
    if(reset || !!builtFoundation!==isWorldFoundation(map) || builtFoundation?.changed(state.devices) ||
       jungle?.course!==(map.sharedJungle??undefined) || builtEdition!==graphicsEdition())build(state,options.cabinetStills);
    else if(changedLayout){
      if(!map.waitRoom && courtyardStage?.refresh(priorResidency,map.worldLayout,exterior,updateCities)){
        priorResidency=residency;roomLayout=layout;plateLayout=exterior.plates;
      }else build(state,options.cabinetStills);
    }
    stageId=map.id;
    const hub=map.id==='backup-strats' || !!jungle, actorZ=actor.z??0;
    const raceActive=!jungle || (!map.waitRoom && !!state.ratRaceActive);
    const showExterior=!jungle || !raceActive || state.raceExteriorVisible!==false;
    exteriorPrograms.begin(!showExterior && tesseractLook && !!builtFoundation);
    if(map.ratWorld)stage.userData.ratFrame?.();
    const atJungle=!state.ratLens?.challenge||state.ratLens.level===1&&!state.ratLens.road;
    if(jungle)for(const group of jungle.gates)group.visible=raceActive&&atJungle;
    const support=map.space?.plates ? supportBelow(map,actor) : null;
    if (updateActivity) updateActivity(state.worldActivity?.completedGates??0,state.worldActivity,actor);
    updateArcade?.(state.arcadeRide);
    updateTutorial?.(state.tutorialFrame);
    updateAxiom?.();
    updateNewsroom?.(options);
    if(hub)updateCities?.();
    drawHousing?.(state.housing);
    const peerPoses=options.peers??state.peers;
    if (peerPoses?.length || peers.size || state.drivingBodies || measuredCar?.parent) {
      const first=atAvatarEye(view,zoom);
      const presented=distantActors.update(peerPoses??[],state.peerSpace??map.id,state.tick,actor,
        fields.farStartMetres()*PLATE_UNITS_PER_METRE,null,options.program?state.observationAvatar:scopeBody,state.peerExits,showExterior);
      placePeers(presented,state,first,carLens);
    }
    const shots=state.equipment?.shots;
    if(state.mobilePlates)mobileScene(state.mobilePlates);
    else for(const mesh of mobileMeshes.values())mesh.visible=false;
    if (shots?.length || state.markers?.length || roomMarkers.size)
      placeRoomMarkers(shots?.length?[...(state.markers??[]),...shots]:(state.markers??[]));
    const arrived=spatialStage && state.arrival!==arrival;
    const recenter=resetFraming;
    if (!inspecting && (reset || arrived || recenter)) {
      if(!courseCamera.takeReturnPose(map.id)){
        if(!map.cabinetExhibit || !framed || recenter)
          yaw=spatialStage ? Math.atan2(-actor.lookX,-actor.lookZ)+(state.arrival?0:.13) : .32;
        if (!framed || recenter) pitch=spatialStage ? .35 : .20;
      }
      arrival=state.arrival;
      resetFraming=false;
    }
    const bodyLook=spatialStage && state.mode==='play' && avatarCameraModes.has(view);
    if(bodyLook && !carLens && !inspecting){
      yaw=eyeHeading(actor)+Math.PI;
      pitch=-(actor.lookPitch??0);
    }
    if(state.demoCamera && view!=='director' && !inspecting){
      yaw=state.demoCamera.yaw;pitch=state.demoCamera.pitch;
    }
    const followHub=spatialStage && ['follow','close','wide'].includes(view);
    const portrait=w/h<.85;
    const advance=followHub?(portrait?84:64):0;
    // A tall viewport needs additional horizontal reach at the ordinary stop.
    const fov=view==='director'?cinematicFov(w/h):portrait && (followHub || (spatialStage && view==='first'))?58:46;
    const hubDistance=followHub ? Math.max(376,255/Math.max(.34,w/h)) : 292;
    const distance=(spatialStage ? hubDistance : (portrait?300:255))*(view==='close'?.72:view==='wide'?1.48:1);
    const followLift=defaultFollowLift(distance-advance,fov,zoom,followHub?44:spatialStage?12:16);
    const frameYaw=carLens?.yaw??yaw;
    const targetX=actor.x-Math.sin(frameYaw)*advance, targetZ=actorZ-Math.cos(frameYaw)*advance;
    const avatarCenter=-actor.y+16;
    const targetY=hasFollowHeight(view)?avatarCenter+followLift:-actor.y+(spatialStage?28:32);
    if(!inspecting){
      framed=true;
      if(view!=='director'){if(!carLens)cinema.observe(actor);shot=null;}
    }
    // Preserve a usable horizontal span on tall screens; a fixed vertical
    // field of view otherwise reduces the entire court to a single cabinet.
    camera.fov=fov;
    camera.setViewOffset(w,h,0,0,w,h);
    camera.userData.levelFollowDepth=distance-advance;
    const framePitch=inspecting?-(actor.lookPitch??0):carLens?.pitch??pitch;
    const levelFollow=hasFollowHeight(view) && sightline!=='elevated';
    const orbitPitch=levelFollow?framePitch:followHeight.orbitPitch(view,zoom,framePitch,distance,followLift);
    const cp=Math.cos(orbitPitch);
    center.set(targetX,targetY,targetZ);
    let viewYaw=frameYaw;
    if (view==='director') {
      shot=carLens ? carShot(carLens,camera,center,map,w/h)
        : cinema.frame(camera,center,state,pins[stageId],Boolean(options.openingCamera),w/h);
      viewYaw=Math.atan2(camera.position.x-center.x,camera.position.z-center.z);
    } else if (view==='first') {
      const look=inspecting?eyeHeading(actor):yaw+Math.PI;
      viewYaw=look+Math.PI;
      camera.position.set(actor.x,inspecting?avatarCenter:avatarCrownHeight-actor.y,actorZ);
      center.set(actor.x+Math.sin(look)*cp*60,camera.position.y-Math.sin(framePitch)*60,actorZ+Math.cos(look)*cp*60);
    } else if(view==='free') {
      viewYaw=observer.frame(camera,center,actor,w,h,zoom,visionWallRadius(map),options.overviewRatio,smooth);
    } else {
      if(levelFollow)center.set(actor.x,avatarCrownHeight-actor.y,actorZ);
      const arm=levelFollow?distance-advance:distance;
      camera.position.set(center.x+arm*Math.sin(frameYaw)*cp,center.y+arm*Math.sin(orbitPitch),center.z+arm*Math.cos(frameYaw)*cp);
    }
    if(inspecting)aimNewsroom(center,viewYaw);
    else aimCamera(center,viewYaw,shot?.id);
    if(bodyLook && !carLens && actor.lookRoll)camera.rotateZ(-actor.lookRoll);
    zoomAnchor.set(actor.x,avatarCenter,actorZ);
    overviewProgress=undefined;
    if(!hasFollowHeight(view) || inspecting || options.program)camera.userData.followShell=null;
    if(view==='director')zoomAbout(camera,center,carLens || shot.adjustable?zoom:1);
    else if(hasFollowHeight(view)){
      const frame=!inspecting && !options.program?{zoom,arm:levelFollow?distance-advance:distance,
        advance:levelFollow?0:advance,lift:center.y-avatarCenter,
        neutralPitch:levelFollow?0:followHeight.orbitPitch(view,zoom,0,distance,followLift),
        sightline}:null;
      if(frame && zoom<.25)stabilizeFollowFrame(camera,zoomAnchor,{...frame,zoom:1});
      if(frame?.sightline==='shoulder' && zoom<=1)shoulderZoomPivot(camera,zoomAnchor);
      else if(zoom>1 || levelFollow)zoomAnchor.y=avatarCrownHeight-actor.y;
      overviewProgress=pullBackToOverview(camera,zoomAnchor,zoom,w/h,visionWallRadius(map),actor,options.overviewRatio,distance);
      zoomAnchor.set(actor.x,avatarCenter,actorZ);
      if(frame)stabilizeFollowFrame(camera,zoomAnchor,frame);
    }
    if(!inspecting && !options.program && (view==='first' || hasFollowHeight(view)))
      applyNearEndpoint(camera,zoom,followHeight.nearEndpoint,state.equipment?.barrel);
    if(smooth && !carLens && !courseCamera.framing)applyCameraFraction(camera,source,actor,view,shot);
    followDrivingTarget(carLens,camera,center,actor);
    let closeRail=null;
    // Inside is first person even when the cabinet supplies zoom 1.
    if(options.drawMap && !inspecting && !options.program && (view==='first' || hasFollowHeight(view) && zoom>secondViewZoom)){
      const follow=spatialStage,arm=view==='first' && follow?Math.max(376,255/Math.max(.34,w/h)):distance;
      const ahead=follow?(portrait?84:64):0,level=sightline!=='elevated';
      closeRail={arm:level?arm-ahead:arm,advance:level?0:ahead,
        lift:level?16:follow?44:16,
        neutralPitch:level?0:followHeight.orbitPitch('follow',secondViewZoom,0,arm,follow?44:16),
        sightline};
    }
    setSecondViewEye(camera,zoomAnchor,closeRail,followHeight.nearEndpoint,state.equipment?.barrel);
    const opticalEye=!carLens && !inspecting && atAvatarEye(view,zoom)?camera.position:null;
    volume.update(actor,map,support,actor.lookPitch??0,actor.lookRoll??0,undefined,16,opticalEye);
    volume.setWorldNear(-actor.y,bodyLook && !inspecting && !options.program);
    if(starSky.points.visible)starSky.update(actor,options.reducedMotion?null:Date.now()/1000);
    sky.matrix.copy(volume.transform);sky.matrixWorldNeedsUpdate=true;
    setAvatarClip(camera,volume.origin.x,volume.origin.y,volume.origin.z,visionWallRadius(map),volume.rearDeck);
    const tick=options.reducedMotion?0:state.tick;
    const phase=Math.floor(tick/4);
    const time=phase/30;
    updateBonus?.(state,time);
    insetAnchor=avatarScreenAnchor(camera,zoomAnchor,w,h,view==='first');
    physicalFootprint=options.drawMap && hasFollowHeight(view) && zoom>1 && zoom<5
      ? avatarScreenFootprint(camera,zoomAnchor,w,h):null;
    const availableGlobs=state.globRun?.remaining;
    if(availableGlobs!==lastGlobs) {
      for(const mesh of globObjects.values())mesh.visible=false;
      for(const glob of availableGlobs??[]){
        const mesh=globObjects.get(glob.id);
        if(mesh){mesh.visible=true;mesh.position.set(glob.x,4-glob.y,glob.z??0);}
      }
      lastGlobs=availableGlobs;
    }
    if(recruit)recruit.visible=Boolean(state.recruit);
    for(const [mesh,p] of [[tag,state.tagPosition],[recruitTag,state.recruitTagPosition]]){
      if(mesh){mesh.visible=Boolean(p);if(p)mesh.position.set(p[0],1.5-p[1],p[2]??0);}
    }
    if(secret) secret.visible=!!state.secret;
    if(dash) dash.visible=!!state.pickup;
    if(gearMarker)gearMarker.visible=!!state.equipment?.item;
    if(sweeper&&state.sweeper) sweeper.position.set(state.sweeper.x,-state.sweeper.y+7,0);
    for(const coin of coinObjects) {
      coin.object.visible=raceActive && atJungle && !!state.race?.pickups.some(p=>p.x===coin.x&&p.y===coin.y&&(p.z??0)===coin.z);
      coin.object.rotation.y=time*1.6;
    }
    for(const [i,gate] of gateObjects.entries()) {
      gate.material=material(i===state.race?.gateIndex?activeColor:stagePaint.gate);
    }
    const activeScreens=new Set();
    for(const monitor of screens) {
      const selected=monitor.id===state.selectedDeviceId;
      if(monitor.selected!==selected) {
        for(const part of monitor.shell) {
          finishCabinetGlass(part,selected);
          part.children[0].material=material(outlineColor,'line',selected);
        }
        monitor.selected=selected;
      }
      monitor.focus.visible=selected;
      monitor.feed=options.screenFeed;
      const revision=options.screenFeedRevision?.(monitor.id);
      monitor.group.userData.screenRevision=revision ?? (monitor.feed ? state.tick : '');
      monitor.group.userData.liveFeed=Boolean(monitor.feed && revision!=='');
      if(revision==='')monitor.image=null;
    }
    ratProjector.refresh(camera,state.ratLens,state.ratLens?.pane?options.screenFeed?.(state.ratLens.device):null);
    if(!showExterior)maskExterior();
    androidView?.frame(camera,volume.origin,canvas,state.mapId,(ray,object,hit)=>{
      if(!visiblePoint(hit.point))return false;
      for(const block of ray.intersectObjects(fields.pickRoots(ray.ray),true)){
        if(block.distance>=hit.distance)break;
        if(!block.object.material?.visible || !visiblePoint(block.point))continue;
        let node=block.object;
        while(node?.visible)node=node.parent;
        if(!node && block.object.isMesh)return false;
      }
      return true;
    });
    options.observeCabinet?.(state,camera,h);
    const requestedScope = options.program ? state.observationAvatar : scopeBody;
    const scope = requestedScope && requestedScope.mapId===stageId && Number.isFinite(requestedScope.x) &&
      Number.isFinite(requestedScope.y) && [-1,1].includes(requestedScope.facing) ? (fields.outerComparison()?requestedScope:pixelPose(requestedScope)) : null;
    if (scope) {
      if (!scopeAvatar) {
        scopeAvatar=createGravyAvatar(T,own);
        scene.add(scopeAvatar);
      }
      scopeAvatar.position.set(scope.x,-scope.y,scope.z??0);
    }
    if (scopeAvatar) scopeAvatar.visible=Boolean(scope);
    const campaignSubject=traveler.update(actor,view,zoom);
    const bonusSubject=bonusTraveler.update(state,view,zoom);
    const travelerVisible=Boolean(campaignSubject || bonusSubject);
    const eyeOpacity=avatarEyeOpacity(state,view,camera,zoomAnchor,zoom);
    eyeBody.mesh.visible=eyeOpacity>0;
    const ratio=worldPixelRatio(w,h,globalThis.devicePixelRatio,maxDisplaySide);
    // Use the display projection once. Panorama sources do not own the
    // shell, and diagnostic cube faces share the same physical transform.
    // Follow the last travel axis even while first person hides the shell.
    const shell=hasMarbleShell(map) && !fields.outerComparison() && !inspecting?marbleMotion(source,actor,state.arrival):actor;
    if(eyeBody.mesh.visible){
      eyeBody.update(shell,zoomAnchor,eyeOpacity,avatarDisplayScale(insetAnchor,ratio),camera);
      if(state.drivingBodies?.mounted && measuredCar?.parent===cutScene){
        eyeBody.mesh.position.y-=seatedShell.lower;
        eyeBody.mesh.scale.multiplyScalar(seatedShell.scale);
      }
    }
    if(w!==previousWidth||h!==previousHeight||ratio!==previousScale) {
      renderer.setDrawingBufferSize(w,h,ratio);
      previousWidth=w; previousHeight=h; previousScale=ratio;
    }
    if(state.mode==='demo' && options.surveyLighting)return options.surveyLighting(T,renderer,map,stage);
    if(!options.compareFrame){
      const now=performance.now();
      bounceLighting.frame(state.map,stage,camera,now,options.displayGap,state.mode==='demo');
      const light=characterLighting && (eyeBody.mesh.visible || travelerVisible) &&
        bounceLighting.actorLight(zoomAnchor,now,!(options.displayGap>65));
      if(light && eyeBody.mesh.visible)eyeBody.mesh.material.color.multiply(light);
      for(const subject of [campaignSubject,bonusSubject]){
        if(subject)for(const [material,base] of characterMaterials.get(subject)??[]){
          material.color.copy(base);
          if(light)material.color.multiply(light);
        }
      }
    }
    fields.update(actor,state.tick/PLATE_HZ,camera,scope,volume.radiusMetres());
    occupants.update(peers,fields.activePlateSnapshots(),camera,canvas.height*.5*Math.abs(camera.projectionMatrix.elements[5]),fields.outerComparison());
    function anglePortraits(all){
      if(!hub || fields.outerComparison() || !peers.size)return;
      if(!all)portraitView.setFromProjectionMatrix(portraitMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      for(const body of peers.values()){
        const {finish,tint,ghost}=body.userData.plateOccupant;
        const sprite=body.children[0];
        // Rotating the camera repaints every requested finish and tint.
        // Use the same enclosing sphere as Three's sprite draw. A second
        // lens can still request all portraits, including offscreen ones.
        if(sprite.visible && !ghost && (sprite.layers.mask & (1 | (1<<NEAR_FIELD_LAYER))) &&
            (all || portraitView.intersectsSprite(sprite)))
          sprite.material=avatarMaterial(T,own,tint,ghost,finish,camera.matrixWorld.elements);
      }
    }
    anglePortraits(Boolean(options.compareFrame || scope || options.program));
    // #280 used world meshes for the main third-person Donut. Do not
    // substitute the eye-captured sky tiles added in #290 on that path.
    const benchmarkDonut=view==='follow' && !scope && !options.scoped && !options.program &&
      !options.projection && !options.compareFrame && !inspecting && !carLens && !fields.outerComparison();
    screenView.update(camera);
    for(const monitor of screens){
      if(showExterior && (benchmarkDonut || !fields.onSky(monitor.group)) && (monitor.group.layers.mask & (1 | (1<<NEAR_FIELD_LAYER))) && screenView.intersects(monitor.pane))updateScreen(monitor);
      if(monitor.image)activeScreens.add(monitor.image);
    }
    releaseScreenMaterials(activeScreens);
    badges.frame(camera);
    // The running avatar now uses ordinary follow zoom, outside the cabinet pane.
    const ratFollow=state.ratRaceActive && state.ratLens?.layer==='avatar' &&
      !state.ratLens.pane && state.demoCamera?.view==='follow';
    const inWorld=Boolean(localMap && (options.projection || ratFollow) && options.blindOpacity>0 &&
      !options.compareFrame && !fields.outerComparison());
    const mapPlacement=options.drawMap?.(inWorld);
    if(mapPlacement?.firstFeed){
      anglePortraits(true);
      drawDockEye(mapPlacement.firstFeed,actor,map,support,opticalEye,bodyLook && !inspecting && !options.program);
    }
    const visionOpacity=mapPlacement?.visionOpacity??1;
    avatarHud?.update(state,camera,zoomAnchor,insetAnchor,view,zoom,w,h,options.avatarHud && visionOpacity>0);
    const cssOpacity=visionOpacity===1?'':String(visionOpacity);
    if(canvas.style.opacity!==cssOpacity)canvas.style.opacity=cssOpacity;
    if(visionOpacity===0 && !mapPlacement?.regularFeed){
      signage.draw(camera,state,screens,w,h,false,visiblePoint);return;
    }
    const lens=drawingCamera(camera,zoomAnchor);
    const detached=camera.position.distanceToSquared(volume.origin)>.01;
    // The ordinary detached draw changes only materials, layers and visibility
    // after depth capture. Keep the shared pose local to the synchronous draw.
    const roots=stage.children;
    const liveRoots=!options.compareFrame && occupants.drawRoots(stage);
    stage.children=benchmarkDonut?(liveRoots||roots):fields.drawRoots(liveRoots||roots);
    try{
    const prepared=detached && eyeDepth.capture(volume.origin,visionWallRadius(map),volume.planes[0].normal,lens,
      volume.environment.near,options.compareFrame || fields.outerComparison()?undefined:scene);
    cut.visible=Boolean(volume.cutPolygons.length) && volume.planes[0].distanceToPoint(camera.position)<0;
    deck.visible=volume.aboveDeck(camera.position) && volume.planes[0].distanceToPoint(camera.position)<0;
    function drawRear(viewLens,ink){
      const subject=measuredCar?.parent===cutScene;
      const focused=subject || eyeBody.mesh.visible || avatarHud?.vehicle.visible;
      if(!focused && !deck.visible && !cut.visible)return ink?.();
      if(deck.visible){
        for(const [i,p] of volume.rearDeck.entries())deckPosition.setXYZ(i,p.x,p.y,p.z);
        deckPosition.needsUpdate=true;
      }
      const clear=renderer.autoClear,mask=viewLens.layers.mask;
      renderer.autoClear=false;
      if(subject)viewLens.layers.enable(NEAR_FIELD_LAYER);
      try{
        const submit=()=>submissions.world(cutScene,viewLens);
        if(ink)drawMappedRear(cutScene,cut,deck,focused,ink,submit);
        else submit();
      }
      finally{viewLens.layers.mask=mask;renderer.autoClear=clear;}
    }
    function paintInward(faceLens){
      const mask=faceLens.layers.mask;
      faceLens.layers.set(0);faceLens.layers.enable(NEAR_FIELD_LAYER);
      try{
        drawEyeSurfaces(detached,()=>fields.drawVisible(()=>drawAvatarField(faceLens,
          ()=>sphereComparison.paintSprites(scene,faceLens,()=>submissions.world(scene,faceLens)),
          faceLens.userData.opticalClipPlanes)),faceLens);
        drawRear(faceLens);
      }finally{faceLens.layers.mask=mask;}
    }
    function drawOuterSphere(retain=true){
      sphereComparison??=createSphereComparison(T,renderer,submissions.world);
      let revision;
      if(retain){
        sourceRevision??=createSphereSourceRevision(T);
        const shellInk=eyeBody.mesh.visible?eyeBody.mesh.material.color.getHex():-1;
        revision=sourceRevision(scene,state.tick,volume)+'/'+shellInk;
        // An incoming heading may change between physics ticks. The close
        // car lives beside the resident, outside the World revision scan.
        if(measuredCar?.parent===cutScene){
          carSourceRevision??=createSphereSourceRevision(T);
          revision+='/car/'+carSourceRevision(measuredCar,state.tick,volume);
        }else carSourceRevision=null;
        // Widget faces draw in cutScene, outside the world scan. Their layout
        // and pressed material can change while the camera and tick are held.
        if(avatarHud?.vehicle.visible){
          hudSourceRevision??=createSphereSourceRevision(T);
          revision+='/'+hudSourceRevision(avatarHud.vehicle,state.tick,volume);
        }else hudSourceRevision=null;
      }else{
        // A single comparison always draws fresh and releases the targets.
        scene.updateMatrixWorld();
      }
      return sphereComparison.draw(lens,camera,canvas.width,canvas.height,paintInward,revision);
    }
    // A Demo stand can face the rear of the avatar's sight field. The
    // depthless sky shell must not cover the registered projection there.
    // Keep the stars, solid sight, occlusion and eye depth on the same lens.
    const background=scene.background,alpha=renderer.getClearAlpha(),skyVisible=sky.visible;
    const projection=Boolean(options.projection && !inWorld && !options.compareFrame);
    if(projection){
      if(detached && state.demoCamera?.shot?.stand && map.sharedJungle)sky.visible=false;
      scene.background=null;renderer.setClearAlpha(0);
      for(const m of [cut.material,deck.material]){
        m.transparent=true;m.blending=T.NoBlending;m.opacity=0;m.color.setHex(0);
      }
      cut.renderOrder=deck.renderOrder=-1;
    }
    try{
    if(fields.outerComparison()){
      if(!drawOuterSphere())paintInward(lens);
    }else{
      const centerProjection=fields.centerProjection(benchmarkDonut);
      if(!scope && !options.scoped && !options.compareFrame && !options.program && !inspecting && !carLens &&
         (!state.ratLens || ratFollow) && hasMarbleShell(map)){
        if(!travelerVisible && shellWorld(state,options))showShells(state,shell,eyeOpacity,centerProjection.radius);
      }
      const paintWorld=()=>drawEyeSurfaces(detached,()=>fields.drawVisible(()=>drawAvatarField(lens,()=>nearPass.draw(scene,lens,fields.hasVisibleNear(benchmarkDonut) || Boolean(scope) || travelerVisible,selectWorldPlanes,centerProjection,camera,projection,prepared))),lens,options.compareFrame || inWorld?0:centerProjection.radius,projection);
      programs.poll();
      if(options.compareFrame)paintWorld();
      else outline.draw(camera,centerProjection,paintWorld);
      const registered=tesseractLook && builtFoundation && map.sharedJungle;
      programs.afterPaint(lens,registered && (options.openingCamera || options.demoMenu),state.peaksReservation,registered);
      if(!programsPrepared && hub && priorResidency)
        programsPrepared=preloadCourtyardPrograms(T,renderer,scene,stage,lens,volume,eyeDepth,nearPass.bindRimMaterial,own);
      drawRear(lens,inWorld && detached?
        ()=>localMap.draw(lens,fields.farStartMetres()*PLATE_UNITS_PER_METRE,options.blindOpacity,camera.position):null);
      hideShells(); // The detached prelink and later surveys use the original materials.
      // Link the next view on the parallel compiler. Keep the references
      // until a detached paint has acquired its own material handles.
      programs.prepareDetached(lens,inWorld && !detached?add=>{
        add(eyeDepth.plainWriter(T.DoubleSide));add(eyeDepth.plainWriter());
        add(eyeBody.sampleMaterial(shell));add(deck.material.clone());
        add(localMap.sampleMaterial());
      }:null);
      programs.finishDisplay();
      if(options.compareFrame){
        // Read both images before returning to the game loop. The frozen eye,
        // projection, feeds, star positions, actor poses and tick stay identical.
        options.compareFrame('fields',canvas);
        stage.children=roots;
        try{
          fields.update(actor,state.tick/PLATE_HZ,camera,scope,volume.radiusMetres(),volume,true,true);
        occupants.update(peers,fields.activePlateSnapshots(),camera,h*ratio*.5*Math.abs(camera.projectionMatrix.elements[5]),true);
          if(detached)eyeDepth.capture(volume.origin,visionWallRadius(map),volume.planes[0].normal,lens,volume.environment.near);
          options.compareFrame('sphere',drawOuterSphere(false)?canvas:null);
        }finally{
          releaseComparison();
          fields.update(actor,state.tick/PLATE_HZ,camera,scope,volume.radiusMetres(),volume,false,true);
          occupants.update(peers,fields.activePlateSnapshots(),camera,h*ratio*.5*Math.abs(camera.projectionMatrix.elements[5]));
        }
      }
    }
    }finally{
      if(projection){
        sky.visible=skyVisible;
        scene.background=background;renderer.setClearAlpha(alpha);
        for(const m of [cut.material,deck.material]){
          m.transparent=false;m.blending=T.NormalBlending;m.opacity=1;m.color.copy(background);
        }
        cut.renderOrder=deck.renderOrder=0;
      }
    }
    }finally{stage.children=roots;hideShells();}
    signage.draw(camera,state,screens,w,h,hub && showExterior && !options.program && !options.mapPrimary,visiblePoint,
      androidView?.opaqueBounds(w,h));
    }finally{
      while(retired.length){
        const material=retired.pop();
        if(!transient.has(material))material.dispose();
      }
      exteriorPrograms.finish();
      fields.endFrame();
      submissions.finish();
    }
  }
  let commaRoad;
  const trailPass=createDrivingTrailPass(T,canvas,{renderer,maxDisplaySide,resizeGpu(w,h,ratio){
    if(w!==previousWidth || h!==previousHeight || ratio!==previousScale){
      renderer.setDrawingBufferSize(w,h,ratio);
      previousWidth=w;previousHeight=h;previousScale=ratio;
    }
  }});
  const {drawDrivingTrail}=trailPass;
  const stopTracking=renderingResources.register(visit=>{
    visit.image('surfaces',canvas);
    fields.allocations(visit);nearPass.allocations(visit);outline.allocations(visit);eyeDepth.allocations(visit);
    sphereComparison?.allocations(visit);badges.allocations(visit);
    visit.tree(scene);visit.owned(fixed);visit.owned(transient);
  });
  function destroy() {
    if(disposed) return;
    stopTracking();
    exteriorPrograms.dispose();
    programs.dispose();
    bounceLighting.clear();
    disposed=true;
    window.removeEventListener('blur',clearContacts);
    canvas.removeEventListener('contextmenu',contextMenu);
    unbindLook();
    releaseScreenMaterials(new Set());
    badges.clear();
    traveler.dispose();
    androidView?.close();
    bonusTraveler.dispose();
    occupants.dispose();
    signage.destroy();
    commaRoad?.dispose();
    ratProjector.drop();
    trailPass.dispose();
    nearPass.dispose();outline.dispose();if(localMap)localMap.dispose();
    canvas.removeEventListener('webglcontextrestored',releaseComparison);
    releaseComparison();
    avatarHud?.destroy();
    eyeDepth.dispose();courtyardStage?.clear();batches?.clear();fields.dispose();
    for(const resource of transient) resource.dispose();
    for(const resource of fixed) resource.dispose();
    renderer.dispose();
  }
  return {prelinkOpening,prelinkDemo,clearAvatarHud:avatarHud?.clear,draw,drawDrivingTrail,orbit,fly:(...motion)=>observer.fly(...motion),selectCameraMap:courseCamera.selectMap,destroy,viewState,overviewProgress:()=>overviewProgress,viewAngles:()=>[lensState.view,lensState.view==='director'?cinema.yaw:yaw,lensState.view==='director'?cinema.pitch:pitch,lensState.zoom,pins[stageId],observer.revision,scopeBody,resetFraming,followHeight.at(lensState.zoom),followHeight.sightline,followHeight.nearEndpoint,cameraSmoothing()],frameSource:()=>canvas,setView,setZoom,setCameraHeight,setLevelFollow:followHeight.setLevel,setSightline:followHeight.setSightline,setNearEndpoint:followHeight.setNearEndpoint,resetView,fields,toggleObserver,movementBasis,
    actorLighting:bounceLighting.inspect,
    get bookmarkMapId(){return resetFraming?null:stageId;},
    usesBodyLook:map=>Boolean(map.space || map.room),
    cameraHeightAt:followHeight.at,observerPose:()=>observer.pose(),
    restoreObserverPose(value){
      if(lensState.view!=='free' || !observer.restorePose(value))return false;
      cameraInputRevision++;
      return true;
    },
    hasCameraStation:cinema.has,
    restoreOrbitAngles(a,b){
      if(!Number.isFinite(a) || !Number.isFinite(b))return;
      if(lensState.view==='director')cinema.restore(a,b);
      else{yaw=a;pitch=b;}
      cameraInputRevision++;
    },
    get framingSelection(){return courseCamera.framing;},
    frameSelection(bounds){courseCamera.frameSelection(bounds);cameraInputRevision++;},
    restoreSelectionView(){
      if(!courseCamera.restoreSelectionView())throw Error('No workshop view to restore.');
      cameraInputRevision++;
    },
    get cameraInputRevision(){return cameraInputRevision;},
    mountAndroidWorld,
    cameraState:()=>lensState,newsroomAt:(x,y)=>pickCabinet(x,y,true),setCinematic:(active,opening)=>lensState.setCinematic(active,opening),
    warmView(point,actor,deadline,finishing){return fields.warmView(point,actor,camera,canvas.height*.5*Math.abs(camera.projectionMatrix.elements[5]),deadline,finishing);},
    sampledOccupants:distantActors.snapshot,
    renderingLimits:()=>({maxDisplaySide,maxTextureSize:renderer.capabilities.maxTextureSize,
      width:gl.drawingBufferWidth,height:gl.drawingBufferHeight}),
    graphicsDevice,sphereComparison:()=>sphereComparison?.inspect()??{ready:false,draws:0,captures:0,faces:[],faceSize:0},drawSubmissions:submissions.inspect,opticalBasis:()=>cameraBasis(camera),
    projectSpeech:point=>visiblePoint(avatarPoint.set(point.x,-point.y+48,point.z))?projectSpeechPoint(T,camera,point):null,
    mapFootprint:()=>physicalFootprint,mapAnchor:()=>insetAnchor};
}
