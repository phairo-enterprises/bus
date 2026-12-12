import {WORLD_TOP_SPEED} from './plate-movement.js?v=void-20261202-1';

// One draw per local ball. Keep only the appearance slot, never a device ID.
export function finishForSlot(slot){
  if(slot===0)return 'crystal';
  if(slot<=50)return 'spiral';
  if(slot<=100)return 'glass';
}
function localFinish(){
  const key='max.plate.marble-slot.v1';
  try{
    const saved=globalThis.localStorage?.getItem(key);
    if(/^[0-9]{1,3}$/.test(saved))return finishForSlot(Number(saved));
  }catch{}
  if(!globalThis.crypto?.getRandomValues)return;
  const sample=new Uint16Array(1);
  do{globalThis.crypto.getRandomValues(sample);}while(sample[0]>=65000);
  const slot=sample[0]%1000;
  try{globalThis.localStorage?.setItem(key,String(slot));}catch{}
  return finishForSlot(slot);
}

export function peerFinish(peer){
  if(peer.ghost || peer.manualDrivingBody)return;
  // A permutation of each thousand resident slots, independent of load order.
  if(Number.isSafeInteger(peer.ordinal) && peer.ordinal>=0)
    return finishForSlot(((peer.ordinal%1000)*617+(peer.bot?367:211))%1000);
  if(peer.id==null)return;
  let hash=2166136261;
  for(const ch of String(peer.id))hash=Math.imul(hash^ch.charCodeAt(0),16777619);
  return finishForSlot((hash>>>0)%1000);
}

// Read phase from the dominant travel axis. Keep its last orientation at
// rest so a stop a single lattice unit from an edge remains visible.
// The main marble keeps the spiral unless the saved slot supplies a
// special glass or crystal interior. Resident rarity remains independent.
export function createMarbleMotion(finish=localFinish()??'spiral'){
  let axis='x',sign=1,arrival;
  return (source,body,visit)=>{
    const vx=source.vx??0,vy=source.vy??0,vz=source.vz??0;
    const speed=Math.hypot(vx,vy,vz);
    if(speed || arrival!==visit){
      const ax=Math.abs(vx),ay=Math.abs(vy),az=Math.abs(vz);
      axis=ay>ax && ay>az?'y':az>ax?'z':'x';
      sign=(axis==='x'?vx:axis==='y'?vy:vz)<0?-1:1;
      arrival=visit;
    }
    const position=sign*(source[axis]??0);
    const pixelPhase=position-Math.floor(position);
    if(!speed && !pixelPhase && !source.spinAngle && !finish)return body;
    return {...body,marbleFinish:finish,pixelPhase,speedRatio:Math.min(1,speed*48/WORLD_TOP_SPEED)};
  };
}
