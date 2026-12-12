import {centerBufferSize,centerRasterMode,worldRasterMode,worldPixelRatio,validRenderingPatch,
  validFieldRadii,CENTER_RESOLUTIONS,WORLD_RASTER_MODES} from './plate-display.js';
import {changeRendering} from './rendering-preferences.js';

export const RENDERING_PROFILES_KEY='max.world.rendering-profiles.v1';
const pending=new WeakMap();
const pixels=n=>Number.isSafeInteger(n) && n>0;
const raster=size=>pixels(size?.width) && pixels(size.height);

// Sample the normal field choices and the buffer actually in use. A frame
// can still belong to the preceding tier or to a lost context. Never record
// its dimensions as the newly requested setting.
export function renderingSnapshot(renderer){
  const {configured}=renderer.fields.inspect();
  const {center,outer,resolution}=configured;
  const settings={center,outer,resolution,worldRaster:worldRasterMode(),centerRaster:centerRasterMode()};
  if(!validRenderingPatch(settings))return null;
  const surface=renderer.frameSource?.(),limits=renderer.renderingLimits?.();
  if(!raster(surface) || (limits && (!raster(limits) || !pixels(limits.maxTextureSize))))return null;
  const {clientWidth:w,clientHeight:h}=surface;
  const ratio=worldPixelRatio(w,h,globalThis.devicePixelRatio,limits?.maxDisplaySide);
  const round=limits?Math.floor:Math.round;
  if(!(w>0 && h>0) || surface.width!==Math.max(1,round(w*ratio)) ||
     surface.height!==Math.max(1,round(h*ratio)))return null;
  const {width,height}=limits??surface;
  // Match the near pass budget and the two panorama backends. A face is
  // admitted only if it fits, so this is a ceiling, not a capture count.
  const size=limits?Math.min(resolution||256,limits.maxTextureSize):resolution||192;
  const budget=limits?centerBufferSize(width,height):centerBufferSize(w*ratio,h*ratio);
  return {configured:settings,effective:{center,outer,resolution:size,worldRaster:{width,height},centerRaster:budget}};
}

function validProfile(profile){
  const {name,configured,effective}=profile??{};
  return typeof name==='string' && name && name===name.trim() &&
    validRenderingPatch(configured) && !('outline' in configured) && Object.keys(configured).length===5 &&
    validFieldRadii(effective?.center,effective?.outer) && effective.center===configured.center &&
    effective.outer===configured.outer && pixels(effective.resolution) &&
    effective.resolution<=(configured.resolution||256) && raster(effective.worldRaster) && raster(effective.centerRaster);
}

// Keep the device's named choices independent from the live preference
// patch, scene files, camera, and input state. Re-read before each write to
// preserve other names saved since this page opened.
function storedProfiles(){
  const data=globalThis.localStorage.getItem(RENDERING_PROFILES_KEY);
  const profiles=data===null?[]:JSON.parse(data);
  if(!Array.isArray(profiles) || !profiles.every(validProfile))throw Error('Invalid rendering profiles.');
  const byName=new Map(profiles.map(profile=>[profile.name,profile]));
  if(profiles.length!==byName.size)throw Error('Duplicate rendering profile.');
  return byName;
}
export function renderingProfiles({fields}){
  let records,unavailable=false;
  try{records=storedProfiles();}
  catch{records=new Map();unavailable=true;}
  const drafts=pending.get(fields);
  for(const [name,profile] of drafts??[])records.set(name,structuredClone(profile));
  return {profiles:[...records.values()],pending:new Set(drafts?.keys()),unavailable};
}

function retain(fields,profile){
  const drafts=pending.get(fields)??new Map();
  let saved=false;
  try{
    const profiles=storedProfiles();
    profiles.set(profile.name,profile);
    const text=JSON.stringify([...profiles.values()]);
    globalThis.localStorage.setItem(RENDERING_PROFILES_KEY,text);
    saved=globalThis.localStorage.getItem(RENDERING_PROFILES_KEY)===text;
  }catch{}
  if(saved)drafts.delete(profile.name);
  else drafts.set(profile.name,profile);
  if(drafts.size)pending.set(fields,drafts);
  else pending.delete(fields);
  return saved;
}
export function saveRenderingProfile(renderer,name){
  name=name?.trim();
  if(!name)return {saved:false,error:'Enter a rendering profile name.'};
  const snapshot=renderingSnapshot(renderer);
  if(!snapshot)return {saved:false,error:'Wait for the current scene buffer, then save again.'};
  return {saved:retain(renderer.fields,{name,...snapshot}),name};
}
export function retryRenderingProfile({fields},name){
  const profile=pending.get(fields)?.get(name);
  return profile?retain(fields,profile):false;
}
export function applyRenderingProfile(renderer,name,report){
  const profile=renderingProfiles(renderer).profiles.find(row=>row.name===name);
  if(!profile)return {applied:false,saved:false};
  // Never copy another display's measured limits back into the controls.
  return changeRendering(renderer,profile.configured,report);
}

const dimensions=({width,height})=>width+' × '+height;
function outputLabel({worldRaster,centerRaster,resolution}){
  return 'Center budget '+dimensions(centerRaster)+' px · Donut '+dimensions(worldRaster)+' px · Far up to '+resolution+' px per face';
}
export function effectiveRenderingLabel(renderer){
  const snapshot=renderingSnapshot(renderer);
  return snapshot?'Normal settings on this device · '+outputLabel(snapshot.effective):'Waiting for the current scene buffer.';
}

export function renderingProfileControls(renderer,{tex,button,makeSelect,edit,applied}){
  const [field,select]=makeSelect('Rendering profile',[],'');
  const detail=tex('p',''),status=tex('p','');
  let names=[],library;
  const selected=()=>names[select.selectedIndex];
  function describe(){
    const profile=library.profiles[select.selectedIndex];
    field.hidden=apply.hidden=detail.hidden=!profile;
    retry.hidden=!library.pending.has(selected());
    if(!profile)return;
    const {name,configured:c,effective}=profile;
    const center=CENTER_RESOLUTIONS.find(([id])=>id===c.centerRaster)[1];
    const world=WORLD_RASTER_MODES.find(([id])=>id===c.worldRaster)[1];
    detail.textContent=name+(retry.hidden?'':' · Session only')+' · '+c.center+' m / '+c.outer+' m · Center '+center+
      ' · Donut '+world+' · Far '+(c.resolution?c.resolution+' px per face':'low')+
      '. At capture · '+outputLabel(effective)+'.';
  }
  function refresh(name,message=''){
    library=renderingProfiles(renderer);
    names=library.profiles.map(profile=>profile.name);
    name??=library.pending.values().next().value;
    select.replaceChildren(...names.map((label,i)=>{
      const option=tex('option',label+(library.pending.has(label)?' · Session only':''));
      option.value='profile-'+i;
      return option;
    }));
    select.selectedIndex=names.length?Math.max(0,names.indexOf(name)):-1;
    status.textContent=message+(library.unavailable?' Saved profiles could not be read.':'');
    status.hidden=!status.textContent;
    describe();
  }
  function report(name,saved){
    refresh(name,saved?'Rendering profile saved · '+name+'.':'Rendering profile available for this session only · '+name+'.');
  }
  function store(value){
    const {name,saved,error}=saveRenderingProfile(renderer,value);
    if(error)refresh(selected(),error);
    else report(name,saved);
  }
  const nameField=edit?null:tex('label','Rendering profile name','field-label');
  const input=edit?null:tex('input','');
  if(input){input.type='text';input.autocomplete='off';nameField.append(input);}
  const save=button('Save rendering profile',()=>edit?edit(store):store(input.value));
  const retry=button('Retry profile save',()=>report(selected(),retryRenderingProfile(renderer,selected())));
  const apply=button('Apply rendering profile',()=>{
    const name=selected();
    const result=applyRenderingProfile(renderer,name);
    if(result.applied)applied(result.saved);
    refresh(name,result.applied?'Applied rendering profile · '+name+'.':'Profile unavailable.');
  });
  select.onchange=()=>{status.hidden=true;describe();};
  refresh();
  return [...(nameField?[nameField]:[]),save,field,detail,apply,status,retry];
}
