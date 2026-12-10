import { eyeHeading } from '../plate/avatar-eye.js';
import { createCameraAim } from '../plate/camera-aim.js';
import {
  avatarRadius, avatarCrownHeight, avatarScreenAnchor, createCameraViewState,
  createFollowCameraHeight, shoulderZoomPivot, stabilizeFollowFrame
} from '../plate/plate-camera.js';
import { pullBackToOverview } from './follow-zoom.js';
import { PLATE_SCALE } from './gravy-core.js';

export const bodyViews = ['follow', 'close', 'wide', 'first'];
const cameraKey = 'max.plate.camera.v1';

export function readPreferences(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch {}
  return {};
}

// Read before writing so camera slots, save files and other preferences survive.
export function updatePreference(key, name, value) {
  const prefs = readPreferences(key);
  prefs[name] = value;
  try { localStorage.setItem(key, JSON.stringify(prefs)); } catch {}
}

export function createPrimaryLens(T, camera, lens, height) {
  const aim = createCameraAim(T, camera);
  const target = new T.Vector3(), anchor = new T.Vector3();
  return (body, eye, width, viewportHeight) => {
    const {view, zoom} = lens;
    const aspect = width / viewportHeight, narrow = aspect < .85;
    const yaw = eyeHeading(eye) + Math.PI, pitch = -eye.lookPitch;
    const advance = narrow ? 84 : 64;
    const arm = Math.max(376, 255 / Math.max(.34, aspect)) *
      (view === 'close' ? .72 : view === 'wide' ? 1.48 : 1);
    const level = height.sightline !== 'elevated';
    const orbit = level ? pitch : height.orbitPitch(view, zoom, pitch, arm, 44);
    const crown = body.y + avatarCrownHeight - avatarRadius;
    camera.aspect = aspect;
    camera.fov = narrow ? 58 : 46;
    camera.updateProjectionMatrix();
    if (view === 'first') {
      camera.position.set(body.x, crown, body.z);
      target.set(body.x - Math.sin(yaw) * Math.cos(pitch) * 60,
        crown - Math.sin(pitch) * 60, body.z - Math.cos(yaw) * Math.cos(pitch) * 60);
    } else {
      if (level) target.set(body.x, crown, body.z);
      else target.set(body.x - Math.sin(yaw) * advance, body.y + 44,
        body.z - Math.cos(yaw) * advance);
      const length = level ? arm - advance : arm;
      camera.position.set(target.x + length * Math.sin(yaw) * Math.cos(orbit),
        target.y + length * Math.sin(orbit), target.z + length * Math.cos(yaw) * Math.cos(orbit));
    }
    aim(target, yaw);
    if (eye.lookRoll) camera.rotateZ(-eye.lookRoll);
    if (view !== 'first') {
      const frame = {zoom, arm:level ? arm - advance : arm, advance:level ? 0 : advance,
        lift:level ? avatarRadius : 44,
        neutralPitch:level ? 0 : height.orbitPitch(view, zoom, 0, arm, 44), sightline:height.sightline};
      if (zoom < .25) stabilizeFollowFrame(camera, body, {...frame, zoom:1});
      anchor.copy(body);
      if (height.sightline === 'shoulder' && zoom <= 1) shoulderZoomPivot(camera, anchor);
      else if (zoom > 1 || level) anchor.y = crown;
      pullBackToOverview(camera, anchor, zoom, aspect, 10000, eye, 1, arm);
      stabilizeFollowFrame(camera, body, frame);
    } else camera.userData.followShell = null;
    camera.updateMatrixWorld();
  };
}

function createAvatar(T) {
  const size = 128;
  const pixels = new Uint8Array(size * size * 4).fill(255);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x + .5 - size / 2, dy = y + .5 - size / 2;
      pixels[4 * (y * size + x) + 3] = dx * dx + dy * dy <= size * size / 4 ? 255 : 0;
    }
  }
  const mask = new T.DataTexture(pixels, size, size, T.RGBAFormat);
  mask.magFilter = T.LinearFilter;
  mask.minFilter = T.LinearMipmapLinearFilter;
  mask.generateMipmaps = true;
  mask.needsUpdate = true;
  const diameter = avatarRadius * 2;
  // The opaque pass writes depth only for texels inside the circle.
  const avatar = new T.Mesh(new T.PlaneGeometry(diameter, diameter),
    new T.MeshBasicMaterial({map:mask, color:0xf3a354, alphaTest:.5}));
  avatar.name = 'foundation-avatar';
  return avatar;
}

function createGroundReference(T) {
  const marks = new T.Group();
  marks.name = 'ground-reference';
  const material = new T.MeshBasicMaterial({color:0x87927c});
  // Three ground strokes around the starting position give distance and direction.
  const geometry = new T.PlaneGeometry(1, 1);
  for (const [x, z, length, angle] of [[-62, -84, 44, .22], [92, -180, 30, -.54], [24, 110, 22, .8]]) {
    const mark = new T.Mesh(geometry, material);
    mark.rotation.x = -Math.PI / 2;
    mark.rotation.z = angle;
    mark.scale.set(length, 5, 1);
    mark.position.set(x, 0, z);
    marks.add(mark);
  }
  return marks;
}

export function createFoundationScene(canvas) {
  const T = globalThis.THREE;
  const renderer = new T.WebGLRenderer({canvas, antialias:true});
  const scene = new T.Scene();
  scene.background = new T.Color(0x26374a);
  const camera = new T.PerspectiveCamera(46, 1, 1, 1000000);
  const savedMode = readPreferences(cameraKey).mode;
  const lens = createCameraViewState(bodyViews.includes(savedMode) ? savedMode : 'follow',
    mode => updatePreference(cameraKey, 'mode', mode));
  const height = createFollowCameraHeight();
  const frame = createPrimaryLens(T, camera, lens, height);
  const eye = {lookX:0, lookZ:-1024, lookRoll:0, lookPitch:0, facing:1};
  const avatar = createAvatar(T);
  const reference = createGroundReference(T);
  const ground = new T.Mesh(new T.PlaneGeometry(1000000, 1000000),
    new T.MeshBasicMaterial({color:0x536958, side:T.DoubleSide}));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground, reference, avatar);
  const contact = new T.Mesh(new T.CircleGeometry(avatarRadius * .9, 32),
    new T.MeshBasicMaterial({color:0x263c3b, transparent:true, opacity:.22, depthWrite:false}));
  contact.rotation.x = -Math.PI / 2;
  scene.add(contact);
  let lastWidth = 0, lastHeight = 0, ratio = 0, screenAnchor = null;
  function draw(state) {
    const width = canvas.clientWidth, viewportHeight = canvas.clientHeight;
    if (!width || !viewportHeight) return;
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    if (width !== lastWidth || viewportHeight !== lastHeight || ratio !== dpr) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, viewportHeight, false);
      lastWidth = width; lastHeight = viewportHeight; ratio = dpr;
    }
    const x = state.x / PLATE_SCALE, y = state.y / PLATE_SCALE, z = state.z / PLATE_SCALE;
    // Convert world-fixed ground marks into the body's moving X/Z origin.
    avatar.position.set(0, avatarRadius - y, 0);
    reference.position.set(-x, .08, -z);
    contact.position.set(0, .16, 0);
    contact.material.opacity = .23 / (1 + Math.max(0, -y) / 100);
    avatar.visible = lens.view !== 'first' && lens.zoom < 5;
    frame(avatar.position, eye, width, viewportHeight);
    avatar.quaternion.copy(camera.quaternion);
    screenAnchor = avatarScreenAnchor(camera, avatar.position, width, viewportHeight, !avatar.visible);
    renderer.render(scene, camera);
  }
  return {draw, eye, lens, height, anchor:() => screenAnchor,
    nextCamera() { lens.select(bodyViews[(bodyViews.indexOf(lens.view) + 1) % bodyViews.length]); }};
}
