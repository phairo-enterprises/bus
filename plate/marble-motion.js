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

// Keep the local ball's existing finish through the cabinet and the linked
// courses. Dedicated travelers and optical sources keep their own artwork.
export function hasMarbleShell(map){
  return map.id==='backup-strats' || Boolean(map.cabinetExhibit) ||
    map.campaign==='Rat Race' || map.campaign==='Subgame Zero';
}

// Spin is already carried by the projected body. Keep the same finish across views.
export function createMarbleMotion(finish=localFinish()??'spiral'){
  return (_source,body)=>finish?{...body,marbleFinish:finish}:body;
}
