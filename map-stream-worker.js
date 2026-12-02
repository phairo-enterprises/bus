import {version,integrity} from './map-stream-version.js';
import {readMapResource,removeObsolete} from './plate/map-storage.js';

let manifest;
function currentManifest() {
  if(!manifest){
    manifest=readMapResource('/map-stream-manifest.json?v='+version,{integrity}).then(r=>r.json())
      .catch(error=>{manifest=null;throw error;});
  }
  return manifest;
}
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const {startup,files}=await currentManifest(), queue=[...startup];
    await Promise.all(Array.from({length:4},async()=>{
      while(queue.length){const url=queue.shift();await readMapResource(url,files[url]);}
    }));
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const {files}=await currentManifest();
    await removeObsolete(files,integrity).catch(()=>{});
    await self.clients.claim();
  })());
});
self.addEventListener('message',event=>{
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
