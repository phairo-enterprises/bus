import { isBodyCameraView } from '../plate/plate-camera.js';

const format = 'max.foundation.view.v1';
const viewKeys = ['format', 'eye', 'mode', 'zoom', 'sightline', 'heightStops'];
const eyeKeys = ['lookX', 'lookZ', 'lookPitch', 'lookRoll', 'facing'];

function requireFields(value, keys) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== keys.length || !keys.every(key => Object.hasOwn(value, key))) {
    throw new TypeError('Invalid foundation view record structure.');
  }
}

function copyEye({lookX, lookZ, lookPitch, lookRoll, facing}) {
  if (![lookX, lookZ, lookPitch, lookRoll].every(Number.isFinite) || (facing !== 1 && facing !== -1)) {
    throw new RangeError('Invalid foundation eye direction, angle, or facing.');
  }
  return {lookX, lookZ, lookPitch, lookRoll, facing};
}

export function captureViewState({eye, lens, height}) {
  const {view: mode, zoom} = lens;
  if (!isBodyCameraView(mode, zoom)) throw new RangeError('Invalid body camera mode or zoom.');
  return {format, eye: copyEye(eye), mode, zoom, sightline: height.sightline, heightStops: height.captureStops()};
}

// During a session import, prepare the view first, import the checkpoint, then
// call the returned function before releasing live input. Preparation changes
// no live state. The commit holds only detached values and the real scene targets.
export function prepareViewRestore({eye, lens, height}, record) {
  requireFields(record, viewKeys);
  if (record.format !== format) throw new RangeError('Unsupported foundation view format.');
  const {eye: savedEye, mode, zoom, sightline, heightStops} = record;
  requireFields(savedEye, eyeKeys);
  const nextEye = copyEye(savedEye);
  const applyLens = lens.prepareBodyView(mode, zoom);
  const applyHeight = height.prepareRestore(sightline, heightStops);
  return () => {
    applyHeight();
    applyLens();
    Object.assign(eye, nextEye);
  };
}

export function restoreViewState(scene, record) {
  const applyView = prepareViewRestore(scene, record);
  applyView();
}
