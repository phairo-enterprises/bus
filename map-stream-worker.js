import {assetCache,cacheAddress,readMapResource,removeObsolete} from './plate/map-storage.js?asset=e3TDGfhXxCaPs9A-pj4VWzBk6vFk6KAb3a7copG5nY8';

// The build stamps this worker and its storage dependency after hashing the shell.
const version="fb999bedc5b2b00997b4a928dcc02260c9e21d829c06149eb510167b6982b8ec";
const requested=new URL(self.location.href).searchParams.get('release');
if(requested && requested!==version)throw Error('The release worker has changed.');
const digestOf=release=>'sha256-'+btoa(String.fromCharCode(...release.match(/../g).map(pair=>parseInt(pair,16))));
const integrity=digestOf(version);

const manifests=new Map();
function currentManifest(release=version) {
  if(!manifests.has(release)){
    manifests.set(release,readMapResource('/map-stream-manifest.json?v='+release,{integrity:digestOf(release)}).then(r=>r.json())
      .catch(error=>{manifests.delete(release);throw error;}));
  }
  return manifests.get(release);
}

// An installed document can continue loading code long after a new title ships.
// Its service-worker client ID belongs to that document, including on SW restart.
// Normal navigation creates a new document and must receive the current release.
const clientCache='plate-map-documents-v1';
const stateKey=release=>new URL('/.plate-documents/'+release,self.location.origin).href;
async function readState(release){
  const response=await (await caches.open(clientCache)).match(stateKey(release));
  return response ? response.json() : {clients:{}};
}
let documents;
async function pinDocuments(previous){
  const [state,windows,cache]=await Promise.all([readState(previous),
    self.clients.matchAll({type:'window',includeUncontrolled:true}),caches.open(clientCache)]);
  const clients={};
  for(const client of windows){
    const release=state.clients[client.id] || previous;
    if(release!==version)clients[client.id]=release;
  }
  await cache.put(stateKey(version),new Response(JSON.stringify({previous,clients})));
  documents=Promise.resolve(clients);
  return clients;
}
async function documentRelease(id){
  if(!id)return version;
  documents??=readState(version).then(state=>state.clients).catch(error=>{documents=null;throw error;});
  return (await documents)[id] || version;
}
async function activeRelease(worker){
  if(!worker)return null;
  const declared=new URL(worker.scriptURL).searchParams.get('release');
  if(/^[0-9a-f]{64}$/.test(declared))return declared;
  // Older registrations have a stable script URL. Ask the executing worker
  // for its embedded version; the network marker describes today's publisher.
  const channel=new MessageChannel();
  try{
    const answer=await new Promise(resolve=>{
      const timer=setTimeout(()=>resolve(null),1500);
      channel.port1.onmessage=e=>{clearTimeout(timer);resolve(e.data);};
      worker.postMessage('map-stream:release',[channel.port2]);
    });
    return /^[0-9a-f]{64}$/.test(answer)?answer:null;
  }finally{channel.port1.close();}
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
  event.waitUntil((async()=>{
    if(!self.registration.active){await currentManifest();return;}
    await prepareOffline();
    const previous=await activeRelease(self.registration.active);
    if(previous){
      await pinDocuments(previous);
      await self.skipWaiting();
    }
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    // Reconcile tabs opened/closed during installation. Failure to read the
    // retained manifests leaves cached assets intact, including old saves.
    await (async()=>{
      const state=await readState(version);
      const clients=state.previous ? await pinDocuments(state.previous) : state.clients;
      const releases=[...new Set([version,...Object.values(clients)])];
      const [current,...retained]=await Promise.all(releases.map(async release=>({
        files:(await currentManifest(release)).files,integrity:digestOf(release)
      })));
      await removeObsolete(current.files,current.integrity,retained);
      if(state.previous && state.previous!==version)await (await caches.open(clientCache)).delete(stateKey(state.previous));
    })().catch(()=>{});
    await self.clients.claim();
  })());
});
self.addEventListener('message',event=>{
  if(event.data==='map-stream:document-release' && event.source?.id && event.ports[0]){
    event.waitUntil(documentRelease(event.source.id).then(
      release=>event.ports[0].postMessage(release),
      ()=>event.ports[0].postMessage(null)
    ));
    return;
  }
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
    if((await readState(version)).previous){
      event.ports[0].postMessage(true);
      await self.skipWaiting();return;
    }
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
    const release=request.mode==='navigate' ? version : await documentRelease(event.clientId);
    const {files}=await currentManifest(release), file=files[route];
    if(!file)return fetch(request);
    if(file.chunk && url.searchParams.has('v') && url.searchParams.get('v')!==file.integrity)
      return new Response('Reload to open this version of the map.',{status:409});
    return readMapResource(route,file);
  })());
});
