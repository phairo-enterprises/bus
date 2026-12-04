// World coordinates are metres. Each plate maps its authored coordinates to
// metres before sharing these observer-centred presentation ranges.
export const NEAR_METRES = 12;
export const DEFAULT_MIDDLE_METRES = 21.75;
export const MIDDLE_DISTANCE_KEY = 'max.world.middle-distance-metres.v1';
export const FIELD_RADII_KEY='max.world.field-radii.v1';
export const FAR_RESOLUTION_KEY='max.world.far-snapshot-pixels.v1';
export const FAR_RESOLUTIONS=Object.freeze([0,512,1024,2048]);
export const FAR_FACE_CAPACITY=72;

// Keep the entire observed horizon inside the face budget. Adjacent depth
// slices share a capture only when the current view would overflow the cache.
// Directions and observers remain independent, including at cube seams.
export function fitFarBands(groups) {
  let width=1;
  let result=groups;
  function faceCount() {
    let count=0;
    for(const bands of result)for(const band of bands.values())for(const face of band.items)if(face.length)count++;
    return count;
  }
  while(faceCount()>FAR_FACE_CAPACITY){
    width*=2;
    result=groups.map(bands=>{
      const merged=new Map();
      for(const [level,source] of bands){
        const key=Math.floor(level/width)*width;
        let target=merged.get(key);
        if(!target){target={min:Infinity,max:0,items:Array.from({length:6},()=>[])};merged.set(key,target);}
        target.min=Math.min(target.min,source.min);target.max=Math.max(target.max,source.max);
        for(let i=0;i<6;i++)for(const entry of source.items[i])target.items[i].push(entry);
      }
      return merged;
    });
  }
  return result;
}

export function readFarResolution() {
  try {
    const stored=localStorage.getItem(FAR_RESOLUTION_KEY);
    const value=Number(stored);
    if(stored!==null && FAR_RESOLUTIONS.includes(value))return value;
  } catch {}
  return 1024;
}

// A cubeface spans 90 degrees. One texel at its centre subtends roughly
// 2 / size radians. Bound the apparent motion of the original silhouette
// when the projection eye is translated away from the captured view.
export function farImageFits(focalPixels,range,baseline,faceSize){
  return faceSize>=2*focalPixels && range>baseline && baseline*focalPixels<=range-baseline;
}

export function shellFitsPixel(near,far,radius,offset,baseline,screenSlope,focalPixels,steps){
  // A point and its shell image lie on the same capture ray. Their viewing
  // rays form a triangle with doubled area <= baseline * radial separation.
  // A faceted shell can sit inside its vertex radius. Unit directions on one
  // cube-face triangle differ by at most 2*sqrt(2)/steps in chord length.
  const proxyNear=(radius-offset)*(1-4/(steps*steps)),proxyFar=radius+offset;
  if(Math.min(near,proxyNear)<=baseline)return false;
  const separation=Math.max(proxyFar-near,far-proxyNear);
  // At the corner of a perspective viewport, a single display pixel spans
  // atan(slope+1/focalPixels)-atan(slope); that corner is the worst case.
  const inverseSine=Math.hypot(1,focalPixels*(1+screenSlope*screenSlope)+screenSlope);
  return baseline*separation*inverseSine<=(near-baseline)*(proxyNear-baseline);
}

// A cached patch has no per-pixel world depth. Keep clipping the original
// primitive whenever its bounds can cross a visibility or terrain plane.
export function farBoundsInsideField(box,volume){
  if(!volume)return true;
  function distance(plane,nearest){
    const n=plane.normal,{min,max}=box;
    return plane.constant+
      n.x*((n.x>=0)===nearest?min.x:max.x)+
      n.y*((n.y>=0)===nearest?min.y:max.y)+
      n.z*((n.z>=0)===nearest?min.z:max.z);
  }
  return volume.planes.every(plane=>distance(plane,true)>0) &&
    volume.floorShadows.every(shadow=>shadow.some(plane=>distance(plane,false)<0));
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

export function validFieldRadii(center,outer) {
  return Number.isFinite(center) && Number.isFinite(outer) && center>0 && outer>center;
}
export function readFieldRadii(storage) {
  try {
    const prefs=storage || globalThis.localStorage;
    const pair=JSON.parse(prefs.getItem(FIELD_RADII_KEY));
    if(pair && validFieldRadii(pair.center,pair.outer))return {center:pair.center,outer:pair.outer};
  } catch {}
  try {
    const outer=Number((storage || globalThis.localStorage).getItem(MIDDLE_DISTANCE_KEY));
    // The earlier outer-only setting always ran with a 16 m Center.
    if(validFieldRadii(16,outer))return {center:16,outer};
  }catch{}
  return {center:NEAR_METRES,outer:DEFAULT_MIDDLE_METRES};
}
export function saveFieldRadii(center,outer,storage) {
  if(!validFieldRadii(center,outer))return false;
  try{(storage || globalThis.localStorage).setItem(FIELD_RADII_KEY,JSON.stringify({center,outer}));}
  catch {} // This session can still use the selected range if storage is unavailable.
  return true;
}
export const readMiddleDistance=storage=>readFieldRadii(storage).outer;
export const saveMiddleDistance=(outer,storage)=>saveFieldRadii(readFieldRadii(storage).center,outer,storage);

// The CSS box times the browser's display scale is the drawable pixel count.
// A single canvas stays within a 16-megapixel allocation and the renderer’s
// maximum supported dimension; 1440p and 4K use their full drawable area.
export function displayPixelRatio(width, height, requested = globalThis.devicePixelRatio || 1, maxSide = 8192) {
  if (!(width > 0 && height > 0 && maxSide > 0)) return 1;
  const native = Number.isFinite(requested) && requested > 0 ? requested : 1;
  return Math.min(native, maxSide / Math.max(width, height), Math.sqrt(16777216 / (width * height)));
}

export const WORLD_RASTER_KEY='max.world.viewport-resolution.v1';
export const WORLD_RASTER_MODES=Object.freeze([['low','360p reference'],['standard','720p reference'],['high','1080p reference'],['native','Display resolution with supersampling'],['display','Match display pixels']]);
function initialRaster(){
  try{return globalThis.localStorage?.getItem(WORLD_RASTER_KEY);}catch{return null;}
}
const validRaster=id=>WORLD_RASTER_MODES.some(([key])=>key===id);
let worldRaster=initialRaster();
if(!validRaster(worldRaster))worldRaster='native';
export const worldRasterMode=()=>worldRaster;
export function useCanvasRasterDefault(){
  if(!validRaster(initialRaster()))worldRaster='display';
}
export function setWorldRaster(id,persist=true){
  if(!validRaster(id))return false;
  worldRaster=id;
  if(persist)try{globalThis.localStorage?.setItem(WORLD_RASTER_KEY,id);}catch{}
  return true;
}
// Projection scales as 1 / optical depth. Compare each visible Donut border
// with its projected size on the same observer ray at the Center boundary.
// An offset camera (including deep zoom) has a different depth from the body.
export function donutSamplingGain(metres,depth,observerDepth,centerRadius=NEAR_METRES) {
  if(!(metres>centerRadius && depth>0))return 1;
  const entryDepth=observerDepth+(depth-observerDepth)*centerRadius/metres;
  return Math.max(1,entryDepth>0 ? depth/entryDepth : metres/centerRadius);
}

// Grow immediately to cover the largest visible request. Give a smaller
// allocation time to settle so crossing a border cannot resize every frame.
export function createDonutRaster() {
  let current=1,releaseAt=0;
  return (demand,now)=>{
    const next=Math.ceil(Math.max(1,demand)*4)/4;
    if(next>=current){current=next;releaseAt=now+750;}
    else if(now>=releaseAt){current=next;releaseAt=now+750;}
    return current;
  };
}
export function worldPixelRatio(w,h,requested,maxSide,gain=1){
  const native=displayPixelRatio(w,h,requested,maxSide);
  if(worldRaster==='display')return native;
  const height=worldRaster==='standard'?720:worldRaster==='low'?360:1080;
  const base=worldRaster==='native' ? native : Math.min(native,height/Math.min(w,h),(height*16/9)/Math.max(w,h));
  return displayPixelRatio(w,h,base*gain,maxSide);
}

export const CENTER_RESOLUTION_KEY='max.world.center-resolution.v1';
export const CENTER_RESOLUTIONS=Object.freeze([
  ['blob','Up to 24 × 16 · soft',24],['coarser','Up to 48 × 32 · soft',48],['coarse','Up to 96 × 64',96],
  ['low','Up to 192 × 128',192],['standard','Up to 384 × 256',384],['high','Up to 768 × 512',768],
  ['native','Full world resolution',Infinity]
]);
const centerPreset=id=>CENTER_RESOLUTIONS.find(([key])=>key===id);
let centerResolution=centerPreset('standard');
try{centerResolution=centerPreset(globalThis.localStorage?.getItem(CENTER_RESOLUTION_KEY))??centerResolution;}catch{}
export const centerRasterMode=()=>centerResolution[0];
export const centerSoftEdges=()=>centerResolution[0]==='blob' || centerResolution[0]==='coarser';
export function setCenterRaster(id,persist=true){
  const preset=centerPreset(id);
  if(!preset)return false;
  centerResolution=preset;
  if(persist)try{globalThis.localStorage?.setItem(CENTER_RESOLUTION_KEY,id);}catch{}
  return true;
}
export function centerBufferSize(width,height){
  const cap=centerResolution[2];
  const scale=cap===Infinity?1:Math.min(.5,cap/width,(cap*2/3)/height);
  return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}

// The front +/-45 degree chord is on the inner rim of the Donut. Its
// projected width controls the screen footprint of one Center sample.
// Once the rim fills the view, keep the selected close-up pixel size.
export function centerPixelPitch(width,height,projectionY,observerDepth,radius){
  const coarse=centerBufferSize(width,height);
  const closePitch=Math.max(width/coarse.width,height/coarse.height);
  const halfChord=radius*Math.SQRT1_2;
  const chordDepth=Math.max(0,observerDepth)+halfChord;
  const chord=height*Math.abs(projectionY)*halfChord/chordDepth;
  return Math.max(1,closePitch*Math.min(1,chord/Math.min(width,height)));
}

// Flat at both endpoints: the inner pixels hold their size near the eye,
// and the outermost Center samples already match the Donut's grid.
export function centerPitchAt(corePitch,distanceFraction){
  const t=Math.max(0,Math.min(1,(distanceFraction-.75)*4));
  return 1+(corePitch-1)*(1-t*t*(3-2*t));
}

export function centerRasterPitch(corePitch,distanceFraction){
  if(corePitch<=1.25)return 1;
  const pitch=centerPitchAt(corePitch,distanceFraction);
  if(pitch<=1.25)return 1;
  // A new Canvas sampling grid must start at the pitch it replaces. Otherwise
  // an arbitrarily small dolly can change every sampled edge in the courtyard.
  const enter=Math.min(1,(corePitch-1.25)/.125);
  const coarse=1+(corePitch-1)*enter*enter*(3-2*enter);
  const middle=(1+corePitch)/2;
  if(corePitch<=2 || pitch>=(middle+corePitch)/2)return coarse;
  const split=Math.min(1,(corePitch-2)/.25);
  return coarse+(middle-coarse)*split*split*(3-2*split);
}
