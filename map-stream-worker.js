import {assetCache,cacheAddress,readMapResource,removeObsolete} from './plate/map-storage.js?asset=a-2w83oigoZI7be-QIbtiRPzu_WMgEClihGbZOCxWzM';

// The build stamps this worker and its storage dependency after hashing the shell.
const version="9932e2113b0debc0854c47c638a5a6fd0b4df1be766b0efffa6b20eae816c255";
const requested=new URL(self.location.href).searchParams.get('release');
if(requested && requested!==version)throw Error('The release worker has changed.');
const integrity='sha256-'+btoa(String.fromCharCode(...version.match(/../g).map(pair=>parseInt(pair,16))));

let manifest;
function currentManifest() {
  if(!manifest){
    manifest=readMapResource('/map-stream-manifest.json?v='+version,{integrity}).then(r=>r.json())
      .catch(error=>{manifest=null;throw error;});
  }
  return manifest;
}
let preparation;
function prepareOffline() {
  if(!preparation) preparation=(async()=>{
    const cache=await caches.open(assetCache), marker=cacheAddress(integrity)+'?offline';
    if(await cache.match(marker))return;
    const {startup,files}=await currentManifest(), queue=[...startup];
    await Promise.all(Array.from({length:4},async()=>{
      while(queue.length){const url=queue.shift();await readMapResource(url,files[url]);}
    }));
    // A verified read can succeed in memory when storage is full. Only a
    // complete durable release may be marked ready or replace an older one.
    const stored=new Set((await cache.keys()).map(key=>key.url));
    if(!stored.has(cacheAddress(integrity)) || startup.some(url=>!stored.has(cacheAddress(files[url].integrity))))
      throw new Error('The offline release could not be saved.');
    await cache.put(marker,new Response('complete'));
  })().catch(error=>{preparation=null;throw error;});
  return preparation;
}
self.addEventListener('install',event=>{
  // The first controller can serve verified assets on demand. A replacement
  // must have the complete release on disk before it can become active.
  event.waitUntil(self.registration.active ? prepareOffline() : currentManifest());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const {files}=await currentManifest();
    await removeObsolete(files,integrity).catch(()=>{});
    await self.clients.claim();
  })());
});
self.addEventListener('message',event=>{
  if(event.data==='map-stream:release' && event.ports[0]){
    event.ports[0].postMessage(version);
    return;
  }
  if(event.data==='map-stream:prepare-offline' && event.source?.id){
    event.waitUntil(prepareOffline().catch(()=>{}));
    return;
  }
  if(event.data!=='map-stream:activate-at-boot' || !event.source?.id || !event.ports[0])return;
  event.waitUntil((async()=>{
    const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const occupied=clients.some(client=>client.id!==event.source.id && client.frameType!=='nested' &&
      new URL(client.url).origin===self.location.origin);
    event.ports[0].postMessage(!occupied);
    if(!occupied)await self.skipWaiting();
  })());
});
const aliases={'/':'/index.html','/plate':'/plate/index.html','/plate/':'/plate/index.html',
  '/world':'/world/index.html','/world/':'/world/index.html'};
self.addEventListener('fetch',event=>{
  const {request}=event,url=new URL(request.url);
  if(request.method!=='GET' || url.origin!==self.location.origin || request.headers.has('range') ||
    request.headers.has('authorization'))return;
  const route=aliases[url.pathname]||url.pathname;
  if(request.integrity && route.startsWith('/plate/map-data/'))return;
  if(!/\.(?:m?js|html|css|png|svg|webp|jpg|woff2?|webmanifest)$/.test(route) &&
    !route.startsWith('/plate/map-data/'))return;
  event.respondWith((async()=>{
    const {files}=await currentManifest(), file=files[route];
    if(!file)return fetch(request);
    if(file.chunk && url.searchParams.has('v') && url.searchParams.get('v')!==file.integrity)
      return new Response('Reload to open this version of the map.',{status:409});
    return readMapResource(route,file);
  })());
});
