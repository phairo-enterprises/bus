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

// The cave sky and concourse stone come from the original courtyard palette.
const groundColor = 0x485d60;

function cellSeed(x, z) {
  let bits = Math.imul(x, 0x9e3779b1) ^ Math.imul(z, 0x85ebca77) ^ 0x41c64e6d;
  bits = Math.imul(bits ^ (bits >>> 16), 0x21f0aaad);
  return (bits ^ (bits >>> 15)) >>> 0;
}

function groundInlays(T, group, geometry, spacing, palette) {
  // One jittered inlay per cell. Every outer slot is ground-colored before
  // recycling, even when crossing a corner of the active neighborhood.
  const count = 49;
  const material = new T.MeshBasicMaterial({
    side:T.DoubleSide, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1
  });
  const field = new T.InstancedMesh(geometry, material, count);
  field.frustumCulled = false;
  group.add(field);
  const ground = new T.Color(groundColor), color = new T.Color();
  const colors = palette.map(value => new T.Color(value));
  const transform = new T.Object3D();
  const slots = Array.from({length:count}, () => ({x:0, z:0, ink:0, fade:-1}));
  let centerX, centerZ, lastX, lastZ;
  return (x, z) => {
    if (x === lastX && z === lastZ) return;
    lastX = x;
    lastZ = z;
    const cellX = Math.floor(x / spacing), cellZ = Math.floor(z / spacing);
    if (centerX !== cellX || centerZ !== cellZ) {
      centerX = cellX;
      centerZ = cellZ;
      field.position.set(cellX * spacing, 0, cellZ * spacing);
      let index = 0;
      for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
        const seed = cellSeed(cellX + dx, cellZ + dz);
        const slot = slots[index];
        slot.x = (dx + .08 + .84 * (seed & 255) / 255) * spacing;
        slot.z = (dz + .08 + .84 * ((seed >>> 8) & 255) / 255) * spacing;
        slot.ink = (seed >>> 28) % colors.length;
        slot.fade = -1;
        const length = spacing * (.22 + .27 * ((seed >>> 23) & 31) / 31);
        transform.position.set(slot.x, 0, slot.z);
        transform.rotation.y = Math.PI * 2 * ((seed >>> 16) & 127) / 128;
        transform.scale.set(length, 1, length * (.14 + .12 * (seed >>> 30) / 3));
        transform.updateMatrix();
        field.setMatrixAt(index++, transform.matrix);
      }
      field.instanceMatrix.needsUpdate = true;
    }
    // Work entirely in cell-local coordinates, including after a distant load.
    const localX = x - field.position.x, localZ = z - field.position.z;
    let changed = false;
    for (let i = 0; i < count; i++) {
      const slot = slots[i];
      const distance = Math.hypot(slot.x - localX, slot.z - localZ) / spacing;
      const fade = Math.max(0, Math.min(1, 3 - distance));
      if (fade === slot.fade) continue;
      slot.fade = fade;
      field.setColorAt(i, color.copy(ground).lerp(colors[slot.ink], fade * fade * (3 - 2 * fade)));
      changed = true;
    }
    if (changed) field.instanceColor.needsUpdate = true;
  };
}

function createGroundReference(T) {
  const marks = new T.Group();
  marks.name = 'ground-reference';
  // Flat, tapered angular inlays echo the original polygon silhouettes.
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute([
    -.54,0,-.18, -.12,0,-.42, .19,0,-.13, .53,0,.07, .14,0,.22, -.15,0,.05
  ], 3));
  shape.setIndex([0,1,5, 1,2,5, 2,4,5, 2,3,4]);
  const distant = groundInlays(T, marks, shape, 920, [0x3f5269, 0x466775, 0x575f76]);
  const near = groundInlays(T, marks, shape, 182, [0x62a9ae, 0x8e84b1, 0x86a697, 0x87a7ba]);
  return {marks, update(x, z) {
    marks.position.set(-x, .08, -z);
    distant(x, z);
    near(x, z);
  }};
}

export function createFoundationScene(canvas) {
  const T = globalThis.THREE;
  const renderer = new T.WebGLRenderer({canvas, antialias:true});
  const scene = new T.Scene();
  scene.background = new T.Color(0x223366);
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
    new T.MeshBasicMaterial({color:groundColor, side:T.DoubleSide}));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground, reference.marks, avatar);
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
    reference.update(x, z);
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
