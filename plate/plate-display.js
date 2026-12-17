// World coordinates are metres. Each plate maps its authored coordinates to
// metres before sharing these observer-centred presentation ranges.
export const NEAR_METRES = 12;
export const DEFAULT_MIDDLE_METRES = 21.75;
export const MIDDLE_DISTANCE_KEY = 'max.world.middle-distance-metres.v1';
export const FIELD_RADII_KEY='max.world.field-radii.v1';
export const FAR_RESOLUTION_KEY='max.world.far-snapshot-pixels.v1';
export const FAR_RESOLUTIONS=Object.freeze([0,512,1024,2048]);
export const FAR_FACE_CAPACITY=72;
// One atomic write for a tier or retry. Missing entries continue to use the
// legacy preferences, including the responsive phone default when no mode was set.
export const RENDERING_KEY='max.world.rendering.v2';

function storedRendering(storage){
  const raw=storage.getItem(RENDERING_KEY);
  if(raw==null)return null;
  const settings=JSON.parse(raw);
  if(!validRenderingPatch(settings))throw Error('Invalid saved rendering settings.');
  return settings;
}
function retained(storage){
  try{return storedRendering(storage??globalThis.localStorage);}catch{return null;}
}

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

export function readFarResolution(storage) {
  try {
    const prefs=storage??globalThis.localStorage,settings=retained(prefs);
    if(settings?.resolution!=null)return settings.resolution;
    const stored=prefs.getItem(FAR_RESOLUTION_KEY);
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
export const saveFarResolution=(resolution,storage)=>saveRenderingPatch({resolution},storage);

// A 90-degree face needs two focal lengths of samples. Pay for complete
// depth bands only: a partial set of faces cannot replace their live meshes.
export function farPixelBudget(base,maximum) {
  return maximum>base ? 16*1024*1024 : FAR_FACE_CAPACITY*base*base;
}
export function farFaceSizes(requests,base,maximum,focalPixels) {
  const ceiling=maximum || base;
  const required=Math.max(base,2*focalPixels);
  const sizes=new Map();
  if(required>ceiling || !Number.isFinite(required))return sizes;
  // These un-mipped, clamp-to-edge targets support non-power-of-two sides.
  // A short size interval absorbs small resize changes without assigning an
  // entire 2048-square attachment to a face requiring just over 1024 samples.
  const size=Math.min(ceiling,Math.ceil(required/32)*32);
  const capacity=Math.min(FAR_FACE_CAPACITY,Math.floor(farPixelBudget(base,ceiling)/(size*size)));
  const bands=new Map();
  for(const {band,key} of requests){
    if(!bands.has(band))bands.set(band,new Set());
    bands.get(band).add(key);
  }
  // Requests are ranked by visibility and bearing. Observers at the same
  // anchor may share a face, so charge it only on first admission.
  for(const keys of bands.values()){
    let additional=0;
    for(const key of keys)if(!sizes.has(key))additional++;
    if(sizes.size+additional>capacity)continue;
    for(const key of keys)sizes.set(key,size);
  }
  return sizes;
}

export function validFieldRadii(center,outer) {
  return Number.isFinite(center) && Number.isFinite(outer) && center>0 && outer>center;
}
export function readFieldRadii(storage) {
  try {
    const prefs=storage || globalThis.localStorage;
    const settings=retained(prefs);
    const pair=settings?.center!=null?settings:JSON.parse(prefs.getItem(FIELD_RADII_KEY));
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
  return saveRenderingPatch({center,outer},storage);
}
export const readMiddleDistance=storage=>readFieldRadii(storage).outer;
export const saveMiddleDistance=(outer,storage)=>saveFieldRadii(readFieldRadii(storage).center,outer,storage);

// The temporary comparison changes the image handoff, while glass, labels,
// speech and optical instruments keep their normal viewing distances.
export function createFieldComparison(panorama,apply){
  const configured={...readFieldRadii(),resolution:panorama.farResolution()};
  let active=false;
  function refresh(){
    const settings=active?{center:.01,outer:.02,resolution:2048}:configured;
    panorama.setFarResolution(settings.resolution);
    apply(settings.center,settings.outer);
  }
  function setRadii(center,outer){
    if(!validFieldRadii(center,outer))return false;
    configured.center=center;configured.outer=outer;refresh();return true;
  }
  return {
    configured,active:()=>active,
    controls:{
      outerComparison:()=>active,
      setRadii,setDistance:outer=>setRadii(configured.center,outer),
      farResolution:panorama.farResolution,
      setFarResolution(size){
        if(!FAR_RESOLUTIONS.includes(size))return;
        configured.resolution=size;refresh();
      },
      setOuterComparison(enabled){
        if(typeof enabled!=='boolean')return false;
        if(active!==enabled){active=enabled;refresh();}
        return active;
      }
    }
  };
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
export const WORLD_RASTER_MODES=Object.freeze([['low','360p reference'],['standard','720p reference'],['high','1080p reference'],['display','Match display pixels']]);
const validRaster=id=>WORLD_RASTER_MODES.some(([key])=>key===id);
const phoneViewport=globalThis.matchMedia?.('(pointer:coarse) and (max-width:600px), (pointer:coarse) and (max-height:600px)');
let worldRaster;
export const worldRasterMode=()=>worldRaster??(phoneViewport?.matches?'standard':'display');
export function setWorldRaster(id,persist=true){
  if(id==='native')id='display'; // Older Full PC profiles saved this name.
  if(!validRaster(id))return false;
  worldRaster=id;
  return !persist || saveRenderingPatch({worldRaster:id});
}
// Both rims share one reference raster. Projection shrinks authored texels
// with optical depth. Increasing the viewport density for the most distant
// object would multiply every draw, including unrelated foreground pixels.
export function worldPixelRatio(w,h,requested,maxSide){
  const native=displayPixelRatio(w,h,requested,maxSide);
  const mode=worldRasterMode();
  if(mode==='display')return native;
  const height=mode==='standard'?720:mode==='low'?360:1080;
  return Math.min(native,height/Math.min(w,h),(height*16/9)/Math.max(w,h));
}

export const CENTER_RESOLUTION_KEY='max.world.center-resolution.v1';
export const CENTER_RESOLUTIONS=Object.freeze([
  ['blob','Up to 24 × 16 · soft',24],['coarser','Up to 48 × 32 · soft',48],['coarse','Up to 96 × 64',96],
  ['low','Up to 192 × 128',192],['standard','Up to 384 × 256',384],['high','Up to 768 × 512',768],
  ['native','Full world resolution',Infinity]
]);

// Width is measured on the output raster. The largest setting follows one
// local Center sample. Keep the line independent of the artwork's resolution.
export const OUTLINE_MODES=Object.freeze([['fine','Fine'],['pencil','Pencil'],['pixel','One Center pixel']]);
const validOutline=value=>OUTLINE_MODES.some(([key])=>key===value);
let outline;
export const outlineMode=()=>outline;
export function reloadOutline(storage){
  const value=retained(storage)?.outline;
  outline=validOutline(value)?value:'pencil';
}
export function setOutline(value,persist=true){
  if(!validOutline(value))return false;
  outline=value;
  return !persist || saveRenderingPatch({outline:value});
}

const centerPreset=id=>CENTER_RESOLUTIONS.find(([key])=>key===id);
let centerResolution=centerPreset('standard');
export function validRenderingPatch(value){
  if(!value || typeof value!=='object' || Array.isArray(value))return false;
  const keys=Object.keys(value);
  if(!keys.length || keys.some(k=>!['center','outer','resolution','centerRaster','worldRaster','outline'].includes(k)))return false;
  return (!(keys.includes('center')||keys.includes('outer')) || validFieldRadii(value.center,value.outer)) &&
    (!keys.includes('resolution') || FAR_RESOLUTIONS.includes(value.resolution)) &&
    (!keys.includes('outline') || validOutline(value.outline)) &&
    (!keys.includes('worldRaster') || validRaster(value.worldRaster)) &&
    (!keys.includes('centerRaster') || Boolean(centerPreset(value.centerRaster)));
}
export function saveRenderingPatch(patch,storage){
  if(!validRenderingPatch(patch))return false;
  try{
    const prefs=storage??globalThis.localStorage,previous=storedRendering(prefs);
    let key=RENDERING_KEY,value=JSON.stringify({...previous,...patch});
    // Keep legacy single-setting clients in sync until the first group save.
    if(previous===null){
      const {center,outer,resolution,worldRaster,centerRaster}=patch;
      if(Object.keys(patch).length===1){
        if(resolution!=null){key=FAR_RESOLUTION_KEY;value=String(resolution);}
        else if(worldRaster){key=WORLD_RASTER_KEY;value=worldRaster;}
        else if(centerRaster){key=CENTER_RESOLUTION_KEY;value=centerRaster;}
      }else if(center!=null && Object.keys(patch).length===2){
        key=FIELD_RADII_KEY;value=JSON.stringify({center,outer});
      }
    }
    prefs.setItem(key,value);
    return prefs.getItem(key)===value;
  }catch{return false;}
}
export function reloadWorldRaster(storage){
  let stored;
  try{stored=retained(storage)?.worldRaster??(storage??globalThis.localStorage)?.getItem(WORLD_RASTER_KEY);}catch{}
  if(stored==='native')stored='display'; // Older Full PC profiles saved this name.
  worldRaster=validRaster(stored)?stored:null;
}
export function reloadCenterRaster(storage){
  let stored;
  try{stored=retained(storage)?.centerRaster??(storage??globalThis.localStorage)?.getItem(CENTER_RESOLUTION_KEY);}catch{}
  centerResolution=centerPreset(stored)??centerPreset('standard');
}
reloadWorldRaster();
reloadCenterRaster();
reloadOutline();
export const centerRasterMode=()=>centerResolution[0];
export const centerSoftEdges=()=>centerResolution[0]==='blob' || centerResolution[0]==='coarser';
export function setCenterRaster(id,persist=true){
  const preset=centerPreset(id);
  if(!preset)return false;
  centerResolution=preset;
  return !persist || saveRenderingPatch({centerRaster:id});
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

// In the normal player view the 64-cell facing diameter subtends
// 2*focal*radius/(depth-radius). Retain the chosen close detail floor
// when the ball is small. Bound the footprint to a screenful and unwind
// the magnification as the lens passes the crown into first person.
export function playerSampling(width,height,camera,origin,radius,bodyRadius,canvasSpan){
  if(centerRasterMode()!=='standard' || worldRasterMode()!=='standard' ||
     !(radius>0 && bodyRadius>0))return null;
  const projectionY=camera.projectionMatrix.elements[5],m=camera.matrixWorldInverse.elements;
  const depth=-(m[2]*origin.x+m[6]*origin.y+m[10]*origin.z+m[14]);
  const floor=centerPixelPitch(width,height,projectionY,depth,radius);
  if(!(floor>1))return null;
  const focal=height*.5*Math.abs(projectionY);
  const diameter=Math.min(width,height,canvasSpan??2*focal*bodyRadius/Math.max(1,depth-bodyRadius));
  const t=Math.max(0,Math.min(1,depth/(3*bodyRadius)));
  const core=floor+Math.max(0,diameter/64-floor)*t*t*(3-2*t);
  return {core,floor};
}

// Share this expression across the rim, its composite and the existing
// contour pass. Ranges stay relative to the original physical Center radius.
export const playerPitchShader=`
  uniform vec4 playerPortrait[4];
  float portraitPitch(vec2 pixel){
    for(int i=0;i<4;i++){
      vec4 disk=playerPortrait[i];
      if(disk.w==0.)break;
      vec2 delta=pixel-disk.xy;
      if(dot(delta,delta)<=disk.z*disk.z)return disk.w;
    }
    return 0.;
  }
  float playerPitch(float core,float r){
    return mix(core,1.,smoothstep(.75,1.,r));
  }`;

export function centerPitchAt(corePitch,distanceFraction,profile){
  if(profile){
    // Hold the marble grid through the first three quarters of Center.
    // Resolve to the original full grid at its boundary with the Donut.
    const u=Math.max(0,Math.min(1,4*distanceFraction-3));
    return 1+(corePitch-1)*(1-u*u*(3-2*u));
  }
  // Custom tiers retain their original projected scale and native endpoint.
  const t=Math.max(0,Math.min(1,distanceFraction));
  return corePitch/(1+(corePitch-1)*t);
}

export function centerRasterPitch(corePitch,distanceFraction,profile){
  const pitch=centerPitchAt(corePitch,distanceFraction,profile);
  // Canvas clips spans on a finite set of grids. Snap to the closest
  // quarter-octave (at most 9.1% pitch error), including the two endpoints.
  if(pitch===1 || pitch===corePitch)return pitch;
  const snapped=2**(Math.round(4*Math.log2(pitch))/4);
  return Math.abs(Math.log(pitch/corePitch))<Math.abs(Math.log(pitch/snapped)) ? corePitch : snapped;
}
