import {centerRasterMode,worldRasterMode} from './plate-display.js';
import {changeRendering} from './rendering-preferences.js';

export const graphicsTiers=[
  {id:'phone',label:'Phone',center:'standard',world:'standard',far:1024},
  {id:'switch-1',label:'Switch 1 target / Potato',center:'low',world:'standard',far:0},
  {id:'switch-2',label:'Switch 2 target',center:'standard',world:'high',far:512},
  {id:'desktop',label:'Full PC',center:'high',world:'display',far:2048},
  {id:'display-4k',label:'4K display',center:'standard',world:'display',far:0}
];

export function currentGraphicsTier(fields) {
  const resolution=fields.inspect?.().configured?.resolution??fields.farResolution();
  return graphicsTiers.find(tier=>tier.center===centerRasterMode() &&
    tier.world===worldRasterMode() && tier.far===resolution)?.id ?? 'custom';
}

export function applyGraphicsTier(id,fields,report) {
  const tier=graphicsTiers.find(profile=>profile.id===id);
  if(!tier)return false;
  return changeRendering({fields},{centerRaster:tier.center,worldRaster:tier.world,resolution:tier.far},report).applied;
}

const preferenceKey='max.world.gpu-preference.v1';
export const gpuChoices=[['default','Browser default'],['low-power','Power saving'],['high-performance','High performance']];
export function gpuPreference() {
  try {
    const value=localStorage.getItem(preferenceKey);
    return gpuChoices.find(([key])=>key===value)?.[0] ?? 'high-performance';
  } catch {return 'high-performance';}
}
export function saveGpuPreference(value) {
  if(!gpuChoices.some(([key])=>key===value))return false;
  try {localStorage.setItem(preferenceKey,value);return localStorage.getItem(preferenceKey)===value;} catch {return false;}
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

// A newer worker can be serving this tab the release it opened with.
export async function playingRelease() {
  let channel;
  try {
    const worker=navigator.serviceWorker?.controller;
    if(!worker)return null;
    channel=new MessageChannel();
    const release=await new Promise(resolve=>{
      const timeout=setTimeout(()=>resolve(null),1000);
      channel.port1.onmessage=event=>{clearTimeout(timeout);resolve(event.data);};
      worker.postMessage('map-stream:document-release',[channel.port2]);
    });
    return typeof release==='string' && /^[0-9a-f]{64}$/.test(release)?release.slice(0,12):null;
  }catch{return null;}
  finally{channel?.port1.close();channel?.port2.close();}
}
