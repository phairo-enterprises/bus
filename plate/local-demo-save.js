import {jungleDevice,jungleKey,peaksReceiptKey} from './jungle-device.js';
import {jungleBotKey} from './attract-bot-state.js';
import {parseSceneSnapshot} from '../world/scene-snapshots.js';
import {nativeRecordingTick} from './native-movement-history.js';
import {withWorkshopLock,workshopStorageKey} from './workshop-revisions.js';

// These are the demo's durable records. Tab leases, remote identities, HTTP
// receipts and guest credentials on the same origin never belong to this save.
export const localPlayerKey='max.local-demo.player-scene.v1';
const names=new Set([
  ...['seed','clock','economy','residentMarket','residentPaceSince','flightPaceSince'].map(name=>'max.sandbox.v1.'+name),
  'max.sandbox.housing.v1','max.sandbox.mobile-plates.v1','max.wait-rooms.device.v1',
  workshopStorageKey,'max-level-madness.plate.v1','wf-local-save-v1','max.local-demo.attract.v1',
  localPlayerKey,jungleKey,peaksReceiptKey,jungleBotKey,'max.local-demo.card-courtyard-tour.v1'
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
    if(row[0]===localPlayerKey){
      const scene=parseSceneSnapshot(row[1]),record=scene.sharedPlate?.nativeRecording;
      if(record!==undefined && nativeRecordingTick(record)>scene.session.tick)
        throw Error('The native recording extends beyond this scene.');
    }else if(!spiralKey(row[0]))JSON.parse(row[1]);
    seen.add(row[0]);
  }
  if(seen.has(peaksReceiptKey)){
    const values=new Map(packet.records);
    jungleDevice({getItem:key=>values.get(key)??null});
  }
  return packet.records;
}
const revision=value=>typeof value==='string' && /^(0|[1-9]\d*)$/.test(value);
const fingerprint=value=>typeof value==='string' && /^[a-f0-9]{64}$/.test(value);
function receipt(text){
  let row;
  try{row=JSON.parse(text);}catch{return null;}
  if(!revision(row?.revision) || (row.revision==='0'?row.hash!=='':!fingerprint(row.hash)) ||
     (row.pending!==undefined && !fingerprint(row.pending)))return null;
  return row;
}
const changed=Error('Local progress changed during synchronization.');
function write(storage,key,prior,value){
  if(storage.getItem(key)!==prior)throw changed;
  if(value===prior)return;
  if(value===null)storage.removeItem(key);else storage.setItem(key,value);
  const retained=storage.getItem(key);
  if(retained===prior)throw Error('Local progress could not be retained.');
  if(retained!==value)throw changed;
}
function install(storage,cache,entries,prior,confirmation){
  const previous=new Map(JSON.parse(cache).records),next=new Map(entries),done=[];
  // Release obsolete entries before growing the save. A full store can also
  // refuse the receipt, so it belongs in the same rollback as the records.
  const keys=new Set([...previous.keys(),...next.keys()]);
  const delta=key=>(next.get(key)?.length??0)-(previous.get(key)?.length??0);
  try{
    for(const key of [...keys].sort((a,b)=>delta(a)-delta(b))){
      const before=previous.get(key)??null,after=next.get(key)??null;
      if(before===after)continue;
      write(storage,key,before,after);
      done.push([key,before,after]);
    }
    const current=JSON.parse(capture(storage)).records;
    if(current.length!==next.size || current.some(([k,v])=>next.get(k)!==v))throw changed;
    write(storage,receiptKey,prior,confirmation);
    return true;
  }catch(error){
    for(const [key,before,after] of done.reverse()){
      // Another editor may own this key now.
      if(storage.getItem(key)===after)write(storage,key,after,before);
    }
    if(error===changed)return false;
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
  // A transferred native checkpoint remains playable without starting or
  // granting access to a loopback database. Only the original database
  // opt-in controls flush(), enterDemo() and conflict resolution.
  function hasCheckpoint(){
    try{return Boolean(storage?.getItem(localPlayerKey));}catch{return false;}
  }
  const hostedCheckpoint=publicTitle && browser===browser.top && browser.location.pathname==='/' && hasCheckpoint();
  let continued=hostedCheckpoint && Boolean(browser.maxAndroid || /^#max-desktop=(0|2160|4320)$/.test(browser.location.hash));
  let connected=false,blocked=false,started=false,busy,queued=false,confirmed;
  let attemptOnSelection=true,launchWriter;
  // An early Initiate press can start the sandbox before Android offers its port.
  let pendingCheckpoint=hostedCheckpoint && !continued && !enabled;
  if(pendingCheckpoint){
    browser.addEventListener('max-android-ready',function ready(){
      if(!browser.maxAndroid)return;
      browser.removeEventListener('max-android-ready',ready);
      pendingCheckpoint=false;
      if(browser.location.pathname!=='/' || !hasCheckpoint())return;
      continued=true;
      launchWriter?.();
    });
  }
  // Offer an existing position on the same top-level device. Merely
  // reading it does not start a writer or authorize a database connection.
  function canResume(){
    if(blocked || !hasCheckpoint())return false;
    if(enabled || continued)return true;
    if(!pendingCheckpoint)return false;
    try{
      const scene=parseSceneSnapshot(storage.getItem(localPlayerKey));
      return !scene.sharedPlate?.registeredRace &&
        !['reserved','racing'].includes(scene.sharedPlate?.jungleSchedule?.ticket?.phase);
    }catch{return false;}
  }
  let status='Local play on this device.',restoring=false;
  function changedDuringRestore(revision){
    blocked=true;
    status='This browser and the local database have different saves.';
    conflictRevision=revision;
  }
  async function sync(startup){
    const prior=storage.getItem(receiptKey);
    if(!connected || prior!==confirmed){
      const cache=capture(storage),hash=await digest(cache),last=receipt(prior);
      const remote=await request('0','');
      if(!revision(remote?.revision) || typeof remote.checkpoint!=='string' ||
         (remote.revision==='0')!==!remote.checkpoint)throw Error('Invalid database reply.');
      if(remote.checkpoint){
        restoring=startup;
        const restored=await decode(remote.checkpoint),entries=unpack(restored);
        const remoteHash=await digest(restored),next=JSON.stringify({revision:remote.revision,hash:remoteHash});
        const known=remote.revision===last?.revision && remoteHash===last.hash;
        const missed=remoteHash===last?.pending && BigInt(remote.revision)===BigInt(last.revision)+1n;
        const empty=JSON.parse(cache).records.length===0;
        const selected=startup && browser.sessionStorage?.getItem('max.local-demo.restore')===remote.revision;
        // A stale or forked reply is not authority to replace confirmed work.
        if(last && !known && !selected && BigInt(remote.revision)<=BigInt(last.revision))
          return changedDuringRestore(remote.revision);
        // After a lost reply, only distinct local edits can supersede the
        // accepted update. The old confirmed image still needs hydration.
        if(hash===remoteHash || (!empty && (known || (missed && hash!==last.hash)))){
          write(storage,receiptKey,prior,next);
        }else if(startup && (empty || hash===last?.hash || selected)){
          const installed=await withWorkshopLock(()=>{
            if(capture(storage)!==cache || storage.getItem(receiptKey)!==prior)return false;
            return install(storage,cache,entries,prior,next);
          },browser.navigator?.locks??null);
          if(!installed)return changedDuringRestore(remote.revision);
        }else return changedDuringRestore(remote.revision);
        confirmed=next;
        restoring=false;
        if(selected)browser.sessionStorage.removeItem('max.local-demo.restore');
      }else{
        confirmed=JSON.stringify({revision:'0',hash:''});
        write(storage,receiptKey,prior,confirmed);
      }
      connected=true;
      if(publicTitle)storage.setItem(enabledKey,'1');
    }
    // Read again after hydration and a possible ownership handoff.
    const current=capture(storage),own=JSON.parse(confirmed),currentHash=await digest(current);
    if(currentHash!==own.hash && unpack(current).length){
      const payload=await encode(current);
      if(encoder.encode(JSON.stringify([own.revision,payload])).byteLength>2*1024*1024)
        throw Error('The demo exceeds the database request size. Browser progress is saved.');
      const pending=JSON.stringify({...own,pending:currentHash});
      write(storage,receiptKey,confirmed,pending);
      const result=await request(own.revision,payload);
      if(result.conflict || result.checkpoint!==payload){
        connected=false;status='Checking a newer local database revision.';return;
      }
      if(!revision(result.revision) || BigInt(result.revision)!==BigInt(own.revision)+1n)
        throw Error('Invalid local demo revision.');
      const next=JSON.stringify({revision:result.revision,hash:currentHash});
      write(storage,receiptKey,pending,next);
      confirmed=next;
    }
    status='Local SpacetimeDB · save '+JSON.parse(confirmed).revision;
  }
  async function flush(startup=false){
    if(!enabled || !storage || blocked)return;
    if(busy){queued=true;return busy;}
    busy=drain();
    try{await busy;}finally{busy=null;}
    async function drain(){
      do{
        queued=false;
        restoring=false;
        try{
          const locks=browser.navigator?.locks;
          if(locks)await locks.request('max.local-demo.checkpoint',()=>sync(startup));
          else await sync(startup);
        }catch(error){
          connected=false;
          status=restoring?'Could not restore the database save in this browser.':
            error?.message?.includes('request size')?error.message:
            'Sync unavailable in this browser. Check the local SpacetimeDB launcher.';
        }
        startup=false;
      }while(queued && !blocked);
    }
  }
  let playerIssue='',refreshPlayer;
  function retainPlayer(snapshot,expected){
    const text=typeof snapshot==='string'?snapshot:JSON.stringify(snapshot);
    if(expected!==undefined && storage.getItem(localPlayerKey)!==expected)return;
    storage.setItem(localPlayerKey,text);
    if(storage.getItem(localPlayerKey)!==text)throw Error('Player checkpoint write was discarded.');
    playerIssue='';
    // A race can settle between the periodic saves. Only refresh the
    // checkpoint written here, while the same local writer is eligible.
    return current=>refreshPlayer?.(text,current);
  }
  function racePlayer(parked){
    if(!refreshPlayer || blocked)return;
    try{
      const text=storage.getItem(localPlayerKey);
      if(!text)return;
      // The automatic World includes movement history. The smaller race
      // checkpoint omits only that history. Require the entire same scene.
      const scene=parseSceneSnapshot(text);
      const {nativeRecording,...sharedPlate}=scene.sharedPlate;
      if(JSON.stringify({...scene,sharedPlate})!==JSON.stringify(parked))return;
      if(nativeRecording!==undefined && nativeRecordingTick(nativeRecording)>scene.session.tick)return;
      return {scene,refresh:current=>refreshPlayer(text,current)};
    }catch{} // A different or unreadable World stays parked.
  }
  function start(sandbox,savePlayer=()=>{},canSave=()=>true,report=()=>{}){
    if(!enabled && !continued){launchWriter=()=>start(sandbox,savePlayer,canSave,report);return;}
    if(started)return;
    started=true;
    function checkpoint(prior,canRetry){
      try{
        if(prior===undefined || storage.getItem(localPlayerKey)===prior)savePlayer(prior);
      }
      catch(error){
        // A confirmed finish or forfeit can otherwise leave the last
        // automatic World one signal behind until the next five-second save.
        // Retry once, checking the writer, ticket and original bytes again.
        if(canRetry?.())return checkpoint(prior);
        const message=error?.name==='QuotaExceededError'?
          'Player checkpoint could not be saved. Device storage needs more space.':
          'Player checkpoint could not be confirmed. Automatic saving will retry.';
        if(playerIssue!==message){playerIssue=message;report(message);}
      }
    }
    refreshPlayer=(prior,current)=>{
      const eligible=()=>!blocked && canSave() && !sandbox.online && sandbox.housing.canAdvance;
      if(eligible())checkpoint(prior,()=>eligible() && (!current || current()));
    };
    sandbox.onSavePlayer(()=>{if(canSave())checkpoint();});
    const save=()=>{
      if(canSave() && !sandbox.online && sandbox.housing.canAdvance){
        sandbox.population.checkpoint();sandbox.mobile.checkpoint();sandbox.housing.checkpoint();checkpoint();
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
    status='Looking for the local World on this computer.';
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
  return {initialize:()=>flush(true),start,enterDemo,enable,restoreFromDatabase,get conflict(){return blocked;},get enabled(){return enabled;},get canCheckpoint(){return enabled || continued;},
    get pendingCheckpoint(){return pendingCheckpoint;},get canResume(){return canResume();},
    get canEnable(){return publicTitle && !!storage && !enabled;},retainPlayer,racePlayer,
    get status(){return playerIssue?(blocked?playerIssue+' '+status:playerIssue):status;},flush};
}
