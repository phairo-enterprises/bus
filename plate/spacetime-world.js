import {recordNetworkReceipt} from './network-receipts.js';
import {networkTariff} from './network-tariff.js';

// Player credentials belong to the selected SpacetimeDB instance. The local
// launcher serves this same client and publishes the same database module.
const localGame = 'http://127.0.0.1:3181';
const hostPreference='max.world.shared-host.v1';

export function savedWorldHost(browser=globalThis) {
  try { return JSON.parse(browser.localStorage.getItem(hostPreference) || 'null'); } catch {return null;}
}

function validatedHost(server,database) {
  const url=new URL(server);
  const loopback=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  if(url.username || url.password || url.pathname!=='/' || url.search || url.hash ||
      (url.protocol!=='https:' && !(loopback && url.protocol==='http:'))) throw new Error('Enter an HTTPS server origin or an HTTP loopback address.');
  if(typeof database!=='string' || !/^[A-Za-z0-9][A-Za-z0-9-]{0,127}$/.test(database)) throw new Error('Enter the SpacetimeDB database name or identity.');
  return {server:url.origin,database};
}

function shareableHost(server,database) {
  try {
    const host=validatedHost(server,database),url=new URL(host.server);
    const local=url.hostname==='localhost' || url.hostname.endsWith('.localhost') || /^127\./.test(url.hostname) ||
      ['[::1]','[::]','0.0.0.0'].includes(url.hostname);
    if(url.protocol==='https:' && !local)return host;
  } catch {}
  return null;
}

export function worldInvitationUrl(server,database) {
  const host=shareableHost(server,database);
  if(!host)return null;
  const url=new URL('https://backupstrats.com/?play=online');
  url.hash=new URLSearchParams({'world-host':host.server,'world-db':host.database}).toString();
  return url.href;
}

// Reading an invitation only prefills Shared host. The transport continues
// using its current selection until the player saves the proposed connection.
export function invitedWorldHost(browser=globalThis) {
  const fields=new URLSearchParams(browser.location?.hash?.slice(1));
  return shareableHost(fields.get('world-host'),fields.get('world-db'));
}

export function clearWorldInvitation(browser=globalThis) {
  const url=new URL(browser.location.href),fields=new URLSearchParams(url.hash.slice(1));
  if(!fields.has('world-host'))return;
  fields.delete('world-host');fields.delete('world-db');fields.delete('name');
  url.hash=fields.toString();browser.history.replaceState(browser.history.state,'',url);
}

export function saveWorldHost(browser,server,database) {
  if(!server.trim() && !database.trim()) browser.localStorage.removeItem(hostPreference);
  else {
    const host=validatedHost(server.trim(),database.trim());
    browser.localStorage.setItem(hostPreference,JSON.stringify(host));
  }
  if(browser.location?.href && browser.history){
    clearWorldInvitation(browser);
    const url=new URL(browser.location.href);
    if(url.searchParams.has('local-world')){
      url.searchParams.delete('local-world');
      browser.history.replaceState(browser.history.state,'',url);
    }
  }
}

export function currentWorldHost(browser=globalThis) {
  const meta = name => browser.document?.querySelector?.('meta[name="'+name+'"]')?.content;
  let server = meta('spacetimedb-server'), database = meta('spacetimedb-database');
  const localLaunch=browser.location.origin==='https://backupstrats.com' &&
    new URLSearchParams(browser.location.search).get('local-world')==='1';
  const chosen=localLaunch ? {server:'http://127.0.0.1:3180',database:'backup-strats-world'} : savedWorldHost(browser);
  if(chosen) ({server,database}=chosen);
  if (!server && !database && browser.location.origin === localGame) {
    server = 'http://127.0.0.1:3180';
    database = 'backup-strats-world';
  }
  if (!server || !database) return null;
  return {server,database};
}

function target(browser) {
  const selected=currentWorldHost(browser);
  if(!selected)return null;
  const host=validatedHost(selected.server,selected.database);
  return {origin:host.server, base:host.server+'/v1/database/'+encodeURIComponent(host.database)};
}
export {target as worldDatabaseTarget};

function stored(browser, key) {
  for (const store of ['localStorage','sessionStorage']) {
    try { const value = browser[store].getItem(key); if (value) return value; } catch {}
  }
  return null;
}
function save(browser, key, token) {
  for (const store of ['localStorage','sessionStorage']) {
    try {
      browser[store].setItem(key,token);
      if (browser[store].getItem(key)===token) return store==='localStorage'?'device':'tab';
    } catch {}
  }
  return 'unavailable';
}

function retryAfterMs(header) {
  if (!header) return undefined;
  if (/^\d+$/.test(header)) return Math.min(Number.MAX_SAFE_INTEGER, Number(header) * 1000);
  // HTTP dates start with a weekday. Date.parse also accepts unrelated numeric strings.
  if (!/^[A-Za-z]{3,9}[, ]/.test(header)) return undefined;
  const deadline = Date.parse(header);
  return Number.isFinite(deadline) ? Math.max(0, deadline - Date.now()) : undefined;
}

export function createSpacetimeWorld(browser,onSeatExpired) {
  const connections = new Map(), identities = new Map(), pending = new Map();
  const retryDeadlines = new Map();
  const now = () => browser.performance?.now() ?? Date.now();

  // Cancelling a retry removes the player's intent. The host's deadline still
  // applies if Play is selected again on the same endpoint.
  async function afterCooldown(endpoint, send) {
    const remaining=Math.ceil((retryDeadlines.get(endpoint) ?? 0)-now());
    if (remaining>0) throw Object.assign(new Error('Waiting for the shared host to accept another request.'),{
      status:429,retryAfterMs:remaining});
    retryDeadlines.delete(endpoint);
    try { return await send(); }
    catch(error) {
      if (error.status===429 && Number.isSafeInteger(error.retryAfterMs) && error.retryAfterMs>0) {
        retryDeadlines.set(endpoint,Math.max(retryDeadlines.get(endpoint) ?? 0,now()+error.retryAfterMs));
      }
      throw error;
    }
  }
  async function post(url, args, token, keepalive=false,policy=null,signal=null) {
    const abort = new AbortController();
    const cancel=()=>abort.abort();
    if(signal?.aborted) cancel();
    else signal?.addEventListener('abort',cancel,{once:true});
    const timer = browser.setTimeout(()=>abort.abort(),8000);
    const body=args?JSON.stringify(args):undefined;
    const measurement={id:browser.crypto.randomUUID(),at:Date.now(),transport:'spacetimedb',policy,
      operation:args?new URL(url).pathname.split('/').pop():'identity',
      status:null,requestBytes:body?new TextEncoder().encode(body).byteLength:0,responseBytes:null};
    const record=outcome=>recordNetworkReceipt(browser,{...measurement,outcome}).catch(()=>{});
    void record('pending');
    let outcome='unknown';
    try {
      const response = await browser.fetch(url,{method:'POST',mode:'cors',credentials:'omit',
        referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',keepalive,signal:abort.signal,
        headers:{...(args ? {'Content-Type':'application/json'} : {}),...(token ? {Authorization:'Bearer '+token} : {})},
        ...(args ? {body} : {})});
      measurement.status=response.status;
      measurement.energy=response.headers?.get('spacetime-energy-used');
      measurement.executionUs=response.headers?.get('spacetime-execution-duration-micros');
      let decoded;
      if(typeof response.arrayBuffer==='function'){
        const bytes=await response.arrayBuffer();
        measurement.responseBytes=bytes.byteLength;
        if(response.ok)decoded=JSON.parse(new TextDecoder().decode(bytes));
      }else if(response.ok)decoded=await response.json();
      outcome=response.ok?'ok':'rejected';
      if (!response.ok) throw Object.assign(new Error('SpacetimeDB returned HTTP '+response.status+'.'),{
        status:response.status,retryAfterMs:retryAfterMs(response.headers?.get('Retry-After'))
      });
      if(typeof decoded==='string'){
        const reply=JSON.parse(decoded);
        if(['world_join','world_spectate'].includes(measurement.operation)&&reply&&!reply.error)measurement.policy=networkTariff(reply.networkTariff);
        if(reply?.error||reply?.status>=400)outcome='rejected';
        // Procedures consume the same reply inspected for accounting.
        // Identity acquisition still requires the original response shape.
        if(args)return reply;
      }
      return decoded;
    } finally { browser.clearTimeout(timer);signal?.removeEventListener('abort',cancel);void record(outcome); }
  }
  async function spectate(signal,reviveMode=null) {
    const db=target(browser);
    if(!db)throw new Error(reviveMode?'Choose a shared host in Play online to watch Revive.':'Select a shared host to watch its racers.');
    return await post(db.base+(reviveMode?'/call/world_revive_watch':'/call/world_spectate'),reviveMode?[reviveMode]:[],null,false,null,signal);
  }
  async function account(db,name) {
    const key='max.spacetime.identity.v1:'+db.base+':'+name.toLowerCase();
    async function acquire() {
      if (identities.has(key)) return identities.get(key);
      let token=stored(browser,key);
      if (!token) {
        const endpoint=db.origin+'/v1/identity';
        const identity=await afterCooldown(endpoint,()=>post(endpoint));
        if (!identity || typeof identity.token!=='string' || !identity.token) throw new Error('SpacetimeDB returned an incomplete player identity.');
        token=identity.token;
      }
      const identity={token,profileStatus:save(browser,key,token)};
      identities.set(key,identity);
      return identity;
    }
    const locks=browser.navigator?.locks;
    return locks ? locks.request(key,acquire) : acquire();
  }
  async function call(seat,name,args,keepalive=false) {
    const data=await post(seat.base+'/call/'+name,args,seat.token,keepalive,seat.policy);
    if (!data || typeof data!=='object') throw Object.assign(new Error('SpacetimeDB returned an invalid world receipt.'),{protocol:true});
    if (data.error || data.status>=400) {
      const error=Object.assign(new Error(data.error || 'The database declined the command.'),{
        status:data.status,code:data.code,expected:data.expected,retryAfterMs:data.retryAfterMs});
      // Some World procedures report a missing seat without an error code.
      // This is a decoded receipt. HTTP failures are handled by post().
      if (data.status===401 && (!data.code || data.code==='seat_expired') && connections.get(seat.id)===seat)
        onSeatExpired?.(seat.id,error);
      throw error;
    }
    return data;
  }
  async function join(name,pose) {
    const db=target(browser);
    if (!db) throw Object.assign(new Error('Playing on this device. Choose a shared host to connect this sphere.'),{code:'local_host_required'});
    const accountInfo=await account(db,name);
    const admissionKey=db.base+'\n'+name.toLowerCase();
    let seat=pending.get(admissionKey);
    try {
      const joined=await afterCooldown(db.base+'/call/world_join',()=>{
        if (!seat) {
          seat={...accountInfo,base:db.base,id:browser.crypto.randomUUID(),name,pose:pose ? JSON.stringify(pose) : ''};
          pending.set(admissionKey,seat);
        }
        return call(seat,'world_join',[seat.name,seat.id,seat.pose]);
      });
      seat.policy=networkTariff(joined.networkTariff);
      seat.sectorView=joined.peerProtocol===2;
      connections.set(seat.id,seat);
      pending.delete(admissionKey);
      return {...joined,token:seat.id,profileStatus:seat.profileStatus};
    } catch(error) {
      // A full roster explicitly declined this seat. The next join can use
      // the player's current pose. Replay uncertain requests unchanged.
      if (error.status>=400 && error.status<500 && error.status!==408 &&
          (error.status!==429 || error.code==='room_full')) pending.delete(admissionKey);
      throw error;
    }
  }
  function connection(id) {
    const seat=connections.get(id);
    if (!seat) throw Object.assign(new Error('World seat expired.'),{status:401});
    return seat;
  }
  function sync(id,command,peerCursor,packCursor,catalogVersion,scopeYaw,observe=false,waitVersion,vision,witness) {
    const seat=connection(id);
    const options={cursor:peerCursor || '',catalogVersion,waitVersion,
      ...(typeof browser.RTCPeerConnection==='function'?{spatialWhisper:1,chatEntries:1}:{}),...(observe?{observe:true}:{}),
      ...(seat.sectorView ? {pv:2,...vision} : Number.isFinite(scopeYaw)?{scopeYaw}:{})};
    let cursor=JSON.stringify(options);
    if(witness && seat.sectorView){
      const withOpening=JSON.stringify({...options,r11:witness});
      if(withOpening.length<=512)cursor=withOpening;
    }
    return afterCooldown(seat.base+'/call/world_sync',()=>call(seat,'world_sync',[id,JSON.stringify(command),cursor,packCursor || '']));
  }
  function editPlate(id,command) {
    const seat=connection(id);
    return afterCooldown(seat.base+'/call/world_plate_edit',()=>call(seat,'world_plate_edit',[id,JSON.stringify(command)]));
  }
  function jungleStart(id,request){return call(connection(id),'world_jungle_start',[id,JSON.stringify(request)]);}
  function waitRoom(id,command){return call(connection(id),'world_wait_room',[id,JSON.stringify(command)]);}
  function portalCommand(id,command){return call(connection(id),'world_portal',[id,JSON.stringify(command)]);}
  function editorLibrary(id,packet){
    return call(connection(id),'world_editor_library',[id,JSON.stringify(packet)]);
  }
  function peerSignal(id,message) {
    return call(connection(id),'world_peer_signal',[id,JSON.stringify(message)]);
  }
  function queueRun(id,operation) {
    const seat=connection(id);
    const next=(seat.runPending??Promise.resolve()).catch(()=>{}).then(()=>operation(seat));
    seat.runPending=next;
    return next;
  }
  async function runCall(seat,method,args) {
    for(let attempt=0;;attempt++){
      // Check before every send, including queued starts and later proof chunks.
      if(connections.get(seat.id)!==seat)throw Error('The shared World session ended.');
      try{return await call(seat,method,args);}
      catch(error){
        const clock=error.code==='proof_clock'&&Number.isSafeInteger(error.retryAfterMs)&&error.retryAfterMs<=15000;
        if(connections.get(seat.id)!==seat || attempt>=2 || (!clock&&error.status&&error.status<500&&error.status!==408))throw error;
        const delay=clock?Math.max(1,error.retryAfterMs+10):200*(attempt+1);
        await new Promise(resolve=>{
          const timer=browser.setTimeout(resolve,delay);
          seat.cancelRunRetry=()=>{browser.clearTimeout(timer);resolve();};
        });
        seat.cancelRunRetry=null;
      }
    }
  }
  function beginGlobRun(id,runId,levelId) {
    return queueRun(id,seat=>runCall(seat,'world_glob_begin',[id,runId,levelId]));
  }
  function completeGlobRun(id,runId,proof,started) {
    return queueRun(id,async seat=>{
      const receipt=await started;
      if(receipt?.complete && receipt.runId===runId)return receipt;
      let offset=0,groupIndex=0,used=0,last=null;
      while(groupIndex<proof.runs.length){
        const groups=[];let steps=0;
        while(groupIndex<proof.runs.length&&steps<960&&groups.length<256){
          const [mask,delta,total]=proof.runs[groupIndex];
          if(!Number.isSafeInteger(total)||total<1)throw new Error('Invalid recorded movement group.');
          const n=Math.min(960-steps,total-used);
          groups.push([mask,delta,n]);steps+=n;used+=n;
          if(used===total){groupIndex++;used=0;}
        }
        const packet=JSON.stringify({offset,physicsRevision:proof.physicsRevision,startTick:proof.startTick,abilities:proof.abilities,magnetShield:proof.magnetShield,runs:groups});
        try { last=await runCall(seat,'world_glob_inputs',[id,runId,packet]); }
        catch(error){
          // A prior submission may have committed this entire chunk. Continue
          // with exactly the locally retained stream at the acknowledged offset.
          if(error.code!=='proof_sequence'||!Number.isSafeInteger(error.expected)||error.expected<offset+steps)throw error;
          offset+=steps;continue;
        }
        if(last.complete)return last;
        if(last.accepted!==offset+steps)throw new Error('Invalid verified replay offset.');
        offset=last.accepted;
      }
      throw new Error('The recorded controls did not collect every Glob in this level.');
    });
  }
  function globEconomy(id){return call(connection(id),'world_glob_economy',[id]);}
  function axiomGauge(id,packet){return call(connection(id),'world_axiom_gauge',[id,JSON.stringify(packet)]);}
  function creatorCurrency(id,packet){return call(connection(id),'world_creator_currency',[id,JSON.stringify(packet)]);}
  function collectGlobSet(id,completionId){return call(connection(id),'world_glob_collect',[id,completionId]);}
  async function leave(id) {
    const seat=connections.get(id);
    connections.delete(id);
    seat?.cancelRunRetry?.();
    if (seat) await call(seat,'world_leave',[id],true).catch(()=>{});
  }
  function workRecord(id,packet){return call(connection(id),'world_work_record',[id,JSON.stringify(packet)]);}
  return {publicDatabase:id=>connection(id).base,
    join,sync,leave,spectate,workRecord,revive:(id,packet)=>call(connection(id),'world_revive',[id,JSON.stringify(packet)],packet.action==='leave'),editPlate,waitRoom,jungleStart,portalCommand,editorLibrary,peerSignal,beginGlobRun,completeGlobRun,globEconomy,creatorCurrency,axiomGauge,collectGlobSet};
}
