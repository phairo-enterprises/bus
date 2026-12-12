import {createPlateSnapshots,snapshotPlateId} from './plate-snapshots.js';
import {createRenderBorders} from './render-borders.js';
import {inspectGeometry} from './geometry-inspection.js';
import {lodDistance,objectLodChoices,WORKSHOP_DETAIL_METRES} from './object-lod.js';
import {createEnvironmentProxies} from './environment-proxy.js';
import {selectGlass} from './plate-materials.js';
import {cabinetHologram} from './cabinet-hologram.js';
import {textureTriangle} from './canvas-panorama.js';
import {cameraBasis} from './plate-camera.js';
import {eyeHeading} from './avatar-eye.js';
import {createFieldComparison,farImageFits,farBoundsInsideField,worldPixelRatio} from './plate-display.js';
import {observedDistance} from './avatar-vision.js?v=arcade-playability-1';
import {createFarPanoramas,createStaticIdentifier} from './far-panorama.js?v=void-20261202-1';
import {NEAR_FIELD_LAYER,NEAR_RIM_LAYER} from './near-field-pass.js?v=bd36c08648c5';

// The plate draws the World model at 29 authored units per metre. Classify
// the nearest point on each field entry, independently of its display camera.
export {unitsPerMetre as PLATE_UNITS_PER_METRE} from './community-geometry.js';
import {unitsPerMetre as PLATE_UNITS_PER_METRE} from './community-geometry.js';
const farLayer = 1;
const hiddenLayer = 2;
const secondFarLayer = 4;

export function fieldObserver(avatar,eye){
  const unit=PLATE_UNITS_PER_METRE;
  // A map portrait stays at the body center. The visible fields follow the
  // same lens as the clip planes and the depth buffer at the eye endpoint.
  return {x:(eye?.x??avatar.x)/unit,y:(eye?.y??(16-avatar.y))/unit,z:(eye?.z??avatar.z??0)/unit,
    pitch:avatar.lookPitch??0,roll:avatar.lookRoll??0,heading:eyeHeading(avatar)};
}

export function createPlateFields(T, renderer, scene, stage, lights, submitPanorama, eyeDepth, viewVolume) {
  const bounds = new T.Box3();
  const borders=createRenderBorders(T);
  const proxies=createEnvironmentProxies(T);
  let entries = [], farCount = 0, middleCount = 0, hiddenCount = 0,visibleNear=false;
  let lastScope = null, mapBodies = [], visionRadius,rearDeck;
  const point = new T.Vector3(), cameraForward = new T.Vector3();
  let mapBearing, basis;
  // The map observes local geometry in all directions. Only the primary
  // projection clips that geometry against the avatar plane.
  const panorama=createFarPanoramas(T,renderer,scene,[farLayer,secondFarLayer],submitPanorama);
  const comparison=createFieldComparison(panorama,(center,outer)=>{centerDistance=center;middleDistance=outer;});
  let {center:centerDistance,outer:middleDistance}=comparison.configured;
  const snapshots=createPlateSnapshots(T,renderer,scene,lights,submitPanorama??((scene,lens)=>renderer.render(scene,lens)),eyeDepth);
  const fields=panorama.fields;
  const handoffs=[];
  let timedFrame=false,layoutKey=null,cacheMap=null;
  const resetGraphics=()=>{panorama.clearStage(layoutKey);snapshots.invalidateViews();};
  renderer.domElement?.addEventListener('webglcontextrestored',resetGraphics);
  for (const light of lights) {
    light.layers.enable(5);
    light.layers.enable(farLayer);
    light.layers.enable(secondFarLayer);
    light.layers.enable(NEAR_FIELD_LAYER);
    light.layers.enable(NEAR_RIM_LAYER);
  }

  let surveyEntries=new WeakMap();
  function indexStage(layout=null,authored=null,mapId='stage') {
    for (const entry of entries) {
      entry.object.traverse(child => child.layers.set(0));
    }
    stage.updateWorldMatrix(true, true);
    proxies.index(stage,authored??new Set(),mapId);
    borders.index(stage,authored??new Set());
    entries=[];surveyEntries=new WeakMap();snapshots.clear();
    layoutKey=layout;cacheMap=mapId;
    const identify=createStaticIdentifier({snapshot:true});
    function indexObject(object,staticKey,plateGeometry){
      // Group nodes carry transforms and picking identity. Their children can
      // occupy different distance fields. A cabinet or a live body is one
      // observed device, with its own screen/label capture and minimap image.
      if(object.isGroup && !object.userData.cabinetId && !object.userData.plateOccupant && object.children.length){
        object.children.forEach((child,i)=>indexObject(child,staticKey && staticKey+'/'+i,plateGeometry));
        return;
      }
      if(borders.bounds(object).isEmpty())return;
      const entry=measureObject(object);
      entry.staticKey=staticKey;
      if(plateGeometry)snapshots.add(entry);
      entries.push(entry);
    }
    for(const [i,root] of stage.children.entries()){
      // Plate members use depth snapshots. A mesh in the avatar's clipped
      // world needs live depth even when it reaches the outer field. Neither
      // path can put this root in the persistent color panorama.
      const liveOrPlate=snapshotPlateId(root) || (viewVolume && root.isMesh);
      const sig=layout && authored?.has(root) && !liveOrPlate && identify(root);
      indexObject(root,sig && i+'-'+sig,authored?.has(root) || root.userData.driftingCity);
    }
    snapshots.finishIndex();
    mapBodies = [];
    lastScope = null;
    resetGraphics();
  }

  function measureObject(object) {
    bounds.copy(borders.bounds(object));
    const position=new T.Vector3().setFromMatrixPosition(object.matrixWorld);
    let hasSolid=false,panes=null;
    object.traverse(part=>{
      if(part.isMesh)hasSolid=true;
      if(part.glassLod)(panes??=[]).push(part);
    });
    const entry={object,position,hasSolid,panes,min:bounds.min.clone().sub(position),max:bounds.max.clone().sub(position)};
    surveyEntries.set(object,entry);
    return entry;
  }

  // A newly admitted or departing sphere only changes its own observation.
  // Reindexing the static stage would erase both observers' existing captures.
  function trackObject(object) {
    borders.add(object);
    entries.push(measureObject(object));
  }

  function untrackObject(object) {
    const i=entries.findIndex(entry=>entry.object===object);
    if (i<0) return;
    borders.remove(object);
    surveyEntries.delete(object);
    entries.splice(i,1);
  }

  function addTerrain(key,objects){
    borders.addTerrain(key,objects);
    const lod=proxies.addTerrain(key,objects,'backup-strats');
    for(const object of objects){
      const entry=measureObject(object);
      entry.terrainLod=lod;
      snapshots.add(entry);entries.push(entry);
    }
  }
  function removeTerrain(key,objects){
    const removed=new Set(objects);
    for(const object of objects){
      const entry=surveyEntries.get(object);
      if(entry)snapshots.remove(entry);
      surveyEntries.delete(object);
    }
    entries=entries.filter(entry=>!removed.has(entry.object));
    borders.removeTerrain(key,objects);
    proxies.removeTerrain(key);
  }

  function update(actor, seconds, camera, scope = null, wallRadius, volume=viewVolume, reference=comparison.active(), lockProjection=false) {
    visionRadius=wallRadius;
    rearDeck=volume?.rearDeck;
    if(!timedFrame)panorama.beginFrame();
    const unit = PLATE_UNITS_PER_METRE;
    const eye=volume?.opticalEye;
    const bodies = [fieldObserver(actor,eye)];
    bodies[0].halfAngle=Math.PI;
    if (camera) {
      camera.getWorldDirection(cameraForward);
      if (Math.hypot(cameraForward.x,cameraForward.z) > 0.001)
        mapBearing = Math.atan2(cameraForward.x,cameraForward.z);
    }
    lastScope = null;
    if (scope && Number.isFinite(scope.x) && Number.isFinite(scope.y) && [-1,1].includes(scope.facing)) {
      lastScope = {x:scope.x, y:scope.y, z:scope.z??0, lookX:scope.lookX, lookZ:scope.lookZ, facing:scope.facing};
      bodies.push(fieldObserver(scope));
    }
    mapBodies = eye?[fieldObserver(actor),bodies[1]]:bodies;
    for (const [i,field] of fields.entries()) {
      const body=bodies[i];
      if (body) field.origin.set(body.x*unit,body.y*unit,body.z*unit);
      field.count=0; field.extent=0;
      panorama.prepare(field);
    }
    let liveDepth = 0;
    function includeLiveDepth(box){
      const f=cameraForward,p=camera.position;
      const depth=((f.x>=0?box.max:box.min).x-p.x)*f.x+
        ((f.y>=0?box.max:box.min).y-p.y)*f.y+
        ((f.z>=0?box.max:box.min).z-p.z)*f.z;
      liveDepth=Math.max(liveDepth,depth);
    }
    const surface=renderer.domElement;
    // Match the common raster after the renderer applies hardware and player limits.
    const pixels=surface?.height??(surface?.clientHeight?surface.clientHeight*worldPixelRatio(surface.clientWidth,surface.clientHeight):0);
    const focalPixels=camera?pixels*.5*Math.abs(camera.projectionMatrix.elements[5]):0;
    for(const field of fields)field.baseline=camera?camera.position.distanceTo(field.anchor):0;
    const origins=fields.slice(0,bodies.length).map(field=>field.origin);
    // The reference must expose errors introduced by a distant replacement.
    // Empty parcel observers select the individual authored city meshes.
    proxies.prepare(reference?[]:origins,camera,focalPixels,lodDistance);
    // Standalone survey queries use live bounds. Only a mounted render
    // frame owns a temporary pose through the depth and color submissions.
    borders.refresh(origins,timedFrame && !reference?centerDistance*unit:0);
    if(camera)borders.view(camera,renderer.domElement?.clientWidth||1,renderer.domElement?.clientHeight||1,false,volume);
    visibleNear=false;
    handoffs.length=0;
    farCount = 0;
    middleCount = 0;
    hiddenCount = 0;
    for (const entry of entries) {
      const {object,position,min,max} = entry;
      const cabinet=object.cabinetLod;
      if(cabinet)object.selectCabinetBody(actor,reference?Infinity:lodDistance(cabinet.key,cabinet.defaultMetres)*unit,scope,reference);
      // Border boxes are stable until the next refresh. Keep the live box
      // read-only, including across the nearer optical and survey passes.
      const bounds=borders.bounds(object);
      entry.shown=object.visible;
      for(let parent=object.parent;entry.shown && parent && parent!==stage;parent=parent.parent)entry.shown=parent.visible;
      let metres = Infinity, nearest = 0, workshopMetres=Infinity;
      for (let i=0;i<bodies.length;i++) {
        bounds.clampPoint(fields[i].origin,point);
        if(object.workshopLod)workshopMetres=Math.min(workshopMetres,point.distanceTo(fields[i].origin)/unit);
        point.multiplyScalar(1/unit);
        const distance=observedDistance(point,bodies[i]);
        if (distance < metres) {
          metres=distance; nearest=i;
        }
      }
      const band = !Number.isFinite(metres) ? 'hidden' : metres < centerDistance ? 'near' : metres < middleDistance ? 'middle' : 'far';
      const workshop=object.workshopLod;
      if(workshop){
        const useDetail=!reference && workshopMetres>=lodDistance(workshop.key,workshop.defaultMetres??WORKSHOP_DETAIL_METRES);
        object.geometry=useDetail?workshop.detail:workshop.base;
        object.userData.renderLodVariant=useDetail?'detail':'base';
      }
      const environment=object.environmentLod;
      // Preserve the component geometry/material observed by the eye-depth cache
      // when a whole-plate image takes over the main display.
      if(environment)(entry.terrainLod??proxies).select(object,entry.shown && !reference?metres:Infinity,lodDistance(environment.key,environment.defaultMetres),camera,focalPixels);
      if(entry.panes)for(const pane of entry.panes){
        const box=borders.bounds(pane);
        const range=lastScope?Math.min(box.distanceToPoint(fields[0].origin),box.distanceToPoint(fields[1].origin)):
          box.distanceToPoint(fields[0].origin);
        selectGlass(pane,range,comparison.configured.center*unit,comparison.configured.outer*unit);
      }
      const field=fields[nearest];
      // A solid needs its actual triangles for the eye's backface and terrain
      // cuts. A color-only shell has neither the face normals nor their depth.
      const occupant=object.userData.plateOccupant;
      if(occupant)occupant.far=band==='far' && entry.shown && borders.admits(object);
      const originalFar=band==='far' && (reference || entry.snapshotGroup || occupant || Boolean(volume && entry.hasSolid) ||
        !farImageFits(focalPixels,metres*unit,field.baseline,panorama.farResolution()||256) ||
        !farBoundsInsideField(bounds,volume));
      // The open table is a reading surface. Its chart uses the display's
      // detail while its pedestal and the surrounding room retain the near grid.
      const nearLayer=object.userData.newsroomDetail?0:NEAR_FIELD_LAYER;
      const layer = {hidden:hiddenLayer, far:originalFar?0:field.layer, near:nearLayer, middle:0}[band];
      const showLabels=metres<comparison.configured.outer;
      if (layer !== entry.layer || band!==entry.band || showLabels!==entry.showLabels) {
        // Actors keep their live position while the terrain image is reused.
        object.traverse(child=>child.layers.set(child.userData.peerLabel && !showLabels ? hiddenLayer : layer));
        entry.showLabels=showLabels;
        entry.layer=layer;
        entry.band=band;
      }
      if (band === 'hidden') { hiddenCount++; continue; }
      if (band === 'far')farCount++;
      if (band === 'far' && !originalFar) {
        if (!entry.shown) continue;
        // Only panorama entries need object-relative bounds and a capture pose.
        entry.capturedPosition=null;entry.capturedTime=-Infinity;
        position.setFromMatrixPosition(object.matrixWorld);
        min.copy(bounds.min).sub(position);
        max.copy(bounds.max).sub(position);
        if(borders.admits(object))handoffs.push(entry);
        field.count++;
        panorama.observe(field,entry,bounds);
        field.extent=Math.max(field.extent,bounds.min.distanceTo(field.origin),bounds.max.distanceTo(field.origin));
      } else if (camera && borders.admits(object)) {
        if(layer===NEAR_FIELD_LAYER)visibleNear=true;
        includeLiveDepth(bounds);
      }
      if (band === 'middle') middleCount++;
    }
    panorama.display(camera,cameraForward,focalPixels);
    // The inward comparison acquires the current source on real cubefaces.
    // A cached card from the normal presentation must not enter that capture.
    snapshots.update(reference?null:camera,focalPixels,volume,borders,panorama.capturePlate,
      Math.min(panorama.farResolution() || 256,256,renderer.capabilities.maxTextureSize??256),scope?.plateId);
    // Only resolved faces can bypass the optical far plane. Every visible
    // fallback below still submits the original geometry at its real depth.
    if(camera)for(const entry of handoffs)if(!entry.capturedPosition)includeLiveDepth(borders.bounds(entry.object));
    if (!lockProjection && camera && liveDepth >= camera.far) {
      // Extend by the visible depth beyond the primary plane. The long
      // optical-eye offset at deep zoom consumes none of the depth range.
      camera.far = camera.near+Math.ceil((liveDepth-camera.near)*1.1)+1;
      camera.updateProjectionMatrix();
    }
    basis=camera ? cameraBasis(camera) : null;
    if(!timedFrame)panorama.endFrame();
  }

  function dispose() {
    borders.restore();
    renderer.domElement?.removeEventListener('webglcontextrestored',resetGraphics);
    panorama.dispose();snapshots.dispose();proxies.dispose();
  }

  function mapSolids(selectedDeviceId,surveyBounds,compact,metrics) {
    const unit=PLATE_UNITS_PER_METRE;
    const solids=[];
    for (const e of surveyBounds?borders.inBox(surveyBounds,surveyEntries,false,metrics):entries) {
      const {object}=e;
      const data=object.userData;
      if(!e.shown || (!surveyBounds && data.terrainPreview) || compact &&
          (data.surveySurface && compact.physicalPlates.has(data.plateId) || data.nookTrackCell && compact.hasTrack))continue;
      // A plate snapshot may replace a forward-view peer with a sampled dot.
      // The survey uses the live portrait at the peer's authoritative position.
      const portrait=object.userData.plateOccupant && object.children[0];
      const model=portrait?.isSprite?portrait:object;
      const box=borders.bounds(model);
      if(surveyBounds && !box.intersectsBox(surveyBounds))continue;
      const {min,max}=box,{cabinetId,staticGround}=object.userData;
      solids.push({x:(min.x+max.x)/(2*unit),y:(min.y+max.y)/(2*unit),z:(min.z+max.z)/(2*unit),
        w:(max.x-min.x)/unit,h:(max.y-min.y)/unit,d:(max.z-min.z)/unit,
        model,bounds:box,color:object.userData.plateOccupant?.tint??object.userData.enamelAccent??model.material?.color?.getHex?.(),
        cabinetRoot:cabinetId?object:null,terrainSurface:object.userData.surveySurface===true,cabinet:Boolean(cabinetId),selected:Boolean(cabinetId && cabinetId===selectedDeviceId),
        ground:Boolean(staticGround),plateId:object.userData.plateId});
    }
    return solids;
  }
  function mapFrame() {
    const unit=PLATE_UNITS_PER_METRE;
    const mapPose = body => body && {x:body.x,y:body.y,z:body.z,yaw:body.heading,pitch:body.pitch,roll:body.roll};
    const primary=mapPose(mapBodies[0]);
    return {primary,visionRadius,rearDeck,textureTriangle,cabinetHologram:(o,u,l)=>cabinetHologram(o,u,l,T),secondary:mapPose(mapBodies[1]),bearing:mapBearing,cameraBasis:basis};
  }
  function mapSnapshot(selectedDeviceId) {
    return {...mapFrame(),solids:mapSolids(selectedDeviceId)};
  }
  function drawVisible(paint) {
    // Fill missing faces with the original at display resolution, including
    // on the very first frame inside a new cell.
    const restore=[];
    for(const entry of handoffs)if(!entry.capturedPosition){
      entry.object.traverse(child=>{
        if(child.layers.mask & (1<<entry.layer)){restore.push([child,child.layers.mask]);child.layers.set(0);}
      });
    }
    try{return snapshots.draw(()=>borders.draw(paint));}
    finally{for(const [child,mask] of restore)child.layers.mask=mask;}
  }
  return {indexStage, addTerrain, removeTerrain, trackObject, untrackObject, update, dispose, mapFrame,mapSolids,mapSnapshot,pickRoots:borders.pickRoots,
    warmView:proxies.warm,
    allocations(visit){panorama.allocations(visit);snapshots.allocations(visit);},
    renderCache:()=>({mapId:cacheMap,storage:panorama.storage(),panorama:panorama.inspect(),
      snapshots:snapshots.inspect(),clearPanorama:()=>panorama.reclaim(layoutKey),
      clearSnapshots:snapshots.invalidateViews}),
    inspectGeometry:selection=>inspectGeometry(entries,selection,snapshots.active,borders.admits),
    centerProjection(){return {primary:fields[0].origin,secondary:lastScope?fields[1].origin:null,
      radius:centerDistance*PLATE_UNITS_PER_METRE};},
    activePlateSnapshots:()=>snapshots.active,farStartMetres:()=>middleDistance,drawVisible,hasVisibleNear:()=>visibleNear,
    ...comparison.controls,
    beginFrame(now,displayGap) { timedFrame=true; panorama.beginFrame(now,displayGap); },
    endFrame(now) { borders.restore();timedFrame=false; panorama.endFrame(now); },
    objectLods:()=>objectLodChoices(stage),
    // The speech range and program feed do not require a survey of each
    // active LOD mesh, parcel and streamed tile on every display callback.
    displayState:()=>({outer:comparison.configured.outer,observer:lastScope&&{...lastScope}}),
    inspect() { return {near:entries.length-middleCount-farCount-hiddenCount, middle:middleCount, far:farCount, proxies:proxies.inspect(),
      hidden:hiddenCount, culledBorders:borders.rejectedCount(), centerDistance,middleDistance, outerComparison:comparison.active(),configured:{...comparison.configured},cache:panorama.inspect(),
      plateSnapshots:snapshots.inspect(), observer:lastScope && {...lastScope}}; }
  };
}
