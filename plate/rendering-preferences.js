import {FIELD_RADII_KEY,MIDDLE_DISTANCE_KEY,FAR_RESOLUTION_KEY,CENTER_RESOLUTION_KEY,
  WORLD_RASTER_KEY,RENDERING_KEY,validRenderingPatch,saveRenderingPatch,readFieldRadii,
  readFarResolution,setWorldRaster,setCenterRaster,setOutline,reloadWorldRaster,reloadCenterRaster,reloadOutline} from './plate-display.js';

const pending=new WeakMap();
const settingKeys=[FIELD_RADII_KEY,MIDDLE_DISTANCE_KEY,FAR_RESOLUTION_KEY,CENTER_RESOLUTION_KEY,WORLD_RASTER_KEY];

// Keep unconfirmed changes local. An unrelated preference change, in the same
// tab or another tab, must not implicitly retry or discard a failed operation.
export function changeRendering({fields},patch,report){
  if(!validRenderingPatch(patch))return {applied:false,saved:false};
  if(patch.center!=null)fields.setRadii(patch.center,patch.outer);
  if(patch.resolution!=null)fields.setFarResolution(patch.resolution);
  if(patch.worldRaster)setWorldRaster(patch.worldRaster,false);
  if(patch.centerRaster)setCenterRaster(patch.centerRaster,false);
  if(patch.outline)setOutline(patch.outline,false);
  const saved=saveRenderingPatch(patch),remaining={...pending.get(fields)};
  if(saved)for(const key of Object.keys(patch))delete remaining[key];
  else Object.assign(remaining,patch);
  if(Object.keys(remaining).length)pending.set(fields,remaining);
  else pending.delete(fields);
  report?.(saved);
  return {applied:true,saved};
}

// Both existing pages operate on the same pending values. Retrying storage
// must never reapply a field or capture the temporary comparison settings.
export function renderingSaveControls({fields},tex,button){
  const status=tex('p','');
  const retry=button('Retry graphics save',()=>{
    const patch=pending.get(fields);
    if(!patch)return;
    const saved=saveRenderingPatch(patch);
    if(saved)pending.delete(fields);
    report(saved);
  });
  function report(saved){
    const patch=pending.get(fields);
    retry.hidden=!patch;
    const names=[];
    if(patch?.center!=null)names.push('field radii');
    if(patch?.centerRaster)names.push('Center resolution');
    if(patch?.worldRaster)names.push('Donut resolution');
    if(patch?.outline)names.push('outline width');
    if(patch?.resolution!=null)names.push('outer sphere resolution');
    status.textContent=(saved?'Graphics change saved. ':'')+
      (patch?'Applied for the session only · '+names.join(', ')+'.':'');
    status.hidden=!status.textContent;
  }
  report(false);
  return {status,retry,report};
}

export function refreshRendering(renderer,event){
  const key=event.key,group=key===null || key===RENDERING_KEY;
  if(!group && !settingKeys.includes(key))return;
  try{if(event.storageArea && event.storageArea!==globalThis.localStorage)return;}catch{return;}
  const fields=renderer?.fields,unsaved=pending.get(fields)??{};
  if((group || key===FIELD_RADII_KEY || key===MIDDLE_DISTANCE_KEY) && unsaved.center==null){
    const {center,outer}=readFieldRadii();
    fields?.setRadii(center,outer);
  }
  if((group || key===FAR_RESOLUTION_KEY) && unsaved.resolution==null)fields?.setFarResolution(readFarResolution());
  if((group || key===WORLD_RASTER_KEY) && !unsaved.worldRaster)reloadWorldRaster();
  if(group && !unsaved.outline)reloadOutline();
  if((group || key===CENTER_RESOLUTION_KEY) && !unsaved.centerRaster)reloadCenterRaster();
}
