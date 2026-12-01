import {NEAR_METRES, readMiddleDistance} from './plate-display.js';
import {createAvatarVision} from './avatar-vision.js?v=2bc5dc7f320d';
import {NEAR_FIELD_LAYER} from './near-field-pass.js?v=bd36c08648c5';

// The plate draws the World model at 29 authored units per metre. Classify
// the nearest point on the object, so a long platform underfoot stays sharp.
export const PLATE_UNITS_PER_METRE = 29;
const farLayer = 1;
const hiddenLayer = 2;
const secondFarLayer = 4;

export function createPlateFields(T, renderer, scene, stage, lights) {
  const bounds = new T.Box3(), clearColor = new T.Color();
  let entries = [], farCount = 0, middleCount = 0, hiddenCount = 0;
  let lastScope = null, mapBodies = [];
  const point = new T.Vector3(), cameraForward = new T.Vector3();
  let mapBearing;
  let lastGroundSample = -Infinity;
  // Live meshes and video screens have no frozen rear sample. Turning away
  // withdraws them immediately instead of updating them behind the avatar.
  const vision = createAvatarVision({retentionSeconds:0});
  let middleDistance = readMiddleDistance();
  const fields = [farLayer,secondFarLayer].map(layer => ({
    layer, origin:new T.Vector3(), count:0, extent:0, time:-Infinity, orb:null
  }));
  for (const light of lights) {
    light.layers.enable(farLayer);
    light.layers.enable(secondFarLayer);
    light.layers.enable(NEAR_FIELD_LAYER);
  }

  function indexStage() {
    for (const entry of entries) {
      entry.object.traverse(child => child.layers.set(0));
    }
    stage.updateWorldMatrix(true, true);
    entries = stage.children.map(measureObject);
    vision.clear();
    lastGroundSample = -Infinity;
    mapBodies = [];
    lastScope = null;
    for (const field of fields) field.time = -Infinity;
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
    const [removed]=entries.splice(i,1);
    for (const field of fields) if (field.layer===removed.layer) field.time=-Infinity;
  }

  function buildOrb(field) {
    const target = new T.WebGLCubeRenderTarget(256, {format:T.RGBAFormat,minFilter:T.LinearFilter, magFilter:T.LinearFilter});
    const capture = new T.CubeCamera(1, 24000, target);
    capture.layers.set(field.layer);
    const material = new T.ShaderMaterial({
      uniforms:{panorama:{value:target.texture}}, side:T.BackSide,
      depthTest:false, depthWrite:false,
      // Draw panoramas before live meshes, yet let each saved glass pixel
      // blend over the sky or the other avatar's panorama.
      blending:T.CustomBlending, blendEquation:T.AddEquation,
      blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
      vertexShader:`varying vec3 direction;
        void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
          gl_Position.z=gl_Position.w*0.99999;}`,
      fragmentShader:`varying vec3 direction; uniform samplerCube panorama;
        void main(){
          vec4 sampleColor=textureCube(panorama,normalize(direction));
          if(sampleColor.a<0.004) discard;
          gl_FragColor=sampleColor;
        }`
    });
    const orb = new T.Mesh(new T.SphereGeometry(1,48,24), material);
    orb.renderOrder = field.layer === farLayer ? -1000 : -1001;
    scene.add(orb);
    Object.assign(field,{target,capture,orb});
  }

  function update(actor, seconds, camera, scope = null) {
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
      if (sampleGround) entry.groundSample=null;
      bounds.min.copy(min).add(object.position);
      bounds.max.copy(max).add(object.position);
      let metres = Infinity, nearest = 0;
      for (const [i, body] of bodies.entries()) {
        bounds.clampPoint(fields[i].origin,point).multiplyScalar(1/unit);
        const sight = vision.observe(object,point,[body],seconds);
        if (sight.current && sight.distance < metres) {
          metres=sight.distance; nearest=i;
          // Only the surface sample passed to the observing body is available to the HUD.
          entry.sampleX=point.x; entry.sampleZ=point.z;
        }
        if (i===0 && object.userData.staticGround && sampleGround && !sight.current) {
          const distance=Math.hypot(point.x-body.x,point.y-body.y,point.z-body.z);
          if (distance<NEAR_METRES) entry.groundSample={distance,x:point.x,z:point.z};
        }
      }
      if (metres===Infinity && entry.groundSample) {
        const sample=entry.groundSample;
        metres=sample.distance; nearest=0; entry.sampleX=sample.x; entry.sampleZ=sample.z;
      }
      const band = !Number.isFinite(metres) ? 'hidden' : metres < NEAR_METRES ? 'near' : metres < middleDistance ? 'middle' : 'far';
      const layer = {hidden:hiddenLayer, far:fields[nearest].layer, near:NEAR_FIELD_LAYER, middle:0}[band];
      if (layer !== entry.layer) {
        // A frozen panorama contains remote bodies. Live name labels belong
        // to the observed near or middle image and never enter a cube capture.
        const showLabels=band==='near' || band==='middle';
        object.traverse(child=>child.layers.set(child.userData.peerLabel && !showLabels ? hiddenLayer : layer));
        for (const field of fields) if (entry.layer===field.layer || layer===field.layer) field.time=-Infinity;
        entry.layer=layer;
      }
      if (band === 'hidden') { hiddenCount++; continue; }
      if (band === 'far') {
        farCount++;
        const field=fields[nearest];
        field.count++;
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
    for (const field of fields) updateOrb(field,seconds,camera);
  }

  function updateOrb(field,seconds,camera) {
    if (!field.count) {
      if (field.orb) field.orb.visible = false;
      return;
    }
    if (!field.orb) buildOrb(field);
    const {orb,capture,origin} = field;
    orb.visible = true;
    // A pinned cinematic station can sit outside the observer's middle band.
    // Keep the projection around the lens as well as the observation point.
    const radius = Math.max(middleDistance * PLATE_UNITS_PER_METRE,
      camera ? camera.position.distanceTo(origin) + 10 : 0);
    orb.scale.setScalar(radius);
    if (seconds >= field.time && seconds-field.time < 2) return;
    // Every corner's displacement along each cube face's depth axis is bounded
    // by the larger of these two lengths, even for asymmetric boxes.
    if (field.extent >= capture.children[0].far) {
      for (const face of capture.children) {
        face.far = Math.ceil(field.extent * 1.1);
        face.updateProjectionMatrix();
      }
    }
    capture.position.copy(origin);
    capture.updateMatrixWorld(true);
    // An empty direction from either observer must leave the other observer's
    // capture visible. Preserve the authored sky color under translucent ink.
    const background=scene.background, alpha=renderer.getClearAlpha();
    renderer.getClearColor(clearColor);
    try {
      scene.background=null;
      renderer.setClearColor(0,0);
      capture.update(renderer,scene);
    } finally {
      scene.background=background;
      renderer.setClearColor(clearColor,alpha);
    }
    orb.position.copy(origin);
    field.time=seconds;
    // Freeze map fixes on the same refresh as the far image. Moving geometry
    // cannot publish a newer position between cube captures.
    for (const entry of entries) if (entry.layer === field.layer && entry.object.visible) {
      entry.captureX=entry.sampleX; entry.captureZ=entry.sampleZ;
    }
  }

  function dispose() {
    for (const {orb,target} of fields) if (orb) {
      scene.remove(orb);
      orb.geometry.dispose();
      orb.material.dispose();
      target.dispose();
    }
  }

  function mapSnapshot(selectedDeviceId) {
    const mapPose = body => body && {x:body.x,z:body.z,yaw:body.heading};
    const marks=[];
    for (const e of entries) {
      if (e.layer===hiddenLayer || e.layer===undefined || !e.object.visible) continue;
      const far=e.layer===farLayer || e.layer===secondFarLayer;
      const cabinetId=e.object.userData.cabinetId;
      marks.push({x:far?e.captureX:e.sampleX,z:far?e.captureZ:e.sampleZ,
        field:far?'orb':e.layer===NEAR_FIELD_LAYER?'near':'donut',
        cabinet:Boolean(cabinetId),selected:Boolean(cabinetId && cabinetId===selectedDeviceId)});
    }
    return {primary:mapPose(mapBodies[0]),secondary:mapPose(mapBodies[1]),bearing:mapBearing,marks};
  }
  return {indexStage, trackObject, untrackObject, update, dispose, mapSnapshot,
    setDistance(metres) { middleDistance = metres; for (const field of fields) field.time=-Infinity; },
    inspect() { return {near:entries.length-middleCount-farCount-hiddenCount, middle:middleCount, far:farCount,
      hidden:hiddenCount, middleDistance, observer:lastScope && {...lastScope}}; }
  };
}
