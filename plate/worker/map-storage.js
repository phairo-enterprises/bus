// Generated from /plate/map-storage.js by tools/build-map-stream.mjs. Edit the source module.
import {recordNetworkReceipt} from './network-receipts.js?asset=57b0c38971e11f45c583e069047a077686a81738bb700da816030d587665593b';

export const assetCache='plate-map-assets-v1', chunkCache='plate-map-chunks-v1';
const chunkBudget=32*1024*1024, pending=new Map();
export const cacheAddress=integrity=>new URL('/.plate-content/'+encodeURIComponent(integrity),location.origin).href;
let trimming=Promise.resolve();

function trimChunks(cache) {
  // Cache keys preserve insertion order. Protect the newest chunk as previous
  // explorations drop out of the local content budget.
  const trim=async()=>{
    // A single cache query is sufficient below the limit. Enumerate and
    // recheck individual keys only when eviction is actually necessary.
    const bytesOf=response=>Number(response?.headers.get('x-map-content-bytes')||0);
    if(cache.matchAll && (await cache.matchAll()).reduce((n,r)=>n+bytesOf(r),0)<=chunkBudget)return;
    const keys=await cache.keys(), sizes=await Promise.all(keys.map(async key=>
      bytesOf(await cache.match(key))));
    let bytes=sizes.reduce((sum,n)=>sum+n,0);
    for(let i=0;i+1<keys.length && bytes>chunkBudget;i++){
      await cache.delete(keys[i]);bytes-=sizes[i];
    }
  };
  trimming=trimming.then(trim,trim).catch(()=>{});
  return trimming;
}

async function storeChunk(cache,address,data) {
  try {
    await cache.put(address,data);
    await trimChunks(cache);
  } catch {} // Quota limits must not discard the verified in-memory body.
}

async function receive(url,integrity,cache,address,chunk,verified,fresh=false) {
  const id=crypto.randomUUID?.()??Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
  const at=Date.now(), resource=new URL(url,location.origin).pathname;
  const receipt={id,at,transport:'http',operation:'map_asset',resource,requestBytes:0};
  const started=recordNetworkReceipt(globalThis,{...receipt,outcome:'pending',responseBytes:null});
  let response,read=0,complete=false,storing;
  try {
    // Browser integrity verification covers the entire resource before it may
    // become a local game input. This request bypasses the HTTP cache, so a
    // receipt corresponds to an actual fetch initiated by the map stream.
    const source=new URL(url,location.origin);
    // Give a CDN a separate key for each verified body, including changed JS
    // files whose browser import specifier has stayed the same across releases.
    if(!source.searchParams.has('v'))source.searchParams.set('asset',
      integrity.slice(7).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,''));
    if(fresh)source.searchParams.set('retry',id);
    response=await fetch(source,{integrity,cache:'no-store',credentials:'same-origin',redirect:'error'});
    if(!response.ok){
      read=(await response.arrayBuffer()).byteLength;complete=true;
      throw new Error('Map resource returned '+response.status);
    }
    const headers=new Headers(response.headers);
    headers.delete('content-encoding');headers.delete('content-length');
    // A chunk is decoded in full by the caller. Keep the verified bytes
    // for that read and settle storage and the receipt concurrently, without
    // fetching the same body back from disk before movement can resume.
    if(chunk){
      const bytes=await response.arrayBuffer();
      read=bytes.byteLength;complete=true;
      headers.set('x-map-content-bytes',String(read));
      if(cache)storing=storeChunk(cache,address,new Response(bytes,{headers}));
      const result={bytes,headers};
      verified?.(result);
      return result;
    }
    const body=response.body.pipeThrough(new TransformStream({transform(part,controller){
      read+=part.byteLength;controller.enqueue(part);
    },flush(){complete=true;}}));
    // A completed cache write consumed the stream. Keep the verified
    // independent branch for current readers without a disk round trip.
    const data=new Response(body,{headers}), spare=cache?data.clone():data;
    if(cache){
      try {
        await cache.put(address,data);
        if(complete)return spare;
      } catch {} // Continue in memory when storage quota or policy prevents a write.
    }
    return new Response(await spare.arrayBuffer(),{headers});
  } catch(error) {
    // Fetch reports network and integrity failures as TypeError. A bad CDN
    // entry can also return an HTTP error. Retry only the retrieval phase.
    if(fresh || (response ? response.ok : error?.name!=='TypeError'))throw error;
  } finally {
    await started;
    await Promise.all([storing,recordNetworkReceipt(globalThis,{...receipt,status:response?.status??null,
      outcome:response?.ok && complete?'ok':'failed',responseBytes:complete || read ? read : null})]);
  }
  return receive(url,integrity,cache,address,chunk,verified,true);
}

export function readMapResource(url,asset,verifyCached=false,{earlyChunk=false}={}) {
  return readResource(url,asset,verifyCached,earlyChunk,(bytes,headers)=>new Response(bytes,{headers}));
}

// Terrain already has a complete verified buffer. Decode those bytes before
// the next simulation tick without teeing and reading a second body stream.
// Keep JSON errors outside the cache recovery path, like Response.json().
export function readTerrainChunk(ref) {
  if(ref.startup)return readMapResource(ref.url,{...ref,chunk:true},true).then(response=>response.json());
  return readResource(ref.url,{...ref,chunk:true},true,true,
    async bytes=>JSON.parse(new TextDecoder().decode(bytes)));
}

async function verifiedBytes(response,asset) {
  const bytes=await response.arrayBuffer();
  // Only a release manifest can omit the size. SHA-256 remains mandatory
  // before accepting any cached body as evidence for retaining a release.
  if(bytes.byteLength!==asset.bytes && !(asset.releaseManifest===true && asset.bytes===undefined))return;
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  if('sha256-'+btoa(String.fromCharCode(...hash))===asset.integrity)return bytes;
}

// A course promoted to startup may already exist in the earlier chunk
// store. Read one content address without opening or altering that store.
async function openingResource(url,asset,cache,address) {
  try {
    const old=await caches.match(address,{cacheName:chunkCache});
    if(old?.status===200 && !old.redirected){
      const bytes=await verifiedBytes(old,asset);
      if(bytes){
        const headers=new Headers(old.headers);
        headers.delete('x-map-content-bytes');
        headers.delete('content-encoding');headers.delete('content-length');
        try {await cache?.put(address,new Response(bytes,{headers}));} catch {} // Memory only on quota failure.
        return new Response(bytes,{headers});
      }
    }
  } catch {} // An inaccessible previous store cannot block retrieval.
  return receive(url,asset.integrity,cache,address,false);
}

async function readResource(url,asset,verifyCached,earlyChunk,consume) {
  // Opening courses share the title's durable asset inventory. Retain
  // chunk identity for release checks but never trim the title cache.
  const opening=asset.chunk && asset.startup;
  if(opening){
    asset={...asset,chunk:false};
    verifyCached=true;
  }
  const address=cacheAddress(asset.integrity), name=asset.chunk?chunkCache:assetCache;
  let cache;
  try {
    let local;
    if(asset.chunk && caches.match){
      [cache,local]=await Promise.all([caches.open(name),caches.match(address,{cacheName:name})]);
    }else{
      cache=await caches.open(name);
      local=await cache.match(address);
    }
    if(local && !verifyCached)return local;
    if(local){
      const bytes=await verifiedBytes(local,asset);
      if(bytes)return consume(bytes,local.headers);
      await cache.delete(address);
    }
  } catch {}
  const key=name+address;
  let request=pending.get(key);
  if(!request){
    // Only the page's terrain reader can take the verified bytes early.
    // Keep the operation shared through the end of the cache write and
    // receipt. Worker responses still settle both before returning.
    let verified;
    const early=asset.chunk && new Promise(resolve=>{verified=resolve;});
    const stored=opening ? openingResource(url,asset,cache,address)
      : receive(url,asset.integrity,cache,address,asset.chunk,verified);
    request={stored,early,readers:1};
    pending.set(key,request);
    const release=()=>pending.delete(key);
    stored.then(release,release);
  }else request.readers++;
  const data=await (request.early && earlyChunk && verifyCached
    ? Promise.race([request.early,request.stored]) : request.stored);
  if(asset.chunk)return consume(data.bytes,data.headers);
  // The release handler runs before these readers resume, closing the
  // group. Keep a separate stream per consumer, using the original last.
  return --request.readers ? data.clone() : data;
}

export async function removeObsolete(files,manifestIntegrity,retained=[]) {
  const wanted=new Set();
  for(const {files:assets,integrity} of [{files,integrity:manifestIntegrity},...retained]){
    const manifest=cacheAddress(integrity);
    wanted.add(manifest);wanted.add(manifest+'?offline');wanted.add(manifest+'?documents');
    for(const file of Object.values(assets))wanted.add(cacheAddress(file.integrity));
  }
  for(const name of [assetCache,chunkCache]){
    const cache=await caches.open(name);
    for(const key of await cache.keys())if(!wanted.has(key.url))await cache.delete(key);
  }
}
