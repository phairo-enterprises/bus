import {recordNetworkReceipt} from './network-receipts.js';

export const assetCache='plate-map-assets-v1', chunkCache='plate-map-chunks-v1';
const chunkBudget=32*1024*1024, pending=new Map();
export const cacheAddress=integrity=>new URL('/.plate-content/'+encodeURIComponent(integrity),location.origin).href;
let trimming=Promise.resolve();

function trimChunks(cache) {
  // Cache keys preserve insertion order. Protect the newest chunk as previous
  // explorations drop out of the local content budget.
  const trim=async()=>{
    const keys=await cache.keys(), sizes=await Promise.all(keys.map(async key=>
      Number((await cache.match(key))?.headers.get('x-map-content-bytes')||0)));
    let bytes=sizes.reduce((sum,n)=>sum+n,0);
    for(let i=0;i+1<keys.length && bytes>chunkBudget;i++){
      await cache.delete(keys[i]);bytes-=sizes[i];
    }
  };
  trimming=trimming.then(trim,trim).catch(()=>{});
  return trimming;
}

async function receive(url,integrity,cache,address,chunk,fresh=false) {
  const id=crypto.randomUUID?.()??Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
  const at=Date.now(), resource=new URL(url,location.origin).pathname;
  const receipt={id,at,transport:'http',operation:'map_asset',resource,requestBytes:0};
  const started=recordNetworkReceipt(globalThis,{...receipt,outcome:'pending',responseBytes:null});
  let response,read=0,complete=false;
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
    const body=response.body.pipeThrough(new TransformStream({transform(part,controller){
      read+=part.byteLength;controller.enqueue(part);
    },flush(){complete=true;}}));
    if(chunk)headers.set('x-map-content-bytes',String(chunk));
    const data=new Response(body,{headers}), spare=data.clone();
    if(cache){
      try {
        await cache.put(address,data);
        const local=await cache.match(address);
        if(local){if(chunk)await trimChunks(cache);return local;}
      } catch {} // Continue in memory when storage quota or policy prevents a write.
    }
    return new Response(await spare.arrayBuffer(),{headers});
  } catch(error) {
    // Fetch reports network and integrity failures as TypeError. A bad CDN
    // entry can also return an HTTP error. Retry only the retrieval phase.
    if(fresh || (response ? response.ok : error?.name!=='TypeError'))throw error;
  } finally {
    await started;
    await recordNetworkReceipt(globalThis,{...receipt,status:response?.status??null,
      outcome:response?.ok && complete?'ok':'failed',responseBytes:complete || read ? read : null});
  }
  return receive(url,integrity,cache,address,chunk,true);
}

export async function readMapResource(url,asset,verifyCached=false) {
  const address=cacheAddress(asset.integrity), name=asset.chunk?chunkCache:assetCache;
  let cache;
  try {
    cache=await caches.open(name);
    const local=await cache.match(address);
    if(local && !verifyCached)return local;
    if(local){
      const bytes=await local.arrayBuffer();
      if(bytes.byteLength===asset.bytes){
        const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
        if('sha256-'+btoa(String.fromCharCode(...hash))===asset.integrity)
          return new Response(bytes,{headers:local.headers});
      }
      await cache.delete(address);
    }
  } catch {}
  const key=name+address;
  let request=pending.get(key);
  if(!request){
    request=receive(url,asset.integrity,cache,address,asset.chunk?asset.bytes:0);
    pending.set(key,request);
  }
  try {return (await request).clone();}
  finally {if(pending.get(key)===request)pending.delete(key);}
}

export async function removeObsolete(files,manifestIntegrity,retained=[]) {
  const wanted=new Set();
  for(const {files:assets,integrity} of [{files,integrity:manifestIntegrity},...retained]){
    const manifest=cacheAddress(integrity);
    wanted.add(manifest);wanted.add(manifest+'?offline');
    for(const file of Object.values(assets))wanted.add(cacheAddress(file.integrity));
  }
  for(const name of [assetCache,chunkCache]){
    const cache=await caches.open(name);
    for(const key of await cache.keys())if(!wanted.has(key.url))await cache.delete(key);
  }
}
