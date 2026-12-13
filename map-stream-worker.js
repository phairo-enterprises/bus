import {assetCache,cacheAddress,readMapResource,removeObsolete} from './plate/worker/map-storage.js?asset=LsKfYSrsJB--WH7T-pBXGtZzmRMB3D16ErSTCmQlC20';

// The build stamps this worker and its storage dependency after hashing the shell.
const version="d7bf4f806bb7a04ff1fe3649224bea187aa2c6c469a4106c5e3155c9e6b8c991";
const manifestChange={"from":"sha256-WYraLfOPdoP3ExrYZBm9yKXpSM+xf2HW1yEH9vO7QJs=","bytes":102288,"edits":[[1911,43,"SXhXNnVhdWI4MElJTUxWVWJCTlltNDZMSHVHSlEzcGRMa1lwalRxRGFjWQ=="],[27833,43,"N3kzYUJscDNmNHNFdlNHLysyNTE2VE05WHJZaVhMdnN3SWczS0drcXRncw=="],[28053,58,"V3huMk5mMk5UQTN5Q3ZYcGgvRGhlb1BMSm1ZU1BRU3Q2OEhOUFFldXAvND0iLCJieXRlcyI6ODAxMA=="],[28702,59,"T0Nud1k2ODhMZGpOMzYxazQ0QlRjR2xranRzcjhMOGFtVFR0bG1NeXhEQT0iLCJieXRlcyI6MTU0MDM="],[53220,60,"dmpWMEl4RnAyQWFBSGFaM3B1T3p6K2U1a3llMURSUWZXMFhHTW0yanRLRT0iLCJieXRlcyI6MjYyNDM2"],[55165,58,"NnhodnVIQWFLMFU1NWlQSjhNbnhrbElsUWF1Y2VKT2psZzEzS3UydW5XUT0iLCJieXRlcyI6MjAzOA=="],[75844,59,"TzVkTjFGYnYwZm1kTC83OWhUNHc5RklwVDZ5RjVJc2pya05sUzQyMWhDOD0iLCJieXRlcyI6ODIyMTU="],[96509,0,"dWkuanMiOnsiZnJvbSI6InNoYTI1Ni1lenFEK25EZlVVUGNQZW1UeHpWVktuQkdLcW5DcVVKYWNkaEVLZlNwZVFzPSIsImJ5dGVzIjoyNjI0MjQsImVkaXRzIjpbWzIzNTgwMCwwLCJMSEpoWTJWU1pXTnZjbVJ6Il1dfSwiL3BsYXRlL3dvcmxkLXBsYXkuanMiOnsiZnJvbSI6InNoYTI1Ni1oMHd0VzlpdU04ZHNpWUJFMWk1MTJ0MldyRGxlNlp3aFpGcXNjd2tieXFNPSIsImJ5dGVzIjo4MjE5OSwiZWRpdHMiOltbNjE3NDgsMCwiTEhKbFkyOXlaSE09Il0sWzYxOTk5LDAsIkxISmxZMjl5WkhNPSJdXX0sIi9wbGF0ZS9wbGF0ZS0="],[96953,2800,""],[100239,0,"anVuZ2xlLXNlc3Npb24uanMiOnsiZnJvbSI6InNoYTI1Ni13MjdXM0tSNi9RWWF1VmN4T3RpQlFLYXdKSVp4U1RBOFRtV2ZZU0dUVHZFPSIsImJ5dGVzIjoxNTI4NiwiZWRpdHMiOltbMTE2NiwwLCJiR1YwSUhKbFkyOXlaSE03Q2lBZyJdLFsxMjIyLDAsIkxHSmxjM1J6Il0sWzE0MjUsMCwiY21WamIzSmtjejFpWlhOMGN6c0tJQ0FnSUNBZyJdLFsyNDQ0LDAsIklDQmtaWFpwWTJVdWNtVmpiM1psY2xScGJXVW9jbVZqYjNKa2N5azdDaUFnSUNBPSJdLFsyOTY0LDEwLCJjMlYwZEd4bFVHVmhhM01vWm1sc1pTeHlaV052Y21SekxDRjJhWE5wZENCOGZDQjJhWE5wZEM1bWFXNXBjMmhwYm1jPSJdXX0sIi9wbGF0ZS8="],[100752,934,""]],"target":99200,"undo":"NlBaTlZQK2JVUnNNSWIzZlcyRUFpcnRneXUwWHRUMzJoUkRMQlpnYnUwUXhqSVpUd1pNdkdtSlplQytUYVFlVEZJTHdHWCsxSGNsL0pueS8yRE9zNDhGYy90dlo1MFQzYmM5TjJHNVdKTFJyK3JQOHdGVjI3K1FTejBQY1V6UjBBPSIsImJ5dGVzIjo1MzAydzI3VzNLUjYvUVlhdVZjeE90aUJRS2F3SklaeFNUQThUbVdmWVNHVFR2RT0iLCJieXRlcyI6MTUyODZlenFEK25EZlVVUGNQZW1UeHpWVktuQkdLcW5DcVVKYWNkaEVLZlNwZVFzPSIsImJ5dGVzIjoyNjI0MjRaaUg4Q0o0elVvd3ZVVHdtc0xoUTluMHpWMTBTTzE4Zm9aRWlGMkFJT3NJPSIsImJ5dGVzIjoxOTA2aDB3dFc5aXVNOGRzaVlCRTFpNTEydDJXckRsZTZad2haRnFzY3drYnlxTT0iLCJieXRlcyI6ODIxOTl3b3JsZC1wbGF5LmpzIjp7ImZyb20iOiJzaGEyNTYtZjhSQUo3WElmczR3Rmk5d2pNVzIrMWVjbXZZNlozNkE3cWdWZjVYNUlZUT0iLCJieXRlcyI6ODE5NjIsImVkaXRzIjpbWzI1NTMsMCwiYVcxd2IzSjBJSHR5WldkcGMzUmxjbVZrVTJGMlpVTnZiblJoWTNSOUlHWnliMjBnSnk0dmNtVm5hWE4wWlhKbFpDMXpZWFpsTFdOdmJuUmhZM1F1YW5Nbk93bz0iXSxbNTk1NDcsODIsIlkyOXVjM1FnZDJseVpUMGhjbVZ6ZFcxbFpFTjFkQ0FtSmlBaGNtVnpkVzFsWkZKaFkyVTdDaUFnSUNCamIyNXpkQ0JqYjI1MFlXTjBQWGRwY21VZ0ppWWdjbTl2YlQwOVBTZDNiM0pzWkNjZ0ppWWdJWE5oZG1Wa1B5NWhZM1JwZG1WSlpBb2dJQ0FnSUNBL0lISmxaMmx6ZEdWeVpXUlRZWFpsUTI5dWRHRmpkQ2h6ZEdGMFpTZ3BMbTFoY0N4eVpYTjBiM0psWkN4dmRYUmxjaWtnT2lCdWRXeHNPd29nSUNBZ1oyRnRaUzV3YkdGalpVRmpkRzl5S0dOdmJuUmhZM1EvUDNKbGMzUnZjbVZrTEh0aGNuSnBkbUZzT25SeWRXVXNkMmx5WlUxcGJHeHBiV1YwY21Wek9uZHBjbVVnSmlZZ0lXTnZiblJoWTNRPSJdXX0sIi9wbGF0ZS9wbGF0ZS11aS5qcyI6eyJmcm9tIjoic2hhMjU2LUJibzFYY2M4M2xtVUhMbEtpOEg2WlIxMURCcUlzSTd1czYwUUVSdllKenM9IiwiYnl0ZXMiOjI2MTY2MiwiZWRpdHMiOltbMjMzMDE1LDAsImRYTndaVzVrWldSRWIyTnJPd3BtZFc1amRHbHZiaUJ0WldGemRYSmxaRVJ2WTJzb2MyNWhjSE5vYjNRc1pHOWpheWw3Q2lBZ1kyOXVjM1FnWm5KaGJXVTljbTl2ZEM1blpYUkNiM1Z1WkdsdVowTnNhV1Z1ZEZKbFkzUW9LU3h6ZEhKcGNEMWtiMk5yTG1kbGRFSnZkVzVrYVc1blEyeHBaVzUwVW1WamRDZ3BPd29nSUdOdmJuTjBJR0YyWVdsc1lXSnNaVDFOWVhSb0xtWnNiMjl5S0hKbFlYSkVaV05yU0dWcFoyaDBLSE51WVhCemFHOTBMR1p5WVcxbExuZHBaSFJvTEdaeVlXMWxMbWhsYVdkb2RDa3BPd29nSUM4dklGUm9aU0IxYzJWeUozTWdjR3hoWTJWa0lHOXlJSEpsYzJsNlpXUWdjR0Z1WlhNZ2EyVmxjQ0IwYUdWcGNpQnpZWFpsWkNCaWIzZ3VJRTl1SUdFZ2MzUnZZMnNLSUNBdkx5QmtiMk5yTENCbmNtOTNJSFZ3SUdaeWIyMGdkR2hsSUhOaFptVXRZWEpsWVNCcGJuTmxkQ0IwYnlCMGFHVWdZV04wZFdGc0lIWnBjMmx2YmlCbFpHZGxMZ29nSUM4dklGSmxZV1FnZEdobElIVnVaWGh3WVc1a1pXUWdhR1ZwWjJoMElHbHVaR1Z3Wlc1a1pXNTBiSGtnZEc4Z1lYWnZhV1FnY21WemFYcGxJR1psWldSaVlXTnJMZ29nSUdOdmJuTjBJR04xYzNSdmJUMWtiMk5yTG1oaGMwRjBkSEpwWW5WMFpTZ25aR0YwWVMxc2IyRmtiM1YwTFhCc1lXTmxaQ2NwSUh4OElHUnZZMnN1YUdGelFYUjBjbWxpZFhSbEtDZGtZWFJoTFd4dllXUnZkWFF0YUdWcFoyaDBKeWs3Q2lBZ1kyOXVjM1FnYVc1elpYUTlabkpoYldVdVltOTBkRzl0TFhOMGNtbHdMbUp2ZEhSdmJUc0tJQ0JqYjI1emRDQnRhVzVwYlhWdFBXTjFjM1J2YlQ5bWNtRnRaUzVpYjNSMGIyMHRjM1J5YVhBdWRHOXdPbWx1YzJWMEsyWnlZVzFsTG1obGFXZG9kQ29vZTNOdFlXeHNPaTR4TEcxbFpHbDFiVG91TVRVc2JHRnlaMlU2TGpKOVcwOWljMlZ5ZG1GMGFXOXVUV0Z3TG5OcGVtVmRQejh1TVNrN0NpQWdZMjl1YzNRZ1ptbDBjejFoZG1GcGJHRmliR1UrUFcxcGJtbHRkVzA3Q2lBZ2NtVjBkWEp1SUh0bWFYUnpMR0poYm1RNlptbDBjeUFtSmlBaFkzVnpkRzl0UDJGMllXbHNZV0pzWlNzbmNIZ25PaWNuZlRzS2ZRcHNaWFFnY3c9PSJdLFsyNDU4MzYsMCwiTHk4Z1FTQm9iMnh2WjNKaGJTMXZibXg1SUhOMGNtbHdJSFJsYlhCdmNtRnlhV3g1SUdScGMzQnNZV05sY3lCaElHWnBkSFJsWkNCa2IyTnJMaUJEYUdWamF5QjBhR1VLSUNBdkx5QmpkWEp5Wlc1MElHSnZlQ0JoWjJGcGJuTjBJSFJvWlNCc1lYTjBJR052YlhCaFkzUWdiR1Z1Y3lCaVpXWnZjbVVnY21WemRHOXlhVzVuSUhSb1pTQnpZMlZ1WlM0S0lDQnBaaWhzWVhsdmRYUTlQVDBuYzJWamIyNWtKeUFtSmlBaGJtOXliV0ZzSUNZbUlISnZiM1F1WkdGMFlYTmxkQzVrYjJOclNXNXphV1JsUFQwOUozUnlkV1VuS1hzS0lDQWdJSE4xYzNCbGJtUmxaRVJ2WTJzOWUzMDdDaUFnSUNCeWIyOTBMbVJoZEdGelpYUXVaRzlqYTBsdWMybGtaVDBuWm1Gc2MyVW5Pd29nSUgxbGJITmxJR2xtS0d4aGVXOTFkRDA5UFNkelpXTnZibVFuSUNZbUlHNXZjbTFoYkNBbUppQnpkWE53Wlc1a1pXUkViMk5yS1hzS0lDQWdJR2xtS0hOMWMzQmxibVJsWkVSdlkyc3VZMkZ0WlhKaFFtRnphWE1nSmlZZ2JXVmhjM1Z5WldSRWIyTnJLSE4xYzNCbGJtUmxaRVJ2WTJzc2IySnpaWEoyWVhScGIyNU5ZWEF1Y0dGeVpXNTBSV3hsYldWdWRDa3VabWwwY3lseWIyOTBMbVJoZEdGelpYUXVaRzlqYTBsdWMybGtaVDBuZEhKMVpTYzdDaUFnSUNCemRYTndaVzVrWldSRWIyTnJQVzUxYkd3N0NpQWdmUW9nSUE9PSJdLFsyNDcwMjcsNzMwLCJhV1lvSVc1dmNtMWhiQ0FtSmlCemRYTndaVzVrWldSRWIyTnJLWHNLSUNBZ0lDQWdJQ0FnSUhOMWMzQmxibVJsWkVSdlkyc3VZMkZ0WlhKaFFtRnphWE05YzI1aGNITm9iM1F1WTJGdFpYSmhRbUZ6YVhNN0NpQWdJQ0FnSUNBZ0lDQnpkWE53Wlc1a1pXUkViMk5yTG5KbFlYSkVaV05yUFhOdVlYQnphRzkwTG5KbFlYSkVaV05yUHk1dFlYQW9LSHQ0TEhrc2VuMHBQVDRvZTNnc2VTeDZmU2twT3dvZ0lDQWdJQ0FnSUgwS0lDQWdJQ0FnSUNCamIyNXpkQ0I3Wm1sMGN5eGlZVzVrZlQxdWIzSnRZV3crTUQ5dFpXRnpkWEpsWkVSdlkyc29jMjVoY0hOb2IzUXNaRzlqYXlrNmUyWnBkSE02Wm1Gc2MyVXNZbUZ1WkRvbkozMD0iXSxbMjQ3ODQ1LDU0LCIiXV19LCIvcGxhdGUvIl1dfSwiL3BsYXRlL2p1bmdsZS1zZXNzaW9uLmpzIjp7ImZyb20iOiJzaGEyNTYtZE82QlNIcEl4dlJrL24rVnhIVStVR0ZpWnRPMUdqVm5USnhOZ3VPeUdaRT0iLCJieXRlcyI6MTQ5MDcsImVkaXRzIjpbWzI1OTksMCwiTEdKdmIydHBibWM5Wm1Gc2MyVT0iXSxbMjY5NywwLCJiR1YwSUhOalpXNWxPd29nSUNBZyJdLFszMTk4LDE3LCIiXSxbNTI0MywwLCJMeThnUVNCeVpYUjFjbTVsWkNCaWIyOXJhVzVuSUhkeWFYUmxJR05oYmlCb1lYWmxJSE53Wlc1MElIUm9aU0JIYkc5aUlHOXlJSEJoYzNNdUlFaHZiR1FnZEdobENpQWdJQ0FnSUM4dklHOXlhV2RwYm1Gc0lHTm9aV05yY0c5cGJuUWdkVzUwYVd3Z2RHaGxJR1JsZG1salpTQmpiMjVtYVhKdGN5QmliM1JvSUhOMGIzSmxaQ0J5WldOdmNtUnpMZ29nSUNBZ0lDQnBaaWhpYjI5cmFXNW5JQ1ltSUhOalpXNWxJQ1ltSUdSbGRtbGpaUzUxYm1OdmJtWnBjbTFsWkZOalpXNWxQVDA5YzJObGJtVXBhR1ZzWkQxelkyVnVaVHNLSUNBZ0lDQWciXSxbNTM3MSwzMSwiIl0sWzU1NzMsMCwiWkdWMmFXTmxQeTUxYm1OdmJtWnBjbTFsWkZOalpXNWxJSHg4SUE9PSJdLFs1OTU1LDcxLCJDaUFnSUNCallYUmphSHNLSUNBZ0lDQWdibTkwYVdaNUtHUmxkbWxqWlM1MWJtTnZibVpwY20xbFpGTmpaVzVsUHlkU1lXTmxJSE5oZG1VZ1kyOTFiR1FnYm05MElHSmxJR052Ym1acGNtMWxaQzRuT2lkVWFHVWdjMkYyWldRZ1pXNTBjbmtnWTJoaGJtZGxaQzRnVW1WdmNHVnVJSFJvWlNCbllXMWxMaWNwT3dvZ0lDQWdJQ0J5WlhSMWNtNGdabUZzYzJVN0NpQWdJQ0E9Il0sWzc5MDMsNCwiWm1Gc2MyVXNkSEoxWlNrcGV3b2dJQ0FnSUNCcFppaG9aV3hrS1hScFkydGxkRDF1ZFd4c093b2dJQ0FnSUNCbGJITmxld29nSUE9PSJdLFs3OTY1LDIzLCJJQ0IwYVdOclpYUTljMk5vWldSMWJHVXVkR2xqYTJWME93b2dJQ0FnSUNCOQ=="};
const requested=new URL(self.location.href).searchParams.get('release');
if(requested && requested!==version)throw Error('The release worker has changed.');
const digestOf=release=>'sha256-'+btoa(String.fromCharCode(...release.match(/../g).map(pair=>parseInt(pair,16))));
const integrity=digestOf(version);

const manifests=new Map();
function currentManifest(release=version) {
  if(!manifests.has(release)){
    // Verify each cached manifest before trusting routes or pruning older releases.
    const file={integrity:digestOf(release),releaseManifest:true};
    const read=()=>readMapResource('/map-stream-manifest.json?v='+release,file,true);
    const response=release!==version && file.integrity===manifestChange?.from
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
  if(!state.previous && windows.length && predecessor() && await multipleReleases(previous))return;
  const clients=Object.create(null);
  for(const client of windows){
    const release=Object.hasOwn(state.clients,client.id)?state.clients[client.id]:previous;
    if(release!==version)clients[client.id]=release;
  }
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
  if(pins?.repair!==true || pins.previous!==release)return;
  const cache=await caches.open(assetCache);
  const {bytes,edits,undo,target}=manifestChange;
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
// A release can change only the generated addresses in the two title pages.
// Replay the stamps using verified cached inputs, never fetching an old release.
// Any document or module list change falls through to normal verified retrieval.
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
  const prior=JSON.parse(decoder.decode(manifest.bytes)).files,files={...current.files};
  if(titles.some(path=>prior[path]?.bytes!==files[path].bytes))return;
  const input=await Promise.all(titles.map(async path=>{
    const page=await updateSource(cache,available,prior[path].integrity,files[path].bytes,pageType);
    if(page)return {source:decoder.decode(page.bytes),headers:page.headers};
  }));
  if(!input.every(Boolean))return;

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
    if(replacement && manifestChange && !available.has(manifest)){
      await reuseEdits(cache,{bytes:manifestChange.target,integrity},manifestChange,async id=>{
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
    const pages=replacement && titles.every(path=>queue.includes(path))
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
      const repair=manifestChange!==null && predecessor()===manifestChange.from;
      if(await pinDocuments(previous,repair))await self.skipWaiting();
    }
  })());
});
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
