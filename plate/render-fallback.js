import {renderingResources} from './rendering-resources.js';
import {indexSurveyGroups,selectSurveyGroups} from './canvas-survey-groups.js';
import {indexStartingFaces,localStartingFaces,orderStartingFaces} from './canvas-starting-order.js';
import {createAvatarHud} from './avatar-hud.js';
import {createEnvironmentProxies} from './environment-proxy.js';
import {createDistantActorView} from './distant-actor-view.js';
import {locusText} from './locus-canvas.js';
import {createBounceLighting} from './bounce-lighting.js';
import {buildNewsroomTable} from './newsroom-table.js';
import {forEachDrivingBody,drivingLens,followDrivingTarget,createCarDirector} from './driving-avatars.js';
import {forEachCommaRoadSegment} from './comma-road-lines.js';
import {createDrivingTrailPass} from './driving-trail-pass.js';
import {createMarbleMotion,hasMarbleShell,peerFinish} from './marble-motion.js';
import {createCourtyardStage} from './courtyard-stage.js';
import {createRenderBorders,billboardBorder} from './render-borders.js';
import {inspectGeometry} from './geometry-inspection.js';
import {lodDistance,objectLodChoices,WORKSHOP_DETAIL_METRES} from './object-lod.js';
import {cabinetHologram} from './cabinet-hologram.js';
import {ZERO_CAST} from './zero-cast.js';
import {buildTeleportPads} from './zero-pad-mesh.js';
import {pixelPose,applyCameraFraction,defaultFollowLift,cameraModes,createCameraViewState,createFollowCameraHeight,applyNearEndpoint,shoulderZoomPivot,stabilizeFollowFrame,setSecondViewEye,secondViewZoom,hasFollowHeight,atAvatarEye,avatarCrownHeight,avatarRadius,projectSpeechPoint,setAvatarClip,zoomAbout,avatarScreenAnchor,avatarScreenFootprint,cameraBasis as opticalBasis} from './plate-camera.js';
import {buildCourseTerrain} from './course-terrain.js';
import {checkpointFaces} from './course-sign.js';
import {paintMarbleShell,createShellDisplay,paintCharacterShell,shellWorld,shellPeer} from './marble-surface.js';
import {avatarArt,avatarFrameRatio,drawGravyAvatar,drawGravyPickup,avatarEyeOpacity,avatarDisplayScale,avatarShellTint,peerTint,pickupLook} from './gravy-avatar.js';
import {createHollowSoulTraveler} from './hollow-soul-traveler.js';
import {buildBonusScene,buildBonusEntrance,createBonusTraveler} from './bonus-scene.js';
import {bonusEntrance} from './bonus-gallery.js';
import {eyeHeading,bankFromDrag} from './avatar-eye.js';
import {bindLookPointers} from './look-lock.js';
import {mobilePlateDefs,plateTint} from './sandbox-plates.js';
import {createHousingScene} from './housing-scene.js';
import {mountCabinetExhibit,exhibitScreenMaterial} from './cabinet-exhibit.js';
import {buildCourt} from './arcade-court.js?v=void-20261202-1';
import {buildWorkshopMeshes} from './workshop-geometry.js';
import {buildWorldLandmarks,isWorldFoundation,foundationCabinets} from './world-landmarks.js?v=void-20261202-1';
import {buildAxiomWorld} from './axiom-world.js';
import {buildTutorialScene,buildTutorialGate} from './tutorial-scene.js';
import {buildWaitRoomScene} from './wait-room-scene.js';
import {buildWorldActivity} from './activities-world.js?v=local-world-20261202-2';
import {paintLight} from './rat-course/hologram.js';
import {mountRatTerrain} from './rat-course/terrain-mesh.js';
import {cabinetArtwork} from './court-signage.js';
import {cabinetBodies,cabinetGlass,mountCabinetBody,cabinetScreenAspect,cabinetScreenFrame} from './cabinet-shell.js';
import {buildArcadeDistrict,cockpitBody} from './arcade-district.js';
import {createVehicleFleet,seatedShell,focusedCar,passengerScale} from './comma-vehicles.js';
import {createVehicleRaster,resolveDepthFace,resolveVehiclePane,positionSeat} from './vehicle-finish.js';
import {arcadeColors,courtyardFinish,originalCourtyard,courseColors,sceneColors,swatchCss,tesseractLook} from './arcade-palette.js';
import {createPlateMaterials,createCabinetGlassFinish,finishWorldMarkers,selectGlass} from './plate-materials.js';
import {actorInks} from './actor-inks.js';
import {getArcadeLook} from './arcade-look.js';
import {graphicsEdition} from './graphics-edition.js';
import {observedDistance} from './avatar-vision.js';
import {createFieldComparison,worldPixelRatio,centerBufferSize,centerPixelPitch,centerRasterMode,centerRasterPitch,centerSoftEdges,farImageFits,farBoundsInsideField} from './plate-display.js';
import {fieldObserver,PLATE_UNITS_PER_METRE as unit} from './plate-fields.js?v=void-20261202-1';
import {BASIS_SCALE} from './plate-movement.js?v=void-20261202-1';
import {cameraStations,createCinematicCamera,cinematicFov} from './cinematic-camera.js';
import {createCameraAim} from './camera-aim.js';
import {createObservationCamera,createProofCourseCamera,pullBackToOverview} from './observation-camera.js';
import {createVisionVolume,visionWallRadius} from './vision-volume.js';
import {createSkyFacets,dataVoid,voidTints} from './world-stars.js';
import {addHollowSoulFloor} from './hollow-soul-floor.js';
import {createCanvasPanorama,screenPoint,shadowPrimitive,textureTriangle,visiblePrimitive} from './canvas-panorama.js?v=void-20261202-1';
import {createCanvasSkyTiles} from './canvas-sky-tiles.js';
import {keepDonutWhole} from './sky-tiles.js';
import {createDeckShadow} from './local-map.js';
import {canvasOccludingFaces,createCanvasEyeOcclusion,eyeFaceVisible} from './canvas-eye-occlusion.js';
import {createCanvasSphereComparison} from './canvas-sphere-comparison.js';
import {outlineNeighbors,outlineEdges,paintOutline,startingContours} from './canvas-outline.js';
import {createCanvasCenterSampler,integrateBillboardCells,sameNearestGrid} from './canvas-center-bands.js';

const vanilla=getArcadeLook()==='vanilla';
const actorCss=Object.fromEntries(Object.entries(actorInks).map(([id,color])=>[id,swatchCss(color)]));
const skyStops=[sceneColors.skyUpper,sceneColors.skyHorizon,sceneColors.skyLower].map(swatchCss);
const courtyardSeaInk=swatchCss(originalCourtyard?arcadeColors.cave:dataVoid.sea);
const seaInk=swatchCss(dataVoid.sea),exteriorInk=swatchCss(dataVoid.exterior),stageVoidInk=swatchCss(sceneColors.void);
const bearing=actor=>actor.lookX || actor.lookZ ? Math.atan2(actor.lookX,actor.lookZ) : (actor.facing<0?-1:1)*Math.PI/2;

// In the first-person dock the viewing eye and the projection origin coincide.
// Resolve opaque faces at the tiny dock's own pixels instead of subtracting
// thousands of overlapping angular shadow polygons from each visible face.
// Interpolate reciprocal depth in screen space, including on pitched decks.
function createDockRaster(doc,w,h){
  const layer=doc.createElement('canvas');
  layer.width=w;layer.height=h;
  const pen=layer.getContext('2d'),image=pen.createImageData(w,h),data=image.data;
  const depths=new Float32Array(w*h);
  const buffer={w,h,left:0,top:0,sx:1,sy:1,height:h,depths,data};
  function paint(context,faces,paintPrimitive){
    depths.fill(0);data.fill(0);
    const overlays=[];
    for(const f of faces){
      const {p,q,r}=f;
      if(!r || !p || f.tile || f.opacity!==1 || f.item?.object?.material?.transparent){
        overlays.push(f);continue;
      }
      resolveDepthFace(f,buffer);
    }
    pen.putImageData(image,0,0);
    context.drawImage(layer,0,0);
    // Glass, decals and portraits keep their original draw calls and alpha.
    // Clip against the resolved depth only where their rectangle is occluded.
    overlays.sort((a,b)=>b.d-a.d);
    for(const f of overlays){
      if(f.vehicleGlass){
        resolveVehiclePane(f,buffer);
        if(f.vehicleRuns)paintPrimitive(context,f);
        continue;
      }
      const {p,q,point}=f,r=p?f.r:null;
      const hw=f.border?.halfW??f.r*avatarFrameRatio,hh=f.border?.halfH??hw;
      const left=Math.max(0,Math.floor(point?point.x-hw:Math.min(p.x,q.x,r?.x??q.x)-1));
      const right=Math.min(w,Math.ceil(point?point.x+hw:Math.max(p.x,q.x,r?.x??q.x)+1));
      const top=Math.max(0,Math.floor(point?point.y-hh:Math.min(p.y,q.y,r?.y??q.y)-1));
      const bottom=Math.min(h,Math.ceil(point?point.y+hh:Math.max(p.y,q.y,r?.y??q.y)+1));
      let z=1/f.d,zx=0,zy=0;
      if(p){
        const ax=q.x-p.x,ay=q.y-p.y,da=1/q.d-1/p.d;
        const bx=r?r.x-p.x:-ay,by=r?r.y-p.y:ax,db=r?1/r.d-1/p.d:0;
        const det=ax*by-ay*bx;
        if(det){
          zx=(da*by-db*ay)/det;zy=(db*ax-da*bx)/det;
          z=1/p.d+(.5-p.x)*zx+(.5-p.y)*zy;
        }
      }
      let mask,visible=false;
      for(let y=top;y<bottom;y++){
        let start=-1;
        for(let x=left;x<=right;x++){
          if(x<right && depths[y*w+x]>(z+x*zx+y*zy)*1.00001){
            if(start===-1)start=x;
          }else{
            if(x<right)visible=true;
            if(start!==-1){
              if(!mask){mask=new Path2D();mask.rect(0,0,w,h);}
              mask.rect(start,y,x-start,1);start=-1;
            }
          }
        }
      }
      if(!visible)continue;
      if(mask){context.save();context.clip(mask,'evenodd');}
      paintPrimitive(context,f);
      if(mask)context.restore();
    }
  }
  return {w,h,paint,allocations(visit){
    visit.image('minimap',layer);visit.buffer('minimap',data);visit.buffer('minimap',depths);
  }};
}

// Rebuilding a Three scene gives every object a new process-local ID. Retain
// an authored geometry fingerprint across scene builds and browser sessions.
function fingerprint(buffers) {
  let first=2166136261,second=5381;
  for(const data of buffers) {
    const bytes=new Uint8Array(data.buffer,data.byteOffset,data.byteLength);
    for(const byte of bytes){first=Math.imul(first^byte,16777619);second=Math.imul(second,33)^byte;}
  }
  return (first>>>0).toString(36)+'.'+(second>>>0).toString(36);
}

// Unindexed survey facets repeat the eight corners of a measured block.
// Share only the projection input. Keep original face paint, depth and order.
function surveyProjection(source,faces){
  const points=[],indices=new Uint32Array(source.length);
  for(let i=0;i<source.length;i++){
    const p=source[i],start=Math.max(0,points.length-8);
    let j=points.length-1;
    for(;j>=start;j--){
      // Never merge two corners of the same triangle.
      if(i%3 && indices[i-1]===j || i%3===2 && indices[i-2]===j)continue;
      const q=points[j];
      if(Object.is(p.x,q.x) && Object.is(p.y,q.y) && Object.is(p.z,q.z))break;
    }
    if(j<start)j=points.push(p)-1;
    indices[i]=j;
  }
  return points.length<source.length?{source,faces,points,indices}:null;
}

function geometryKey(geometry) {
  const attribute=geometry.getAttribute('position'), index=geometry.index?.array;
  const vertices=new Float64Array(attribute.count*3);
  for(let i=0;i<attribute.count;i++) {
    vertices[i*3]=attribute.getX(i);vertices[i*3+1]=attribute.getY(i);vertices[i*3+2]=attribute.getZ(i);
  }
  const buffers=index?[vertices,index]:[vertices],paint=geometry.getAttribute('color');
  if(paint)buffers.push(paint.array);
  return [attribute.count,index?.length??0,fingerprint(buffers)].join(',');
}

function landmarkLabelKey(sprite,landmark) {
  const uv=sprite.userData.hitUv, texture=sprite.material.map, image=texture?.image;
  if(!landmark || !Array.isArray(uv) || uv.length!==4 || !uv.every(n=>Number.isFinite(n) && n>=0 && n<=1) ||
    uv[1]<uv[0] || uv[3]<uv[2] || !texture?.isCanvasTexture || !image?.getContext)return null;
  try {
    const pixels=image.getContext('2d').getImageData(0,0,image.width,image.height).data;
    return ['label',landmark,image.width,image.height,...uv,fingerprint([pixels,new Float64Array(sprite.matrixWorld.elements)])].join(',');
  } catch {return null;}
}

// The simulation and command surfaces remain the plate's. Only the final projection
// changes when WebGL context creation fails. Static map vertices are transformed once.
export function createFallbackRenderer(canvas,{onCabinet,onScreen,onLandmark,canControl=()=>true,mouseTurn=()=>1,cameraSmoothing=()=>false,inspectHologram,turnAvatar,controlsRacer,orbitCar,eyeBasis,zoomControl,onFrameVertices,transientView,lookStrip,hudRoot}={}) {
  const T=globalThis.THREE;
  let frameVertices=0,opaqueFaces=0,transparentFaces=0,texturedFaces=0;
  const bounceLighting=createBounceLighting(T);
  if (!T) return null;
  let surface=canvas, ctx=surface.getContext('2d');
  if (!ctx) {
    // A partially initialized WebGL context can lock the original canvas. Keep
    // it as the existing input target underneath a non-interactive drawing layer.
    surface=canvas.ownerDocument.createElement('canvas');
    surface.setAttribute('aria-hidden','true');
    Object.assign(surface.style,{position:'absolute',inset:'0',width:'100%',height:'100%',pointerEvents:'none'});
    ctx=surface.getContext('2d');
    if (!ctx) return null;
    surface.classList.add('plate-world-fallback');
    canvas.after(surface);
  }
  const camera=new T.PerspectiveCamera(48,1,1,16000), viewProjection=new T.Matrix4(),opticSlice=new T.Frustum();
  const cinema=createCinematicCamera(),carShot=createCarDirector();
  const aimCamera=createCameraAim(T,camera);
  const aimNewsroom=createCameraAim(T,camera);
  const worldScene=new T.Scene();
  const avatarHud=hudRoot && createAvatarHud(T,hudRoot,worldScene);
  let androidView=null;
  function mountAndroidWorld(view){
    androidView?.close();
    androidView=view;dirty=true;
    return ()=>{
      if(androidView===view)androidView=null;
      dirty=true;
    };
  }
  const borders=createRenderBorders(T),volume=createVisionVolume(T);
  const deckShadow=createDeckShadow(T,volume);
  const environmentProxies=createEnvironmentProxies(T);
  const eyeOcclusion=createCanvasEyeOcclusion();
  const starColors=voidTints.map(swatchCss),starVertex=new T.Vector3();
  let starField;
  const centerImage=canvas.ownerDocument.createElement('canvas'),centerContext=centerImage.getContext('2d');
  let coverageImage,coverageContext,integratedImage,integratedContext;
  surface.style.imageRendering='auto';
  let worldStage,courtyardStage,priorResidency;
  const panorama=createCanvasPanorama(T,canvas.ownerDocument,unit*4);
  const localMeshes=new WeakMap(),tileEye=new T.Vector3(),tileOrigin=new T.Vector3();
  let localFaces;
  let tiles,mapInk;
  const mapItem={centerField:false};
  const sphereComparison=createCanvasSphereComparison(T);
  let comparisonSurface,dockRaster;
  const cabinets=new Map();
  const resources=new Set(), own=value=>{resources.add(value);return value;};
  const paints=new WeakMap();
  function facePaint(object,indices) {
    const geometry=object.geometry,colors=geometry.getAttribute('color');
    if (!object.material.vertexColors || !colors) return null;
    let colorsByTint=paints.get(geometry);
    if (!colorsByTint) {colorsByTint=new Map();paints.set(geometry,colorsByTint);}
    const tint=object.material.color.getHex();
    if (!colorsByTint.has(tint)) {
      const paint=[],swatch=new T.Color(),stride=object.isLineSegments?2:3;
      const other=new T.Color();
      for (let i=0;i<indices.length;i+=stride){
        swatch.fromBufferAttribute(colors,indices[i]);
        if(object.bounceLightBake && stride===3){
          swatch.add(other.fromBufferAttribute(colors,indices[i+1])).add(other.fromBufferAttribute(colors,indices[i+2])).multiplyScalar(1/3);
        }
        swatch.multiply(object.material.color);
        swatch.r=Math.min(1,swatch.r);swatch.g=Math.min(1,swatch.g);swatch.b=Math.min(1,swatch.b);
        paint.push('#'+swatch.getHexString());
      }
      colorsByTint.set(tint,paint);
    }
    return colorsByTint.get(tint);
  }
  const travelerParts=new Map();
  const transports=new Map(),vehicleRaster=createVehicleRaster();
  const paneBox=new T.Box3();
  let fleet;
  function indexTraveler(group){
    const parts=[];
    group.traverse(object=>{
      if (!object.isMesh) return;
      const geometry=object.geometry, indices=geometry.index.array;
      const vertices=geometry.getAttribute('position');
      const points=Array.from({length:vertices.count},()=>new T.Vector3());
      parts.push({object,indices,points,facePaint:facePaint(object,indices),centerField:true,
        vehicle:!!group.userData.residentVehicle});
    });
    travelerParts.set(group,parts);
  }
  const traveler=createHollowSoulTraveler(T,indexTraveler);
  const bonusTraveler=createBonusTraveler(T,indexTraveler);
  let ratLight;
  let all=[], mapId, roomSignature, plateLayout, updateActivity, scope=null, surveySelection, targets=[];
  const surveyEntries=new WeakMap();
  let surveyPass=0, surveyBodies=[], surveyByX=null, surveyMaxRadius=0;
  let updateArcade=null,updateCities=null,updateTutorial=null,updateAxiom=null,updateNewsroom=null;
  let updateBonus=null;
  const movingMeshes=new Map();
  let drawHousing;
  let mapScope=null, counts={near:0,middle:0,far:0,hidden:0};
  const distantActors=createDistantActorView();
  const marbleMotion=createMarbleMotion();
  let shellDisplay;
  let insetAnchor=null,physicalFootprint=null, cameraBasis=null;
  let yaw=0,pitch=.33,arrival=null,body=null,overviewProgress;
  let observer=createObservationCamera();
  const comparison=createFieldComparison({
    farResolution:()=>panorama.farResolution(),setFarResolution:size=>panorama.setFarResolution(size)
  },(center,outer)=>{centerDistance=center;middle=outer;dirty=true;});
  let {center:centerDistance,outer:middle}=comparison.configured;
  let saved={mode:transientView};
  if(!transientView)try {saved=JSON.parse(localStorage.getItem('max.plate.camera.v1')) || {};} catch {}
  const slotsByMap=Object.assign(Object.create(null),saved.slots);
  function saveView(mode){
    if(transientView || courseCamera.active)return;
    try {localStorage.setItem('max.plate.camera.v1',JSON.stringify({mode,slots:slotsByMap}));} catch {}
  }
  let lensState=createCameraViewState(saved.mode,mode=>{observer.reset();saveView(mode);});
  const courseCamera=createProofCourseCamera(
    ()=>({lensState,observer,yaw,pitch}),
    camera=>{({lensState,observer,yaw,pitch}=camera);dirty=true;shot=null;}
  );
  let lastDraw=-Infinity,lastWork=0,dirty=true,shot=null,mapVisible=false;
  function setView(mode,slot){
    if(!cameraModes.some(([id])=>id===mode))return;
    if(mode!=='free' && courseCamera.restoreSelectionView())cameraInputRevision++;
    const previousMode=lensState.view,previousSlot=slotsByMap[mapId];
    if(slot==='auto' || cinema.has(slot)){
      slotsByMap[mapId]=slot;
      if(mode===lensState.view)saveView(mode);
    }
    lensState.select(mode);dirty=true;
    if(previousMode!==lensState.view || previousSlot!==slotsByMap[mapId]){
      cinema.release();shot=null;cameraInputRevision++;
    }
  }
  let cameraInputRevision=0;
  function orbit(dx,dy,body=false,bank=0) {
    if(!dx && !dy && !bank)return;
    if(inspectHologram?.(dx,dy)){dirty=true;return;}
    cameraInputRevision++;
    if(controlsRacer?.())body=true;
    if(!body && orbitCar?.(dx,dy)){dirty=true;return;}
    if((body || !['director','free'].includes(lensState.view)) && turnAvatar?.(dx,dy,bank)){dirty=true;return;}
    if(lensState.view==='director'){cinema.orbit(dx,dy);dirty=true;return;}
    if(lensState.view==='free'){observer.orbit(dx,dy);dirty=true;return;}
    if(Number.isFinite(dx))yaw=(yaw-dx*.008)%(Math.PI*2);
    if(Number.isFinite(dy))pitch=(pitch+dy*.006)%(Math.PI*2);
    dirty=true;
  }
  function setZoom(value){
    if(!lensState.vehicle && lensState.view==='director' && shot && !shot.adjustable)return;
    const before=lensState.zoom;
    lensState.setZoom(value);
    if(before!==lensState.zoom)cameraInputRevision++;
    dirty=true;
  }
  const inputZoom=zoomControl??{read:()=>lensState.zoom,set:setZoom};
  const followHeight=createFollowCameraHeight(transientView?{getItem:()=>null,setItem(){}}:undefined);
  function setCameraHeight(value){if(followHeight.set(lensState.view,lensState.zoom,value))dirty=true;}
  function setLevelFollow(value){followHeight.setLevel(value);dirty=true;}
  function setSightline(value){followHeight.setSightline(value);dirty=true;}
  function setNearEndpoint(value){followHeight.setNearEndpoint(value);dirty=true;}
  function disposeMap() {
    shellDisplay=null;
    tiles?.dispose();tiles=null;
    for(const ride of transports.values())travelerParts.delete(ride);
    transports.clear();fleet=null;
    bounceLighting.clear();
    courtyardStage?.clear();courtyardStage=null;
    environmentProxies.clearStage();
    for (const item of resources) item.dispose?.();
    if(worldStage){worldScene.remove(worldStage);worldStage=null;}
    resources.clear();cabinets.clear();panorama.clear();all=[];surveyBodies=[];surveyByX=null;surveyMaxRadius=0;targets=[];
    sphereComparison.clear();comparisonSurface=null;
  }
  let builtFoundation=null,builtEdition,mountedJungle,trialVisible,exteriorVisible;
  const courtSpace=map=>map.jungleGround?.exterior??map.space;
  const world=state=>state.mapId==='backup-strats' || Boolean(state.map.sharedJungle);
  function build(state,stills) {
    builtEdition=graphicsEdition();
    builtFoundation=isWorldFoundation(state.map)?foundationCabinets(state.devices):null;
    disposeMap();
    const stage=new T.Group(), box=own(new T.BoxGeometry(1,1,1));
    worldStage=stage;worldScene.add(stage);
    const material=color=>own(new T.MeshBasicMaterial({color}));
    function block(parent,x,y,z,w,h,d,color) {
      const mesh=new T.Mesh(box,material(color));mesh.position.set(x,y,z);mesh.scale.set(w,h,d);parent.add(mesh);return mesh;
    }
    buildTeleportPads(T,stage,own,state.map);
    const exhibit=state.map.cabinetExhibit,space=courtSpace(state.map);
    mountedJungle=state.map.sharedJungle;
    updateArcade=null;updateCities=null;updateTutorial=null;updateAxiom=null;updateNewsroom=null;
    updateBonus=state.map.bonus?buildBonusScene(T,stage,own,state.map):null;
    priorResidency=world(state) && !state.map.waitRoom ? space?.courtyardResidency : null;
    if(priorResidency)courtyardStage=createCourtyardStage(T,stage,space,{addTerrain,removeTerrain},bounceLighting);
    const paving=courtyardStage?.plan(space);
    if(state.map.engineTutorial)updateTutorial=buildTutorialScene(T,stage,own,state.map,canvas.ownerDocument);
    else if(state.map.waitRoom)buildWaitRoomScene(T,stage,own,box,state.map);
    else if (world(state) || exhibit) {
      if(!builtFoundation){
        buildCourt(T,stage,own,box,space);
        updateArcade=buildArcadeDistrict(T,stage,own);
      }
      updateCities=buildWorldLandmarks(T,stage,own,exhibit ? {...exhibit.sourceLayout,space:{plates:exhibit.sourcePlates}} : state.map.worldLayout,
        paving?.fixed,builtFoundation?space:null);
      if(!exhibit)finishWorldMarkers(stage,space);
      if(!exhibit && !builtFoundation){
        updateAxiom=buildAxiomWorld(T,stage,own,canvas.ownerDocument);
        updateNewsroom=buildNewsroomTable(T,stage,own,canvas.ownerDocument,state.map);
        buildTutorialGate(T,stage,own,canvas.ownerDocument);
        buildBonusEntrance(T,stage,own,bonusEntrance);
      }
      if(!exhibit)buildWorkshopMeshes(T,stage,own,state.map.worldLayout,state.devices,canvas.ownerDocument);
      const cabinetBody=cabinetBodies(T,own),edges=own(new T.EdgesGeometry(box));
      const cabinetMaterial=createPlateMaterials(T,own);
      const finishCabinetGlass=createCabinetGlassFinish(T,own,cabinetMaterial);
      const wire=own(new T.LineBasicMaterial({color:courseColors.wire,transparent:true,opacity:.36}));
      const display=own(new T.PlaneGeometry(1,1,2,2));
      for (const d of exhibit?.devices ?? state.devices) {
        const group=new T.Group();group.position.set(d.x,-d.y,d.z);group.rotation.y=d.yaw;
        group.userData.cabinetId=d.id;group.userData.enamelAccent=d.color;stage.add(group);
        const small=d.kind==='handheld';
        const finish=courtyardFinish(d.color),shell=[];
        for(const [i,[x,y,z,w,h,depth]] of cabinetGlass(small).entries()) {
          const cage=new T.LineSegments(edges,wire);
          if(tesseractLook){
            const pane=new T.Mesh(box,cabinetMaterial(small && i===0?finish.dark:finish.enamel));
            finishCabinetGlass(pane,d.id===(exhibit?.selected??state.selectedDeviceId));
            pane.position.set(x,y,z);pane.scale.set(w,h,depth);
            pane.add(cage);group.add(pane);shell.push(pane);
          }else{
            cage.position.set(x,y,z);cage.scale.set(w,h,depth);group.add(cage);
          }
        }
        group.selectCabinetBody=mountCabinetBody(group,d,cabinetBody,shell);
        let lastSelected;
        group.selectCabinetGlass=selected=>{
          if(lastSelected===selected)return;
          lastSelected=selected;
          for(const pane of shell){
            finishCabinetGlass(pane,selected);
            pane.children[0].material=cabinetMaterial(courseColors.wire,'line',selected);
          }
        };
        if(d.form==='cockpit')group.add(cockpitBody(T,own,d));
        const image=stills?.get(d.id);
        const screen=new T.Mesh(display,image?exhibitScreenMaterial(T,own,image):cabinetArtwork(T,canvas.ownerDocument,d,own));
        const pane=cabinetScreenFrame(d);
        screen.userData.cabinetPane={width:pane.width,height:pane.height};
        screen.userData.cabinetScreen=true;screen.position.set(0,pane.y+d.y,12.22);
        screen.scale.set(pane.width,pane.height,1);group.add(screen);
      }
      if(exhibit)mountCabinetExhibit(T,stage,own,box,state.map);
    } else if (state.map.room) {
      const {floor,width,depth,landmarks,barriers}=state.map.room;
      if (!addHollowSoulFloor(T,stage,own,state.map.room,material)) {
        block(stage,width/2,-floor-6,depth/2,width,12,depth,courseColors.roomFloor);
      }
      for (const mark of landmarks) block(stage,mark.x,-floor+12,mark.z,6,24,6,courseColors.roomMark);
      for (const {from,to} of barriers) {
        const x=to.x-from.x, z=to.z-from.z;
        if (x || z) block(stage,from.x+x/2,-floor+18,from.z+z/2,Math.hypot(x,z),6,6,courseColors.barrier)
          .rotation.y=Math.atan2(-z,x);
      }
    } else if (!state.map.space || state.map.surveyRevision) {
      buildCourseTerrain(T,stage,own,state.map,block,material,checkpointFaces(T,canvas.ownerDocument,own));
    }
    const activityStart=stage.children.length;
    movingMeshes.clear();
    if(world(state) && !state.map.waitRoom)for(const p of mobilePlateDefs){
      const mesh=block(stage,p.x,0,p.z,p.size,12,p.size,p.color);
      mesh.userData.translatedActivity=true;mesh.visible=false;movingMeshes.set(p.id,mesh);
    }
    updateActivity=state.map.worldActivity ? buildWorldActivity(T,stage,own,box,state.map,canvas.ownerDocument) : null;
    const activityRoots=new Set(stage.children.slice(activityStart)), shapes=new WeakMap();
    // Keep the measured terrain and trial in the same coordinate frame as the court.
    // The registered survey supplies its own ground. Only the gates use block().
    const jungleRoots=new Map();
    if(mountedJungle && !state.map.waitRoom){
      const first=stage.children.length;
      function trialBlock(parent,...args){
        const part=block(parent,...args);
        jungleRoots.set(part,'trial');
        return part;
      }
      // Reuse the existing reversed checkpoint artwork for the final beam.
      // Keep the registered plate array and the recovered Canvas face colors.
      let course=mountedJungle;
      if(course.exit){
        const [x,y,z]=course.exit;
        course={...course,checkpoints:[...(course.checkpoints??[]),{x,y,z,label:'Finish'}],exit:null};
      }
      buildCourseTerrain(T,stage,own,course,trialBlock,material,checkpointFaces(T,canvas.ownerDocument,own),false,!!builtFoundation);
      if(state.map.ratWorld)mountRatTerrain(T,stage,own,state.map.ratWorld);
      for(const root of stage.children.slice(first))if(!jungleRoots.has(root))jungleRoots.set(root,'ground');
    }
    stage.updateMatrixWorld(true);
    const authored=new Set(stage.children.filter(o=>!activityRoots.has(o) && !o.userData.translatedActivity &&
      !o.userData.driftingCity && !o.userData.cabinetId && !o.userData.bonusMotion));
    const sceneId=mountedJungle?'backup-strats':state.mapId;
    environmentProxies.index(stage,authored,sceneId);
    stage.updateMatrixWorld(true);
    tiles=createCanvasSkyTiles(T,canvas.ownerDocument,stage,authored);
    borders.index(stage,authored);
    for(const group of stage.children){
      if(!group.userData.cabinetId)continue;
      const bounds=new T.Box3().setFromObject(group);
      const center=bounds.getCenter(new T.Vector3()).divideScalar(unit),span=bounds.getSize(new T.Vector3()).divideScalar(unit);
      cabinets.set(group.userData.cabinetId,{cabinet:true,cabinetRoot:group,x:center.x,y:center.y,z:center.z,w:span.x,h:span.y,d:span.z});
    }
    const v=new T.Vector3();
    let nextKey=0;
    function indexObject(object,terrainLod){
      if (!object.isMesh && !object.isLineSegments && !object.isSprite) return;
      let id=null,action=null,landmark=null,stable=!object.userData.translatedActivity && !object.userData.cabinetScreen && !object.userData.axiomDisplay;
      let cityRoot=null,root;
      for(let p=object;p;p=p.parent) {
        if(p.parent===stage)root=p;
        if(p.userData.bonusMotion)stable=false;
        if(p.userData.driftingCity){cityRoot=p;stable=false;}
        if (p.userData.cabinetId) {id=p.userData.cabinetId;action=onCabinet;stable=false;}
        if (p.userData.landmarkId) {landmark=p.userData.landmarkId;id=landmark;action=onLandmark;}
        if(activityRoots.has(p))stable=false;
      }
      const center=object.getWorldPosition(new T.Vector3());
      const item={key:object.userData.housingKey??nextKey++,object,terrainLod,center,id,action,points:[],indices:[],scales:null};
      if(mountedJungle)item.jungleLayer=jungleRoots.get(root);
      item.mirrored=object.matrixWorld.determinant()<0;
      if(!stable)item.worldPose=object.matrixWorld.clone();
      if(cityRoot)item.cityRoot=cityRoot;
      if(cityRoot||object.userData.translatedActivity)item.lastPosition=(cityRoot??object).position.clone();
      if(object.userData.spinningRide)item.lastYaw=object.rotation.y;
      if(object.isSprite) {
        item.scales=object.getWorldScale(new T.Vector3());
        // Defer reading baked label pixels until an archive face can use them.
        if(stable && landmark)item.archiveLabel=landmark;
      }
      else {
        const geo=object.geometry, positions=geo.getAttribute('position');
        for(let i=0;i<positions.count;i++) item.points.push(v.fromBufferAttribute(positions,i).applyMatrix4(object.matrixWorld).clone());
        item.indices=geo.index?.array ?? item.points.map((_,i)=>i);
        if(object.workshopLod){
          const detail=object.workshopLod.detail,position=detail.getAttribute('position');
          item.renderDetail={indices:detail.index.array,points:Array.from({length:position.count},(_,i)=>
            v.fromBufferAttribute(position,i).applyMatrix4(object.matrixWorld).clone())};
        }
        item.facePaint=facePaint(object,item.indices);
        if(stable && item.jungleLayer==='ground' && object.userData.staticGround && object.userData.surveySurface &&
           object.isMesh && !object.workshopLod && positions.count%3===0 &&
           !geo.index && !geo.attributes.uv && !object.previewRange && positions.usage===T.StaticDrawUsage){
          item.surveyProjection=surveyProjection(item.points,item.indices);
        }
        if(stable && (object.userData.startingEnds || object.userData.surveyWalkGlass)){
          item.surveyGroups=indexSurveyGroups(T,item);
        }
        if(object.environmentLod)item.sourceShape={points:item.points,indices:item.indices,facePaint:item.facePaint};
        if(object.userData.cabinetScreen) {
          object.userData.hologramSource=()=>item.screenOptions?.screenFeed?.(id)?.image??item.screenOptions?.screenSource;
          item.screenRight=new T.Vector3().setFromMatrixColumn(object.matrixWorld,0);
          item.screenUp=new T.Vector3().setFromMatrixColumn(object.matrixWorld,1);
        }
        geo.computeBoundingSphere();
        center.copy(geo.boundingSphere.center).applyMatrix4(object.matrixWorld);
        // Mesh faces always take the direct draw branch in classify().
        if(stable && !object.isMesh && !object.material.map) {
          if(!shapes.has(geo))shapes.set(geo,geometryKey(geo));
          const transform=fingerprint([new Float64Array(object.matrixWorld.elements)]);
          item.staticKey=[shapes.get(geo),transform,Number(!!object.isLineSegments),object.material.side].join(',');
        }
      }
      item.bounds=borders.bounds(object);
      all.push(item);
    }
    function addTerrain(key,objects){
      borders.addTerrain(key,objects);
      const lod=environmentProxies.addTerrain(key,objects,sceneId);
      for(const object of objects)indexObject(object,lod);
    }
    function removeTerrain(key,objects){
      const removed=new Set(objects);
      all=all.filter(item=>!removed.has(item.object));
      for(const object of objects)surveyEntries.delete(object);
      borders.removeTerrain(key,objects);
      environmentProxies.removeTerrain(key);
    }
    stage.traverse(indexObject);
    localFaces=null;
    if(mountedJungle?.lineup?.seats?.length){
      indexStartingFaces(T,all,mountedJungle);
      if(tiles)localFaces=localStartingFaces(all);
    }
    courtyardStage?.sync(paving,space);
    drawHousing=world(state) && !state.map.waitRoom ? createHousingScene(T,stage,own,mesh=>{
      borders.add(mesh);indexObject(mesh);
    },mesh=>{
      borders.remove(mesh);
      const i=all.findIndex(item=>item.object===mesh);
      if(i>=0)all.splice(i,1);
    }) : null;
    cinema.mount(state.map,cameraStations(state));
    shot=null;
    if (mapId!==state.mapId) arrival=null;
    if (mapId!==state.mapId || state.mapId!=='backup-strats')scope=null;
    mapId=state.mapId;roomSignature=state.map.room?.signature ?? state.map.worldLayout?.signature;
    plateLayout=space?.plates;
    const panoramaKey=JSON.stringify([getArcadeLook(),mapId,roomSignature??null,builtEdition,
      ...(builtFoundation?['foundation',builtFoundation.slots,mountedJungle.surveyRevision]:[]),...(exhibit?[exhibit.signature]:[])]);
    panorama.activate(panoramaKey);
    dirty=true;
  }

  const direction=new T.Vector3(), center=new T.Vector3(),zoomAnchor=new T.Vector3();
  // Both pictures and the software sphere portraits are camera-facing images.
  // Clip their footprint at its draw depth, including when its center is hidden.
  function queueBillboard(entry,project,focal,w,h,queue){
    const {point,d}=entry;
    if(!point.volume){queue.push(entry);return;} // Unrestricted far-face capture.
    const reach=entry.item.fins && entry.item.centerField?1.5:1.125;
    const halfW=entry.border?.halfW??entry.r*reach,halfH=entry.border?.halfH??halfW;
    const {right,up,forward,eye}=cameraBasis;
    const corners=[[-halfW,-halfH],[halfW,-halfH],[halfW,halfH],[-halfW,halfH]].map(([dx,dy])=>{
      const x=(point.x+dx-w/2)*d/focal,y=(h/2-point.y-dy)*d/focal;
      direction.set(eye.x+forward.x*d+right.x*x+up.x*y,
        eye.y+forward.y*d+right.y*x+up.y*y,eye.z+forward.z*d+right.z*x+up.z*y);
      return project(direction);
    });
    if(!point.eyeOcclusion?.active && corners.every(p=>p.inside) && point.volume.floorShadows.every(shadow=>
      shadow.some(plane=>corners.every(p=>
        plane.normal.x*p.wx+plane.normal.y*p.wy+plane.normal.z*p.wz+plane.constant<0)))){
      queue.push(entry);return;
    }
    let mask;
    function piece(p,q,r){
      mask??=new Path2D();
      mask.moveTo(p.x,p.y);mask.lineTo(q.x,q.y);mask.lineTo(r.x,r.y);mask.closePath();
    }
    visiblePrimitive(corners[0],corners[1],corners[2],w,h,piece);
    visiblePrimitive(corners[0],corners[2],corners[3],w,h,piece);
    if(mask){entry.clip=mask;queue.push(entry);}
  }
  let drawContours=false;
  function localMesh(object,ids,{records,planes,kind}){
    const g=object.userData.mapGeometry??object.geometry;
    let item=localMeshes.get(g);
    if(item)return item;
    const attr=g.attributes.position;
    const points=Array.from({length:attr.count},(_,i)=>new T.Vector3().fromBufferAttribute(attr,i));
    const indices=points.map((_,i)=>i);
    const shape=g===object.geometry?object:{geometry:g,material:object.material};
    item={local:true,key:object,object,points,indices,facePaint:facePaint(shape,indices),
      center:g.boundingSphere.center,bounds:g.boundingBox,mirrored:false,tileJoins:g.userData?.tileJoins};
    if(localFaces){
      item.startingFaces=localFaces(ids,records);
      if(kind==='stone' || kind==='glass'){
        item.groundPlanes=planes;item.groundIds=ids;
      }
    }
    localMeshes.set(g,item);
    return item;
  }
  function projectedArea({p,q,r}){
    return Math.abs((q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x));
  }
  function enqueue(item,project,focal,w,h,queue,panoramaFace=false) {
    const {object,surveyProjection:survey}=item;
    const {points,indices}=item.useWorkshopDetail?item.renderDetail:
      survey && survey.source===item.points && survey.faces===item.indices && !object.previewRange?survey:item;
    if(item.screenRight || object?.userData.frozenCabinetScreen || object?.userData.newsroomChart || object?.userData.androidBillboard ||
       object?.userData.checkpointLabel ||
       (object?.userData.cityDisplayParcel && object.material.map?.image && !object.material.map.image.data && object.geometry.attributes.uv)) {
      const source=item.screenRight && item.screenOptions?.screenFeed?.(item.id);
      const feed=item.screenRight && (source?.image || item.screenOptions?.screenSource);
      const picture=feed||object.material.map?.image;
      const width=picture?.videoWidth||picture?.width,height=picture?.videoHeight||picture?.height;
      item.screenActive=Boolean(feed && !source?.destination);
      if(!width || !height)return;
      frameVertices+=indices.length;
      const submittedFaces=Math.floor(indices.length/3);
      if(object.material.transparent)transparentFaces+=submittedFaces;else opaqueFaces+=submittedFaces;
      texturedFaces+=submittedFaces;
      const aspect=feed?width/height:cabinetScreenAspect, uv=object.geometry.getAttribute('uv');
      const sx=Math.min(1,aspect/cabinetScreenAspect),sy=Math.min(1,cabinetScreenAspect/aspect);
      if(item.screenRight){
        object.scale.x=item.screenRight.length()*sx;
        object.scale.y=item.screenUp.length()*sy;
      }
      const samples=points.map((p,i)=>{
        const u=uv.getX(i),v=uv.getY(i);
        const at=item.screenRight ? project(direction.copy(item.center).addScaledVector(item.screenRight,(u-.5)*sx)
          .addScaledVector(item.screenUp,(v-.5)*sy)) : project(p);
        at.u=width*u;at.v=height*(1-v);return at;
      });
      for(let i=0;i<indices.length;i+=3){
        const [a,b,c]=[indices[i],indices[i+1],indices[i+2]];
        if(samples[a].volume && !eyeFaceVisible(points[a],points[b],points[c],eyeOcclusion.eye,camera.position,object.material.side,item.mirrored))continue;
        visiblePrimitive(samples[a],samples[b],samples[c],w,h,(p,q,r,masks)=>{
          if(samples[a].volume || (q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x)<0){
            const seal=object.userData.newsroomChartBase && !masks && p===samples[a] && q===samples[b] && r===samples[c];
            queue.push({d:(p.d+q.d+r.d)/3,p,q,r,tile:picture,item,masks,seal});
          }
        },true);
      }
      return;
    }
    if(item.ball || object.isSprite) {
      const point=project(item.center);
      if(item.ball){
        const cut=Math.max(0,point.near-point.d);
        if(cut>=item.radius)return;
        if(cut>0){
          // The lens cuts this sphere before its center. Project the circle
          // on the clip plane so its remaining cap cannot pop out of view.
          point.x=w/2+(point.hx-point.d*w/2)/point.near;
          point.y=h/2+(point.hy-point.d*h/2)/point.near;
          point.d=point.near;
        }
        const projectedRadius=Math.sqrt(item.radius*item.radius-cut*cut)*focal/point.d;
        const dot=item.peer && !item.ghost && !cut && projectedRadius<1;
        const r=dot?1:projectedRadius;
        const bound=item.fins && item.centerField?1.5*r:r;
        if(point.x+bound>=0 && point.x-bound<=w && point.y+bound>=0 && point.y-bound<=h)
          queueBillboard({d:point.d,point,r,color:dot?swatchCss(item.color):item.color,
            sphere:!dot && item.sphere,kind:item.kind,item},project,focal,w,h,queue);
        return;
      }
      if(point.d<point.near)return;
      const picture=object.material.map?.image;
      if(!picture)return;
      const factor=object.material.sizeAttenuation===false?focal:focal/point.d;
      const sw=factor*item.scales.x,sh=factor*item.scales.y,rotation=object.material.rotation;
      const border=billboardBorder(point.x,point.y,sw,sh,object.center,rotation);
      if(border.x+border.halfW>=0 && border.x-border.halfW<=w && border.y+border.halfH>=0 && border.y-border.halfH<=h){
        point.x=border.x;point.y=border.y;
        frameVertices+=6;
        if(object.material.transparent)transparentFaces+=2;else opaqueFaces+=2;
        texturedFaces+=2;
        queueBillboard({d:point.d,point,picture,w:sw,h:sh,rotation,border,item},project,focal,w,h,queue);
      }
      return;
    }
    if(item.verticesMoved) {
      item.surveyGroups=undefined;
      const local=object.geometry.getAttribute('position');
      for(let i=0;i<points.length;i++)points[i].fromBufferAttribute(local,i).applyMatrix4(object.matrixWorld);
      item.verticesMoved=false;
    }
    const groups=item.surveyGroups && !panoramaFace &&
      selectSurveyGroups(item,points,indices,viewProjection.elements,w,h,camera.near);
    let start=0,end=indices.length,verts;
    if(object.previewRange){
      // A panorama face has its own eye and axes. Its winding test operates
      // on the canonical surface, without the display camera's face range.
      const range=panoramaFace?[0,object.geometry.drawRange.count]:object.previewRange(camera,w,h);
      start=range[0];end=start+range[1];
      if(end===start)return;
      verts=[];
      for(let i=start;i<end;i++){
        const vertex=indices[i];
        verts[vertex]??=project(points[vertex]);
      }
    }else if(groups){
      if(groups.count){
        verts=new Array(points.length);
        for(let j=0;j<groups.count;j+=2)for(let i=groups.ranges[j];i<groups.ranges[j+1];i++){
          const vertex=indices[i];
          verts[vertex]??=project(points[vertex]);
        }
      }
    }else verts=points.map(project);
    frameVertices+=end-start;
    const material=object.material,line=object.isLineSegments,stride=line?2:3;
    if(!line){
      const count=Math.floor((end-start)/3);
      if(material.transparent)transparentFaces+=count;else opaqueFaces+=count;
      if(material.map)texturedFaces+=count;
    }
    // Keep source vertex and face counters independent of projection work.
    if(!verts)return;
    const volume=verts[indices[groups?groups.ranges[0]:start]]?.volume;
    let color='#'+material.color.getHexString();
    const opacity=material.opacity??1;
    const body=drawContours && !item.vehicle && !panoramaFace && !line && volume && object.isMesh;
    const marks=body && object.userData?.startingEnds && material.transparent && !material.depthWrite && opacity>0 &&
      startingContours(object.userData.startingEnds);
    const outline=marks || (body && material.depthWrite && !material.transparent && opacity===1);
    // Local tiles use unindexed triangle triples. A mask on the far end
    // of one triangle must not turn its whole shared side into a gap.
    const joined=outline && item.tileJoins && opacity===1 && !material.transparent?[]:null;
    let next,i;
    const ground=item.groundPlanes;
    function contact(face){
      if(ground){
        face.groundPlanes=ground;
        face.groundIndex=item.groundIds[i]/3*4;
      }
    }
    const emit=(p,q,r,masks)=>{
      if(r && !volume && material.side!==T.DoubleSide){
        const area=(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x);
        if(material.side===T.BackSide?area<=0:area>=0)return;
      }
      const edges=outline?outlineEdges(next??=outlineNeighbors(points,indices),indices,verts,i,p,q,r,
        !!marks,item.tileJoins?.[i/3]):0;
      const face={d:r?(p.d+q.d+r.d)/3:(p.d+q.d)/2,p,q,r,color,opacity,item,masks,edges};
      if(joined && p===verts[i] && q===verts[i+1] && r===verts[i+2]){
        const faceId=i/3;
        joined[faceId]=face;
        for(let side=0;side<3;side++){
          const opposite=next[i+side],other=Math.floor(opposite/3);
          if(opposite<0 || (edges&(1<<side)) || next.shared?.has(i+side) ||
             !(item.tileJoins[faceId] || item.tileJoins[other]))continue;
          const neighbor=joined[other],back=(opposite+1)%3;
          if(!neighbor || neighbor.color!==color || (neighbor.edges&(1<<back)) || (masks && neighbor.masks))continue;
          // Extend only into an unmasked neighbor. The emitting triangle
          // keeps all its own clips. When both are clear use the wider
          // receiver so an acute sliver cannot pinch the overlap away.
          if(neighbor.masks || (!masks && projectedArea(face)>projectedArea(neighbor))){
            (neighbor.sharedPaint??=[])[back]=verts[i+(side+2)%3];
          }else (face.sharedPaint??=[])[side]=verts[opposite];
        }
      }
      if(material.userData.vehicleGlass)face.vehicleGlass=true;
      if(marks)marks(i,face);
      if(item.startingFaces)face.startingFace=item.startingFaces[i/3];
      contact(face);
      queue.push(face);
    };
    const map=mapInk && !panoramaFace && volume && !line && !item.vehicle && object.isMesh &&
      !material.transparent && !material.map && !material.alphaMap && !material.alphaTest &&
      (item.band==='near' || item.band==='middle');
    function shadow(p,q,r){
      const paint=parseInt(color.slice(1),16);
      const tint='rgb('+Math.round(25+.57*(paint>>16))+','+Math.round(64+.69*((paint>>8)&255))+','+Math.round(65+.67*(paint&255))+')';
      const face={d:(p.d+q.d+r.d)/3,p,q,r,color:tint,opacity:mapInk.opacity,item:mapItem};
      contact(face);queue.push(face);
    }
    for(let j=0;j<(groups?groups.count:2);j+=2){
      const stop=groups?groups.ranges[j+1]:end;
      for(i=groups?groups.ranges[j]:start;i<stop;i+=stride) {
        const rejected=!line && volume && !eyeFaceVisible(points[indices[i]],points[indices[i+1]],points[indices[i+2]],
          eyeOcclusion.eye,camera.position,material.side,item.mirrored);
        if(item.facePaint)color=item.facePaint[i/stride];
        if(map)shadowPrimitive(verts[indices[i]],verts[indices[i+1]],verts[indices[i+2]],w,h,mapInk,rejected,shadow);
        if(rejected)continue;
        visiblePrimitive(verts[indices[i]],verts[indices[i+1]],line?null:verts[indices[i+2]],w,h,emit,true);
      }
    }
  }

  // Keep the fill inside the union of the two matching triangles. Extend
  // one side at most a single sample into its neighbour before filling.
  function sharedSide(context,a,b,opposite,sample){
    if(opposite){
      const dx=b.x-a.x,dy=b.y-a.y,x=opposite.x-a.x,y=opposite.y-a.y;
      const area=Math.abs(dx*y-dy*x);
      if(area>0){
        const t=Math.min(1,sample*Math.hypot(dx,dy)/area);
        context.lineTo(a.x+t*x,a.y+t*y);context.lineTo(b.x+t*(x-dx),b.y+t*(y-dy));
      }
    }
    context.lineTo(b.x,b.y);
  }

  function paintPrimitive(context,f,padding=2,after,pitch=1) {
    const p=f.point;
    if(f.clip || f.masks){
      context.save();
      if(f.clip)context.clip(f.clip);
      if(f.masks){
        // Each eye mask includes the viewport exterior. Bound its raster
        // work to this triangle before intersecting those large paths.
        const third=f.r??f.q;
        const x=Math.min(f.p.x,f.q.x,third.x)-padding,y=Math.min(f.p.y,f.q.y,third.y)-padding;
        const right=Math.max(f.p.x,f.q.x,third.x)+padding,bottom=Math.max(f.p.y,f.q.y,third.y)+padding;
        context.beginPath();context.rect(x,y,right-x,bottom-y);context.clip();
        for(const path of f.masks)context.clip(path,'evenodd');
      }
    }
    if(f.vehicleRuns){
      const alpha=context.globalAlpha;
      if(f.vehicleGlass)context.globalAlpha=alpha*f.opacity;
      context.fillStyle=f.color;context.fill(f.vehicleRuns);
      if(f.vehicleGlass)context.globalAlpha=alpha;
    }else if(f.detail?.id){
      paintCharacterShell(context,f.detail,p,f.border?.halfW??f.r,f.border?.halfH??f.r,
        f.opacity??1,camera.matrixWorld.elements);
    }else if(f.shell){
      context.save();context.globalAlpha*=f.opacity;context.fillStyle=f.color;
      context.beginPath();context.moveTo(...f.shell[0]);
      for(let i=1;i<f.shell.length;i++)context.lineTo(...f.shell[i]);
      context.closePath();paintMarbleShell(context,f.actor,f.point,f.border,camera.matrixWorld.elements,f.detail);context.restore();
    }else if(f.tile) {
      textureTriangle(context,f.tile,f.p,f.q,f.r,f.seal);
    } else if(f.picture) {
      const bitmapLabel=locusText.isLabelCanvas(f.picture),smooth=context.imageSmoothingEnabled;
      if(bitmapLabel)context.imageSmoothingEnabled=false;
      if(f.rotation){
        context.save();context.translate(p.x,p.y);context.rotate(-f.rotation);
        context.drawImage(f.picture,-f.w/2,-f.h/2,f.w,f.h);context.restore();
      }else context.drawImage(f.picture,p.x-f.w/2,p.y-f.h/2,f.w,f.h);
      if(bitmapLabel)context.imageSmoothingEnabled=smooth;
    } else if(f.kind){
      drawGravyPickup(context,p.x,p.y,f.r,cameraBasis,f.kind);
    } else if(f.sphere){
      const marble=f.item.scopedMarble || (f.item.peer && !f.item.ghost && (mapId==='backup-strats' || Boolean(mountedJungle)));
      drawGravyAvatar(context,p.x,p.y,f.r,cameraBasis,null,f.color,f.item.centerField,false,1,undefined,
        marble?f.item.finish:undefined,marble?camera.matrixWorld.elements:undefined);
    } else if(p) {
        context.fillStyle=f.color;context.beginPath();context.arc(p.x,p.y,f.r,0,Math.PI*2);context.fill();
    } else {
      context.globalAlpha=f.opacity;context.beginPath();context.moveTo(f.p.x,f.p.y);
      if(f.r && f.sharedPaint && pitch===1 && !f.surfaceBands){
        sharedSide(context,f.p,f.q,f.sharedPaint[0],padding*.5);
        sharedSide(context,f.q,f.r,f.sharedPaint[1],padding*.5);
        sharedSide(context,f.r,f.p,f.sharedPaint[2],padding*.5);
      }else{
        context.lineTo(f.q.x,f.q.y);
        if(f.r)context.lineTo(f.r.x,f.r.y);
      }
      if(f.r) {
        context.closePath();context.fillStyle=f.color;context.fill();
      }
      else {context.strokeStyle=f.color;context.stroke();}
      context.globalAlpha=1;
    }
    if(after)after(f,pitch,true);
    if(f.clip || f.masks)context.restore();
  }

  function paintQueue(context,queue) {
    queue.sort((a,b)=>b.d-a.d);
    for(const f of queue)paintPrimitive(context,f);
  }

  // A one-texel sphere can straddle four cells without covering any of their
  // centres. Integrate the already-clipped sprite, including alpha, over its
  // coarse cells. Each sprite occupies at most a few dozen cells on this path.
  function paintSmallBillboard(f,sx,sy){
    if(!f.point || !f.r)return false;
    const half=f.r*1.125;
    if(2*half*Math.max(sx,sy)>4)return false;
    const x=Math.floor((f.point.x-half)*sx),y=Math.floor((f.point.y-half)*sy);
    const width=Math.ceil((f.point.x+half)*sx)-x,height=Math.ceil((f.point.y+half)*sy)-y;
    if(!width || !height)return true;
    if(!coverageImage){
      coverageImage=canvas.ownerDocument.createElement('canvas');coverageImage.width=coverageImage.height=40;
      coverageContext=coverageImage.getContext('2d',{willReadFrequently:true});
      integratedImage=canvas.ownerDocument.createElement('canvas');integratedImage.width=integratedImage.height=5;
      integratedContext=integratedImage.getContext('2d');
    }
    const samples=8,sw=width*samples,sh=height*samples;
    coverageContext.resetTransform();coverageContext.clearRect(0,0,sw,sh);
    coverageContext.setTransform(sx*samples,0,0,sy*samples,-x*samples,-y*samples);
    paintPrimitive(coverageContext,f,2/Math.min(sx,sy));
    const high=coverageContext.getImageData(0,0,sw,sh).data;
    const integrated=integratedContext.createImageData(width,height);
    integrateBillboardCells(high,integrated,samples);
    integratedContext.putImageData(integrated,0,0);
    centerContext.save();centerContext.imageSmoothingEnabled=false;
    centerContext.drawImage(integratedImage,0,0,width,height,x/sx,y/sy,width/sx,height/sy);
    centerContext.restore();return true;
  }

  // Hold disjoint patches until something must paint over them. Overlapping
  // pixels retain painter order across opaque surfaces and glass.
  function fieldScale(pitch,referenceRatio,out){
    const t=Math.min(1,(pitch-1)/.125),blend=t*t*(3-2*t);
    return out+(referenceRatio/pitch-out)*blend;
  }
  const surfaceHistory=[];
  let cutPath=null;
  function paintFields(queue,w,h,referenceRatio,corePitch,inspecting,focalPixels) {
    const budget=centerBufferSize(w*referenceRatio,h*referenceRatio);
    const gutter=centerSoftEdges()?1:0;
    const outX=surface.width/w,outY=surface.height/h;
    queue.sort((a,b)=>b.d-a.d);
    const pending=new Map();
    function overlaps(a,b){
      return a.left<b.right && a.right>b.left && a.top<b.bottom && a.bottom>b.top;
    }
    function footprint(f,pad){
      if(f.point){
        const dx=f.border?.halfW??f.r*2,dy=f.border?.halfH??f.r*2;
        return {left:f.point.x-dx-pad,right:f.point.x+dx+pad,top:f.point.y-dy-pad,bottom:f.point.y+dy+pad};
      }
      const third=f.r??f.q;
      return {left:Math.min(f.p.x,f.q.x,third.x)-pad,right:Math.max(f.p.x,f.q.x,third.x)+pad,
        top:Math.min(f.p.y,f.q.y,third.y)-pad,bottom:Math.max(f.p.y,f.q.y,third.y)+pad};
    }
    function outlined(f){return focalPixels && (f.markContour?.path || f.edges || (f.sphere && !f.item.ghost && !f.kind));}
    function contour(f,pitch,masked=false){
      if(outlined(f))paintOutline(ctx,f,pitch,focalPixels,referenceRatio,masked);
    }
    // Stroke the translucent marks in their existing color batch. Forcing
    // a separate native-ink flush here would reorder intersecting glass.
    function markAtSource(f,pitch,masked){
      if(outlined(f))paintOutline(centerContext,f,pitch,focalPixels,referenceRatio,masked);
    }
    function flush(batch){
      pending.delete(batch.key);
      // Enter from the rounded drawing buffer's exact grid before moving
      // to the authored Center reference ratio.
      const sx=fieldScale(batch.pitch,referenceRatio,outX),sy=fieldScale(batch.pitch,referenceRatio,outY);
      if(!gutter && sameNearestGrid(sx,sy,outX,outY,w,h)){
        // Rasterize at the original source transform. The nearest blit would
        // copy each resulting texel to exactly the pixel already beneath it.
        ctx.save();
        if(batch.clip)ctx.clip(batch.clip);
        ctx.setTransform(sx,0,0,sy,0,0);
        for(const {f} of batch.items)paintPrimitive(ctx,f,2/Math.min(sx,sy),contour,batch.pitch);
        ctx.restore();return;
      }
      if(centerImage.width!==budget.width+2*gutter || centerImage.height!==budget.height+2*gutter){
        centerImage.width=budget.width+2*gutter;centerImage.height=budget.height+2*gutter;
      }
      const x0=Math.max(0,Math.floor(batch.left*sx)),y0=Math.max(0,Math.floor(batch.top*sy));
      const x1=Math.min(Math.ceil(w*sx),Math.ceil(batch.right*sx)),y1=Math.min(Math.ceil(h*sy),Math.ceil(batch.bottom*sy));
      if(batch.clip){ctx.save();ctx.clip(batch.clip);}
      ctx.imageSmoothingEnabled=Boolean(gutter);
      const tileX=Math.floor(x0/budget.width)*budget.width,tileY=Math.floor(y0/budget.height)*budget.height;
      for(let y=tileY;y<y1;y+=budget.height)for(let x=tileX;x<x1;x+=budget.width){
        const dx=Math.max(x0-x,0),dy=Math.max(y0-y,0);
        const width=Math.min(x1-x,budget.width)-dx,height=Math.min(y1-y,budget.height)-dy;
        if(width<=0 || height<=0)continue;
        const tile={left:(x-gutter)/sx,top:(y-gutter)/sy,right:(x+budget.width+gutter)/sx,bottom:(y+budget.height+gutter)/sy};
        const sw=width+2*gutter,sh=height+2*gutter;
        centerContext.resetTransform();centerContext.clearRect(dx,dy,sw,sh);
        centerContext.setTransform(sx,0,0,sy,gutter-x,gutter-y);
        for(const entry of batch.items)if(overlaps(tile,entry.area)){
          if(gutter && paintSmallBillboard(entry.f,sx,sy))continue;
          paintPrimitive(centerContext,entry.f,2/Math.min(sx,sy),entry.f.markContour?markAtSource:undefined,batch.pitch);
        }
        if(gutter){
          // Bilinear reconstruction reads the neighbouring texel. Paint it on
          // both tiles, then give each destination pixel exactly one owner.
          const left=Math.ceil((x+dx)*outX/sx-.5),top=Math.ceil((y+dy)*outY/sy-.5);
          const right=Math.ceil((x+dx+width)*outX/sx-.5),bottom=Math.ceil((y+dy+height)*outY/sy-.5);
          ctx.save();ctx.beginPath();ctx.rect(left/outX,top/outY,(right-left)/outX,(bottom-top)/outY);ctx.clip();
        }
        ctx.drawImage(centerImage,dx,dy,sw,sh,(x+dx-gutter)/sx,(y+dy-gutter)/sy,sw/sx,sh/sy);
        if(gutter)ctx.restore();
      }
      ctx.imageSmoothingEnabled=true;
      if(batch.outlined)for(const {f} of batch.items)if(!f.markContour)contour(f,batch.pitch);
      if(batch.clip)ctx.restore();
    }
    function paintAtPitch(f,pitch,clip,plane){
      const key=clip??pitch;
      if(pitch===1 && !clip && !pending.size){paintPrimitive(ctx,f,2,contour);return;}
      const area=footprint(f,2*pitch/referenceRatio);
      for(const other of pending.values()){
        // Finish native ink before another face can cover the same cells.
        // Disjoint contours still share the original coarse raster pass.
        const pendingInk=other.key===key?other.outlined:!plane || plane!==other.plane;
        if(pendingInk && overlaps(area,other))flush(other);
      }
      if(pitch===1){
        if(clip){ctx.save();ctx.clip(clip);}
        paintPrimitive(ctx,f,2,contour);
        if(clip)ctx.restore();
        return;
      }
      let batch=pending.get(key);
      if(!batch){
        batch={key,pitch,clip,plane,...area,items:[]};
        pending.set(key,batch);
      }else{
        batch.left=Math.min(batch.left,area.left);batch.right=Math.max(batch.right,area.right);
        batch.top=Math.min(batch.top,area.top);batch.bottom=Math.max(batch.bottom,area.bottom);
      }
      batch.outlined ||= !f.markContour && Boolean(outlined(f));
      batch.items.push({f,area});
    }
    const paintOrder=mountedJungle?.lineup?.seats?.length?orderStartingFaces(queue,w,h,volume.origin,camera.position):queue;
    let painted=0;
    for(const target of queue){
      // A mixed-resolution face still has exactly one position in picking
      // and painter order. Its disjoint masks apply at destination resolution.
      if(target.item!==mapItem && ((!target.point && target.r) || (target.picture && target.item.id) || (inspecting && target.point && target.r)))targets.push(target);
      const f=paintOrder[painted++];
      if(f.surfaceBands){
        for(const band of f.surfaceBands)paintAtPitch(f,band.pitch,band.clip,f.surfacePlane);
      }else paintAtPitch(f,f.surfacePitch??(f.item?.centerField ? f.item.centerPitch??corePitch : 1));
    }
    for(const batch of pending.values())flush(batch);
    if(centerRasterMode()==='native' && (centerImage.width>1 || centerImage.height>1)){
      centerImage.width=1;centerImage.height=1;
    }
  }

  function draw(state,options={}) {
    if(!state?.map||!state.actor) return;
    courseCamera.selectMap(state.map);
    const space=courtSpace(state.map),residency=space?.courtyardResidency;
    const layout=state.map.room?.signature ?? state.map.worldLayout?.signature;
    const shared=state.map.sharedJungle;
    if(!!builtFoundation!==isWorldFoundation(state.map) || builtFoundation?.changed(state.devices) ||
       mountedJungle!==shared || (!shared && mapId!==state.mapId) || builtEdition!==graphicsEdition())build(state,options.cabinetStills);
    else if(roomSignature!==layout || plateLayout!==space?.plates){
      if(!state.map.waitRoom && courtyardStage?.refresh(priorResidency,state.map.worldLayout,space,updateCities)){
        priorResidency=residency;roomSignature=layout;plateLayout=space.plates;dirty=true;
      }else build(state,options.cabinetStills);
    }
    if(state.map.ratWorld&&worldStage?.userData.ratFrame?.())dirty=true;
    const trial=!shared || (!state.map.waitRoom && state.ratRaceActive===true);
    const exteriorOn=!shared || !trial || state.raceExteriorVisible!==false;
    if(trial!==trialVisible || exteriorOn!==exteriorVisible || mapId!==state.mapId)dirty=true;
    trialVisible=trial;exteriorVisible=exteriorOn;mapId=state.mapId;
    const inspecting=Boolean(options.newsroomExpanded);
    if(!inspecting)lensState.setCinematic(!options.scoped && (state.actor.eyeManeuver || options.openingCamera),options.openingCamera);
    const carLens=drivingLens(state,options);
    const {view,zoom}=options.newsroomExpanded?{view:'first',zoom:1}:carLens??state.demoCamera??lensState;
    const sightline=state.demoCamera?.sightline??followHeight.sightline;
    const optic=options.opticalEye;
    const dock=optic?.dock===true;
    const source=optic && !optic.fromLens?optic:state.actor;
    const a=optic || inspecting || comparison.active()?source:pixelPose(source);
    const shell=hasMarbleShell(state.map) && !optic && !comparison.active() && !inspecting?
      marbleMotion(source,a,state.arrival):a;
    const smooth=cameraSmoothing();
    if(a!==source)state={...state,actor:a};
    const w=optic?canvas.width:canvas.clientWidth,h=optic?canvas.height:canvas.clientHeight;
    if(!w||!h)return;
    const now=performance.now();
    if(!optic && !options.compareFrame && !options.wakeMap && !dirty && mapVisible===Boolean(options.drawMap) && now-lastDraw<1000/24)return;
    frameVertices=opaqueFaces=transparentFaces=texturedFaces=0;
    mapVisible=Boolean(options.drawMap);
    const frameGap=options.displayGap??(now-lastDraw);
    dirty=false;lastDraw=now;
    if(!inspecting && arrival!==state.arrival){
      arrival=state.arrival;
      if(!courseCamera.takeReturnPose(state.mapId) && !state.map.cabinetExhibit)
        yaw=state.map.space || state.map.room?bearing(a)+Math.PI:.32;
    }
    const bodyLook=!optic && Boolean(state.map.space || state.map.room || state.map.depthCourse) &&
      state.mode==='play' && !['director','free'].includes(view);
    if(bodyLook && !carLens && !inspecting){
      yaw=eyeHeading(a)+Math.PI;
      pitch=-(a.lookPitch??0);
    }
    if(state.demoCamera && view!=='director' && !inspecting){
      yaw=state.demoCamera.yaw;pitch=state.demoCamera.pitch;
    }
    center.set(a.x,-a.y+31,a.z||0);
    const frameYaw=inspecting?eyeHeading(a)+Math.PI:carLens?.yaw??yaw;
    const framePitch=inspecting?-(a.lookPitch??0):carLens?.pitch??pitch;
    const dist=view==='close'?205:view==='wide'?490:325;
    const followLift=defaultFollowLift(dist,52,zoom,31);
    camera.userData.levelFollowDepth=dist;
    const levelFollow=!optic && hasFollowHeight(view) && sightline!=='elevated';
    const orbitPitch=optic || levelFollow?framePitch:followHeight.orbitPitch(view,zoom,framePitch,dist,followLift);
    const cp=Math.cos(orbitPitch), sy=Math.sin(frameYaw), cy=Math.cos(frameYaw);
    const tracking=!optic && view==='director';
    camera.aspect=w/h;camera.fov=tracking?cinematicFov(w/h):inspecting?(state.newsroomFov??52):52;camera.updateProjectionMatrix();
    if(!tracking && !carLens)cinema.observe(a);
    let viewYaw=frameYaw;
    if(optic){
      camera.fov=optic.fov;camera.updateProjectionMatrix();
      camera.position.set(optic.x,16-optic.y,optic.z);
      center.copy(camera.position).add(direction.set(optic.lookX,optic.lookY,optic.lookZ));
      viewYaw=Math.atan2(-optic.lookX,-optic.lookZ);
    }else if(view==='free'){
      viewYaw=observer.frame(camera,center,a,w,h,zoom,visionWallRadius(state.map),options.overviewRatio,smooth);
    }else if(view==='first'){
      camera.position.set(a.x,-a.y+(inspecting?16:avatarCrownHeight),a.z||0);
      center.copy(camera.position).add(direction.set(-sy*cp,-Math.sin(framePitch),-cy*cp));
    }else if(tracking) {
      shot=carLens ? carShot(carLens,camera,center,state.map,w/h)
        : cinema.frame(camera,center,state,slotsByMap[mapId],Boolean(options.openingCamera),w/h);
      viewYaw=Math.atan2(camera.position.x-center.x,camera.position.z-center.z);
    }else{
      if(hasFollowHeight(view))center.y=16-a.y+(levelFollow?16:followLift);
      camera.position.copy(center).add(direction.set(sy*cp,Math.sin(orbitPitch),cy*cp).multiplyScalar(dist));
    }
    if(optic?.up){camera.up.copy(optic.up);camera.lookAt(center);}
    else if(inspecting)aimNewsroom(center,viewYaw);
    else aimCamera(center,viewYaw,tracking?shot.id:null);
    if(bodyLook && !carLens && a.lookRoll)camera.rotateZ(-a.lookRoll);
    zoomAnchor.set(a.x,-a.y+16,a.z||0);
    overviewProgress=undefined;
    if(!hasFollowHeight(view) || inspecting || options.program || optic)camera.userData.followShell=null;
    if(!optic){
      if(view==='director')zoomAbout(camera,center,carLens || shot.adjustable?zoom:1);
      else if(hasFollowHeight(view)){
        const frame=!inspecting && !options.program?{zoom,arm:dist,advance:0,lift:center.y-zoomAnchor.y,
          neutralPitch:levelFollow?0:followHeight.orbitPitch(view,zoom,0,dist,followLift),sightline}:null;
        if(frame && zoom<.25)stabilizeFollowFrame(camera,zoomAnchor,{...frame,zoom:1});
        if(frame?.sightline==='shoulder' && zoom<=1)shoulderZoomPivot(camera,zoomAnchor);
        else if(zoom>1 || levelFollow)zoomAnchor.y=avatarCrownHeight-a.y;
        overviewProgress=pullBackToOverview(camera,zoomAnchor,zoom,w/h,visionWallRadius(state.map),a,options.overviewRatio,dist);
        zoomAnchor.set(a.x,16-a.y,a.z||0);
        if(frame)stabilizeFollowFrame(camera,zoomAnchor,frame);
      }
    }
    if(!optic && !inspecting && !options.program && (view==='first' || hasFollowHeight(view)))
      applyNearEndpoint(camera,zoom,followHeight.nearEndpoint,state.equipment?.barrel);
    if(smooth && !carLens && !courseCamera.framing)applyCameraFraction(camera,source,a,view,tracking);
    followDrivingTarget(carLens,camera,center,a);
    // Use the same close stop for Inside and the ordinary first-person lens.
    const closeRail=!optic && options.drawMap && !inspecting && !options.program &&
      (view==='first' || hasFollowHeight(view) && zoom>secondViewZoom)?
      {arm:dist,advance:0,lift:sightline==='elevated'?31:16,
        neutralPitch:sightline==='elevated'?followHeight.orbitPitch('follow',secondViewZoom,0,dist,31):0,
        sightline}:null;
    setSecondViewEye(camera,zoomAnchor,closeRail,followHeight.nearEndpoint,state.equipment?.barrel);
    const opticalEye=optic || (!carLens && !inspecting && atAvatarEye(view,zoom))?camera.position:null;
    if(optic && !optic.fromLens)volume.update(a,state.map,null,Math.asin(optic.lookY));
    else volume.update(a,state.map,undefined,a.lookPitch??0,a.lookRoll??0,undefined,16,opticalEye);
    volume.setWorldNear(-a.y,bodyLook && !inspecting && !optic && !options.program);
    setAvatarClip(camera,volume.origin.x,volume.origin.y,volume.origin.z,visionWallRadius(state.map),volume.rearDeck);
    if(!optic && !options.compareFrame)bounceLighting.frame(state.map,worldStage,camera,now,options.displayGap,state.mode==='demo');
    options.observeCabinet?.(state,camera,canvas.clientHeight);
    viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    if(optic)opticSlice.setFromProjectionMatrix(viewProjection);
    cameraBasis=opticalBasis(camera);
    androidView?.frame(camera,volume.origin,canvas,state.mapId,(ray,object,hit,x,y)=>{
      const location=pickClient(x,y,'android');
      if(!location || location.object!==object)return false;
      hit.uv.set(location.u,1-location.v);
      return true;
    });
    const m=viewProjection.elements;
    const projectAt=(p,near)=>{
      const x=p.x,y=p.y,z=p.z,d=m[3]*x+m[7]*y+m[11]*z+m[15];
      return screenPoint((d+m[0]*x+m[4]*y+m[8]*z+m[12])*w/2,
        (d-m[1]*x-m[5]*y-m[9]*z-m[13])*h/2,d,near);
    };
    let projectOccluders=false;
    const project=p=>{
      const at=projectAt(p,camera.near);
      const field=projectOccluders?volume.environment:volume;
      at.wx=p.x;at.wy=p.y;at.wz=p.z;at.volume=field;
      if(projectOccluders && !dock)at.eyeOcclusion=eyeOcclusion;
      at.core=volume.insideCore(p);at.inside=field.containsField(p);
      return at;
    };
    const focal=h/2/Math.tan(camera.fov*Math.PI/360);
    const focalPixels=focal*worldPixelRatio(w,h,globalThis.devicePixelRatio);
    const sphereOnly=!optic && comparison.active();
    const capturePair=!optic && !sphereOnly && typeof options.compareFrame==='function';
    const ratFollow=state.ratRaceActive && state.ratLens?.layer==='avatar' &&
      !state.ratLens.pane && state.demoCamera?.view==='follow';
    const inWorld=Boolean((options.projection || ratFollow) && options.blindOpacity>0 && !optic && !sphereOnly && !capturePair);
    mapInk=null;
    if(inWorld && camera.position.distanceToSquared(volume.origin)>.01){
      const factor=middle/volume.radiusMetres();
      const planes=volume.planes.map(plane=>{
        const p=plane.clone();
        p.constant+=plane.distanceToPoint(volume.origin)*(factor-1);
        return p;
      });
      const deck=deckShadow(camera.position),floor=volume.environment.floorShadows;
      mapInk={planes,opacity:.42*options.blindOpacity,shadows:deck?[...floor,deck]:floor};
    }
    drawContours=!optic && !sphereOnly && !capturePair;
    let queue=[],usingSource=sphereOnly,closeCar,referenceCar;
    const observed=new Set(),resolvedHandoffs=new Set(),handoffs=[];targets=[];surveyBodies=[];surveyByX=null;surveyMaxRadius=0;surveyPass++;surveySelection=state.selectedDeviceId;
    function enqueueTrails(){
      if(androidView?.root.visible){
        // WebGL mounts Android objects outside the avatar depth pass. Keep the
        // same field clips and camera depth order without casting eye shadows
        // onto the recorder, recorded trail or atlas.
        const projectAndroid=p=>{
          const at=project(p);
          at.eyeOcclusion=undefined;
          return at;
        };
        for(const item of androidView.softwareItems(facePaint))enqueue(item,projectAndroid,focal,w,h,queue);
      }
      if(state.commaRoad)forEachCommaRoadSegment(state.commaRoad.actor,state.commaRoad.preview,(first,last,color)=>{
        const tint='#'+color.toString(16).padStart(6,'0');
        visiblePrimitive(project(first),project(last),null,w,h,(p,q)=>queue.push({p,q,d:(p.d+q.d)/2,
          color:tint,opacity:1,item:{centerField:false}}));
      });
      if(state.web?.mode==='swing' || state.web?.mode==='zip'){
        const anchor=state.web.anchor,start=new T.Vector3(a.x,16-a.y,a.z),end=new T.Vector3(anchor.x,-anchor.y,anchor.z);
        // Short segments depth-sort with foreground terrain in the Canvas renderer.
        let prev=project(start);
        for(let i=1;i<=12;i++){
          const next=project(direction.lerpVectors(start,end,i/12));
          visiblePrimitive(prev,next,null,w,h,(p,q)=>queue.push({p,q,d:(p.d+q.d)/2,color:'#ffe5cb',opacity:1,item:{centerField:false}}));
          prev=next;
        }
      }
    }
    body=fieldObserver(a);
    body.halfAngle=Math.PI;
    const secondary=options.program ? state.observationAvatar : scope;
    mapScope=secondary?.mapId===mapId ? (optic || comparison.active()?secondary:pixelPose(secondary)) : null;
    const displayedPeers=distantActors.update(options.peers??state.peers??[],state.peerSpace??mapId,state.tick,state.actor,
      middle*unit,optic?(options.sampledOccupants??{}):null,mapScope,state.peerExits,exteriorVisible);
    const primary=opticalEye?fieldObserver(a,volume.origin):body;
    primary.halfAngle=Math.PI;
    const observers=mapScope?[primary,fieldObserver(mapScope)]:[primary];
    const origins=observers.map(p=>new T.Vector3(p.x*unit,p.y*unit,p.z*unit));
    const opticalDepth=p=>m[3]*p.x+m[7]*p.y+m[11]*p.z+m[15];
    const observerDepths=origins.map(opticalDepth);
    const referenceRatio=worldPixelRatio(w,h,globalThis.devicePixelRatio);
    const corePitches=optic?[]:observerDepths.map(depth=>centerPixelPitch(w*referenceRatio,h*referenceRatio,
      camera.projectionMatrix.elements[5],depth,centerDistance*unit));
    if(!optic)panorama.begin(origins,camera);
    updateActivity?.(state.worldActivity?.completedGates||0,state.worldActivity,state.actor);
    updateArcade?.(state.arcadeRide);
    updateTutorial?.(state.tutorialFrame);
    updateBonus?.(state,options.reducedMotion?0:Math.floor(state.tick/4)/30);
    updateAxiom?.();
    updateNewsroom?.(options);
    if(world(state))updateCities?.();
    drawHousing?.(state.housing);
    const nearest=new T.Vector3();
    counts={near:0,middle:0,far:0,hidden:0};
    function record(item) {
      if(observed.has(item.key))return;
      observed.add(item.key);
      const entry=cabinets.get(item.id)??item;
      if(entry.surveyPass===surveyPass)return;
      entry.surveyPass=surveyPass;
      const root=entry.cabinetRoot??entry.object;
      if(root)surveyEntries.set(root,entry);
      else surveyBodies.push(entry);
    }
    function classify(item) {
      if(optic){
        item.band=undefined;
        if(!opticSlice.intersectsBox(item.bounds) || (item.object && !borders.admits(item.object)))return;
        // The optical image reads the current source triangles and body poses.
        // Never substitute a cached face or composite the low-resolution core.
        item.centerField=false;
        enqueue(item,project,focal,w,h,queue);
        return;
      }
      let distance=Infinity,owner=0;
      for(let index=0;index<observers.length;index++) {
        item.bounds.clampPoint(origins[index],nearest).multiplyScalar(1/unit);
        const range=observedDistance(nearest,observers[index]);
        if(range<distance){distance=range;owner=index;}
      }
      if(!item.local && !(capturePair && usingSource))record(item);
      if(!Number.isFinite(distance)){item.band='hidden';counts.hidden++;return;}
      if(distance>=middle){
        item.band='far';counts.far++;
        const visible=!item.object || borders.admits(item.object);
        const canProjectImage=!usingSource && !item.sphere && !eyeOcclusion.active && !item.object?.isMesh &&
          farImageFits(focalPixels,distance*unit,panorama.baseline(owner),panorama.farResolution()||192) &&
          farBoundsInsideField(item.bounds,volume);
        if(!canProjectImage){
          if(visible){
            item.centerField=false;
            enqueue(item,project,focal,w,h,queue);
          }
        }else{
          if(item.archiveLabel && item.staticKey===undefined && typeof createImageBitmap==='function'){
            item.staticKey=landmarkLabelKey(item.object,item.archiveLabel);
          }
          panorama.include(owner,item);
          if(visible)handoffs.push(item);
        }
        return;
      }
      if(distance<centerDistance){item.band='near';counts.near++;}
      else{item.band='middle';counts.middle++;}
      if(item.object && !borders.admits(item.object))return;
      item.centerField=!usingSource && distance<centerDistance;
      if(item.centerField){
        // Preserve the Locus cells on lesson titles just like the open chart.
        // Keep the same field, clip, projected rectangle and painter order.
        const data=item.object?.userData;
        item.centerPitch=data?.newsroomDetail || data?.tutorialRoomTitle?1:centerRasterPitch(corePitches[owner],distance/centerDistance);
        item.surfaceOwner=null;
        if(item.object && item.centerPitch>1){
          const {min,max}=item.bounds,origin=origins[owner],radius=centerDistance*unit;
          const farX=Math.max(Math.abs(min.x-origin.x),Math.abs(max.x-origin.x));
          const farY=Math.max(Math.abs(min.y-origin.y),Math.abs(max.y-origin.y));
          const farZ=Math.max(Math.abs(min.z-origin.z),Math.abs(max.z-origin.z));
          const farPitch=centerRasterPitch(corePitches[owner],Math.hypot(farX,farY,farZ)/radius);
          if(farPitch!==item.centerPitch)item.surfaceOwner=owner;
        }
      }
      enqueue(item,project,focal,w,h,queue);
    }
    for(const mesh of movingMeshes.values())mesh.visible=false;
    for(const p of state.mobilePlates??[]){
      const mesh=movingMeshes.get(p.id);if(!mesh)continue;
      mesh.visible=p.hp>0;mesh.position.set(p.x,-p.floor-p.thickness/2,p.z);mesh.material.color.setHex(plateTint(p));
    }
    insetAnchor=avatarScreenAnchor(camera,zoomAnchor,w,h,view==='first');
    physicalFootprint=options.drawMap && hasFollowHeight(view) && zoom>1 && zoom<5
      ? avatarScreenFootprint(camera,zoomAnchor,w,h):null;
    const campaignSubject=traveler.update(state.actor,optic?'first':view,zoom);
    const bonusSubject=bonusTraveler.update(state,optic?'first':view,zoom);
    const subject=bonusSubject || campaignSubject;
    const eyeOpacity=optic?0:avatarEyeOpacity(state,view,camera,zoomAnchor,zoom);
    let detail;
    if(!optic && !mapScope && !options.scoped && !sphereOnly && !capturePair && !options.program && !inspecting &&
       !carLens && (!state.ratLens || ratFollow) && hasMarbleShell(state.map)){
      if(!subject && shellWorld(state,options)){
        detail=shellDisplay??=createShellDisplay(T,own,true);
        detail.begin(camera,centerDistance*unit);
      }
    }
    let eyeShell=null;
    function collectWorld(){
      try{collectItems();}finally{borders.restore();}
    }
    function collectItems(){
      if(exteriorVisible)for(const [id,cabinet] of cabinets){
        const lod=cabinet.cabinetRoot.cabinetLod;
        cabinet.cabinetRoot.selectCabinetBody(a,(optic && !dock)||usingSource?Infinity:lodDistance(lod.key,lod.defaultMetres)*unit,mapScope,usingSource);
        cabinet.cabinetRoot.selectCabinetGlass(id===state.selectedDeviceId);
        cabinet.cabinetRoot.userData.liveFeed=Boolean(options.screenFeed && options.screenFeedRevision?.(id)!=='');
      }
      const switchDistance=(optic && !dock) || usingSource?()=>Infinity:lodDistance;
      environmentProxies.prepare(usingSource?[]:origins,camera,focalPixels,switchDistance);
      borders.refresh(origins,optic || usingSource?0:centerDistance*unit);
      borders.view(camera,w,h,false,volume);
      eyeOcclusion.reset(volume.origin.x,volume.origin.y,volume.origin.z,zoomAnchor);
      const scopeAtEye=optic && camera.position.distanceToSquared(volume.origin)<1e-12;
      const frameItems=[],live=[];
      tileOrigin.set(a.x,16-a.y,a.z??0);
      if(opticalEye)tileEye.copy(opticalEye);else tileEye.set(a.x,avatarCrownHeight-a.y,a.z??0);
      tiles?.prepare(tileOrigin,tileEye,centerDistance*unit,middle*unit,panorama.farResolution(),
        !optic && !usingSource && !capturePair && !mapScope && (!shared || exteriorVisible),
        keepDonutWhole(view,zoom,options,carLens,camera.position.distanceToSquared(volume.origin)>.01,state),Boolean(carLens));
      tiles?.forEachLocal((mesh,ids,group)=>live.push(localMesh(mesh,ids,group)));
      for(const item of live.length?[...all,...live]:all) {
        const {object,id}=item;
        // Reject hidden layers before occlusion, picking, minimap and panorama collection.
        if(shared && (item.jungleLayer ? item.jungleLayer==='trial' && !trialVisible : !exteriorVisible))continue;
        if(item.jungleLayer==='trial'&&state.ratLens?.challenge&&(state.ratLens.level!==1||state.ratLens.road))continue;
        if (!object.visible || !object.material.visible || (scopeAtEye && !borders.admits(object))) continue;
        let shown=true;
        for(let p=object.parent;p && shown;p=p.parent)shown=p.visible;
        if(!shown)continue;
        if(tiles?.owns(object)){record(item);continue;}
        frameItems.push(item);
        const env=object.environmentLod;
        if(env && !tiles?.contains(object)){
          const distance=Math.min(...origins.map(origin=>item.bounds.distanceToPoint(origin)))/unit;
          const active=(item.terrainLod??environmentProxies).select(object,distance,switchDistance(env.key,env.defaultMetres),camera,focalPixels);
          if(active && item.proxyShape?.geometry!==env.bake.geometry){
            const g=object.geometry,pos=g.attributes.position;
            const points=Array.from({length:pos.count},(_,i)=>new T.Vector3().fromBufferAttribute(pos,i).applyMatrix4(object.matrixWorld));
            const indices=g.index?.array??points.map((_,i)=>i);
            item.proxyShape={points,indices,geometry:g,facePaint:facePaint(object,indices)};
          }
          const shape=active?item.proxyShape:item.sourceShape;
          if(item.points!==shape.points){Object.assign(item,shape);item.occludingFaces=null;}
        }
        if (item.worldPose && !item.worldPose.equals(object.matrixWorld)) {
          item.worldPose.copy(object.matrixWorld);
          item.mirrored=object.matrixWorld.determinant()<0;
          if (object.isSprite) {
            item.center.setFromMatrixPosition(object.matrixWorld);
            item.scales.setFromMatrixScale(object.matrixWorld);
          }else {
            item.center.copy(object.geometry.boundingSphere.center).applyMatrix4(object.matrixWorld);
            const updatePoints=(points,geometry)=>{
              const attribute=geometry.getAttribute('position');
              for(let i=0;i<points.length;i++)points[i].fromBufferAttribute(attribute,i).applyMatrix4(object.matrixWorld);
            };
            updatePoints(item.points,object.geometry);
            if(env && item.sourceShape.points!==item.points)updatePoints(item.sourceShape.points,env.geometry);
            if(env && item.proxyShape && item.proxyShape.points!==item.points)updatePoints(item.proxyShape.points,item.proxyShape.geometry);
            if(item.renderDetail)updatePoints(item.renderDetail.points,object.workshopLod.detail);
          }
          if(item.lastYaw!==undefined)item.lastYaw=object.rotation.y;
        }
        if(object.glassLod){
          const range=mapScope?Math.min(item.bounds.distanceToPoint(origins[0]),item.bounds.distanceToPoint(origins[1])):
            item.bounds.distanceToPoint(origins[0]);
          selectGlass(object,optic && !dock?0:range,comparison.configured.center*unit,comparison.configured.outer*unit);
        }
        const material=object.material;
        const map=material.map;
        item.revision=material.color.getHex()+','+(material.opacity??1)+','+(map?.version??0);
        if(object.bounceLightBake)item.revision+=','+object.bounceLightBake.key;
        if(item.lightingBake!==object.bounceLightBake){
          item.facePaint=facePaint(object,item.indices);
          item.lightingBake=object.bounceLightBake;
        }
        if(item.renderDetail){
          const lod=object.workshopLod,range=lodDistance(lod.key,lod.defaultMetres??WORKSHOP_DETAIL_METRES)*unit;
          item.useWorkshopDetail=!usingSource && (Boolean(optic && !dock) || origins.every(origin=>item.bounds.distanceToPoint(origin)>=range));
          object.userData.renderLodVariant=item.useWorkshopDetail?'detail':'base';
          item.revision+=item.useWorkshopDetail?',detail':',base';
        }
        if(item.lastPosition)item.revision+=','+item.center.toArray().join(',');
        if(item.lastYaw!==undefined)item.revision+=','+item.lastYaw;
        if(object.userData.cabinetScreen) {
          item.screenOptions=options;
          const revision=options.screenFeedRevision ? options.screenFeedRevision(id) :
            (options.screenSource?.currentTime ?? (options.screenFeed || options.screenSource ? Math.floor(now/500) : ''));
          item.revision+=','+revision;
        }
        const depthMaterial=env?.active?env.material:material;
        if(!dock && object.isMesh && !depthMaterial.transparent && depthMaterial.opacity===1 && depthMaterial.depthWrite && !depthMaterial.alphaMap && !depthMaterial.alphaTest){
          const shape=item.useWorkshopDetail?item.renderDetail:item;
          const {points,indices}=shape;
          shape.occludingFaces??=canvasOccludingFaces(points,indices);
          const rear=volume.planes[0];
          for(const face of shape.occludingFaces){
            if(face.every(index=>rear.distanceToPoint(points[index])<0))continue;
            eyeOcclusion.add(points[face[0]],points[face[1]],points[face[2]],material.side,item.mirrored,points[face[3]],volume.environment.near);
          }
        }
      }
      projectOccluders=true;
      enqueueTrails();
      for(const item of frameItems)classify(item);
      function ball(actor,color,radius,key,sphere=false,height=radius,kind,peer=false) {
        if(!actor)return;
        const center=new T.Vector3(actor.x,-actor.y+height,actor.z||0);
        const bounds=new T.Box3(center.clone().addScalar(-radius),center.clone().addScalar(radius));
        if(!optic && !usingSource && origins.some(origin=>bounds.distanceToPoint(origin)<centerDistance*unit)){
          const cell=pixelPose(actor);
          center.set(cell.x,-cell.y+height,cell.z??0);
          bounds.set(center,center).expandByScalar(radius);
        }
        const marble=peer && world(state) && !usingSource && !actor.ghost;
        const finish=marble?peerFinish(actor):undefined;
        const item={ball:true,key,center,bounds,radius,color,sphere,kind,finish,peer:peer && !usingSource && !optic,
          scopedMarble:Boolean(optic && marble),ghost:Boolean(actor.ghost),revision:center.toArray().join(',')+color+(kind??'')};
        const start=queue.length,resident=detail && item.peer && shellPeer(actor);
        if(resident && actor.character==='tangy')item.fins=true;
        if(!key)enqueue(item,project,focal,w,h,queue);
        else classify(item);
        if(resident && item.centerField && queue[start]?.sphere)
          queue[start].detail=detail.resident(actor,color,finish);
      }
      if(eyeOpacity>0){
        const riding=state.drivingBodies?.mounted && state.drivingBodies.car && !atAvatarEye(view,zoom) && !optic;
        const anchor=riding?zoomAnchor.clone():zoomAnchor;
        if(riding)anchor.y-=seatedShell.lower;
        let outline=riding?avatarScreenFootprint(camera,anchor,w,h,avatarRadius*seatedShell.scale):
          physicalFootprint??avatarScreenFootprint(camera,zoomAnchor,w,h);
        if(outline.length>=3){
          const scale=avatarDisplayScale(insetAnchor,referenceRatio);
          if(scale>1)outline=outline.map(([x,y])=>[insetAnchor.x+(x-insetAnchor.x)*scale,insetAnchor.y+(y-insetAnchor.y)*scale]);
          const point=projectAt(anchor,camera.near);
          const xs=outline.map(p=>p[0]),ys=outline.map(p=>p[1]);
          const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
          eyeShell={d:point.d,point:{x:(left+right)/2,y:(top+bottom)/2},
            border:{halfW:(right-left)/2,halfH:(bottom-top)/2},shell:outline,
            actor:usingSource?a:shell,
            color:'#'+avatarShellTint(state.actor).toString(16).padStart(6,'0'),opacity:eyeOpacity,item:{centerField:false}};
          if(detail)eyeShell.detail=detail.player(state,shell,anchor,avatarShellTint(state.actor),eyeOpacity);
          queue.push(eyeShell);
        }
      }
      if (subject) {
        subject.updateMatrixWorld(true);
        const projectSubject=point=>projectAt(point,camera.near);
        for (const part of travelerParts.get(subject)) {
          if (!part.object.visible || !part.object.parent.visible) continue;
          part.verticesMoved=true;
          enqueue(part,projectSubject,focal,w,h,queue);
        }
      }
      function drawVehicle(peer,vehicle){
        fleet??=createVehicleFleet(T,own);
        let ride=transports.get(vehicle.form);
        if(!ride){
          ride=fleet.create(vehicle.form);
          if(!ride)return;
          indexTraveler(ride);transports.set(vehicle.form,ride);
        }
        fleet.pose(ride,vehicle);ride.position.set(peer.x,-peer.y,peer.z);
        ride.updateMatrixWorld(true);
        const pane=ride.children[1];
        paneBox.copy(pane.geometry.boundingBox).applyMatrix4(pane.matrixWorld);
        const range=mapScope?Math.min(paneBox.distanceToPoint(origins[0]),paneBox.distanceToPoint(origins[1])):
          paneBox.distanceToPoint(origins[0]);
        selectGlass(pane,optic && !dock?0:range,comparison.configured.center*unit,comparison.configured.outer*unit);
        if(vehicle.form==='car' && !optic && !(capturePair && usingSource)){
          const bounds=new T.Box3().setFromObject(ride),center=bounds.getCenter(new T.Vector3());
          const radius=bounds.getSize(new T.Vector3()).length()/2;
          surveyBodies.push({object:ride,key:peer.id,color:ride.userData.enamelAccent,bounds,center,radius,surveyPass});
        }
        // Keep the resident's World field, including all other cars and pilots.
        const focused=vehicle.form==='car' && !optic && focusedCar(state,carLens);
        const vehicleProject=focused?point=>projectAt(point,camera.near):project;
        const first=queue.length;
        for(const part of travelerParts.get(ride)){
          if(!part.object.visible)continue;
          part.verticesMoved=true;
          enqueue(part,vehicleProject,focal,w,h,queue);
        }
        if(!dock){
          const pitch=focused || optic || usingSource || sphereOnly?1:centerRasterPitch(corePitches[0],0);
          vehicleRaster.resolve(queue,first,w,h,fieldScale(pitch,referenceRatio,bufferWidth/w),
            fieldScale(pitch,referenceRatio,bufferHeight/h));
          if(focused){
            positionSeat(queue,first);
            closeCar=queue.slice(first);
            for(const face of closeCar)face.surfacePitch=1;
            if(eyeShell)closeCar.push(eyeShell);
          }
        }
      }
      for(const peer of displayedPeers){
        if(peer.vehicle && peer.vehicle.form!=='car')drawVehicle(peer,peer.vehicle);
        ball(peer,peerTint(peer),16*passengerScale(peer.vehicle?.form),'peer:'+peer.id,true,16,undefined,true);
      }
      forEachDrivingBody(state,atAvatarEye(view,zoom),(car,heading)=>drawVehicle(car,{form:'car',heading}));
      for(const marker of state.markers||[]) {
        if(marker.kind==='ratCoin')continue; // Drawn with the other pickups below.
        if(marker.kind==='ratRival'||marker.kind==='ratAlly'||marker.kind==='ratGuest'){
          const tint=marker.kind==='ratGuest'?swatchCss(0xa990c7):marker.kind==='ratRival'?actorCss.drop:actorCss.localRegion;
          ball(marker,tint,16,marker.id);continue;
        }
        if(marker.kind==='shot')ball({...marker,y:marker.y-14},actorCss.shot,3,'marker:'+marker.id);
        else if(marker.kind==='localRegion')ball(marker,actorCss.localRegion,9,marker.id,false,24);
        else ball(marker,marker.kind==='drop'?actorCss.drop:actorCss.loot,7,'marker:'+marker.id);
      }
      if(trialVisible)for(const coin of state.race?.pickups||[]){
        const member=ZERO_CAST[coin.component];
        ball(coin,member?.color??actorCss.coin,member?9:6,'coin:'+coin.x+','+coin.y+(shared?','+(coin.z??0):''));
      }
      for(const glob of state.globRun?.remaining??[])ball(glob,pickupLook.glob.color,pickupLook.glob.radius,glob.id,false,4,'glob');
      if(state.recruit){
        const [x,y]=state.recruit.position,tint=ZERO_CAST[state.recruit.id].color;
        ball({x,y},tint,16,'recruit',true);
      }
      if(state.recruitTagPosition){
        const [x,y,z=0]=state.recruitTagPosition;ball({x,y,z},actorCss.tag,6,'recruit-tag',false,2);
      }
      if(state.tagPosition)ball({x:state.tagPosition[0],y:state.tagPosition[1],z:state.tagPosition[2]??0},actorCss.tag,6,'tag-pad',false,2);
      if(state.pickup)ball({x:state.pickup.position[0],y:state.pickup.position[1]},pickupLook.move.color,pickupLook.move.radius,'pickup',false,14,'move');
      const item=state.equipment?.item;
      if(item)ball(item,pickupLook[item.kind].color,pickupLook[item.kind].radius,item.id+'/equipment',false,14,item.kind);
      for(const shot of state.equipment?.shots??[])ball(shot,actorCss.zeroShot,3,shot.id,false,0);
      ball(state.secret,actorCss.secret,7,'secret');ball(state.sweeper,actorCss.sweeper,11,'sweeper');
    }
    const ratio=referenceRatio;
    const bufferWidth=optic?w:Math.max(1,Math.round(w*ratio)),bufferHeight=optic?h:Math.max(1,Math.round(h*ratio));
    if(surface.width!==bufferWidth||surface.height!==bufferHeight){surface.width=bufferWidth;surface.height=bufferHeight;}
    ctx.setTransform(bufferWidth/w,0,0,bufferHeight/h,0,0);
    const cosmic=world(state) || Boolean(state.map.bonus);
    const exterior=cosmic?exteriorInk:stageVoidInk;
    if(options.projection && !inWorld)ctx.clearRect(0,0,w,h);
    else{ctx.fillStyle=exterior;ctx.fillRect(0,0,w,h);}
    projectOccluders=false;
    if(state.map.space){
      const verts=volume.vertices.map(p=>{
        const vertex=project(p);vertex.inside=true;return vertex;
      });
      function skyPath(clipVolume){
        const path=new Path2D();
        for(const vertex of verts)vertex.volume=clipVolume;
        function face(p,q,r){
          if((q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x)<=0)return;
          path.moveTo(p.x,p.y);path.lineTo(q.x,q.y);path.lineTo(r.x,r.y);path.closePath();
        }
        const idx=volume.triangles;
        for(let i=0;i<idx.length;i+=3)visiblePrimitive(verts[idx[i]],verts[idx[i+1]],verts[idx[i+2]],w,h,face);
        return path;
      }
      const wall=skyPath(volume);
      if(cosmic)ctx.fillStyle=world(state)?courtyardSeaInk:seaInk;
      else{
        const grad=ctx.createLinearGradient(0,0,0,h);
        grad.addColorStop(0,vanilla?'#466778':skyStops[0]);
        grad.addColorStop(.57,vanilla?'#a3b6b5':skyStops[1]);
        grad.addColorStop(1,vanilla?'#304b52':skyStops[2]);
        ctx.fillStyle=grad;
      }
      ctx.fill(wall);
      if(cosmic){
        const starWall=volume.starShadows.length===volume.floorShadows.length?wall:
          skyPath({planes:volume.planes,floorShadows:volume.starShadows});
        ctx.save();ctx.clip(starWall);
        starField??=createSkyFacets(T,volume);
        starField.update(a,options.reducedMotion?null:Date.now()/1000);
        const {attributes,index,drawRange}=starField.geometry;
        const corner=i=>projectAt(starVertex.fromBufferAttribute(attributes.position,index.getX(i)),camera.near);
        let visible=false;
        const piece=(p,q,r)=>{
          if(!visible)ctx.beginPath();
          visible=true;
          ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.lineTo(r.x,r.y);ctx.closePath();
        };
        for(let i=0;i<drawRange.count;i+=6){
          visible=false;
          const p=corner(i),q=corner(i+1),r=corner(i+2),s=corner(i+5);
          visiblePrimitive(p,q,r,w,h,piece);
          visiblePrimitive(p,r,s,w,h,piece);
          if(visible){
            ctx.fillStyle=starColors[starField.inks[i/6]];
            ctx.fill();
          }
        }
        ctx.restore();
      }
    }
    // Source and field views use one snapshot of the camera and moving world.
    // Rebuild the forward eye's occluders for each representation before
    // clipping its primitives. Prepare the ordinary pass last to retain its
    // object selections, picking geometry and minimap at the end of the pair.
    let referenceContext;
    try{
    if(capturePair){
      comparisonSurface??=canvas.ownerDocument.createElement('canvas');
      if(comparisonSurface.width!==bufferWidth)comparisonSurface.width=bufferWidth;
      if(comparisonSurface.height!==bufferHeight)comparisonSurface.height=bufferHeight;
      referenceContext=comparisonSurface.getContext('2d',{willReadFrequently:true});
      if(!referenceContext)throw Error('Outer sphere canvas allocation failed.');
      referenceContext.resetTransform();referenceContext.drawImage(surface,0,0);
      referenceContext.setTransform(bufferWidth/w,0,0,bufferHeight/h,0,0);
      usingSource=true;
      collectWorld();
      paintQueue(referenceContext,queue);
      referenceCar=closeCar;closeCar=null;
      queue=[];counts={near:0,middle:0,far:0,hidden:0};usingSource=false;
    }
    collectWorld();
    if(tiles && !optic && !sphereOnly && !capturePair){
      projectOccluders=false;
      tiles.drawSky(ctx,project,w,h);
      projectOccluders=true;
    }
    if(!optic && !sphereOnly)panorama.draw(ctx,camera,project,w,h,focalPixels,now,frameGap,lastWork,enqueue,paintQueue,(item,position)=>{if(position)resolvedHandoffs.add(item.key);});
    for(const item of handoffs)if(!resolvedHandoffs.has(item.key)){
      item.centerField=false;
      enqueue(item,project,focal,w,h,queue);
    }
    const mapPlacement=options.drawMap?.(inWorld);
    const visionOpacity=mapPlacement?.visionOpacity??1;
    avatarHud?.update(state,camera,zoomAnchor,insetAnchor,view,zoom,w,h,options.avatarHud && visionOpacity>0);
    const cssOpacity=visionOpacity===1?'':String(visionOpacity);
    if(surface.style.opacity!==cssOpacity)surface.style.opacity=cssOpacity;
    if(visionOpacity===0 && !mapPlacement?.regularFeed){
      targets=[];cutPath=null;
      if(capturePair){
        options.compareFrame('fields',null);options.compareFrame('sphere',null);
      }
      lastWork=performance.now()-now;return;
    }
    if(sphereOnly){
      paintQueue(ctx,queue);
      targets=queue.filter(f=>(!f.point && f.r) || (f.picture && f.item.id) || (inspecting && f.point && f.r));
    }else if(dock){
      if(!dockRaster || dockRaster.w!==w || dockRaster.h!==h)dockRaster=createDockRaster(canvas.ownerDocument,w,h);
      dockRaster.paint(ctx,queue,paintPrimitive);
    }else if(optic)paintQueue(ctx,queue);
    else{
      const surfaceSamplers=[];
      for(const f of queue){
        const owner=f.item?.surfaceOwner;
        if(owner==null || !f.item.centerField || !f.p)continue;
        const sample=surfaceSamplers[owner]??=createCanvasCenterSampler(T,origins[owner],centerDistance*unit,
          corePitches[owner],cameraBasis,w,h,bufferWidth/w,bufferHeight/h,surfaceHistory[owner]??={});
        sample.defer(f);
      }
      for(const sample of surfaceSamplers)sample?.resolve();
      paintFields(queue,w,h,referenceRatio,centerRasterPitch(corePitches[0],0),inspecting,capturePair?0:focalPixels);
    }
    cutPath=null;
    if(volume.planes[0].distanceToPoint(camera.position)<0){
      cutPath=new Path2D();
      const masks=volume.aboveDeck(camera.position)?[...volume.cutPolygons,volume.rearDeck]:volume.cutPolygons;
      for(const polygon of masks){
        const cut=polygon.map(p=>projectAt(p,camera.near));
        for(let i=1;i+1<cut.length;i++)visiblePrimitive(cut[0],cut[i],cut[i+1],w,h,(p,q,r)=>{
          cutPath.moveTo(p.x,p.y);cutPath.lineTo(q.x,q.y);cutPath.lineTo(r.x,r.y);cutPath.closePath();
        });
      }
      function closeRear(context,seat){
        if(options.projection && !inWorld){
          context.save();context.globalCompositeOperation='destination-out';context.fillStyle='#000';
          context.fill(cutPath);context.restore();
        }else{context.fillStyle=exterior;context.fill(cutPath);}
        if(mapInk || seat || eyeShell){
          // The deck covers the regular image. Restore just the forward
          // shadow fragments inside its outline, then the focused subject.
          context.save();context.clip(cutPath);
          if(mapInk)for(const f of queue)if(f.item===mapItem)paintPrimitive(context,f);
          if(seat)paintQueue(context,seat);else if(eyeShell)paintPrimitive(context,eyeShell);
          context.restore();
        }
      }
      closeRear(ctx,closeCar);
      if(referenceContext)closeRear(referenceContext,referenceCar);
    }
    if(capturePair){
      options.compareFrame('fields',surface);
      const ready=sphereComparison.draw(referenceContext,referenceContext,camera);
      options.compareFrame('sphere',ready?comparisonSurface:null);
    }else if(sphereOnly)sphereComparison.draw(ctx,ctx,camera);
    }finally{
      // Release the one-shot atlas even after a failed allocation or readback.
      if(capturePair&&comparisonSurface){
        sphereComparison.clear();comparisonSurface.width=comparisonSurface.height=1;comparisonSurface=null;
      }
    }
    if(!optic)ratLight=paintLight(T,ctx,camera,w,h,state.ratLens,state.ratLens?.pane?options.screenFeed?.(state.ratLens.device):null);
    avatarHud?.paint(ctx,camera,w,h);
    onFrameVertices?.(frameVertices,opaqueFaces,transparentFaces,texturedFaces);
    lastWork=performance.now()-now;
  }
  function pickClient(x,y,chartOnly=false,screenOnly=false){
    const rect=canvas.getBoundingClientRect();
    if(!rect.width || !rect.height || x<rect.left || y<rect.top || x>=rect.right || y>=rect.bottom || surface.style.opacity==='0')return;
    return pick((x-rect.left)*canvas.clientWidth/rect.width,(y-rect.top)*canvas.clientHeight/rect.height,chartOnly,screenOnly);
  }
  function pick(x,y,chartOnly=false,screenOnly=false) {
    function inPath(path,rule='nonzero'){
      ctx.save();ctx.resetTransform();const inside=ctx.isPointInPath(path,x,y,rule);ctx.restore();
      return inside;
    }
    if(!chartOnly&&ratLight){
      const p=ratLight.hit(x,y);
      if(p)return onCabinet?.(ratLight.device,p);
    }
    if(cutPath && inPath(cutPath))return;
    const cross=(a,b)=>(b.x-a.x)*(y-a.y)-(b.y-a.y)*(x-a.x);
    for(let i=targets.length-1;i>=0;i--){
      const f=targets[i];
      if(f.clip && !inPath(f.clip))continue;
      if(f.masks?.some(mask=>!inPath(mask,'evenodd')))continue;
      const inside=f.p?((cross(f.p,f.q)>=0&&cross(f.q,f.r)>=0&&cross(f.r,f.p)>=0)||(cross(f.p,f.q)<=0&&cross(f.q,f.r)<=0&&cross(f.r,f.p)<=0))
        :f.r?Math.hypot(x-f.point.x,y-f.point.y)<=f.r
        :Math.abs((x-f.point.x)*Math.cos(f.rotation)-(y-f.point.y)*Math.sin(f.rotation))<=f.w/2 &&
          Math.abs((x-f.point.x)*Math.sin(f.rotation)+(y-f.point.y)*Math.cos(f.rotation))<=f.h/2;
      if(!inside)continue;
      const la=!chartOnly && f.item.id==='la-cabinet' && f.item.object?.userData.cabinetPane;
      if(screenOnly && !la)return;
      if(chartOnly||la){
        const android=chartOnly==='android';
        if(f.tile && (la || (android?f.item.object?.userData.androidBillboard:f.item.object?.userData.newsroomChartBase))){
          // Canvas maps each painted triangle affinely, including clipped
          // vertices. Invert the same interpolation used by textureTriangle.
          const a=cross(f.q,f.r),b=cross(f.r,f.p),c=cross(f.p,f.q),sum=a+b+c;
          if(!sum)continue;
          const point={...(android?{object:f.item.object}:{}),u:(a*f.p.u+b*f.q.u+c*f.r.u)/(sum*f.tile.width),
            v:(a*f.p.v+b*f.q.v+c*f.r.v)/(sum*f.tile.height)};
          if(la)return onCabinet?.(f.item.id,point);
          return point;
        }
        if(f.item.object?.userData.newsroomChart || f.item.object?.userData.newsroomRelief)continue;
        return;
      }
      if(f.item.id)(f.item.screenActive && onScreen ? onScreen : f.item.action)?.(f.item.id);
      return;
    }
  }
  const listeners=new AbortController(), signal=listeners.signal;
  const contacts=new Map();
  let pinch=null;
  const span=()=>{const [a,b]=contacts.values();return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));};
  canvas.addEventListener('contextmenu',e=>{if(canControl())e.preventDefault();},{signal});
  function down(e,pick){
    if(![0,2].includes(e.button)||!canControl()||contacts.has(e.pointerId)||contacts.size>=2)return;
    contacts.set(e.pointerId,{x:e.clientX,y:e.clientY,ox:e.clientX,oy:e.clientY,moved:false,body:e.button===2,
      pick});
    if(contacts.size===2){
      for(const touch of contacts.values())touch.moved=true;
      pinch={span:span(),zoom:inputZoom.read()};
    }
    try{e.currentTarget.setPointerCapture(e.pointerId);}catch{}
  }
  function move(e){
    const dragging=contacts.get(e.pointerId);
    if(!dragging)return;
    const dx=e.clientX-dragging.x,dy=e.clientY-dragging.y;
    dragging.x=e.clientX;dragging.y=e.clientY;
    if(!canControl()){dragging.moved=true;return;}
    if(pinch){inputZoom.set(pinch.zoom*span()/pinch.span);return;}
    if(Math.hypot(e.clientX-dragging.ox,e.clientY-dragging.oy)>5)dragging.moved=true;
    if(dragging.moved){
      if(e.shiftKey && (dragging.body || controlsRacer?.() || !['director','free'].includes(lensState.view))){
        orbit(0,0,true,bankFromDrag(canvas,insetAnchor,e.clientX,e.clientY,dx,dy));
      }else if(e.shiftKey && lensState.view==='free'){
        if(dx || dy){observer.pan(dx,dy);cameraInputRevision++;dirty=true;}
      }else orbit(e.pointerType==='mouse'?dx*mouseTurn():dx,dy,dragging.body);
    }
  }
  const release=e=>{
    const touch=contacts.get(e.pointerId);
    if(!touch)return;
    if(e.type==='pointerup'&&touch.pick&&!touch.body&&!touch.moved&&canControl())pickClient(e.clientX,e.clientY,false,touch.pick==='la-cabinet');
    contacts.delete(e.pointerId);pinch=null;
  };
  const wheel=e=>{if(canControl()){e.preventDefault();inputZoom.set(inputZoom.read()*Math.exp(-e.deltaY*.0018));}};
  const unbindLook=bindLookPointers(canvas,lookStrip,down,move,release,wheel);
  window.addEventListener('blur',()=>{contacts.clear();pinch=null;},{signal});
  function boundedBodies(box,metrics){
    // Temporary bodies are created by the forward simulation at fresh positions each frame.
    // Sort once on the first pin query, then reject distant X spans before testing full bounds.
    if(!surveyByX){
      surveyByX=surveyBodies.slice().sort((a,b)=>a.center.x-b.center.x);
      for(const item of surveyByX){
        // A camera-facing portrait can cross the box while its body center is outside.
        const radius=item.radius*(item.sphere?avatarFrameRatio:1)*Math.SQRT2;
        item.surveyBounds=new T.Box3(item.center.clone().addScalar(-radius),item.center.clone().addScalar(radius));
        surveyMaxRadius=Math.max(surveyMaxRadius,radius);
      }
    }
    const left=box.min.x-surveyMaxRadius,right=box.max.x+surveyMaxRadius;
    let low=0,high=surveyByX.length;
    while(low<high){
      const middle=Math.floor((low+high)/2);
      if(surveyByX[middle].center.x<left)low=middle+1;else high=middle;
    }
    const found=[];
    for(let i=low;i<surveyByX.length && surveyByX[i].center.x<=right;i++){
      if(metrics)metrics.boundsTested=(metrics.boundsTested??0)+1;
      if(surveyByX[i].surveyBounds.intersectsBox(box))found.push(surveyByX[i]);
    }
    return found;
  }
  function mapSolids(selectedDeviceId=surveySelection,surveyBounds,compact,metrics){
    const solids=[];
    const objects=surveyBounds?borders.inBox(surveyBounds,surveyEntries,true,metrics):
      new Set(all.map(item=>cabinets.get(item.id)??item));
    for(const item of [...objects,...(surveyBounds?boundedBodies(surveyBounds,metrics):surveyBodies)]){
      if(item.surveyPass!==surveyPass)continue;
      const data=item.object?.userData;
      if(!surveyBounds && data?.terrainPreview)continue;
      if(compact && (data?.surveySurface && compact.physicalPlates.has(data.plateId) || data?.nookTrackCell && compact.hasTrack))continue;
      if(item.cabinetRoot){
        const bounds=borders.bounds(item.cabinetRoot);
        if(surveyBounds && !bounds.intersectsBox(surveyBounds))continue;
        solids.push({...item,bounds,selected:item.cabinetRoot.userData.cabinetId===selectedDeviceId});
        continue;
      }
      const bounds=surveyBounds && item.surveyBounds || item.bounds;
      if(surveyBounds && !bounds.intersectsBox(surveyBounds))continue;
      const {min,max}=item.bounds;
      solids.push({x:(min.x+max.x)/(2*unit),y:(min.y+max.y)/(2*unit),z:(min.z+max.z)/(2*unit),
        w:(max.x-min.x)/unit,h:(max.y-min.y)/unit,d:(max.z-min.z)/unit,
        cabinet:!!(item.id && item.action===onCabinet),selected:!!(item.id&&item.id===selectedDeviceId),
        model:item.object,bounds,round:item.ball,surveyId:item.key,color:Number.isInteger(item.color)?swatchCss(item.color):item.color,
        get portrait(){return item.sphere?avatarArt(T,canvas.ownerDocument,item.color):null;},ghost:item.ghost,
        terrainSurface:item.object?.userData.surveySurface===true,
        ground:!!item.object?.userData.staticGround,plateId:item.object?.userData.plateId});
    }
    return solids;
  }
  function mapFrame(){
    const scope=mapScope&&fieldObserver(mapScope);
    return {visionRadius:volume.radiusMetres(),rearDeck:volume.rearDeck,textureTriangle,cabinetHologram:(o,u,l)=>cabinetHologram(o,u,l,T),primary:body&&{x:body.x,y:body.y,z:body.z,yaw:body.heading,pitch:body.pitch,roll:body.roll},
      secondary:scope&&{x:scope.x,y:scope.y,z:scope.z,yaw:scope.heading,pitch:scope.pitch,roll:scope.roll},
      cameraBasis,bearing:yaw+Math.PI};
  }
  const fields={
    renderCache:()=>({mapId,storage:panorama.storage(),panorama:panorama.inspect(),
      clearPanorama(){panorama.reclaim();tiles?.invalidate();dirty=true;}}),
    objectLods:()=>objectLodChoices(worldStage),farStartMetres:()=>middle,
    inspectGeometry:selection=>inspectGeometry(all,selection,null,borders.admits),
    displayState:()=>({outer:comparison.configured.outer,observer:mapScope}),
    inspect:()=>({...counts,tiles:tiles?.inspect(),environment:environmentProxies.inspect(),culledBorders:borders.rejectedCount(),centerDistance,middleDistance:middle,outerComparison:comparison.active(),configured:{...comparison.configured},observer:mapScope,panorama:panorama.inspect()}),
    ...comparison.controls,
    setOuterComparison(enabled){
      if(enabled===false)sphereComparison.clear();
      return comparison.controls.setOuterComparison(enabled);
    },
    mapFrame,mapSolids,mapSnapshot:()=>({...mapFrame(),solids:mapSolids()})
  };
  const trailPass=createDrivingTrailPass(T,canvas,{surface,ctx});
  const stopTracking=renderingResources.register(visit=>{
    for(const image of [surface,centerImage,coverageImage,integratedImage])visit.image('surfaces',image);
    visit.image('comparisons',comparisonSurface);
    vehicleRaster.allocations(visit);dockRaster?.allocations(visit);
    sphereComparison.allocations(visit);panorama.allocations(visit);tiles?.allocations(visit);
    for(const item of all)if(item.surveyGroups){
      visit.buffer('geometry',item.surveyGroups.bounds);visit.buffer('geometry',item.surveyGroups.ranges);
    }
    visit.tree(worldScene);visit.owned(resources);
  });
  function drawDrivingTrail(frame) {
    if(trailPass.drawDrivingTrail(frame))dirty=true;
  }
  return {clearAvatarHud:avatarHud?.clear,draw,sphereComparison:sphereComparison.inspect,drawDrivingTrail,orbit,fly(...motion){observer.fly(...motion);dirty=true;},selectCameraMap:courseCamera.selectMap,setZoom,setCameraHeight,setLevelFollow,setSightline,setNearEndpoint,setView,fields,viewAngles:()=>[lensState.view,lensState.view==='director'?cinema.yaw:yaw,lensState.view==='director'?cinema.pitch:pitch,lensState.zoom,slotsByMap[mapId],observer.revision,scope,followHeight.at(lensState.zoom),followHeight.sightline,followHeight.nearEndpoint,cameraSmoothing()],frameSource:()=>surface,
    get bookmarkMapId(){return mapId;},
    usesBodyLook:map=>Boolean(map.space || map.room || map.depthCourse),
    cameraHeightAt:followHeight.at,observerPose:()=>observer.pose(),
    restoreObserverPose(value){
      if(lensState.view!=='free' || !observer.restorePose(value))return false;
      cameraInputRevision++;dirty=true;
      return true;
    },
    hasCameraStation:cinema.has,
    restoreOrbitAngles(a,b){
      if(!Number.isFinite(a) || !Number.isFinite(b))return;
      if(lensState.view==='director')cinema.restore(a,b);
      else{yaw=a;pitch=b;}
      cameraInputRevision++;dirty=true;
    },
    get framingSelection(){return courseCamera.framing;},
    frameSelection(bounds){courseCamera.frameSelection(bounds);cameraInputRevision++;},
    restoreSelectionView(){
      if(!courseCamera.restoreSelectionView())throw Error('No workshop view to restore.');
      cameraInputRevision++;
    },
    get cameraInputRevision(){return cameraInputRevision;},
    mountAndroidWorld,
    projectSpeech:point=>volume.visibleFrom(camera.position,direction.set(point.x,-point.y+48,point.z))?projectSpeechPoint(T,camera,point):null,
    mapFootprint:()=>physicalFootprint,mapAnchor:()=>insetAnchor,
    warmView(point,actor,deadline,finishing){return environmentProxies.warm(point,actor,camera,surface.height*.5*Math.abs(camera.projectionMatrix.elements[5]),deadline,finishing);},
    cameraState:()=>lensState,newsroomAt:(x,y)=>pickClient(x,y,true),
    setCinematic:(active,opening)=>lensState.setCinematic(active,opening),opticalBasis:()=>cameraBasis,overviewProgress:()=>overviewProgress,
    movementBasis:(id=mapId,sequence=arrival)=>eyeBasis?eyeBasis(id,sequence):id===mapId && sequence===arrival && lensState.view!=='free' && lensState.view!=='director'
      ? {rightX:Math.round(Math.cos(yaw)*BASIS_SCALE),rightZ:Math.round(-Math.sin(yaw)*BASIS_SCALE)} : null,
    viewState:()=>({modes:cameraModes,view:lensState.view,zoom:lensState.zoom,minZoom:lensState.minZoom,cameraHeight:followHeight.at(lensState.zoom),levelFollow:followHeight.level,sightline:followHeight.sightline,nearEndpoint:followHeight.nearEndpoint,get slots(){return cinema.choices(slotsByMap[mapId]);},slot:slotsByMap[mapId] || 'auto',active:lensState.view==='director'?shot?.name:''}),resetView(){setView('follow');setZoom(1);pitch=.33;arrival=null;},
    sampledOccupants:distantActors.snapshot,
    toggleObserver(state){scope=scope?null:{...state.actor,mapId:state.mapId};dirty=true;return Boolean(scope);},
    destroy(){stopTracking();avatarHud?.destroy();androidView?.close();borders.restore();trailPass.dispose();environmentProxies.dispose();unbindLook();listeners.abort();traveler.dispose();bonusTraveler.dispose();travelerParts.clear();disposeMap();if(surface!==canvas)surface.remove();}
  };
}
