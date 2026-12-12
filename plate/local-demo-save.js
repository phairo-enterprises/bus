import {withWorkshopLock,workshopStorageKey} from './workshop-revisions.js';

// These are the demo's durable records. Tab leases, remote identities, HTTP
// receipts and guest credentials on the same origin never belong to this save.
const names=new Set([
  ...['seed','clock','economy','residentMarket','residentPaceSince','flightPaceSince'].map(name=>'max.sandbox.v1.'+name),
  'max.sandbox.housing.v1','max.sandbox.mobile-plates.v1','max.wait-rooms.device.v1',
  workshopStorageKey,'max-level-madness.plate.v1','wf-local-save-v1','max.local-demo.attract.v1',
  'max.local-demo.player-scene.v1','max.local-demo.card-courtyard-tour.v1'
]);
const spiralKey=key=>key.startsWith('max.spiral.v1/') && /^(earned|extra|visit|link|reward)\//.test(key.slice('max.spiral.v1/'.length));
const recordKey=key=>names.has(key) || /^max\.plate\.race-best\.v1\/.+\/[1-9]\d*$/.test(key) ||
  /^max\.museum\.position\.v1\/[a-z0-9-]+$/.test(key) || spiralKey(key);
const receiptKey='max.local-demo.receipt.v1', enabledKey='max.local-demo.enabled.v1';
const encoder=new TextEncoder();
function capture(storage){
  const rows=[];
  for(let i=0;i<storage.length;i++){
    const key=storage.key(i);
    if(key && recordKey(key))rows.push([key,storage.getItem(key)]);
  }
  return JSON.stringify({version:1,records:rows.sort(([a],[b])=>a<b?-1:a>b?1:0)});
}
function unpack(text){
  const packet=JSON.parse(text);
  if(packet?.version!==1 || !Array.isArray(packet.records))throw Error('Unrecognized local demo save.');
  const seen=new Set();
  for(const row of packet.records){
    if(!Array.isArray(row) || row.length!==2 || typeof row[0]!=='string' || !recordKey(row[0]) ||
      seen.has(row[0]) || typeof row[1]!=='string')throw Error('Invalid local demo record.');
    if(!spiralKey(row[0]))JSON.parse(row[1]);
    seen.add(row[0]);
  }
  return packet.records;
}
function install(storage,text){
  const entries=unpack(text),previous=unpack(capture(storage)),keys=new Set(entries.map(row=>row[0]));
  try{
    for(const [key,value] of entries)storage.setItem(key,value);
    for(const [key] of previous)if(!keys.has(key))storage.removeItem(key);
  }catch(error){
    for(const [key] of entries)if(!previous.some(([old])=>old===key))storage.removeItem(key);
    for(const [key,value] of previous)storage.setItem(key,value);
    throw error;
  }
}
async function digest(text){
  const hash=await crypto.subtle.digest('SHA-256',encoder.encode(text));
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
}
// Long recorder exports and market ledgers can exceed the native HTTP body's
// 2 MiB limit in escaped JSON. Small saves stay readable in the database.
async function encode(text){
  if(text.length<128*1024 || typeof CompressionStream==='undefined')return text;
  const stream=new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  const bytes=new Uint8Array(await new Response(stream).arrayBuffer());
  let binary='';
  for(let i=0;i<bytes.length;i+=0x4000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x4000));
  const packed='gz1:'+btoa(binary);
  return packed.length<text.length?packed:text;
}
async function decode(text){
  if(!text.startsWith('gz1:'))return text;
  const bytes=Uint8Array.from(atob(text.slice(4)),c=>c.charCodeAt(0));
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}

async function callLocal(browser,revision,checkpoint){
  const response=await browser.fetch('http://127.0.0.1:3181/api/local-demo',{
    method:'POST',mode:'cors',credentials:'omit',redirect:'error',cache:'no-store',
    signal:AbortSignal.timeout(3500),headers:{'Content-Type':'application/json'},
    body:JSON.stringify([revision,checkpoint])
  });
  if(!response.ok)throw Error('Local SpacetimeDB returned HTTP '+response.status+'.');
  return response.json();
}
export function createLocalDemoSave(browser,request=(revision,checkpoint)=>callLocal(browser,revision,checkpoint)){
  const origin=browser.location.origin;
  const publicTitle=origin==='https://backupstrats.com',localTitle=origin==='http://127.0.0.1:3181';
  let storage;
  let optedIn=false;
  try{storage=browser.localStorage;optedIn=storage.getItem(enabledKey)==='1';}catch{storage=null;}
  const localLaunch=publicTitle && new URLSearchParams(browser.location.search).get('local-world')==='1';
  let enabled=localTitle || localLaunch || (publicTitle && optedIn);
  let connected=false,blocked=false,busy=false,started=false;
  let attemptOnSelection=true,launchWriter;
  let status='Saving the engine demo in this browser.';
  function receipt(){return JSON.parse(storage.getItem(receiptKey)||'null');}
  function acknowledge(revision,hash){storage.setItem(receiptKey,JSON.stringify({revision,hash}));}
  function changedDuringRestore(revision){
    blocked=true;
    status='This browser and the local database have different saves.';
    conflictRevision=revision;
  }
  async function sync(startup){
    const cache=capture(storage),hash=await digest(cache),last=receipt();
    if(!connected){
      const remote=await request('0','');
      if(!/^\d+$/.test(remote.revision) || typeof remote.checkpoint!=='string')throw Error('Invalid database reply.');
      if(remote.checkpoint){
        const restored=await decode(remote.checkpoint);
        unpack(restored);
        const remoteHash=await digest(restored);
        const missed=remoteHash===last?.pending && BigInt(remote.revision)===BigInt(last.revision)+1n;
        if(hash===remoteHash || missed || (remote.revision===last?.revision && remoteHash===last?.hash)){
          acknowledge(remote.revision,remoteHash);
        }else if(startup && (unpack(cache).length===0 || hash===last?.hash || browser.sessionStorage?.getItem('max.local-demo.restore')===remote.revision)){
          // The database round trip and decompression release the event
          // loop. A newly saved plate must not disappear during hydration.
          const installed=await withWorkshopLock(()=>{
            if(capture(storage)!==cache)return false;
            install(storage,restored);return true;
          },browser.navigator?.locks??null);
          if(!installed)return changedDuringRestore(remote.revision);
          acknowledge(remote.revision,remoteHash);
          browser.sessionStorage?.removeItem('max.local-demo.restore');
        }else{
          return changedDuringRestore(remote.revision);
        }
      }else acknowledge('0','');
      connected=true;
      if(publicTitle)storage.setItem(enabledKey,'1');
    }
    // Read again after hydration and a possible ownership handoff.
    const current=capture(storage),own=receipt(),currentHash=await digest(current);
    if(currentHash!==own.hash && unpack(current).length){
      const payload=await encode(current);
      if(encoder.encode(JSON.stringify([own.revision,payload])).byteLength>=2*1024*1024)
        throw Error('The demo exceeds the database request size. Browser progress is saved.');
      storage.setItem(receiptKey,JSON.stringify({...own,pending:currentHash}));
      const result=await request(own.revision,payload);
      if(result.conflict || result.checkpoint!==payload){
        connected=false;status='Checking a newer local database revision.';return;
      }
      if(!/^\d+$/.test(result.revision))throw Error('Invalid local demo revision.');
      acknowledge(result.revision,currentHash);
    }
    status='Local SpacetimeDB · save '+receipt().revision;
  }
  async function flush(startup=false){
    if(!enabled || !storage || blocked || busy)return;
    busy=true;
    try{
      const locks=browser.navigator?.locks;
      if(locks)await locks.request('max.local-demo.checkpoint',()=>sync(startup));
      else await sync(startup);
    }catch(error){
      connected=false;
      status=error.message.includes('request size')?error.message:'Saved in this browser. Start the local SpacetimeDB launcher to sync.';
    }finally{busy=false;}
  }
  function start(sandbox,savePlayer=()=>{},canSave=()=>true){
    if(!enabled){launchWriter=()=>start(sandbox,savePlayer,canSave);return;}
    if(started)return;
    started=true;
    sandbox.onSavePlayer(()=>{if(canSave())savePlayer();});
    const save=()=>{
      if(canSave() && !sandbox.online && sandbox.housing.canAdvance){
        sandbox.population.checkpoint();sandbox.mobile.checkpoint();sandbox.housing.checkpoint();savePlayer();
        void flush();
      }
    };
    const timer=browser.setInterval(save,5000);
    // Housing also flushes its local records when its writer goes into the background.
    const hide=()=>{if(browser.document.visibilityState==='hidden' && !sandbox.online)void flush();};
    browser.document.addEventListener('visibilitychange',hide);
    browser.addEventListener('pagehide',event=>{
      if(!sandbox.online)void flush();
      if(!event.persisted){browser.clearInterval(timer);browser.document.removeEventListener('visibilitychange',hide);}
    });
  }
  async function enterDemo(){
    if(enabled || !publicTitle || !storage || !attemptOnSelection)return;
    attemptOnSelection=false;
    // Opening a menu on the public site must not raise a loopback permission prompt.
    // Explicit launcher entry and previously connected installations initialize above.
    try{
      const permission=await browser.navigator?.permissions?.query({name:'loopback-network'});
      if(permission?.state!=='granted')return;
    }catch{return;}
    enabled=true;
    status='Looking for the engine demo on this computer.';
    await flush();
    if(connected || blocked)launchWriter?.();
    else enabled=false;
  }
  function enable(){
    if(!publicTitle || !storage)return;
    storage.setItem(enabledKey,'1');
    browser.location.reload();
  }
  let conflictRevision;
  function restoreFromDatabase(){
    if(!blocked)return;
    // Keep a downloadable copy of the divergent browser data before switching.
    const url=browser.URL.createObjectURL(new Blob([capture(storage)],{type:'application/json'}));
    const a=browser.document.createElement('a');
    a.href=url;a.download='local-engine-demo-before-restore.json';a.click();
    browser.setTimeout(()=>browser.URL.revokeObjectURL(url),1000);
    browser.sessionStorage.setItem('max.local-demo.restore',conflictRevision);
    if(publicTitle)storage.setItem(enabledKey,'1');
    browser.location.reload();
  }
  return {initialize:()=>flush(true),start,enterDemo,enable,restoreFromDatabase,get conflict(){return blocked;},get enabled(){return enabled;},
    get canEnable(){return publicTitle && !!storage && !enabled;},get status(){return status;},flush};
}
