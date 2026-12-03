import {centerRasterMode,worldRasterMode,setCenterRaster,setWorldRaster,saveFarResolution} from './plate-display.js';

export const graphicsTiers=[
  {id:'switch-1',label:'Switch 1 target / Potato',center:'low',world:'standard',far:0},
  {id:'switch-2',label:'Switch 2 target',center:'standard',world:'high',far:512},
  {id:'desktop',label:'Full PC',center:'high',world:'native',far:2048}
];

export function currentGraphicsTier(fields) {
  return graphicsTiers.find(tier=>tier.center===centerRasterMode() &&
    tier.world===worldRasterMode() && tier.far===fields.farResolution())?.id ?? 'custom';
}

export function applyGraphicsTier(id,fields) {
  const tier=graphicsTiers.find(profile=>profile.id===id);
  if(!tier)return false;
  setCenterRaster(tier.center);
  setWorldRaster(tier.world);
  saveFarResolution(tier.far);
  fields.setFarResolution(tier.far);
  return true;
}

const preferenceKey='max.world.gpu-preference.v1';
export const gpuChoices=[['default','Browser default'],['low-power','Power saving'],['high-performance','High performance']];
export function gpuPreference() {
  try {
    const value=localStorage.getItem(preferenceKey);
    return gpuChoices.find(([key])=>key===value)?.[0] ?? 'default';
  } catch {return 'default';}
}
export function saveGpuPreference(value) {
  if(!gpuChoices.some(([key])=>key===value))return false;
  try {localStorage.setItem(preferenceKey,value);return true;} catch {return false;}
}

export function webglDevice(gl,isWebGL2) {
  const kind=isWebGL2?'WebGL 2':'WebGL 1';
  try {
    const extension=gl.getExtension('WEBGL_debug_renderer_info');
    const name=extension && gl.getParameter(extension.UNMASKED_RENDERER_WEBGL);
    if(name)return kind+' · '+name;
  } catch {}
  return kind+' · adapter name unavailable';
}
