import {replayDigest} from './replay-digest.js';
import {journalSync} from './qstar-sync.js';

// Q-Star domain events travel over directly introduced local peers. Assignment
// requires the requester, the exact offered driver, and a second journal
// holding the requester's signed commit. The driver can acknowledge that copy.
const leaseMs=8000,offerMs=30000,pulseMs=2000;
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const publicId=/^B[A-Za-z0-9_-]{86}$/;
const signatureFormat=/^[A-Za-z0-9_-]{86}$/;
const clean=(s,max)=>typeof s==='string' && s.trim().length>0 && s.length<=max;
const operations=new Set(['term','create','offer','decline','accept','assign','replica','progress','complete','cancel']);
const encode=buffer=>btoa(String.fromCharCode(...new Uint8Array(buffer))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const decode=text=>Uint8Array.from(atob(text.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
const safeInt=n=>Number.isSafeInteger(n) && n>=0;
const order=(a,b)=>a.n-b.n || (a.id<b.id?-1:1);
function canonical(value){
  if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
  if(value && typeof value==='object')return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
  return JSON.stringify(value);
}
const bytes=(domain,venue,value)=>new TextEncoder().encode(canonical([domain,venue,value]));
async function verify(crypto,domain,venue,id,value,sig,keys){
  if(!publicId.test(id)||!signatureFormat.test(sig))return false;
  try{
    const key=keys.get(id)??await crypto.subtle.importKey('raw',decode(id),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
    const valid=await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,decode(sig),bytes(domain,venue,value));
    if(valid)keys.set(id,key);
    return valid;
  }catch{return false;}
}
export const verifyQStarLink=(venue,id,value,sig)=>verify(globalThis.crypto,'qstar-link-v1',venue,id,value,sig,new Map());

function fold(entries,clock){
  const events=[...entries.values()].map(v=>v.body).sort(order);
  const terms=new Map(),tasks=new Map(),offers=new Map(),accepts=new Map();
  let head=null;
  for(const e of events){
    if(e.op==='term'){
      const prior=terms.get(e.prior);
      if(e.prior===null?e.epoch!==1:!prior||e.epoch!==prior.epoch+1)continue;
      terms.set(e.id,e);
      if(!head || e.epoch>head.epoch || e.epoch===head.epoch && (e.at<head.at || e.at===head.at && e.id<head.id))head=e;
      continue;
    }
    if(e.op==='create'){
      if(e.task!==e.id||!clean(e.title,120))continue;
      tasks.set(e.task,{id:e.task,title:e.title,requester:e.actor,requesterName:e.name,owner:null,ownerName:null,
        status:'open',history:[e],issued:[],last:null,commit:null,replica:null});
      continue;
    }
    const task=tasks.get(e.task);
    if(!task || task.status==='cancelled')continue;
    if(e.op==='offer'){
      const term=terms.get(e.term);
      if(!term || term.actor!==e.actor || !publicId.test(e.to) || e.to===task.requester || e.expiresAt!==e.at+offerMs)continue;
      // Keep branch evidence for a requester's signed commit after reconciliation.
      offers.set(e.id,e);
      if(!task.commit && head?.id===term.id && e.previous===(task.last?.id??null) &&
         (!task.last || task.lastDeclined || e.at>=task.last.expiresAt)){
        task.last=e;task.lastDeclined=false;task.accepted=null;task.issued.push(e.to);task.history.push(e);
      }
    }else if(e.op==='decline'||e.op==='accept'){
      const offer=offers.get(e.token);
      if(!offer||offer.task!==e.task||e.actor!==offer.to||e.at<offer.at||e.at>=offer.expiresAt)continue;
      if(e.op==='accept')accepts.set(e.id,e);
      if(!task.commit && task.last?.id===offer.id && !task.lastDeclined && !task.accepted){
        if(e.op==='decline')task.lastDeclined=true;else task.accepted=e;
        task.history.push(e);
      }
    }else if(e.op==='assign'){
      const accepted=accepts.get(e.acceptance),offer=offers.get(e.token);
      if(task.commit || e.actor!==task.requester || !accepted || !offer || offer.task!==e.task ||
         accepted.token!==offer.id || e.at<accepted.at || e.at>=offer.expiresAt)continue;
      task.commit=e;task.driver=offer.to;task.driverName=accepted.name;task.history.push(e);
    }else if(e.op==='replica'){
      if(task.commit && !task.replica && e.assignment===task.commit.id && e.actor!==task.requester){
        task.replica=e;task.status='assigned';task.owner=task.driver;task.ownerName=task.driverName;task.history.push(e);
      }
    }else if(e.op==='cancel'){
      if(!task.commit && e.actor===task.requester){task.status='cancelled';task.history.push(e);}
    }else if(e.op==='progress'||e.op==='complete'){
      if(task.replica && e.assignment===task.commit.id && e.actor===task.owner && task.status!=='complete' && clean(e.note,600)){
        task.status=e.op;task.history.push(e);
      }
    }
  }
  for(const task of tasks.values()){
    if(task.commit && !task.replica)task.status='committing';
    if(task.status!=='open')continue;
    const offer=task.last;
    if(offer&&!task.lastDeclined && clock<offer.expiresAt){
      task.status=task.accepted?'accepted':'offered';
      task.offer={token:offer.id,to:offer.to,expiresAt:offer.expiresAt};
    }
  }
  return {head,tasks};
}

// A signature over the ordered event signatures also covers omissions
// and the local clock used to reconstruct historical offer expiration.
const archiveDomain='qstar-archive-v1';
const manifest=(by,at,events)=>({by,at,signatures:events.map(({body,sig})=>[body.actor,sig])});
export async function verifyQStarHistory({venueId,by,at,events,seal},signal){
  const keys=new Map(),entries=new Map();
  if(!await verify(globalThis.crypto,archiveDomain,venueId,by,manifest(by,at,events),seal,keys))
    throw Error('Q-Star snapshot signature did not match.');
  for(const entry of events){
    signal?.throwIfAborted();
    const e=entry.body;
    if(entries.has(e.id))throw Error('Duplicate Q-Star event identity.');
    if(!await verify(globalThis.crypto,'qstar-event-v1',venueId,e.actor,e,entry.sig,keys))
      throw Error('Q-Star event signature did not match.');
    entries.set(e.id,entry);
  }
  signal?.throwIfAborted();
  return [...fold(entries,at).tasks.values()].map(({id,title,status,requesterName,ownerName,history})=>
    ({id,title,status,requesterName,ownerName,history}));
}

export async function createQStarPeer({venueId,name,identity,journal=[],persist,append,crypto=globalThis.crypto,now=Date.now,onChange}){
  if(!uuid.test(venueId)||!clean(name,64))throw Error('Choose a venue and a participant name of 1–64 characters.');
  const pair=identity??await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  const id=encode(await crypto.subtle.exportKey('raw',pair.publicKey)),keys=new Map([[id,pair.publicKey]]);
  const entries=new Map(),links=new Map(),seenNames=new Map([[id,name]]);
  const eventIds=[];
  let lastPulse=-Infinity,seq=0,closed=false,queue=Promise.resolve(),journalHash=null;
  const sign=async(domain,value)=>encode(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},
    pair.privateKey,bytes(domain,venueId,value)));
  const serial=fn=>{
    if(closed)return Promise.reject(Error('Q-Star session closed.'));
    const result=queue.then(fn);
    queue=result.catch(()=>{});return result;
  };
  function write(remote,packet){
    try{
      const sent=remote.send(structuredClone(packet));
      Promise.resolve(sent).catch(()=>{});
      return sent!==false;
    }catch{return false;}
  }
  function sendEvent(except){
    for(const [remote,link] of links)if(remote!==except)link.sync.changed();
  }
  function digest(){
    journalHash??=replayDigest([...entries.keys()].sort().join('/'));
    return journalHash;
  }
  function pulse(link){write(link,{kind:'presence',name,head:entries.size,digest:digest(),journal:1});}
  // Wait a presence lease for a silent channel to introduce its journal.
  // Once advertised, an incomplete journal can contain a confirmed driver
  // even after presence expires. Only synchronization or disconnect clears it.
  const catchingUp=()=>[...links.values()].some(link=>link.ready ? link.sync.catchingUp : now()-link.seen<leaseMs);
  const live=()=>[id,...[...links].filter(([,link])=>link.ready && now()-link.seen<leaseMs).map(([peer])=>peer)].sort();
  async function admit(entry,except,restore=false){
    const e=entry?.body;
    if(!e || !uuid.test(e.id)||!operations.has(e.op)||!publicId.test(e.actor)||!clean(e.name,64)||
      !safeInt(e.at)||!safeInt(e.n)||e.n<1 || e.n>=Number.MAX_SAFE_INTEGER || e.op!=='term'&&!uuid.test(e.task)||
      JSON.stringify(entry).length>8192 || entries.has(e.id))return false;
    if(!await verify(crypto,'qstar-event-v1',venueId,e.actor,e,entry.sig,keys))return false;
    const copy=structuredClone(entry);
    // Commit before advancing the requester lock, the live clock or the network.
    if(!restore){
      if(append)await append(copy,entries.size);
      else if(persist)await persist([...entries.values(),copy]);
    }
    entries.set(e.id,copy);journalHash=null;seq=Math.max(seq,e.n);seenNames.set(e.actor,e.name);
    eventIds.push(e.id);
    if(!restore){sendEvent(except);onChange?.();}
    return true;
  }
  for(const entry of journal){
    if(!await admit(entry,null,true) && append)throw Error('The stored Q-Star journal failed verification.');
  }
  async function record(op,fields,at=now()){
    const body={op,id:crypto.randomUUID(),actor:id,name,at,n:seq+1,...fields};
    if(op==='create')body.task=body.id;
    if(op==='offer')body.expiresAt=body.at+offerMs;
    const entry={body,sig:await sign('qstar-event-v1',body)};
    if(!await admit(entry))throw Error('Q-Star event could not be recorded.');
    return body;
  }
  function state(){
    const {head,tasks}=fold(entries,now()),members=live();
    return {venueId,selfId:id,leader:head && members.includes(head.actor)?head.actor:null,epoch:head?.epoch??0,
      members:members.map(member=>({id:member,name:seenNames.get(member)??member})),
      tasks:[...tasks.values()].map(({id,title,requester,requesterName,owner,ownerName,status,offer,history})=>({
        id,title,requester,requesterName,owner,ownerName,status,offer:offer??null,
        history:history.map(e=>({actor:e.actor,name:e.name,at:e.at,op:e.op,note:e.note??''}))
      }))};
  }
  async function tick(){
    if(now()-lastPulse>=pulseMs){for(const link of links.values())pulse(link);lastPulse=now();}
    // A later page may already contain the confirmed driver or a live term.
    if(catchingUp())return;
    let {head,tasks}=fold(entries,now());
    const members=live();
    if(!head || !members.includes(head.actor)){
      const candidates=members.filter(member=>member===id || (links.get(member).count??0)>=entries.size);
      // A peer advertising a newer log must finish transferring that head
      // before a less current peer can elect itself.
      const behind=members.some(member=>member!==id && links.get(member).count>entries.size);
      if(!behind && candidates[0]===id){
        head=await record('term',{prior:head?.id??null,epoch:(head?.epoch??0)+1});
      }
    }
    for(const task of tasks.values()){
      if(task.status==='committing' && task.requester!==id){
        await record('replica',{task:task.id,assignment:task.commit.id});
      }else if(head?.actor===id && task.status==='open'){
        const candidate=members.find(peer=>peer!==task.requester&&!task.issued.includes(peer));
        if(candidate)await record('offer',{task:task.id,to:candidate,term:head.id,previous:task.last?.id??null});
      }
    }
  }
  const getTask=(taskId,at=now())=>{
    if(catchingUp())throw Error('Pickup history is synchronizing. Retry after the transfer.');
    const task=fold(entries,at).tasks.get(taskId);
    if(!task)throw Error('Pickup task unavailable.');
    return task;
  };
  // The replay window and the signature must use the same instant.
  const respond=(taskId,op,token)=>serial(async()=>{
    const at=now(),task=getTask(taskId,at);
    if(task.status!=='offered' || task.offer.to!==id || at<task.last.at || token!=null&&task.offer.token!==token)
      throw Error('The current pickup offer is unavailable.');
    await record(op,{task:taskId,token:task.offer.token},at);
  });
  const update=(taskId,note,op)=>serial(async()=>{
    const task=getTask(taskId);
    if(task.owner!==id || !['assigned','progress'].includes(task.status))throw Error('Only the assigned driver can update an active task.');
    if(!clean(note,600))throw Error('Enter an observation of 1–600 characters.');
    await record(op,{task:taskId,assignment:task.commit.id,note:note.trim()});
  });
  return {id,name,identity:pair,state,snapshot:()=>structuredClone([...entries.values()]),
    archive:()=>serial(async()=>{
      const at=now(),events=structuredClone([...entries.values()]);
      return {venueId,by:id,at,events,seal:await sign(archiveDomain,manifest(id,at,events))};
    }),
    signLink:value=>sign('qstar-link-v1',value),verifyLink:(peer,value,sig)=>verify(crypto,'qstar-link-v1',venueId,peer,value,sig,keys),
    connect:(peer,send)=>serial(()=>{
      if(peer===id||!publicId.test(peer)||typeof send!=='function')throw Error('Invalid venue peer link.');
      const link={send,seen:now(),ready:false,count:0};
      link.sync=journalSync({ids:eventIds,entries,now,send:packet=>write(link,packet),admit:entry=>admit(entry,peer)});
      links.set(peer,link);
      pulse(link);
    }),
    receive:(peer,packet)=>serial(async()=>{
      const link=links.get(peer);
      if(!link||!packet)return;
      if(packet.kind==='presence' && clean(packet.name,64) && safeInt(packet.head)){
        const joined=!link.ready;link.ready=true;link.seen=now();link.count=packet.head;
        seenNames.set(peer,packet.name);
        if(joined){pulse(link);onChange?.();}
        link.sync.presence(packet,packet.head===entries.size && packet.digest===digest());
      }else if(packet.kind==='event')await admit(packet.entry,peer);
      else await link.sync.receive(packet);
    }),
    disconnect:peer=>serial(()=>{links.delete(peer);onChange?.();}),
    async close(){closed=true;await queue;links.clear();},
    tick:()=>serial(tick),
    create:title=>serial(async()=>{
      if(!clean(title,120))throw Error('Enter a pickup task of 1–120 characters.');
      return (await record('create',{title:title.trim()})).id;
    }),
    accept:(task,token)=>respond(task,'accept',token),decline:(task,token)=>respond(task,'decline',token),
    confirm:(taskId,token)=>serial(async()=>{
      const at=now(),task=getTask(taskId,at);
      if(task.requester!==id || task.status!=='accepted' || at<task.accepted.at || token!=null&&task.offer.token!==token)
        throw Error('Only the requester can confirm the current accepted offer.');
      await record('assign',{task:taskId,token:task.offer.token,acceptance:task.accepted.id},at);
    }),
    cancel:taskId=>serial(async()=>{
      const task=getTask(taskId);
      if(task.requester!==id || !['open','offered','accepted'].includes(task.status))throw Error('Only the requester can cancel an unassigned task.');
      await record('cancel',{task:taskId});
    }),
    progress:(task,note)=>update(task,note,'progress'),complete:(task,note)=>update(task,note,'complete')
  };
}
