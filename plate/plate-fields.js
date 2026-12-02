import {NEAR_METRES, readMiddleDistance} from './plate-display.js';
import {createAvatarVision} from './avatar-vision.js?v=arcade-playability-1';
import {createFarPanoramas,createStaticIdentifier} from './far-panorama.js?v=void-20261202-1';
import {NEAR_FIELD_LAYER} from './near-field-pass.js?v=bd36c08648c5';

// The plate draws the World model at 29 authored units per metre. Classify
// the nearest point on the object, so a long platform underfoot stays sharp.
export const PLATE_UNITS_PER_METRE = 29;
const farLayer = 1;
const hiddenLayer = 2;
const secondFarLayer = 4;

export function createPlateFields(T, renderer, scene, stage, lights) {
  const bounds = new T.Box3();
  let entries = [], farCount = 0, middleCount = 0, hiddenCount = 0;
  let lastScope = null, mapBodies = [];
  const point = new T.Vector3(), cameraForward = new T.Vector3();
  let mapBearing;
  let lastGroundSample = -Infinity;
  // Live meshes and video screens have no frozen rear sample. Turning away
  // withdraws them immediately instead of updating them behind the avatar.
  const vision = createAvatarVision({retentionSeconds:0});
  let middleDistance = readMiddleDistance();
  const panorama=createFarPanoramas(T,renderer,scene,[farLayer,secondFarLayer]);
  const fields=panorama.fields;
  let timedFrame=false,layoutKey=null;
  const resetGraphics=()=>panorama.clearStage(layoutKey);
  renderer.domElement?.addEventListener('webglcontextrestored',resetGraphics);
  for (const light of lights) {
    light.layers.enable(farLayer);
    light.layers.enable(secondFarLayer);
    light.layers.enable(NEAR_FIELD_LAYER);
  }

  function indexStage(layout=null,authored=null) {
    for (const entry of entries) {
      entry.object.traverse(child => child.layers.set(0));
    }
    stage.updateWorldMatrix(true, true);
    entries = stage.children.map(measureObject);
    layoutKey=layout;
    if(layout && authored){
      const identify=createStaticIdentifier();
      for(const [i,entry] of entries.entries())if(authored.has(entry.object)){
        const sig=identify(entry.object);
        if(sig)entry.staticKey=i+'-'+sig;
      }
    }
    vision.clear();
    lastGroundSample = -Infinity;
    mapBodies = [];
    lastScope = null;
    resetGraphics();
  }

  function measureObject(object) {
    bounds.setFromObject(object);
    return {object, min:bounds.min.clone().sub(object.position),
      max:bounds.max.clone().sub(object.position)};
  }

  // A newly admitted or departing sphere only changes its own observation.
  // Reindexing the static stage would erase both observers' existing captures.
  function trackObject(object) {
    entries.push(measureObject(object));
  }

  function untrackObject(object) {
    const i=entries.findIndex(entry=>entry.object===object);
    if (i<0) return;
    entries.splice(i,1);
  }

  function update(actor, seconds, camera, scope = null) {
    if(!timedFrame)panorama.beginFrame();
    const unit = PLATE_UNITS_PER_METRE;
    const observeFrom = avatar => ({x:avatar.x/unit, y:1-avatar.y/unit, z:(avatar.z??0)/unit,
      heading:avatar.lookX || avatar.lookZ ? Math.atan2(avatar.lookX,avatar.lookZ) :
        (avatar.facing < 0 ? -Math.PI/2 : Math.PI/2)});
    const bodies = [observeFrom(actor)];
    if (camera) {
      camera.getWorldDirection(cameraForward);
      if (Math.hypot(cameraForward.x,cameraForward.z) > 0.001)
        mapBearing = Math.atan2(cameraForward.x,cameraForward.z);
    }
    lastScope = null;
    if (scope && Number.isFinite(scope.x) && Number.isFinite(scope.y) && [-1,1].includes(scope.facing)) {
      lastScope = {x:scope.x, y:scope.y, z:scope.z??0, lookX:scope.lookX, lookZ:scope.lookZ, facing:scope.facing};
      bodies.push(observeFrom(scope));
    }
    mapBodies = bodies;
    for (const [i,field] of fields.entries()) {
      const body=bodies[i];
      if (body) field.origin.set(body.x*unit,body.y*unit,body.z*unit);
      field.count=0; field.extent=0;
      panorama.prepare(field);
    }
    let liveExtent = 0;
    farCount = 0;
    middleCount = 0;
    hiddenCount = 0;
    // Only fixed courtyard paving can reuse a rear sample. The lens can
    // move between samples without discovering a live screen or cabinet.
    const sampleGround = seconds < lastGroundSample || seconds-lastGroundSample >= .5;
    if (sampleGround) lastGroundSample=seconds;
    for (const entry of entries) {
      const {object,min,max} = entry;
      if (sampleGround) entry.groundSample=Infinity;
      entry.capturedPosition=null; entry.capturedTime=-Infinity;
      bounds.min.copy(min).add(object.position);
      bounds.max.copy(max).add(object.position);
      let metres = Infinity, nearest = 0;
      for (const [i, body] of bodies.entries()) {
        bounds.clampPoint(fields[i].origin,point).multiplyScalar(1/unit);
        const sight = vision.observe(object,point,[body],seconds);
        if (sight.current && sight.distance < metres) {
          metres=sight.distance; nearest=i;
        }
        if (i===0 && object.userData.staticGround && sampleGround && !sight.current) {
          const distance=Math.hypot(point.x-body.x,point.y-body.y,point.z-body.z);
          if (distance<NEAR_METRES) entry.groundSample=distance;
        }
      }
      if (metres===Infinity && Number.isFinite(entry.groundSample)) metres=entry.groundSample;
      const band = !Number.isFinite(metres) ? 'hidden' : metres < NEAR_METRES ? 'near' : metres < middleDistance ? 'middle' : 'far';
      const layer = {hidden:hiddenLayer, far:fields[nearest].layer, near:NEAR_FIELD_LAYER, middle:0}[band];
      if (layer !== entry.layer) {
        // A frozen panorama contains remote bodies. Live name labels belong
        // to the observed near or middle image and never enter a cube capture.
        const showLabels=band==='near' || band==='middle';
        object.traverse(child=>child.layers.set(child.userData.peerLabel && !showLabels ? hiddenLayer : layer));
        entry.layer=layer;
      }
      if (band === 'hidden') { hiddenCount++; continue; }
      if (band === 'far') {
        farCount++;
        const field=fields[nearest];
        if (!object.visible) continue;
        field.count++;
        panorama.observe(field,entry,bounds);
        field.extent=Math.max(field.extent,bounds.min.distanceTo(field.origin),bounds.max.distanceTo(field.origin));
      } else if (camera) {
        liveExtent = Math.max(liveExtent, bounds.min.distanceTo(camera.position), bounds.max.distanceTo(camera.position));
      }
      if (band === 'middle') middleCount++;
    }
    if (camera && liveExtent * Math.sqrt(2) >= camera.far) {
      // Opposite corners bound the diameter. The diagonal pair also bounds
      // distance to any mixed corner within sqrt(2) of its maximum length.
      camera.far = Math.ceil(liveExtent * 1.6);
      camera.updateProjectionMatrix();
    }
    panorama.display(camera,cameraForward,middleDistance*unit);
    if(!timedFrame)panorama.endFrame();
  }

  function dispose() {
    renderer.domElement?.removeEventListener('webglcontextrestored',resetGraphics);
    panorama.dispose();
  }

  function mapSnapshot(selectedDeviceId) {
    const unit=PLATE_UNITS_PER_METRE;
    const mapPose = body => body && {x:body.x,y:body.y,z:body.z,yaw:body.heading};
    const solids=[];
    for (const e of entries) {
      const {object,min,max}=e;
      if (!object.visible || e.layer===undefined || e.layer===hiddenLayer) continue;
      const far=e.layer===farLayer || e.layer===secondFarLayer;
      const position=far ? e.capturedPosition : object.position;
      if (!position) continue;
      const {cabinetId,staticGround}=object.userData;
      solids.push({x:(position.x+(min.x+max.x)/2)/unit,
        y:(position.y+(min.y+max.y)/2)/unit,
        z:(position.z+(min.z+max.z)/2)/unit,
        w:(max.x-min.x)/unit,h:(max.y-min.y)/unit,d:(max.z-min.z)/unit,
        cabinet:Boolean(cabinetId),selected:Boolean(cabinetId && cabinetId===selectedDeviceId),
        ground:Boolean(staticGround)});
    }
    return {primary:mapPose(mapBodies[0]),secondary:mapPose(mapBodies[1]),bearing:mapBearing,solids};
  }
  return {indexStage, trackObject, untrackObject, update, dispose, mapSnapshot,
    beginFrame(now) { timedFrame=true; panorama.beginFrame(now); },
    endFrame(now) { timedFrame=false; panorama.endFrame(now); },
    setDistance(metres) { middleDistance = metres; },
    inspect() { return {near:entries.length-middleCount-farCount-hiddenCount, middle:middleCount, far:farCount,
      hidden:hiddenCount, middleDistance, cache:panorama.inspect(), observer:lastScope && {...lastScope}}; }
  };
}
