// These are client tuning defaults. The movement component keeps its own fixed tick.
export const budgetFields=Object.freeze([
  {key:'bytesPerSecond',label:'Network payload bytes per second',initial:262144},
  {key:'verticesPerFrame',label:'Submitted vertex references per frame',initial:1500000},
  {key:'opaqueFaces',label:'Opaque triangles per frame',initial:500000},
  {key:'transparentFaces',label:'Transparent triangles per frame',initial:250000},
  {key:'texturedFaces',label:'Textured triangles per frame',initial:250000}
]);
const preference='max.world.play-budget.v1';
const limits=Object.fromEntries(budgetFields.map(field=>[field.key,field.initial]));
const valid=value=>Number.isSafeInteger(value) && value>=1 && value<=2147483647;
try{
  const saved=JSON.parse(globalThis.localStorage.getItem(preference));
  for(const {key} of budgetFields)if(valid(saved?.[key]))limits[key]=saved[key];
}catch{}
export function budgetLimits(){return {...limits};}
export function setBudgetLimits(values){
  if(!budgetFields.every(({key})=>valid(values[key])))return false;
  for(const {key} of budgetFields)limits[key]=values[key];
  try{globalThis.localStorage.setItem(preference,JSON.stringify(limits));}catch{}
  return true;
}

// Ten short buckets keep receipt traffic bounded even when many peers are active.
const buckets=Array.from({length:10},()=>({slot:-1,bytes:0}));
let vertices=0,opaque=0,transparent=0,textured=0,lastPaint=-Infinity;
const workerChannelName='max.world.asset-traffic.v1';
let workerChannel;
// A controlled document can receive its verified assets from a service
// worker. Only cache misses carry network bytes, and the worker owns that
// measurement. Share the count across clients using the same connection.
if(globalThis.document && globalThis.BroadcastChannel){
  try{
    workerChannel=new BroadcastChannel(workerChannelName);
    workerChannel.onmessage=({data})=>{
      // An older pinned worker sends just the byte count. New workers
      // timestamp the receipt before a busy first draw can delay delivery.
      if(Number.isSafeInteger(data))return chargePayload(data);
      if(!Number.isSafeInteger(data?.bytes) || data.bytes<=0 || !Number.isFinite(data.at))return;
      const now=performance.now(),at=data.at-performance.timeOrigin;
      if(!Number.isFinite(at) || at<0 || Math.floor(now/100)-Math.floor(at/100)>=buckets.length)return;
      // Different contexts can round their performance clocks differently.
      chargePayload(data.bytes,Math.min(now,at));
    };
  }catch{}
}
export function chargePayload(bytes,now=performance.now()){
  if(!Number.isFinite(bytes) || bytes<=0 || !Number.isFinite(now) || now<0)return;
  const slot=Math.floor(now/100),bucket=buckets[slot%buckets.length];
  if(bucket.slot>slot)return;
  if(bucket.slot!==slot){bucket.slot=slot;bucket.bytes=0;}
  bucket.bytes+=bytes;
  if(globalThis.clients && globalThis.BroadcastChannel){
    try{
      workerChannel??=new BroadcastChannel(workerChannelName);
      const at=performance.timeOrigin+now;
      workerChannel.postMessage(Number.isFinite(at)?{bytes,at}:bytes);
    }catch{}
  }
}
export function canPrefetchBytes(bytes){
  return Number.isFinite(bytes) && bytes>=0 && bytes<=limits.bytesPerSecond-playBudget().bytes;
}
export function chargeFrame(count,opaqueFaces=0,transparentFaces=0,texturedFaces=0){
  vertices=count;opaque=opaqueFaces;transparent=transparentFaces;textured=texturedFaces;
  lastPaint=performance.now();
}
export function playBudget(now=performance.now()){
  const slot=Math.floor(now/100);
  let bytes=0;
  for(const bucket of buckets)if(slot-bucket.slot>=0 && slot-bucket.slot<buckets.length)bytes+=bucket.bytes;
  return {bytes,vertices,opaque,transparent,textured,network:bytes>limits.bytesPerSecond,
    rendering:now-lastPaint<=300 && (vertices>limits.verticesPerFrame ||
      opaque>limits.opaqueFaces || transparent>limits.transparentFaces || textured>limits.texturedFaces)};
}
export function budgetPressure(now){
  const usage=playBudget(now);
  const source=usage.network?'network':usage.rendering?'rendering':null;
  return source?{source,interval:500,waiting:false}:null;
}
