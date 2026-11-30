// World coordinates are metres. Each plate maps its authored coordinates to
// metres before sharing these observer-centred presentation ranges.
export const NEAR_METRES = 16;
export const DEFAULT_MIDDLE_METRES = 29;
export const MIDDLE_DISTANCE_KEY = 'max.world.middle-distance-metres.v1';

function validMiddleDistance(value) {
  return Number.isSafeInteger(value) && value > NEAR_METRES;
}

export function readMiddleDistance(storage) {
  try {
    const value = Number((storage || globalThis.localStorage).getItem(MIDDLE_DISTANCE_KEY));
    if (validMiddleDistance(value)) return value;
  } catch {}
  return DEFAULT_MIDDLE_METRES;
}

export function saveMiddleDistance(metres, storage) {
  if (!validMiddleDistance(metres)) return false;
  try { (storage || globalThis.localStorage).setItem(MIDDLE_DISTANCE_KEY, String(metres)); }
  catch {} // This session can still use the selected range if storage is unavailable.
  return true;
}

// The CSS box times the browser's display scale is the drawable pixel count.
// A single canvas stays within a 16-megapixel allocation and the renderer’s
// maximum supported dimension; 1440p and 4K use their full drawable area.
export function displayPixelRatio(width, height, requested = globalThis.devicePixelRatio || 1, maxSide = 8192) {
  if (!(width > 0 && height > 0 && maxSide > 0)) return 1;
  const native = Number.isFinite(requested) && requested > 0 ? requested : 1;
  return Math.min(native, maxSide / Math.max(width, height), Math.sqrt(16777216 / (width * height)));
}
