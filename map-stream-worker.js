import {assetCache,cacheAddress,readMapResource,removeObsolete} from './plate/worker/map-storage.js?asset=LsKfYSrsJB--WH7T-pBXGtZzmRMB3D16ErSTCmQlC20';

// The build stamps this worker and its storage dependency after hashing the shell.
const version="5490a8c06872c084160e43fb585e9dde3084241b765c99ca20d33a53e4bfd7f7";
const manifestChange={"from":"sha256-X87CF7AfQmZL3t3FAESb8pykWtEcVu2BZ1SbDLTTjUA=","bytes":126027,"edits":[[18,43,"VSJpMl/GXaGUgT1aQvVnZtm5cmaj0SuRfNqYRmicTfg"],[1911,60,"HzEjkYN/CTS/HZkyr8ybXSi9k6otAzDaHR857LwNkcY=\",\"bytes\":101981"],[5400,0,"rrival-cabinets.js\":{\"integrity\":\"sha256-8PoBVbbHJLlZVIikJnp0alFgE62NuFYe1p4cqDhRlSM=\",\"bytes\":2253},\"/plate/a"],[16656,58,"eKluPQf1DTEu1TWaHXCz5YFZohqK4j9Twqph66Vp3Ok=\",\"bytes\":9491"],[20487,57,"rSgtKizrb9S6nZ/YRDCfZBKGZkLO3/N6cql+vf9EeDY=\",\"bytes\":1098"],[30075,60,"MR6ik48G2OvOwv1Lzz/g0Qj4wJ5aJQx9OaU+k3Xx2TE=\",\"bytes\":102848"],[56758,60,"kCWhtQkFCp9l9qndp4qGDuBmhwucU4rMU2nuZ5SnPJ0=\",\"bytes\":280500"],[61830,0,"inspection.js\":{\"integrity\":\"sha256-cTTaoi9lfQw/NOq4sXlNUyjVUV1iy09+KGOTETFqs3s=\",\"bytes\":4083},\"/plate/rat-course/atlas/"],[62660,0,"miniatures.js\":{\"integrity\":\"sha256-ODrVHwNbcqAAb+xaC7ft2h0QOOW6JHIvtHcS5PDxpSI=\",\"bytes\":6124},\"/plate/rat-course/atlas/old-hall.js\":{\"integrity\":\"sha256-3jrHUjd0eD3TcYw7qziNBcwjQPrRS32JKAxoTgyxeE8=\",\"bytes\":1965},\"/plate/rat-course/atlas/"],[62812,57,"oLHzLBChDZADvvwdXDKxkMGTwHDClxYOqRmxp+5uC4g=\",\"bytes\":106"],[63020,0,"cement-glass.js\":{\"integrity\":\"sha256-Ze+O4b6zmXSUMz6FCXAdRGjEurDIidZ5juta/7vU2kk=\",\"bytes\":7244},\"/plate/rat-course/atlas/pla"],[63134,0,"progress-geometry.js\":{\"integrity\":\"sha256-5DcQrx9m7CWKs4qK28U7IzYt/Fe/0N9RE7wker8vRz4=\",\"bytes\":4635},\"/plate/rat-course/atlas/progress-park.json\":{\"integrity\":\"sha256-eLJTxvd927dDqsChqbtk0DqqDHXGngp6BYNGPN9CTqw=\",\"bytes\":4625},\"/plate/rat-course/atlas/progress.json\":{\"integrity\":\"sha256-PlBvn2XmUAVIANVrVWkpvAOppXtXiocSIi2FsmXFzJ0=\",\"bytes\":23781},\"/plate/rat-course/atlas/"],[63528,57,"vXVTnVCa57bIDU50GiUvFBVv75/V9dBj2SJkm7IJGkg=\",\"bytes\":895"],[64705,58,"e9f5uP+KC97SptyudatJLi7fXz3d282E5H0VWnOVVJ4=\",\"bytes\":3884"],[64927,59,"HljYQoB01MMMOpDajocbbKb6cXCmgKRRvKqkJmZwPgQ=\",\"bytes\":23689"],[70342,58,"Zx0NBw7RuHznKuGl2SAvMNhi5nibcWhIgSjU9ph0deI=\",\"bytes\":6962"],[70926,58,"dTH+srPD+b6506oba2iOlEV4AFhpw+t7ucBUaN1mBJs=\",\"bytes\":9614"],[71608,58,"8tlN7aJe/Miz53jGnv6r+FLmrTuH+7cCMILcTteOXj0=\",\"bytes\":4165"],[96605,0,"rrival-cabinets.js\",\"/plate/a"],[109313,0,"inspection.js\",\"/plate/rat-course/atlas/"],[109574,0,"miniatures.js\",\"/plate/rat-course/atlas/old-hall.js\",\"/plate/rat-course/atlas/"],[109690,6,"cement-glass.js\",\"/plate/rat-course/atlas/plates.js\",\"/plate/rat-course/atlas/progress-geometry.js\",\"/plate/rat-course/atlas/progress-park.json\",\"/plate/rat-course/atlas/progress.json"],[120256,2345,"hLTYnseyByDbM10qGbfl6ZzKq/mrRtpdR/lDJ2vn8Yg=\",\"bytes\":279101,\"edits\":[[9799,0,\"YXJyaXZhbEJhbmssYXRBcnJpdmFsLHdpdGhBcnJpdmFsQmFuayxsb2FkSW5zcGVjdGlvbn0gZnJvbSAnLi9hcnJpdmFsLWNhYmluZXRzLmpzJzsKaW1wb3J0IHs=\"],[62596,0,\"KCFwcm9ncmFtICYmIGFycml2YWxCYW5rKHN0YXRlKS5zb21lKGQ9PmQuaWQ9PT1pZCkpewogICAgaWYoYXRBcnJpdmFsKHN0YXRlKT8uaWQ9PT1pZClvcGVuQXJyaXZhbEluc3BlY3Rpb24oaWQpOwogICAgZWxzZSB0b2FzdCgnTW92ZSB1cCB0byB0aGF0IGNhYmluZXQgYW5kIHByZXNzIFVzZS4nKTsKICAgIHJldHVybjsKICB9CiAgaWY=\"],[126444,0,\"Py5zdGFydHNXaXRoKCdhcnJpdmFsLScpKXtvcGVuQXJyaXZhbEluc3BlY3Rpb24oc2VydmljZS5pZCk7cmV0dXJuIHRydWU7fQogIGlmKHNlcnZpY2U/Lmlk\"],[142006,0,\"YXN5bmMgZnVuY3Rpb24gb3BlbkFycml2YWxJbnNwZWN0aW9uKGlkKXsKICBjb25zdCBzdGFydD1nYW1lLmdldFN0YXRlKCksZG9vcj1hdEFycml2YWwoc3RhcnQpOwogIGlmKHJhdExlbnMgfHwgIWRvb3IgfHwgZG9vci5pZCE9PWlkIHx8ICF0b3VjaERlY2sgfHwgIXJhdFByYWN0aWNlQXZhaWxhYmxlKHN0YXJ0KSkKICAgIHJldHVybiB0b2FzdCgnVXNlIHRoaXMgY2FiaW5ldCBpbiBsb2NhbCBwbGF5IHdpdGggbm8gYWN0aXZlIHRpY2tldC4nKTsKICByZWxlYXNlSW5wdXRzKCk7CiAgY29uc3QgY3R4PXN0YXJ0RmVhdHVyZShkb29yLm5hbWUsJ3JhdC1yYWNlJyk7CiAgY3R4LnNob3coe2lkOidyYXQtaW5zcGVjdC1sb2FkaW5nJyx0aXRsZTpkb29yLm5hbWUsZGVzY3JpcHRpb246J09wZW5pbmcgdGhlIGNvbm5lY3RlZCBtYXAnLAogICAgaXRlbXM6W10sYmFjazpyZXN1bWVSYXRNYXB9KTsKICBjb25zdCBjdXJyZW50PWN0eC5jdXJyZW50VmlzaXQoKTsKICB0cnl7CiAgICBjb25zdCB7aW5zcGVjdE1hcCxwYXJrfT1hd2FpdCBsb2FkSW5zcGVjdGlvbihpZCk7CiAgICBpZighY3VycmVudCgpKXJldHVybjsKICAgIGNvbnN0IHM9Z2FtZS5nZXRTdGF0ZSgpOwogICAgaWYocmF0TGVuc3x8cy5hcnJpdmFsIT09c3RhcnQuYXJyaXZhbHx8YXRBcnJpdmFsKHMpPy5pZCE9PWlkfHwhcmF0UHJhY3RpY2VBdmFpbGFibGUocykpcmV0dXJuIHJlc3VtZVJhdE1hcCgpOwogICAgY29uc3QgbmV4dD1pbnNwZWN0TWFwKHMsaWQscm9vdCxwYXJrKTsKICAgIGlmKCFuZXh0KXRocm93IEVycm9yKCdTdGF0aW9uIHVuYXZhaWxhYmxlJyk7CiAgICByYXRMZW5zPW5leHQ7CiAgICBnYW1lLnNldFBhdXNlZCh0cnVlKTtyZXN1bWVSYXRNYXAoKTsKICB9Y2F0Y2h7CiAgICBpZihjdXJyZW50KCkpe3Jlc3VtZVJhdE1hcCgpO3RvYXN0KCdNYXAgdW5hdmFpbGFibGUuIFVzZSB0aGUgY2FiaW5ldCB0byByZXRyeS4nKTt9CiAgfQp9Cg==\"],[267726,11,\"cHJvZ3JhbXx8bmV3c3Jvb20uZXhwYW5kZWQ/Y2FtZXJhU3RhdGU6d2l0aEFycml2YWxCYW5rKGNhbWVyYVN0YXRlKQ=="],[126020,0,"\"]]},\"/plate/rat-course/projection.js\":{\"from\":\"sha256-fwtJygEYD7if1hCwKfn2CDjubO0klqzkFYUK4xZ4thU=\",\"bytes\":9572,\"edits\":[[2415,0,\"aWYobW9kZWwuZ2FsbGVyeSlmcm9udHMucHVzaCgnZ2FsbGVyeScpOwog"]],"target":127191,"undo":"7oDo9voNvzzPO3awCiN/2h3PlIKvzGaDlZKfAchSzSUJhP19+Mv2ubvRiGglscgfEupeb9VstEkRTbZOEzrBMc=\",\"bytes\":100765J/gY1epQ/Kwc+kJY1a2lloUnrhz4v4AV5NMbOgtvyp0=\",\"bytes\":8990czKp86QCMTQSXOk7ksg+lkS5yE3jKD9yH/6f9Omvi68=\",\"bytes\":995DpcgNZyo2bs+nusQbvoTKvYFn76f3CrFug2evlLVN6E=\",\"bytes\":101632hLTYnseyByDbM10qGbfl6ZzKq/mrRtpdR/lDJ2vn8Yg=\",\"bytes\":279101j6l7xcsmtjYLRjMRfn0d03lqAqnOQKv6VOChln5gcSI=\",\"bytes\":104O0WPlmiQBiu7StAOCjxwHNRCqPF6RhQyJNkH6FVgDFk=\",\"bytes\":861m5GTmx0ZDL7WMSqffNcRAPWR9Mg55V/uSd6v4UST274=\",\"bytes\":3839QEHMm8hamPkCgc6doZ+D4w2/luZbHWvpbxUQTxZe1OE=\",\"bytes\":23206WKR42lh1RziE/32spDvUWrMwvhfljjhfru/PW0sSndc=\",\"bytes\":6937fwtJygEYD7if1hCwKfn2CDjubO0klqzkFYUK4xZ4thU=\",\"bytes\":9572LW7Lmh/HIcAKNZGLM+w1MSijGGEFlTysLAjuTunvCN4=\",\"bytes\":3786tes.jswzCCk0Qc+mmvczDeqF99EwRWzP/lM73G7t/DnhylxOw=\",\"bytes\":285250,\"edits\":[[7574,131,\"\"],[12401,88,\"\"],[19541,19,\"\"],[20766,44,\"\"],[21246,66,\"\"],[25977,18,\"\"],[31280,18,\"\"],[36134,19,\"\"],[36715,19,\"\"],[36786,19,\"\"],[37256,18,\"\"],[39680,17,\"\"],[40246,12,\"\"],[53183,19,\"\"],[58474,19,\"\"],[62011,0,\"cmV0aXJlZENhYmluZXQoZGV2aWNlKT9jYWJpbmV0TWVudU5hbWUoZGV2aWNlKTo=\"],[64203,18,\"\"],[65027,77,\"\"],[66428,18,\"\"],[81861,17,\"\"],[81928,58,\"dGFyZ2V0PT09J2ZyZWUnJiZkZXN0aW5hdGlvbnMoKS5zb21lKGl0ZW09Pml0ZW0uaWQ9PT10YXJnZXQ=\"],[82045,17,\"\"],[82266,46,\"\"],[82759,319,\"\"],[83348,48,\"\"],[84719,18,\"\"],[92244,18,\"\"],[100768,18,\"\"],[115448,19,\"\"],[122164,18,\"\"],[125938,76,\"\"],[127313,51,\"\"],[137606,18,\"\"],[138089,743,\"\"],[139896,541,\"\"],[140965,66,\"\"],[141272,220,\"\"],[141598,33,\"\"],[142652,49,\"\"],[143590,52,\"Y3VycmVudC50YXJnZXQ9PT0naG9sbG93LXNvdWwn\"],[143701,41,\"\"],[150710,672,\"\"],[156833,19,\"\"],[156940,18,\"\"],[170682,18,\"\"],[183563,384,\"\"],[187220,18,\"\"],[187487,18,\"\"],[187731,0,\"cmV0aXJlZENhYmluZXQoZGV2aWNlKT9uYW1lOg==\"],[188255,0,\"Ly8gQ2FiaW5ldCBwbGFjZW1lbnQgYW5kIGlkZW50aWZpZXJzIGFyZSBwYXJ0IG9mIHRoZSByZWNvcmRlZCBXb3JsZC4gQSByZXRpcmVkCi8vIGdhbWUncyBsYXVuY2ggcG9saWN5IGxpdmVzIGhlcmUsIG91dHNpZGUgdGhlIHNhdmVkIGdlb21ldHJ5IGFuZCBzaW11bGF0aW9uLgpmdW5jdGlvbiByZXRpcmVkQ2FiaW5ldChkZXZpY2UpewogIHJldHVybiAoZGV2aWNlPy50YXJnZXRJZD8/ZGV2aWNlPy5pZCk9PT0nc3ViZ2FtZS0zJzsKfQo=\"],[188366,0,\"IHx8IHJldGlyZWRDYWJpbmV0KGRldmljZSk=\"],[212200,0,\"IHx8IHJldGlyZWRDYWJpbmV0KG5lYXJieSk=\"],[212549,54,\"cmV0aXJlZENhYmluZXQoZGV2aWNlcy5nZXQoc3RhdGUuYXJjYWRlUmlkZS5pZCkpPwogICAgJ0V4aGliaXQgb25seSDCtyBKdW1wIHRvIHN0YW5kJzonVXNlIHRvIHBsYXkgwrcgSnVtcCB0byBzdGFuZCc7CiAgZWxzZSBpZihuZWFyYnk/LmZvcm0gJiYgIXJldGlyZWRDYWJpbmV0KG5lYXJieSk=\"],[216945,98,\"\"],[217456,33,\"\"],[217669,38,\"\"],[220659,19,\"\"],[221601,18,\"\"],[222072,18,\"\"],[225440,19,\"\"],[226622,19,\"\"],[226866,1,\"\"],[226917,19,\"\"],[230222,21,\"CiAgZGV2aWNlczpQTEFURV9ERVZJQ0VTLm1hcChkPT5yZXRpcmVkQ2FiaW5ldChkKT97Li4uZCxuYW1lOmNhYmluZXRNZW51TmFtZShkKX06ZCk=\"],[231236,366,\"cmV0dXJuIG51bGw7CiAgfQp9KQ==\"],[234956,220,\"\"],[236145,106,\"\"],[241176,19,\"\"],[243346,141,\"\"],[248457,19,\"\"],[253923,18,\"\"],[257657,34,\"\"],[258631,756,\"Y29uc3QgbG9jYWw9\"],[260164,21,\"\"],[270332,21,\"\"],[274015,21,\"\"],[276290,122,\"\"],[276504,21,\"\"],[276660,19,\"\"],[278174,18,\"\"],[280263,174,\"\"],[281296,19,\"\"],[283237,19,\"\"],[283804,16,\"\"],[284883,38,\"\"],[285011,77,\"","ascii":1};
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
// Only explicitly published static JSON modules belong to the offline release.
// Leave other JSON requests, including live card sessions, with the origin.
const staticModules=new Set([
  '/plate/rat-course/atlas/progress.json',
  '/plate/rat-course/atlas/progress-park.json',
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
    !route.startsWith('/plate/map-data/') && !staticModules.has(route))return;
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
    const verify=route==='/main.js' || staticModules.has(route);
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
