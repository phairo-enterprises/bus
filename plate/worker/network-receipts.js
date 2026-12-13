// Generated from /plate/network-receipts.js by tools/build-map-stream.mjs. Edit the source module.
import {networkTariff,quoteNetworkCost} from '../network-tariff.js?asset=921d2b5174bce92e59cf7629e8ee9cce61988c34f7b2cca2e96b5f09c0b499c1';
import {chargePayload} from '../play-budget.js?asset=56d3052e8a0a76af8ac18fd11a8ecf4c51e5f44657d72266b1c0778698d9a87d';

// A request and its terminal outcome use the same ID, including when a tab closes.
// The ledger stores measurements and route labels. Payloads and credentials never enter it.
const states=new WeakMap();
const maxMemory=2048;

function state(scope) {
  let s=states.get(scope);
  if(!s){s={memory:new Map(),evicted:0,open:null,inFlight:new Set()};states.set(scope,s);}
  return s;
}

function database(scope,s) {
  if(s.open)return s.open;
  s.open=new Promise(resolve=>{
    let request;
    try { request=scope.indexedDB.open('wf-network-receipts',1); } catch {resolve(null);return;}
    request.onupgradeneeded=()=>{
      const db=request.result;
      if(!db.objectStoreNames.contains('receipts')){
        const store=db.createObjectStore('receipts',{keyPath:'id'});
        store.createIndex('chronology',['at','id']);
      }
    };
    request.onerror=request.onblocked=()=>{s.open=null;resolve(null);};
    request.onsuccess=()=>{
      const db=request.result;
      db.onversionchange=()=>{db.close();s.open=null;};
      resolve(db);
    };
  });
  return s.open;
}

const measured=n=>Number.isSafeInteger(n)&&n>=0?n:null;
const label=(s,fallback)=>typeof s==='string'&&/^[a-zA-Z0-9_.:-]{1,64}$/.test(s)?s:fallback;
const count=s=>typeof s==='string'&&/^\d{1,40}$/.test(s)?s:measured(s)?.toString()??null;
function sanitize(scope,raw) {
  const id=typeof raw.id==='string'&&/^[a-zA-Z0-9_-]{1,96}$/.test(raw.id)?raw.id:scope.crypto.randomUUID();
  const resource=typeof raw.resource==='string'&&/^\/?[a-zA-Z0-9._\/-]{1,256}$/.test(raw.resource)?raw.resource:null;
  return {id,at:measured(raw.at)??Date.now(),transport:label(raw.transport,'http'),operation:label(raw.operation,'request'),
    outcome:label(raw.outcome,'unknown'),status:measured(raw.status),requestBytes:measured(raw.requestBytes),
    responseBytes:measured(raw.responseBytes),executionUs:count(raw.executionUs),energy:count(raw.energy),
    tariff:null,charge:null,...(resource?{resource}:{})};
}

function remember(s,row) {
  s.memory.set(row.id,row);
  while(s.memory.size>maxMemory){s.memory.delete(s.memory.keys().next().value);s.evicted++;}
}

export async function recordNetworkReceipt(scope=globalThis,raw={}) {
  const s=state(scope),row=sanitize(scope,raw);
  // Charge sent bytes when the request starts, and received bytes when it ends.
  // One-way peer messages arrive here as a single terminal receipt.
  if(row.outcome==='pending'){
    if(!s.inFlight.has(row.id))chargePayload(row.requestBytes);
    s.inFlight.add(row.id);
  }else{
    const started=s.inFlight.delete(row.id);
    chargePayload((started?0:row.requestBytes??0)+(row.responseBytes??0));
  }
  const db=await database(scope,s);
  // A quote for a database target applies only to records explicitly tied to
  // that target. An unrelated host or an unsigned P2P observation cannot bill it.
  const policy=raw.policy?networkTariff(raw.policy):null;
  if(policy?.rates[row.transport]){
    row.tariff=policy.id;
    row.rates={...policy.rates[row.transport],unit:policy.unit,decimals:policy.decimals};
    row.estimate=row.outcome==='pending'?null:quoteNetworkCost(row,policy);
  }
  const saved=db&&await new Promise(resolve=>{
    try {
      const tx=db.transaction('receipts','readwrite');
      tx.objectStore('receipts').put(row);
      tx.oncomplete=()=>resolve(true);
      tx.onerror=tx.onabort=()=>resolve(false);
    }catch{resolve(false);}
  });
  if(saved)s.memory.delete(row.id);else remember(s,row);
  if(typeof scope.CustomEvent==='function'&&typeof scope.dispatchEvent==='function'){
    scope.dispatchEvent(new scope.CustomEvent('wf-network-receipt',{detail:row}));
  }
  return row;
}

export async function readNetworkReceipts(scope=globalThis,{before,limit=50}={}) {
  const s=state(scope),db=await database(scope,s);
  const size=Math.min(200,Math.max(1,Number.isSafeInteger(limit)?limit:50));
  const cursor=Array.isArray(before)&&Number.isSafeInteger(before[0])&&typeof before[1]==='string'?before:null;
  const earlier=row=>!cursor||row.at<cursor[0]||(row.at===cursor[0]&&row.id<cursor[1]);
  let readOK=false;
  const disk=db?await new Promise(resolve=>{
    try {
      let rows=[];
      const tx=db.transaction('receipts','readonly');
      const range=cursor?scope.IDBKeyRange.upperBound(cursor,true):null;
      const chronology=tx.objectStore('receipts').index('chronology');
      if(typeof chronology.getAllRecords==='function'){
        const request=chronology.getAllRecords({query:range,count:size+1,direction:'prev'});
        request.onsuccess=()=>{rows=request.result.map(record=>record.value);};
      }else{
        const req=chronology.openCursor(range,'prev');
        req.onsuccess=()=>{
          const item=req.result;if(!item)return;
          rows.push(item.value);if(rows.length<=size)item.continue();
        };
      }
      tx.oncomplete=()=>{readOK=true;resolve(rows);};
      tx.onerror=tx.onabort=()=>resolve([]);
    } catch {resolve([]);}
  }):[];
  const mix=new Map(disk.map(r=>[r.id,r]));
  for(const r of s.memory.values())if(earlier(r))mix.set(r.id,r);
  const all=Array.from(mix.values()).sort((a,b)=>b.at-a.at||(a.id<b.id?1:a.id>b.id?-1:0));
  const rows=all.slice(0,size),last=rows.at(-1);
  return {rows,nextBefore:all.length>size?[last.at,last.id]:null,
    storage:readOK?(s.memory.size?'mixed':'device'):'memory',evicted:s.evicted};
}
