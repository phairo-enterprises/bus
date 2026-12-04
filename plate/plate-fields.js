import {createBlindSpotProjector} from './blind-spot-projector.js';
import {createRenderBorders} from './render-borders.js';
import {selectGlass} from './plate-materials.js';
import {cabinetHologram} from './cabinet-hologram.js';
import {cameraBasis} from './plate-camera.js';
import {readFieldRadii,validFieldRadii,donutSamplingGain,farImageFits,farBoundsInsideField,worldPixelRatio} from './plate-display.js';
import {createAvatarVision} from './avatar-vision.js?v=arcade-playability-1';
import {createFarPanoramas,createStaticIdentifier} from './far-panorama.js?v=void-20261202-1';
import {NEAR_FIELD_LAYER,NEAR_RIM_LAYER} from './near-field-pass.js?v=bd36c08648c5';

// The plate draws the World model at 29 authored units per metre. Classify
// the nearest point on each field entry, independently of its display camera.
export {unitsPerMetre as PLATE_UNITS_PER_METRE} from './community-geometry.js';
import {unitsPerMetre as PLATE_UNITS_PER_METRE} from './community-geometry.js';
const farLayer = 1;
const hiddenLayer = 2;
const secondFarLayer = 4;

export function createPlateFields(T, renderer, scene, stage, lights, submitPanorama) {
  const bounds = new T.Box3();
  const projector=createBlindSpotProjector(T,scene);
  const borders=createRenderBorders(T);
  let entries = [], farCount = 0, middleCount = 0, hiddenCount = 0,donutGain=1,visibleNear=false;
  let lastScope = null, mapBodies = [], visionRadius,rearDeck;
  const point = new T.Vector3(), cameraForward = new T.Vector3();
  let mapBearing, basis;
  // The map observes local geometry in all directions. Only the primary
  // projection clips that geometry against the avatar plane.
  const vision = createAvatarVision({retentionSeconds:0});
  let {center:centerDistance,outer:middleDistance}=readFieldRadii();
  function setRadii(center,outer){
    if(!validFieldRadii(center,outer))return false;
    centerDistance=center;middleDistance=outer;return true;
  }
  const panorama=createFarPanoramas(T,renderer,scene,[farLayer,secondFarLayer],submitPanorama);
  const fields=panorama.fields;
  const handoffs=[];
  let timedFrame=false,layoutKey=null;
  const resetGraphics=()=>panorama.clearStage(layoutKey);
  renderer.domElement?.addEventListener('webglcontextrestored',resetGraphics);
  for (const light of lights) {
    light.layers.enable(5);
    light.layers.enable(farLayer);
    light.layers.enable(secondFarLayer);
    light.layers.enable(NEAR_FIELD_LAYER);
    light.layers.enable(NEAR_RIM_LAYER);
  }

  function indexStage(layout=null,authored=null) {
    for (const entry of entries) {
      entry.object.traverse(child => child.layers.set(0));
    }
    stage.updateWorldMatrix(true, true);
    borders.index(stage,authored??new Set());
    entries=[];
    layoutKey=layout;
    const identify=createStaticIdentifier({snapshot:true});
    function indexObject(object,staticKey){
      // Group nodes carry transforms and picking identity. Their children can
      // occupy different distance fields. A cabinet or a live body is one
      // observed device, with its own screen/label capture and minimap image.
      if(object.isGroup && !object.userData.cabinetId && object.children.length){
        object.children.forEach((child,i)=>indexObject(child,staticKey && staticKey+'/'+i));
        return;
      }
      if(borders.bounds(object).isEmpty())return;
      const entry=measureObject(object);
      entry.staticKey=staticKey;
      entries.push(entry);
    }
    for(const [i,root] of stage.children.entries()){
      const sig=layout && authored?.has(root) && identify(root);
      indexObject(root,sig && i+'-'+sig);
    }
    vision.clear();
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
    return {object,position,hasSolid,panes,min:bounds.min.clone().sub(position),max:bounds.max.clone().sub(position)};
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
    entries.splice(i,1);
  }

  function update(actor, seconds, camera, scope = null, wallRadius, volume) {
    visionRadius=wallRadius;
    rearDeck=volume?.rearDeck;
    if(!timedFrame)panorama.beginFrame();
    const unit = PLATE_UNITS_PER_METRE;
    const observeFrom = avatar => ({x:avatar.x/unit, y:1-avatar.y/unit, z:(avatar.z??0)/unit,pitch:avatar.lookPitch??0,roll:avatar.lookRoll??0,
      heading:avatar.lookX || avatar.lookZ ? Math.atan2(avatar.lookX,avatar.lookZ) :
        (avatar.facing < 0 ? -Math.PI/2 : Math.PI/2)});
    const bodies = [observeFrom(actor)];
    bodies[0].halfAngle=Math.PI;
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
    let liveDepth = 0;
    const surface=renderer.domElement;
    const pixels=surface?.clientHeight?surface.clientHeight*worldPixelRatio(surface.clientWidth,surface.clientHeight):0;
    const focalPixels=camera?pixels*.5*Math.abs(camera.projectionMatrix.elements[5]):0;
    for(const field of fields)field.baseline=camera?camera.position.distanceTo(field.anchor):0;
    borders.refresh();
    if(camera)borders.view(camera,renderer.domElement?.clientWidth||1,renderer.domElement?.clientHeight||1,false,volume);
    donutGain=1;
    visibleNear=false;
    handoffs.length=0;
    farCount = 0;
    middleCount = 0;
    hiddenCount = 0;
    for (const entry of entries) {
      const {object,position,min,max} = entry;
      object.selectCabinetBody?.(actor,middleDistance*unit,scope);
      entry.capturedPosition=null; entry.capturedTime=-Infinity;
      bounds.copy(borders.bounds(object));
      position.setFromMatrixPosition(object.matrixWorld);
      min.copy(bounds.min).sub(position);
      max.copy(bounds.max).sub(position);
      entry.shown=object.visible;
      for(let parent=object.parent;entry.shown && parent && parent!==stage;parent=parent.parent)entry.shown=parent.visible;
      let metres = Infinity, nearest = 0;
      for (const [i, body] of bodies.entries()) {
        bounds.clampPoint(fields[i].origin,point).multiplyScalar(1/unit);
        const sight = vision.observe(object,point,[body],seconds);
        if (sight.current && sight.distance < metres) {
          metres=sight.distance; nearest=i;
        }
      }
      const band = !Number.isFinite(metres) ? 'hidden' : metres < centerDistance ? 'near' : metres < middleDistance ? 'middle' : 'far';
      if(entry.panes)for(const pane of entry.panes){
        const box=borders.bounds(pane);
        const range=lastScope?Math.min(box.distanceToPoint(fields[0].origin),box.distanceToPoint(fields[1].origin)):
          box.distanceToPoint(fields[0].origin);
        selectGlass(pane,range,centerDistance*unit,middleDistance*unit);
      }
      if(object.workshopLod)object.geometry=band==='near'?object.workshopLod.base:object.workshopLod.detail;
      const field=fields[nearest];
      // A solid needs its actual triangles for the eye's backface and terrain
      // cuts. A color-only shell has neither the face normals nor their depth.
      const originalFar=band==='far' && (Boolean(volume && entry.hasSolid) ||
        !farImageFits(focalPixels,metres*unit,field.baseline,panorama.farResolution()||256) ||
        !farBoundsInsideField(bounds,volume));
      // The open table is a reading surface. Its chart uses the display's
      // detail while its pedestal and the surrounding room retain the near grid.
      const nearLayer=object.userData.newsroomDetail?0:NEAR_FIELD_LAYER;
      const layer = {hidden:hiddenLayer, far:originalFar?0:field.layer, near:nearLayer, middle:0}[band];
      if (layer !== entry.layer || band!==entry.band) {
        // A frozen panorama contains remote bodies. Live name labels belong
        // to the observed near or middle image and never enter a cube capture.
        const showLabels=band==='near' || band==='middle';
        object.traverse(child=>child.layers.set(child.userData.peerLabel && !showLabels ? hiddenLayer : layer));
        entry.layer=layer;
        entry.band=band;
      }
      if (band === 'hidden') { hiddenCount++; continue; }
      if (band === 'far')farCount++;
      if (band === 'far' && !originalFar) {
        if (!entry.shown) continue;
        if(borders.admits(object))handoffs.push(entry);
        field.count++;
        panorama.observe(field,entry,bounds);
        field.extent=Math.max(field.extent,bounds.min.distanceTo(field.origin),bounds.max.distanceTo(field.origin));
      } else if (camera && borders.admits(object)) {
        if(layer===NEAR_FIELD_LAYER)visibleNear=true;
        const f=cameraForward,p=camera.position;
        const depth=((f.x>=0?bounds.max:bounds.min).x-p.x)*f.x+
          ((f.y>=0?bounds.max:bounds.min).y-p.y)*f.y+
          ((f.z>=0?bounds.max:bounds.min).z-p.z)*f.z;
        liveDepth=Math.max(liveDepth,depth);
        if(band==='middle'){
          const origin=fields[nearest].origin;
          bounds.clampPoint(origin,point).sub(p);
          const observerDepth=(origin.x-p.x)*f.x+(origin.y-p.y)*f.y+(origin.z-p.z)*f.z;
          donutGain=Math.max(donutGain,donutSamplingGain(metres,point.dot(f),observerDepth,centerDistance));
        }
      }
      if (band === 'middle') middleCount++;
    }
    if (camera && liveDepth >= camera.far) {
      // Extend by the visible depth beyond the primary plane. The long
      // optical-eye offset at deep zoom consumes none of the depth range.
      camera.far = camera.near+Math.ceil((liveDepth-camera.near)*1.1)+1;
      camera.updateProjectionMatrix();
    }
    basis=camera ? cameraBasis(camera) : null;
    panorama.display(camera,cameraForward,focalPixels);
    if(!timedFrame)panorama.endFrame();
  }

  function dispose() {
    renderer.domElement?.removeEventListener('webglcontextrestored',resetGraphics);
    projector.dispose();panorama.dispose();
  }

  function mapSolids(selectedDeviceId) {
    const unit=PLATE_UNITS_PER_METRE;
    const solids=[];
    for (const e of entries) {
      const {object,min,max}=e;
      if (!e.shown || e.layer===undefined || e.layer===hiddenLayer) continue;
      const far=e.band==='far',cached=e.layer===farLayer || e.layer===secondFarLayer;
      // A cold visible face uses the live object in drawVisible until the first capture.
      const position=cached ? e.capturedPosition??(borders.admits(object)?e.position:null) : e.position;
      if (!position) continue;
      const {cabinetId,staticGround}=object.userData;
      solids.push({x:(position.x+(min.x+max.x)/2)/unit,
        y:(position.y+(min.y+max.y)/2)/unit,
        z:(position.z+(min.z+max.z)/2)/unit,
        w:(max.x-min.x)/unit,h:(max.y-min.y)/unit,d:(max.z-min.z)/unit,
        cabinetRoot:cabinetId && !far ? object : null,cabinet:Boolean(cabinetId),selected:Boolean(cabinetId && cabinetId===selectedDeviceId),
        ground:Boolean(staticGround),plateId:object.userData.plateId});
    }
    return solids;
  }
  function mapFrame() {
    const unit=PLATE_UNITS_PER_METRE;
    const mapPose = body => body && {x:body.x,y:body.y,z:body.z,yaw:body.heading,pitch:body.pitch,roll:body.roll};
    const primary=mapPose(mapBodies[0]);
    if(primary)primary.y+=(16-unit)/unit;
    return {primary,visionRadius,rearDeck,projector,cabinetHologram,secondary:mapPose(mapBodies[1]),bearing:mapBearing,cameraBasis:basis};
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
    try{return borders.draw(paint);}
    finally{for(const [child,mask] of restore)child.layers.mask=mask;}
  }
  return {indexStage, trackObject, untrackObject, update, dispose, mapFrame,mapSolids,mapSnapshot,pickRoots:borders.pickRoots,
    centerProjection(){return {primary:fields[0].origin,secondary:lastScope?fields[1].origin:null,
      radius:centerDistance*PLATE_UNITS_PER_METRE};},
    drawVisible,donutGain:()=>donutGain,hasVisibleNear:()=>visibleNear,
    farResolution:panorama.farResolution,setFarResolution:panorama.setFarResolution,
    beginFrame(now,displayGap) { timedFrame=true; panorama.beginFrame(now,displayGap); },
    endFrame(now) { timedFrame=false; panorama.endFrame(now); },
    setRadii,setDistance(metres) {return setRadii(centerDistance,metres);},
    inspect() { return {near:entries.length-middleCount-farCount-hiddenCount, middle:middleCount, far:farCount,
      hidden:hiddenCount, culledBorders:borders.rejectedCount(), centerDistance,middleDistance, cache:panorama.inspect(), observer:lastScope && {...lastScope}}; }
  };
}
