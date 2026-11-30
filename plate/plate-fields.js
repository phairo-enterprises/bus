import {NEAR_METRES, readMiddleDistance} from './plate-display.js';

// The plate draws the World model at 29 authored units per metre. Classify
// the nearest point on the object, so a long platform underfoot stays sharp.
export const PLATE_UNITS_PER_METRE = 29;
const farLayer = 1;

export function createPlateFields(T, renderer, scene, stage, lights) {
  const bounds = new T.Box3(), observer = new T.Vector3();
  let entries = [], farCount = 0, middleCount = 0, captureTime = -Infinity;
  let middleDistance = readMiddleDistance();
  let target, capture, orb;
  for (const light of lights) light.layers.enable(farLayer);

  function indexStage() {
    for (const entry of entries) {
      if (entry.band === 'far') entry.object.traverse(child => child.layers.set(0));
    }
    stage.updateWorldMatrix(true, true);
    entries = stage.children.map(object => {
      bounds.setFromObject(object);
      return {object, min:bounds.min.clone().sub(object.position),
        max:bounds.max.clone().sub(object.position), band:'near'};
    });
    captureTime = -Infinity;
  }

  function buildOrb() {
    target = new T.WebGLCubeRenderTarget(256, {minFilter:T.LinearFilter, magFilter:T.LinearFilter});
    capture = new T.CubeCamera(1, 24000, target);
    capture.layers.set(farLayer);
    const material = new T.ShaderMaterial({
      uniforms:{panorama:{value:target.texture}}, side:T.BackSide,
      depthTest:false, depthWrite:false,
      vertexShader:`varying vec3 direction;
        void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
          gl_Position.z=gl_Position.w*0.99999;}`,
      fragmentShader:`varying vec3 direction; uniform samplerCube panorama;
        void main(){gl_FragColor=textureCube(panorama,normalize(direction));}`
    });
    orb = new T.Mesh(new T.SphereGeometry(1,48,24), material);
    orb.renderOrder = -1000;
    scene.add(orb);
  }

  function update(actor, seconds, camera) {
    observer.set(actor.x,-actor.y + PLATE_UNITS_PER_METRE,0);
    let changed = false;
    let farExtent = 0, liveExtent = 0;
    farCount = 0;
    middleCount = 0;
    for (const entry of entries) {
      const {object,min,max} = entry;
      bounds.min.copy(min).add(object.position);
      bounds.max.copy(max).add(object.position);
      const metres = bounds.distanceToPoint(observer) / PLATE_UNITS_PER_METRE;
      const band = metres < NEAR_METRES ? 'near' : metres < middleDistance ? 'middle' : 'far';
      if (band !== entry.band) {
        if (band === 'far' || entry.band === 'far') {
          object.traverse(child => child.layers.set(band === 'far' ? farLayer : 0));
          changed = true;
        }
        entry.band = band;
      }
      if (band === 'far') {
        farCount++;
        farExtent = Math.max(farExtent, bounds.min.distanceTo(observer), bounds.max.distanceTo(observer));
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
    if (!farCount) {
      if (orb) orb.visible = false;
      return;
    }
    if (!orb) buildOrb();
    orb.visible = true;
    // A pinned cinematic station can sit outside the observer's middle band.
    // Keep the projection around the lens as well as the observation point.
    const radius = Math.max(middleDistance * PLATE_UNITS_PER_METRE,
      camera ? camera.position.distanceTo(observer) + 10 : 0);
    orb.scale.setScalar(radius);
    if (!changed && seconds >= captureTime && seconds - captureTime < 2) return;
    // Every corner's displacement along each cube face's depth axis is bounded
    // by the larger of these two lengths, even for asymmetric boxes.
    if (farExtent >= capture.children[0].far) {
      for (const face of capture.children) {
        face.far = Math.ceil(farExtent * 1.1);
        face.updateProjectionMatrix();
      }
    }
    capture.position.copy(observer);
    capture.updateMatrixWorld(true);
    capture.update(renderer, scene);
    orb.position.copy(observer);
    captureTime = seconds;
  }

  function dispose() {
    if (!orb) return;
    scene.remove(orb);
    orb.geometry.dispose();
    orb.material.dispose();
    target.dispose();
  }

  return {indexStage, update, dispose,
    setDistance(metres) { middleDistance = metres; captureTime = -Infinity; },
    inspect() { return {near:entries.length-middleCount-farCount, middle:middleCount, far:farCount, middleDistance}; }
  };
}
