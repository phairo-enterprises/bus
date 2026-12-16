import {assetCache,cacheAddress,readMapResource,removeObsolete} from './plate/worker/map-storage.js?asset=LsKfYSrsJB--WH7T-pBXGtZzmRMB3D16ErSTCmQlC20';

// The build stamps this worker and its storage dependency after hashing the shell.
const version="94eadae987b86509fe7c9dda7b9f2e26496ad4e8dabc01c8d1ee89c8ff06c787";
const manifestChange={"from":"sha256-PU6kedn5YxiPRwcFAT4zgVIjRcwChu17Ag6u2R4AvK4=","bytes":127166,"edits":[[18,43,"N29Ebzl2b052enpQTzNhd0NpTi8yaDNQbElLdnpHYURsWktmQWNoU3pTVQ=="],[1911,43,"WFBFMDNYcW5Gc0pJdGgxNkRaUG1SMHZPV09YZUI4aWZLVHVXWmJQeDJDYw=="],[4141,59,"RlRqek1LbFM2SXVFOEExYzVMdnpFUVlYYjlBaktZdDhPK3dpYmdUZnluWT0iLCJieXRlcyI6MTQ4NTk="],[30075,43,"bHlaNVdmbzRrQUpicFRsNTg0SXljSnhqQWV5RlZnMmJQU1Z5VmhuWDVJVQ=="],[56758,60,"d3pDQ2swUWMrbW12Y3pEZXFGOTlFd1JXelAvbE03M0c3dC9Ebmh5bHhPdz0iLCJieXRlcyI6Mjg1MjUw"],[120237,0,"dWkuanMiOnsiZnJvbSI6InNoYTI1Ni1vNEhiWnZzRHhWK3V3eDlVWWVqd0dmZDgzV1RHY2NwdHJTUjkwZ0pHdGRFPSIsImJ5dGVzIjoyODM5OTcsImVkaXRzIjpbWzE2NjYyMCw0NSwiYlc5MWJuUmxaRUoxYVd4a1BYSnZiM1F1WkdGMFlYTmxkQzUwYVhSc1pVSjFhV3hrT3dvZ0lHTnZibk4wSUdKMWFXeGtTVzVtYnoxYmJXOTFiblJsWkVKMWFXeGtKaVluUW5WcGJHUWdKeXR0YjNWdWRHVmtRblZwYkdRc2MyTnlaV1Z1SmlZblIyRnRaU0J6WTNKbFpXNGdKeXR6WTNKbFpXNWRMbVpwYkhSbGNpaENiMjlzWldGdUtTNXFiMmx1S0NjZ3dyY2dKeWs3Q2lBZ1kyOXVjM1FnWW5WcGJHUTlkR1Y0S0Nkd0p5eGlkV2xzWkVsdVptOD0iXSxbMTcwMDU5LDU2LCJZblZwYkdSSmJtWnZQMkoxYVd4a1NXNW1ieXNuSU1LM0lGSmxiR1ZoYzJVZ0p5dHlaV3hsWVhObE9pZFNaV3hsWVhObElDY3JjbVZzWldGelpRPT0iXSxbMjgzMzcwLDAsIk93b3ZMeUJDWVdOcklIUnZJR2x0YldWeWMybHZiaUJqWVc0Z1lXeHpieUJvYVdSbElHRWdiR2wyWlNCeVlXTmxJRzl5SUdGdUlHVmthWFF1SUU5dWJIa2dZU0JqYkc5elpXUUtMeThnY0dsamEyVnlJRzl5SUdFZ1kyeGxZVzRnY21WMGRYSnVJSGRwZEdnZ2RHaGxJRzl5YVdkcGJtRnNJR3h2WTJGc0lHSnZaSGtnYVhNZ1lTQnpZV1psSUdWNGFYUXVDbVoxYm1OMGFXOXVJR05oYmxKbFpuSmxjMmhIWVcxbEtDbDdDaUFnYVdZb0lYSnZiM1F1YUdsa1pHVnVmSHhsYm5SeWVWWnBjMmwwZkh4d1lXNWxiQzV2Y0dWdWZIeGpiMjF0WVc1a1FtOWhjbVEvTG1Wa2FYUnBibWQ4Zkd4bGMzTnZiazl3Wlc1OGZITmhkbVZrVTJObGJtVkliMnhrY3k1emFYcGxmSHdLSUNBZ0lISmhkRXhsYm5OOGZISmxkbWwyWlVGamRHbDJaU2dwZkh4MGNtRnVjMlpsY254OGNtRmpaVk53WldOMFlYUnZjbng4WTI5MWNuUjVZWEprVkc5MWNqOHVZV04wYVhabGZIeGpZWEprVkdGaWJHVjhmR3hoVm1semFYUjhmR3hoVW1WeGRXVnpkSHg4Q2lBZ0lDQjNiM0pzWkM1c2FYWmxLQ2w4ZkhkdmNteGtMbmRoZEdOb2FXNW5mSHgzYjNKc1pDNXFkVzVuYkdVL0xuSmxjMlZ5ZG1Wa1QzSlNZV05wYm1kOGZIZHZjbXhrTG1wMWJtZHNaVDh1Y0dWdVpHbHVaMUpsYzNWdFpYeDhDaUFnSUNCM2IzSnNaQzVxZFc1bmJHVS9MbUpzYjJOclpXUjhmSGR2Y214a0xuTmhkbVZrUlc1MmFYSnZibTFsYm5SOGZIZHZjbXhrTG5KbFkyOXlaR1Z5TG1aeWIzcGxibng4ZDI5eWJHUXVjbVZqYjNKa1pYSXVjblZ1Ym1sdVozeDhDaUFnSUNCM2IzSnNaQzV5WldOdmNtUmxjaTV3Y21sMllYUmxSbXhwWjJoMGZIeGtaVzF2VTJGMlpUOHVZMjl1Wm14cFkzUjhmR2RoYldVdVlYSmphR2wyWlVSbGNHVnVaR1Z1WTNrcGNtVjBkWEp1SUdaaGJITmxPd29nSUdsbUtDRjNiM0pzWkM1allXNURZWEIwZFhKbEtDbDhmQ0ZiSjJ4dlkyRnNKeXduYVdSc1pTZGRMbWx1WTJ4MVpHVnpLSGR2Y214a0xuTjBZWFIxY3lncExtMXZaR1VwS1hKbGRIVnliaUJtWVd4elpUc0tJQ0JwWmloamFHOXZjMmx1WjBWdWRISjVLWEpsZEhWeWJpQWhkMjl5YkdRdWNHeGhlV1Z5VG1GdFpUc0tJQ0JqYjI1emRDQnpkR0YwWlQxbllXMWxMbWRsZEZOMFlYUmxLQ2s3Q2lBZ2NtVjBkWEp1SUNGeVpXMWxiV0psY2t4dlkyRnNVR3hoZVdWeUppWm5ZVzFsTG5Cc1lYbGxjbE5oZG1WUWIzTnBkR2x2Ymt0bGVTZ3BQVDA5Wlc1MGNtRnVZMlZRYjNOcGRHbHZiaVltQ2lBZ0lDQnpkR0YwWlM1dFlYQkpaRDA5UFdoMVlrbGtKaVloYzNSaGRHVXViV0Z3TG5kdmNteGtRV04wYVhacGRIa21KaUZ6ZEdGMFpTNWhjbU5oWkdWU2FXUmxKaVloYzNSaGRHVXViV0Z3TG5kaGFYUlNiMjl0SmlZS0lDQWdJQ0Z6ZEdGMFpTNWpiM1Z5YzJWTWIyRmthVzVuSmlZaGMzUmhkR1V1ZEdWeWNtRnBia3h2WVdScGJtYzdDbjBLYVdZb2NIVmliR2xqUlc1MGNua3BjbTl2ZEM1allXNVNaV1p5WlhOb1IyRnRaVDFqWVc1U1pXWnlaWE5vUjJGdFpRPT0iXV19LCIvcGxhdGUvcGxhdGUt"],[125176,1983,""]],"target":127148,"undo":"VVhpTTRNaWhtU1FqS2NpU0ZNMzNXcndtbTJ2clYyUmsrQjdKMTF6eGZzUWVYUjFjU2hOcEtGUFIzejVDTU5vcDY4RUI3bmhSUE5BUTdRMm42UDJ5R2dWTkUwbDhaNU9vYmdyT0JwUTA3cHR4ZjZkdy9BNVpHTldRVFN5b3ZGK1M0PSIsImJ5dGVzIjoxMDE3M01yWElsM1N1SnBYVnhsOXFtZEZNV1MxL1puZlVoWkUxY3Q3MkdRV2pSOVFvNEhiWnZzRHhWK3V3eDlVWWVqd0dmZDgzV1RHY2NwdHJTUjkwZ0pHdGRFPSIsImJ5dGVzIjoyODM5OTciXV19LCIvcGxhdGUvcmF0LWNvdXJzZS9jaGFsbGVuZ2VzL2dvYWxzLmpzIjp7ImZyb20iOiJzaGEyNTYtcVNEQ0ZSa3RjS0x4T3JsU0NTQThyL2NmV0xhbU1oUFBUNjlWdUdmb0V2Yz0iLCJieXRlcyI6MTM3MDIsImVkaXRzIjpbWzIxOSwwLCJhWE5GZUdocFltbDBhVzl1ZlNCbWNtOXRJQ2N1TDIxcGMzTnBiMjV6TG1wekp6c0thVzF3YjNKMElIcz0iXSxbMTMyNjgsMTQsImFYTkZlR2hwWW1sMGFXOXVLRzRwIl0sWzEzNjUyLDE0LCJhWE5GZUdocFltbDBhVzl1S0c0cCJdXX0sIi9wbGF0ZS9qdW5nbGUtc2Vzc2lvbi5qcyI6eyJmcm9tIjoic2hhMjU2LXcyN1czS1I2L1FZYXVWY3hPdGlCUUthd0pJWnhTVEE4VG1XZllTR1RUdkU9IiwiYnl0ZXMiOjE1Mjg2LCJlZGl0cyI6W1sxMTY2LDAsImJHVjBJSEpsWTI5eVpITTdDaUFnIl0sWzEyMjIsMCwiTEdKbGMzUnoiXSxbMTQyNSwwLCJjbVZqYjNKa2N6MWlaWE4wY3pzS0lDQWdJQ0FnIl0sWzI0NDQsMCwiSUNCa1pYWnBZMlV1Y21WamIzWmxjbFJwYldVb2NtVmpiM0prY3lrN0NpQWdJQ0E9Il0sWzI5NjQsMTAsImMyVjBkR3hsVUdWaGEzTW9abWxzWlN4eVpXTnZjbVJ6TENGMmFYTnBkQ0I4ZkNCMmFYTnBkQzVtYVc1cGMyaHBibWM9Il1dfSwiL3BsYXRlL3JhdC1jb3Vyc2UvY2hhbGxlbmdlcy9kZXNrLmpzIjp7ImZyb20iOiJzaGEyNTYtSUZLM0FLamJuOWF6c0JCK2R2Z3JkZWxIWHE3QUYwRTV4TTVSeHlqRFNmND0iLCJieXRlcyI6MTUzNTksImVkaXRzIjpbWzQ4LDAsImFYTkZlR2hwWW1sMGFXOXVmU0JtY205dElDY3VMMjFwYzNOcGIyNXpMbXB6SnpzS2FXMXdiM0owSUhzPSJdLFsxMjMyNiwwLCJZMjl1YzNRZ2FHbG5hR1Z5UFhZOVBuWXViblZ0WW1WeVBtTmhjbVJ6TG05eWFXZHBiaVltSVdselJYaG9hV0pwZEdsdmJpaDJMbTUxYldKbGNpazdDaUE9Il0sWzEyNDQ0LDAsIlkyOXVjM1FnWm1seWMzUTlhVDArYlc5a1pXd3VZMjkxY25ObGN5NXpiR2xqWlNneE1DcHBMREV3S21rck1UQXBMbVpwYm1Rb2FHbG5hR1Z5S1M1dWRXMWlaWEk3Q2lBZyJdLFsxMjU5NSwzMCwiWm1seWMzUW9hUT09Il0sWzEyODQ5LDI0LCJhR2xuYUdWeSJdXX0sIi9wbGF0ZS9wbGF0ZS1kaXNwbGF5LmpzIjp7ImZyb20iOiJzaGEyNTYtb3M2OENWZFRnaTVxVEZDQSs3VWRDanZXQ21lN1diTGkyQmM2WW5NSUpabz0iLCJieXRlcyI6MTU2ODksImVkaXRzIjpbWzYxOCw1OSwiZDJsMGFDQjBhR1VnYzJGdFpTQm1jbVZ6YUNCMmFXVjNjRzl5ZENCaWRXUm5aWFFnYjI0Z1pYWmxjbmtnYzJOeVpXVnUiXSxbOTEyNCwyMzYsImJHVjBJSGR2Y214a1VtRnpkR1Z5T3dvdkx5QkNkV1JuWlhRZ2RHaGxJR3hwZG1VZ2NHRnpjMlZ6SUdsdVpHVndaVzVrWlc1MGJIa2diMllnWkdsemNHeGhlU0JFVUVrdUlFRnVJR1Y0Y0d4cFkybDBJR05vYjJsalpTd0tMeThnYVc1amJIVmthVzVuSUVaMWJHd2dVRU1nYjNJZ1lTQnNaV2RoWTNrZ2JtRjBhWFpsSUhCeVpXWmxjbVZ1WTJVc0lHRnNkMkY1Y3lCM2FXNXpMZ3BsZUhCdmNuUWdZMjl1YzNRZ2QyOXliR1JTWVhOMFpYSk5iMlJsUFNncFBUNTNiM0pzWkZKaGMzUmxjajgvSjNOMFlXNWtZWEprSnc9PSJdXX0sIi9wbGF0ZS90b3VjaC1kZW1vLmpzIjp7ImZyb20iOiJzaGEyNTYtSStwV1ZLWHNYQmZnRUpaeEo2TEppbkRKTnBlT3hMWDZwZzhIS3JVUTlUUT0iLCJieXRlcyI6MTI4MTUsImVkaXRzIjpbWzg3MjksMCwiTEdsdVYyOXliR1E9Il0sWzg4NDIsMCwiYVc1WGIzSnNaQ0I4ZkNBPSJdLFs4OTgyLDAsIklIeDhJR2x1VjI5eWJHUWdKaVlnSVdOdmJXMWhibVJ6TG5Od2JHbDAiXSxbOTQyMiwwLCJJQ1ltSUNGcGJsZHZjbXhrIl0sWzEyMDIzLDAsIllteHBibVJQY0dGamFYUjVPazlpYzJWeWRtRjBhVzl1VFdGd0xteGhlV1Z5YzFzd1hTNW9iMnh2WjNKaGJTdz0iXSxbMTIwODAsNDUsIkNpQWdJQ0FnSUdSeVlYZE5ZWEE2YVc1WGIzSnNaRDArYldGd1YyOXlhejF0WVhCR2NtRnRaU2h6ZEdGMFpTeDBhVzFsTEdsdWMyVjBMR2x1VjI5eWJHUT0="};
const requested=new URL(self.location.href).searchParams.get('release');
if(requested && requested!==version)throw Error('The release worker has changed.');
const digestOf=release=>'sha256-'+btoa(String.fromCharCode(...release.match(/../g).map(pair=>parseInt(pair,16))));
const integrity=digestOf(version);

// Expand the optional printable spans once. All normal byte, digest and
// reverse checks operate on the same representation as older releases.
function manifestProof(value){
  if(value?.ascii===undefined)return value;
  if(value.ascii!==1 || !Array.isArray(value.edits) || value.edits.length>96 ||
    JSON.stringify(value).length>8192)return null;
  const encode=s=>typeof s==='string' && s.length<=6144 && !/[^ -~]/.test(s)?btoa(s):null;
  const undo=encode(value.undo),edits=[];
  if(undo===null)return null;
  let removed=0,inserted=0;
  for(const row of value.edits){
    if(!Array.isArray(row) || row.length!==3)return null;
    const text=encode(row[2]);
    if(text===null || !Number.isSafeInteger(row[1]))return null;
    removed+=row[1];inserted+=row[2].length;
    edits.push([row[0],row[1],text]);
  }
  if(removed!==value.undo.length || value.bytes-removed+inserted!==value.target)return null;
  return {from:value.from,bytes:value.bytes,edits,target:value.target,undo};
}
const releaseChange=manifestProof(manifestChange);
const manifests=new Map();
function currentManifest(release=version) {
  if(!manifests.has(release)){
    // Verify each cached manifest before trusting routes or pruning older releases.
    const file={integrity:digestOf(release),releaseManifest:true};
    const read=()=>readMapResource('/map-stream-manifest.json?v='+release,file,true);
    const response=release!==version && file.integrity===releaseChange?.from
      ?retainedManifest(release,file.integrity).catch(()=>null).then(local=>local||read()):read();
    manifests.set(release,response.then(r=>r.json())
      .catch(error=>{manifests.delete(release);throw error;}));
  }
  return manifests.get(release);
}

// An installed document can continue loading code long after a new title ships.
// Its service-worker client ID belongs to that document, including on SW restart.
// Normal navigation creates a new document and must receive the current release.
const clientCache='plate-map-documents-v1';
const stateKey=release=>new URL('/.plate-documents/'+release,self.location.origin).href;
const isRelease=value=>typeof value==='string' && /^[0-9a-f]{64}$/.test(value);
const checkpointHash=async state=>digestBytes(await new Response(JSON.stringify(state)).arrayBuffer());
async function readPins(cache,key,release,legacy=false){
  try{
    const response=await (await caches.open(cache)).match(key);
    if(!response || response.status!==200)return;
    const {check,...state}=await response.json();
    const {clients,previous,repair}=state;
    if(!isRelease(previous) || !clients || typeof clients!=='object' || Array.isArray(clients) ||
      !Object.values(clients).every(isRelease) || (repair!==undefined && typeof repair!=='boolean'))return;
    // Pre-checksum pins existed only under the dedicated document key.
    if(legacy && check===undefined && state.release===undefined)return state;
    if(state.release===release && check===await checkpointHash(state))return state;
  }catch{} // A damaged or unavailable copy does not invalidate the other store.
}
async function readState(release){
  const primary=await readPins(clientCache,stateKey(release),release,true);
  if(primary && !primary.pending)return primary;
  const backup=await readPins(assetCache,cacheAddress(digestOf(release))+'?documents',release);
  if(!primary)return backup || {clients:{}};
  // Only the activation of this installation can supersede its initial list.
  return backup?.confirms===primary.pending && !backup.pending && backup.previous===primary.previous &&
    backup.repair===primary.repair ? backup : primary;
}
let documents;
async function multipleReleases(previous){
  // On an initial installation a predecessor has no pin list. If a second
  // installed version is also present the distinction matters. Do not guess
  // the owner of open tabs. Leave activation to the ordinary quiet-title gate.
  const prior=cacheAddress(digestOf(previous))+'?offline',next=cacheAddress(integrity)+'?offline';
  const keys=await (await caches.open(assetCache)).keys();
  return keys.some(({url})=>url.endsWith('?offline') && url!==prior && url!==next);
}
async function pinDocuments(previous,repair=false,installed){
  const [state,windows]=await Promise.all([installed || readState(previous),
    self.clients.matchAll({type:'window',includeUncontrolled:true})]);
  // A same-release retry shares the active worker's pin keys. If earlier
  // tabs may still exist, do not overwrite unreadable proof or enter waiting.
  if(!installed && previous===version && windows.length &&
    (state.pending || (!state.previous && await multipleReleases(previous))))throw Error('Document list unavailable.');
  if(!state.previous && windows.length && predecessor() && await multipleReleases(previous))return;
  const clients=Object.create(null);
  for(const client of windows){
    const release=Object.hasOwn(state.clients,client.id)?state.clients[client.id]:previous;
    if(release!==version)clients[client.id]=release;
  }
  // A second retry URL can install this same release again. New tabs still
  // belong to this release. Keep the proven repair only for a pinned parent.
  if(previous===version && state.release===version && state.repair===true && releaseChange &&
    Object.values(clients).some(id=>digestOf(id)===releaseChange.from))repair=true;
  const pins={previous,clients,repair};
  if(globalThis.crypto?.subtle){
    pins.release=version;
    if(!installed)pins.pending=crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
    else if(state.pending)pins.confirms=state.pending;
    pins.check=await checkpointHash(pins);
  }
  const data=JSON.stringify(pins);
  // Windows may have joined during installation. Keep the reconciled list
  // live even if storage fails, and never prune without a durable copy.
  if(installed)documents=Promise.resolve(pins);
  let failed;
  try{await (await caches.open(clientCache)).put(stateKey(version),new Response(data));}
  catch(error){
    if(!installed)throw error;
    failed=true;
  }
  // A separate, release-bound copy travels with the retained manifest.
  // Never change the offline marker or claim readiness from document data.
  if(pins.check)try{
    const assets=await caches.open(assetCache),key=cacheAddress(integrity);
    if(await assets.match(key+'?offline')){
      await assets.put(key+'?documents',new Response(data));
      failed=false;
    }
  }catch{}
  if(failed)throw Error('Document list unavailable.');
  if(!installed)documents=Promise.resolve(pins);
  return clients;
}
async function documentRelease(id,route,url){
  if(!id)return version;
  documents??=readState(version).catch(error=>{documents=null;throw error;});
  const {clients,pending}=await documents;
  if(Object.hasOwn(clients,id))return clients[id];
  // An unfinished activation cannot identify tabs opened after the install
  // snapshot. Never answer a conflicting stamped request with current bytes.
  if(pending && url){
    const stamp=url.searchParams.get(route==='/map-bootstrap.js'?'boot':'asset');
    if(isRelease(stamp)){
      const file=(await currentManifest()).files[route];
      if(file && file.integrity!==digestOf(stamp))return null;
    }
  }
  return version;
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
let preparation,prepared=false,openingReads;
const lookupAsset=file=>caches.match?.(cacheAddress(file.integrity),{cacheName:assetCache});
// The original bare worker did not report its version. A recovery document
// under that worker can fingerprint its actual responses, even when several
// complete historical releases with identical title HTML are still on disk.
const legacyProofPaths=['/index.html','/map-bootstrap.js','/main.js','/plate/plate-ui.js','/plate/map-catalog.js'];
async function recoverLegacyRelease(event){
  const prior=self.registration.active, evidence=event.data.hashes;
  const waiting=self.registration.waiting;
  if(!waiting || waiting.scriptURL!==self.location.href || !prior ||
    prior.scriptURL!==new URL('/map-stream-worker.js',self.location.origin).href ||
    !legacyProofPaths.every(path=>typeof evidence?.[path]==='string' && /^sha256-[A-Za-z0-9+/]{43}=$/.test(evidence[path])))return false;
  const cache=await caches.open(assetCache), keys=await cache.keys();
  const stored=new Set(keys.map(key=>key.url)), matches=[];
  for(const key of keys){
    const address=new URL(key.url);
    if(address.search!=='?offline' || !address.pathname.startsWith('/.plate-content/'))continue;
    address.search='';
    const response=await cache.match(address.href);
    if(!response || await (await cache.match(key)).text()!=='complete')return false;
    const bytes=await response.arrayBuffer(), digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
    if(cacheAddress('sha256-'+btoa(String.fromCharCode(...digest)))!==address.href)return false;
    const manifest=JSON.parse(new TextDecoder().decode(bytes));
    if(manifest.worker || !legacyProofPaths.every(path=>manifest.files?.[path]?.integrity===evidence[path]))continue;
    if(!manifest.startup.every(path=>stored.has(cacheAddress(manifest.files[path].integrity))))return false;
    matches.push(Array.from(digest,byte=>byte.toString(16).padStart(2,'0')).join(''));
  }
  if(matches.length!==1 || await activeRelease(prior) || self.registration.active!==prior ||
    self.registration.waiting!==waiting)return false;
  await pinDocuments(matches[0]);
  if(self.registration.active!==prior || self.registration.waiting!==waiting)return false;
  await self.skipWaiting();
  return true;
}
// During first control the title may already have downloaded these exact
// assets before the worker could store them. Only consult the local HTTP
// cache. The root navigation uses the release digest of its index alias.
async function retainTitleAsset(cache,path,asset) {
  const root=path==='/index.html';
  if(!root && !/\.(?:js|css)$/.test(path))return false;
  try{
    const digest=Array.from(atob(asset.integrity.slice(7)),b=>b.charCodeAt(0).toString(16).padStart(2,'0')).join('');
    const key=root?'/':path+(path==='/map-bootstrap.js'?'?boot=':'?asset=')+digest;
    const request=new Request(new URL(key,self.location.origin),{
      cache:'only-if-cached',mode:'same-origin',credentials:'same-origin',redirect:'error',integrity:asset.integrity
    });
    if(request.cache!=='only-if-cached' || request.integrity!==asset.integrity)return false;
    const response=await fetch(request);
    if(response.status!==200 || response.redirected)return false;
    if(root && ((response.url && response.url!==request.url) ||
      !/^text\/html(?:\s*;|$)/i.test(response.headers.get('content-type')??'')))return false;
    const bytes=await response.arrayBuffer();
    if(bytes.byteLength!==asset.bytes)return false;
    if(await digestBytes(bytes)!==asset.integrity)return false;
    const headers=new Headers(response.headers);
    headers.delete('content-encoding');headers.delete('content-length');
    await cache.put(cacheAddress(asset.integrity),new Response(bytes,{headers}));
    return true;
  }catch{return false;}
}
const digestBytes=async bytes=>'sha256-'+btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))));
const staleHeaders=['content-length','content-encoding','etag','last-modified','content-md5','digest','content-digest','repr-digest'];
const jsType=/^(?:text|application)\/javascript$/i, cssType=/^text\/css$/i, pageType=/^text\/html$/i;

// Read only already cached bytes. A miss, a partial body or an incompatible
// response must leave the old entry intact and fall through to retrieval.
async function updateSource(cache,available,id,size,type){
  const key=cacheAddress(id);
  if(available && !available.has(key))return;
  const source=await cache.match(key);
  if(source?.status!==200 || source.redirected || source.headers.has('content-range') ||
    (source.url && new URL(source.url).origin!==self.location.origin))return;
  const headers=new Headers(source.headers);
  if(type){
    const mime=/^([^;]+?)(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?\s*$/i.exec(headers.get('content-type')||'');
    if(!mime || !type.test(mime[1]) || headers.has('content-security-policy') || headers.has('content-disposition'))return;
    for(const name of staleHeaders)headers.delete(name);
  }
  const bytes=new Uint8Array(await source.arrayBuffer());
  if((size!==undefined && bytes.length!==size) || await digestBytes(bytes)!==id)return;
  return {bytes,headers};
}

// Edits use byte offsets in the verified original. Never put a reconstructed
// response into the content store before checking the complete target.
async function reuseEdits(cache,file,change,source,minimum=12288){
  try{
    if(!Number.isSafeInteger(file.bytes) ||
      file.bytes<minimum || file.bytes>2097152 || !Number.isSafeInteger(change.bytes) ||
      change.bytes<1 || change.bytes>2097152 || !Array.isArray(change.edits) || !change.edits.length ||
      change.edits.length>96 || !/^sha256-[A-Za-z0-9+/]{43}=$/.test(change.from))return false;
    const base=await source(change.from,change.bytes);
    if(!base || base.bytes.length!==change.bytes)return false;
    const data=base.bytes,target=new Uint8Array(file.bytes);
    let input=0,output=0;
    for(const edit of change.edits){
      if(!Array.isArray(edit) || edit.length!==3)return false;
      const [start,drop,encoded]=edit;
      if(!Number.isSafeInteger(start) || start<input || !Number.isSafeInteger(drop) ||
        drop<0 || start+drop>data.length || typeof encoded!=='string' || encoded.length>8192)return false;
      const extra=atob(encoded);
      if((!drop && !extra.length) || btoa(extra)!==encoded || output+start-input+extra.length>target.length)return false;
      target.set(data.subarray(input,start),output);
      output+=start-input;
      for(let i=0;i<extra.length;i++)target[output++]=extra.charCodeAt(i);
      input=start+drop;
    }
    if(output+data.length-input!==target.length)return false;
    target.set(data.subarray(input),output);
    if(await digestBytes(target)!==file.integrity)return false;
    await cache.put(cacheAddress(file.integrity),new Response(target,{headers:base.headers}));
    return true;
  }catch{return false;}
}
// Only an open, pinned document can request repair of the immediate verified
// predecessor. Reuse its healthy entry or restore the exact previous bytes.
// Do not create a completion marker or alter the list of current assets.
async function retainedManifest(release,id){
  const pins=await documents;
  if(pins?.repair!==true || (pins.previous!==release &&
    !(pins.previous===version && pins.release===version && Object.values(pins.clients).includes(release))))return;
  const cache=await caches.open(assetCache);
  const {bytes,edits,undo,target}=releaseChange;
  const stored=await updateSource(cache,null,id,bytes);
  if(stored)return new Response(stored.bytes);
  if(typeof undo!=='string' || undo.length>8192 || !Array.isArray(edits) || edits.length>96)return;
  const removed=atob(undo);
  if(btoa(removed)!==undo)return;
  let delta=0,offset=0;
  const reverse=[];
  for(const [start,drop,value] of edits){
    const insert=atob(value);
    if(!Number.isSafeInteger(start) || !Number.isSafeInteger(drop) || drop<0 ||
      offset+drop>removed.length || btoa(insert)!==value)return;
    reverse.push([start+delta,insert.length,btoa(removed.slice(offset,offset+drop))]);
    delta+=insert.length-drop;offset+=drop;
  }
  if(offset!==removed.length || target-delta!==bytes)return;
  await reuseEdits(cache,{bytes,integrity:id},{bytes:target,from:integrity,edits:reverse},async()=>{
    const current=new TextEncoder().encode(JSON.stringify(await currentManifest())+'\n');
    if(await digestBytes(current)===integrity)return {bytes:current,headers:{'content-type':'application/json'}};
  });
  // Read back through normal verification even after a successful put.
}
// Replay verified stamps and ordinary bare script additions or removals.
// Authored query aliases are never inferred from a pathname.
const titles=['/plate/index.html','/index.html'];
function predecessor(){
  const url=self.registration.active?.scriptURL;
  if(!url)return;
  const active=new URL(url),release=active.searchParams.get('release');
  if(active.origin===self.location.origin && active.pathname==='/map-stream-worker.js' &&
    /^[0-9a-f]{64}$/.test(release) && release!==version)return digestOf(release);
}
async function restampTitles(cache,available,current,previous){
  const decoder=new TextDecoder('utf-8',{fatal:true}),encoder=new TextEncoder();
  const hex=id=>Array.from(atob(id.slice(7)),c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join('');
  const manifest=await previous();
  if(!manifest)return;
  const old=JSON.parse(decoder.decode(manifest.bytes)),prior=old.files,files={...current.files};
  const resized=titles.some(path=>prior[path]?.bytes!==files[path].bytes);
  if(resized && titles.some(path=>prior[path]?.bytes>2097152 || files[path].bytes>2097152))return;
  const input=await Promise.all(titles.map(async path=>{
    const page=await updateSource(cache,available,prior[path].integrity,prior[path].bytes,pageType);
    if(page)return {source:decoder.decode(page.bytes),headers:page.headers};
  }));
  if(!input.every(Boolean))return;
  if(resized){
    const block=/<script type="importmap" id="release-imports">([^<]+)<\/script>/.exec(input[0].source);
    if(!block || !input[1].source.includes(block[0]))return;
    const {imports}=JSON.parse(block[1]);
    const encode=()=>JSON.stringify({imports:Object.fromEntries(Object.keys(imports).sort().map(k=>[k,imports[k]]))});
    if(encode()!==block[1])return;
    let count=0;
    for(const name of [...old.startup,...current.startup]){
      if(!/^\/(?:[\w-]+\/)*[\w.-]+\.m?js$/.test(name) || !!prior[name]===!!files[name])continue;
      const file=files[name]||prior[name];
      if(file.chunk || ++count>96)return;
      const url=name+'?asset='+hex(file.integrity);
      if(files[name] && !Object.hasOwn(imports,name))imports[name]=url;
      else if(!files[name] && imports[name]===url)delete imports[name];
      else return;
    }
    const updated=encode();
    if(titles.some(path=>files[path].bytes-prior[path].bytes!==updated.length-block[1].length))return;
    for(const page of input)page.source=page.source.replace(block[1],()=>updated);
  }

  // The mounted screen is stamped first so the root points at its new digest.
  // Work on a copy: the verified manifest and the active pages stay immutable.
  async function stamp(build){
    for(const [i,path] of titles.entries()){
      let text=input[i].source.replace(/\bdata-title-build="[a-f0-9]{12}"/g,'data-title-build="'+build+'"')
        .replace(/(\/[\w./-]+)\?(asset|boot)=[a-f0-9]{64}/g,(url,file,key)=>
          files[file] && files[file].integrity!==prior[file]?.integrity?file+'?'+key+'='+hex(files[file].integrity):url)
        .replace(/(<script src="(\/(?:main\.js|vendor\/three-r128\.min\.js))\?asset=[a-f0-9]{64}") integrity="[^"]*"/g,
          (_,tag,file)=>tag+' integrity="'+files[file].integrity+'"');
      if(i===0){
        const screen=text.replace(/(<main id="plate") data-screen-id="[a-f0-9]+"/,'$1');
        const id=hex(await digestBytes(encoder.encode(screen))).slice(0,12);
        text=screen.replace('<main id="plate"','<main id="plate" data-screen-id="'+id+'"');
      }
      const bytes=input[i].bytes=encoder.encode(text);
      files[path]={integrity:await digestBytes(bytes),bytes:bytes.byteLength};
    }
  }
  await stamp('000000000000');
  const seed=encoder.encode(JSON.stringify({...current,files})+'\n');
  await stamp(hex(await digestBytes(seed)).slice(0,12));
  if(titles.every(path=>files[path].integrity===current.files[path].integrity && files[path].bytes===current.files[path].bytes))
    return new Map(titles.map((path,i)=>[path,new Response(input[i].bytes,{headers:input[i].headers})]));
}
function prepareOffline(replacement=false) {
  if(!preparation) preparation=(async()=>{
    const cache=await caches.open(assetCache), manifest=cacheAddress(integrity), marker=manifest+'?offline';
    const complete=await cache.match(marker);
    if(complete && !replacement)return;
    // Existing assets are content-addressed. One inventory avoids opening
    // a response for every unchanged file just to discard the body.
    const inventory=async()=>new Set((await cache.keys()).map(key=>key.url));
    const available=await inventory().catch(()=>new Set());
    // During replacement, read the matching active manifest once for both
    // optional edits. Never request an old version. The usual verifier still
    // checks the completed manifest and recovers a cache miss over the network.
    let prior;
    const active=replacement && predecessor();
    const previous=()=>active && (prior??=updateSource(cache,available,active).catch(()=>null));
    if(replacement && releaseChange && !available.has(manifest)){
      await reuseEdits(cache,{bytes:releaseChange.target,integrity},releaseChange,async id=>{
        if(id!==active)return;
        const base=await previous();
        if(base)return {bytes:base.bytes,headers:{'content-type':'application/json'}};
      });
    }
    const current=await currentManifest(),{startup,files}=current;
    const required=startup.map(url=>cacheAddress(files[url].integrity));
    const queue=startup.filter((_,i)=>!available.has(required[i]));
    // A previously completed replacement may have lost a file to eviction.
    if(complete && !queue.length && available.has(manifest))return;
    const pages=replacement && titles.some(path=>queue.includes(path))
      ?restampTitles(cache,available,current,previous).catch(()=>null):null;
    const delivered=openingReads=replacement?null:new WeakSet();
    await Promise.all(Array.from({length:4},async()=>{
      while(queue.length){
        const url=queue.shift(),file=files[url];
        if(pages && titles.includes(url)){
          const page=(await pages)?.get(url);
          if(page)try{await cache.put(cacheAddress(file.integrity),page);continue;}catch{}
        }
        const edit=replacement && current.updates?.[url];
        if(edit && !file.chunk && /\.(?:m?js|css)$/.test(url) &&
          await reuseEdits(cache,file,edit,(id,size)=>updateSource(cache,available,id,size,url.endsWith('.css')?cssType:jsType),3072))continue;
        if(!replacement && await retainTitleAsset(cache,url,file))continue;
        // Play can finish a module after the initial inventory. An in-memory
        // response alone is not durable proof, so check the named store.
        if(delivered?.has(file)){
          try{if(await lookupAsset(file))continue;}catch{}
        }
        await readMapResource(url,file);
      }
    }));
    // A verified read can succeed in memory when storage is full. Only a
    // complete durable release may be marked ready or replace an older one.
    if(!replacement && !available.has(manifest) && !await cache.match(manifest)){
      // A transient quota failure can leave the verified first manifest in
      // memory only. Recreate the exact published bytes before marking ready.
      const text=JSON.stringify(await currentManifest());
      for(const source of [text+'\n',text]){
        const bytes=await new Response(source).arrayBuffer();
        if(await digestBytes(bytes)!==integrity)continue;
        await cache.put(manifest,new Response(bytes,{headers:{'content-type':'application/json'}}));
        break;
      }
    }
    const stored=await inventory();
    if(!stored.has(manifest) || required.some(address=>!stored.has(address)))
      throw new Error('The offline release could not be saved.');
    await cache.put(marker,new Response('complete'));
  })().then(()=>{openingReads=null;prepared=true;},error=>{openingReads=preparation=null;throw error;});
  return preparation;
}
self.addEventListener('install',event=>{
  // The first controller can serve verified assets on demand. A replacement
  // must have the complete release on disk before it can become active.
  event.waitUntil((async()=>{
    if(!self.registration.active){await currentManifest();return;}
    await prepareOffline(true);
    const previous=await activeRelease(self.registration.active);
    if(previous){
      const repair=releaseChange!==null && predecessor()===releaseChange.from;
      if(await pinDocuments(previous,repair))await self.skipWaiting();
    }
  })());
});
// Only a verified site deployment can complete this handshake. The message
// carries a digest, never a URL to fetch or permission to reload a page.
const titleWindow=client=>{
  if(!client?.url||client.type!=='window'||client.frameType==='nested')return false;
  const url=new URL(client.url);
  return url.origin===self.location.origin&&['/','/index.html'].includes(url.pathname);
};
async function confirmPublication(release){
  if(!isRelease(release))return false;
  const check='?release-check='+crypto.randomUUID(),signal=AbortSignal.timeout(8000);
  async function read(path,expected){
    // Require the actual bare entrance as well as the fresh marker.
    const response=await fetch(new URL(path==='/'?path:path+check,self.location.origin),{
      mode:'same-origin',credentials:'same-origin',cache:'no-store',redirect:'error',signal
    });
    if(response.status!==200||response.redirected)throw Error('Publication pending.');
    const bytes=await response.arrayBuffer();
    if(expected&&await digestBytes(bytes)!==expected)throw Error('Publication in progress.');
    return new TextDecoder().decode(bytes);
  }
  const marker=await read('/map-stream-version.js');
  if(!marker.includes('export const version="'+release+'";'))return false;
  const title=/export const titleBuild="([a-f0-9]{12})";/.exec(marker)?.[1];
  if(!title)return false;
  const {files,startup}=JSON.parse(await read('/map-stream-manifest.json',digestOf(release)));
  const pages=await Promise.all(titles.map(path=>read(path==='/index.html'?'/':path,files[path].integrity)));
  if(!pages.every(page=>page.includes('data-title-build="'+title+'"')))return false;
  if(release!==version){
    // Check propagation before populating a new immutable worker URL.
    const worker=await read('/map-stream-worker.js');
    return worker.includes('const version="'+release+'";')?title:false;
  }
  // A replacement is installed only after the manifest and every startup
  // dependency are verified and stored. Recheck availability after eviction.
  const cache=await caches.open(assetCache),key=cacheAddress(integrity);
  const stored=new Set((await cache.keys()).map(request=>request.url));
  if(!stored.has(key)||!stored.has(key+'?offline')||
    await (await cache.match(key+'?offline'))?.text()!=='complete'||
    !startup.every(path=>stored.has(cacheAddress(files[path].integrity))))return false;
  return title;
}
let publishedCheck;
function confirmOnce(release){
  if(publishedCheck?.release===release)return publishedCheck.result;
  const result=confirmPublication(release).catch(()=>false).finally(()=>{
    if(publishedCheck?.result===result)publishedCheck=null;
  });
  publishedCheck={release,result};return result;
}
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    // Reconcile tabs opened/closed during installation. Failure to read the
    // retained manifests leaves cached assets intact, including old saves.
    await (async()=>{
      const state=await readState(version);
      // A replacement already pinned open documents. Missing durable proof
      // must not turn the same activation into a first-install cleanup.
      if(!state.previous && ((documents && Object.keys((await documents).clients).length) ||
        (await self.clients.matchAll({type:'window',includeUncontrolled:true})).length))return;
      const clients=state.previous ? await pinDocuments(state.previous,state.repair,state) : state.clients;
      const releases=[...new Set([version,...Object.values(clients)])];
      const [current,...retained]=await Promise.all(releases.map(async release=>({
        files:(await currentManifest(release)).files,integrity:digestOf(release)
      })));
      await removeObsolete(current.files,current.integrity,retained);
      if(state.previous && state.previous!==version)await (await caches.open(clientCache)).delete(stateKey(state.previous));
    })().catch(()=>{});
    await self.clients.claim();
    // Installation completion is a hint for open titles, including old tabs
    // pinned to a retained document. An unavailable window is harmless.
    if(prepared)try{
      for(const client of await self.clients.matchAll({type:'window'})){
        if(titleWindow(client))client.postMessage?.({type:'map-stream:installed',release:version});
      }
    }catch{}
  })());
});
self.addEventListener('message',event=>{
  if(event.data==='plate-program:find-window' && event.source?.type==='window'){
    event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(windows=>{
      if(windows.some(client=>{
        const url=new URL(client.url);
        return url.origin===self.location.origin && ['/plate','/plate/','/plate/index.html'].includes(url.pathname) &&
          url.searchParams.get('view')==='program';
      }))event.source.postMessage('plate-program:watching');
    }));
    return;
  }
  if(event.data?.type==='map-stream:recover-legacy' && event.ports[0] && event.source?.type==='window' &&
    event.source.frameType!=='nested' && ['/update/','/update/index.html'].some(path=>
      new URL(event.source.url).origin===self.location.origin && new URL(event.source.url).pathname===path)){
    event.waitUntil(recoverLegacyRelease(event).then(result=>event.ports[0].postMessage(result),
      ()=>event.ports[0].postMessage(false)));
    return;
  }
  if(event.data?.type==='map-stream:confirm-publication'&&titleWindow(event.source)&&event.ports[0]){
    event.waitUntil(confirmOnce(event.data.release).then(result=>event.ports[0].postMessage(result)));
    return;
  }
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
// These four static JSON modules already belong to the offline release.
// Leave other JSON requests, including live card sessions, with the origin.
const tourModules=new Set([
  '/local-world/cards/rules/tour-opening.json','/local-world/cards/nested/tour-courtyard.json',
  '/local-world/cards/nested/original-28.json','/local-world/cards/nested/original-32.json'
]);
// An interrupted first installation may have saved neither the manifest
// nor the entry document. A new origin release cannot serve the older
// digest. Use the existing same-origin updater to replace the controller
// before serving any new game code under the interrupted release.
async function recoverEntrance(error){
  if(self.navigator?.onLine===false)throw error;
  const repair=new URL('/update/',self.location.origin);
  repair.searchParams.set('release-check',crypto.randomUUID());
  const response=await fetch(repair,{mode:'same-origin',credentials:'same-origin',
    cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
  if(response.status!==200 || response.redirected || !/^text\/html\b/i.test(response.headers.get('content-type')||''))
    throw error;
  // Keep the original document address, including shell and launch options.
  const headers=new Headers(response.headers);
  headers.set('cache-control','no-store');
  headers.delete('content-length');headers.delete('content-encoding');
  return new Response(response.body,{headers});
}
self.addEventListener('fetch',event=>{
  const {request}=event,url=new URL(request.url);
  if(request.method!=='GET' || url.origin!==self.location.origin || request.headers.has('range') ||
    request.headers.has('authorization') || url.pathname.startsWith('/__android/'))return;
  // The publication marker is independent of every local manifest.
  // A missing old manifest must never block checking for a replacement.
  if(url.pathname==='/map-stream-version.js' && url.searchParams.has('release-check'))return;
  const route=aliases[url.pathname]||url.pathname;
  if(request.integrity && route.startsWith('/plate/map-data/'))return;
  if(!/\.(?:m?js|html|css|png|svg|webp|jpg|woff2?|webmanifest)$/.test(route) &&
    !route.startsWith('/plate/map-data/') && !tourModules.has(route))return;
  const title=route==='/index.html' || route==='/plate/index.html' || route==='/world/index.html';
  const entrance=title && request.mode==='navigate' && request.destination==='document' && !request.integrity;
  const reply=(async()=>{
    const release=request.mode==='navigate' ? version : await documentRelease(event.clientId,route,url);
    if(!release)return new Response(null,{status:409});
    const {files}=await currentManifest(release), file=files[route];
    if(!file)return fetch(request);
    if(file.chunk && url.searchParams.has('v') && url.searchParams.get('v')!==file.integrity)
      return new Response('Reload to open this version of the map.',{status:409});
    if(entrance || (title && url.searchParams.has('installed-check'))){
      // A cached document alone cannot update a missing startup script.
      // Check both before opening, including the updater's same-version probe.
      const boot=route==='/world/index.html'?'/world/redirect-to-shell.js':'/map-bootstrap.js';
      const [page]=await Promise.all([readMapResource(route,file,true),
        files[boot] && readMapResource(boot,files[boot],true)]);
      return page;
    }
    // Launcher retries share a content address across nonces and releases.
    const verify=route==='/main.js' || tourModules.has(route);
    // A completed title normally has every module on disk. Use one named
    // lookup without holding a cache handle across clear or replacement.
    const opening=openingReads;
    if((prepared || opening) && release===version && !verify && !file.chunk && !request.integrity && /\.(?:m?js|css)$/.test(route)){
      if(opening){
        const response=await readMapResource(route,file);
        opening.add(file);
        return response;
      }
      try{
        const local=await lookupAsset(file);
        if(local)return local;
      }catch{}
    }
    return readMapResource(route,file,verify);
  })();
  event.respondWith(entrance?reply.catch(recoverEntrance):reply);
});
