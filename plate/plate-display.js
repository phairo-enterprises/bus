// World coordinates are metres. Each plate maps its authored coordinates to
// metres before sharing these observer-centred presentation ranges.
export const NEAR_METRES = 16;
export const DEFAULT_MIDDLE_METRES = 29;
export const MIDDLE_DISTANCE_KEY = 'max.world.middle-distance-metres.v1';
export const FAR_RESOLUTION_KEY='max.world.far-snapshot-pixels.v1';
export const FAR_RESOLUTIONS=Object.freeze([0,512,1024,2048]);
export const FAR_FACE_CAPACITY=72;

export function readFarResolution() {
  try {
    const value=Number(localStorage.getItem(FAR_RESOLUTION_KEY));
    return FAR_RESOLUTIONS.includes(value)?value:0;
  } catch {return 0;}
}
export function saveFarResolution(value) {
  if(!FAR_RESOLUTIONS.includes(value))return false;
  try{localStorage.setItem(FAR_RESOLUTION_KEY,String(value));}catch{}
  return true;
}

// Reserve a normal face for every admitted direction/depth band. A larger
// ceiling first sharpens the leading visible face, then shares the remaining
// backing pixels among the other faces. A stationary ranking is deterministic.
export function farPixelBudget(base,maximum) {
  return maximum>base ? 16*1024*1024 : FAR_FACE_CAPACITY*base*base;
}
export function farFaceSizes(requests,base,maximum) {
  const sizes=new Map();
  for(const {key} of requests){
    sizes.set(key,base);
    if(sizes.size===FAR_FACE_CAPACITY)break;
  }
  if(!sizes.size || maximum<=base)return sizes;
  let spare=farPixelBudget(base,maximum)-sizes.size*base*base;
  function promote(key,size){
    const cost=size*size-sizes.get(key)**2;
    if(cost>0 && cost<=spare){spare-=cost;sizes.set(key,size);}
  }
  promote(sizes.keys().next().value,maximum);
  for(let size=512;size<=maximum;size*=2)for(const key of sizes.keys())promote(key,size);
  return sizes;
}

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

export const WORLD_RASTER_KEY='max.world.viewport-resolution.v1';
export const WORLD_RASTER_MODES=Object.freeze([['low','Low · 360p'],['standard','Standard · 720p'],['high','High · 1080p'],['native','Display resolution']]);
function initialRaster(){
  try{return globalThis.localStorage?.getItem(WORLD_RASTER_KEY);}catch{return null;}
}
const validRaster=id=>WORLD_RASTER_MODES.some(([key])=>key===id);
let worldRaster=initialRaster();
if(!validRaster(worldRaster))worldRaster='standard';
export const worldRasterMode=()=>worldRaster;
export function setWorldRaster(id,persist=true){
  if(!validRaster(id))return false;
  worldRaster=id;
  if(persist)try{globalThis.localStorage?.setItem(WORLD_RASTER_KEY,id);}catch{}
  return true;
}
export function worldPixelRatio(w,h,requested,maxSide){
  const native=displayPixelRatio(w,h,requested,maxSide);
  if(worldRaster==='native')return native;
  const height=worldRaster==='standard'?720:worldRaster==='low'?360:1080;
  return Math.min(native,height/Math.min(w,h),(height*16/9)/Math.max(w,h));
}
