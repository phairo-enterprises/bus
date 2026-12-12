import {worldMove} from './session-motion-replay.js';
import {packClaimsContact} from './pack-contact.js';
import {reactionChoice,turnVector,peerRewindSlots} from './strawman-turn.js';
import {createStrawmanUpdater,projectStrawman} from './strawman-prediction.js';

function step(poses,components,commands) {
  const next=poses.map((p,i)=>{
    const result={...p},cmd=commands[i];
    worldMove(result,cmd.x,cmd.z,cmd.jump,components[i]);return result;
  });
  const contact=packClaimsContact(poses[0],next[0],poses[1],next[1]);
  if(contact)for(let i=0;i<2;i++){next[i].x=poses[i].x;next[i].z=poses[i].z;}
  return {next,contact};
}
const snapshot=p=>[p.x,p.y,p.z,p.vy];
const validInput=c=>c && [-1,0,1].includes(c.x) && [-1,0,1].includes(c.z) && typeof c.jump==='boolean';
// Array.every skips holes in a truncated recording. Each seat, control
// and proof coordinate must actually be present. Only null denotes an
// intentionally omitted control in a Rationalizer copy.
const validPair=(row,valid)=>Array.isArray(row) && row.length===2 && valid(row[0]) && valid(row[1]);
const validEpoch=epoch=>Number.isSafeInteger(epoch?.first) && epoch.first>=1 &&
  Array.isArray(epoch.commands) && epoch.commands.length<=30 &&
  Number.isSafeInteger(epoch.first+(epoch.commands.length-1)) &&
  validPair(epoch.start,p=>p && snapshot(p).every(Number.isSafeInteger)) &&
  validPair(epoch.components,c=>c && [c.speed,c.jump,c.gravity].every(Number.isSafeInteger));
function playEpoch(epoch,commands){
  let poses=epoch.start,contacts=[];
  for(let i=0;i<commands.length;i++){
    const {next,contact}=step(poses,epoch.components,commands[i]);poses=next;
    if(contact)contacts.push(epoch.first+i);
  }
  return {end:poses.map(snapshot),contacts};
}
export function replayPeerEpoch(epoch) {
  if(!validEpoch(epoch))return null;
  for(const row of epoch.commands)if(!validPair(row,validInput))return null;
  return playEpoch(epoch,epoch.commands);
}

// Rationalize a retained receipt, including a sparse copy missing at most
// two individual inputs. Enumerate the admitted alphabet, not just the most
// likely Strawman explanation. Compatible completions never earn agreement.
const alphabet=[];
for(const x of [-1,0,1])for(const z of [-1,0,1])for(const jump of [false,true])alphabet.push({x,z,jump});
export function rationalizePeerEpoch(epoch,proof){
  if(!validEpoch(epoch) || !epoch.commands.length ||
    !validPair(proof?.end,row=>Array.isArray(row) && row.length===4 && Array.from(row).every(Number.isSafeInteger)) ||
    !Array.isArray(proof.contacts) || proof.contacts.length>epoch.commands.length ||
    !Array.from(proof.contacts).every(Number.isSafeInteger))return {status:'invalid'};
  const missing=[];
  for(let index=0;index<epoch.commands.length;index++){
    const row=epoch.commands[index];
    if(!Array.isArray(row) || row.length!==2)return {status:'invalid'};
    for(let seat=0;seat<2;seat++){
      if(row[seat]===null)missing.push({index,seat});
      else if(!validInput(row[seat]))return {status:'invalid'};
    }
  }
  if(!missing.length){
    const replay=playEpoch(epoch,epoch.commands);
    const match=sameValues(replay.contacts,proof.contacts) &&
      replay.end.every((row,i)=>sameValues(row,proof.end[i]));
    return {status:match?'verified':'mismatch',replay};
  }
  if(missing.length>2)return {status:'unknown',missing:missing.length};
  return completeSparse(epoch,proof,missing);
}

function sameValues(a,b){
  return a.length===b.length && a.every((value,i)=>value===b[i]);
}

function completeSparse(epoch,proof,missing){
  const commands=epoch.commands.slice();
  for(const {index} of missing)commands[index]=epoch.commands[index].slice();
  // Each step returns fresh poses. A later choice cannot undo an earlier
  // contact or insert a contact whose slot has already passed.
  function advance(state,from,to){
    let {poses,hits}=state;
    for(let i=from;i<to;i++){
      const {next,contact}=step(poses,epoch.components,commands[i]);
      if(contact!==(proof.contacts[hits]===epoch.first+i))return null;
      if(contact)hits++;
      poses=next;
    }
    return {poses,hits};
  }
  const [first,second]=missing,last=second?.index??first.index;
  const prefix=advance({poses:epoch.start,hits:0},0,first.index);
  if(!prefix)return {status:'mismatch'};
  // Keep the original enumeration order. Each first input has its own
  // checkpoint, even when several inputs produce indistinguishable poses.
  const checkpoints=[],count=alphabet.length**missing.length;
  let inferred;
  for(let n=0;n<count;n++){
    const i=n%alphabet.length;
    commands[first.index][first.seat]=alphabet[i];
    if(second)commands[second.index][second.seat]=alphabet[Math.floor(n/alphabet.length)];
    if(n<alphabet.length)checkpoints[i]=last===first.index?prefix:advance(prefix,first.index,last);
    if(!checkpoints[i])continue;
    const result=advance(checkpoints[i],last,commands.length);
    if(!result || result.hits!==proof.contacts.length ||
       !result.poses.every((pose,j)=>sameValues(snapshot(pose),proof.end[j])))continue;
    if(inferred)return {status:'ambiguous'};
    inferred=missing.map(({index,seat})=>({slot:epoch.first+index,seat,input:{...commands[index][seat]}}));
  }
  return inferred?{status:'compatible',inferred}:{status:'mismatch'};
}
// Both participants replay the same two ordered input streams from the
// agreed rendezvous. Only matching independently computed epochs count.
export function createPeerRace(anchor,initiator,send,finish) {
  const local=initiator?0:1,commands=[new Map(),new Map()],proofs=new Map(),epochs=new Map();
  const components=anchor.map(a=>a.component);
  let poses=anchor.map(a=>({...a.pose})),start=poses,inputs=[],first=1,slot=0,issued=0,remote=0,confirmed=0,hits=0;
  let held={x:0,z:0,jump:false},pulse=false;
  let generation=0,baseline=0,paused=false,lastDirection={x:0,z:0},turn=null;
  const snapshots=new Map([[0,poses]]),earlyInputs=[];
  // Keep only sent replay results for the active pair. The control channel
  // can request a lost proof without copying either player's inputs.
  const sentProofs=[],receiptWindow=5;
  const peer='seat-'+(1-local),updater=createStrawmanUpdater({actor:peer,kind:'controls',horizon:150});
  function observed(pair){
    const {x,z}=pair[1-local];
    updater.observe(peer,slot,{x,z});
  }
  function remember() {
    snapshots.set(slot,poses);
    if(snapshots.size>peerRewindSlots)snapshots.delete(snapshots.keys().next().value);
  }
  function agree(id) {
    const pending=epochs.get(id),proof=proofs.get(id);
    if(!pending || !proof)return;
    const {batch}=pending;
    const check=rationalizePeerEpoch(batch,proof);
    if(check.status!=='verified'){
      finish({...batch,status:'disputed',proof:check.replay??replayPeerEpoch(batch),peerProof:proof,diagnosis:check.status});
      throw new Error('Peer race replay disagreed. The disputed epoch is retained locally.');
    }
    // Check disputes immediately. Local epochs enter the Map in slot order,
    // so credit and journal writes must stop at the first missing receipt.
    pending.replay=check.replay;
    // A shared turn can be sealed while the direct link is down. Its
    // independent receipt already advanced the clock. A recovered direct
    // batch fills its original [race,first] journal key without rewinding it.
    for(const [end,entry] of epochs){
      if(!entry.replay)break;
      hits+=entry.replay.contacts.length;confirmed=Math.max(confirmed,end);
      finish({...entry.batch,status:'agreed',proof:entry.replay});
      epochs.delete(end);proofs.delete(end);
    }
  }
  function recover(proof){
    const pending=epochs.get(proof?.slot);
    if(proof?.t!=='proof' || !pending || pending.replay || pending.generation!==(proof.generation??0))return;
    proofs.set(proof.slot,{end:proof.end,contacts:proof.contacts});
    agree(proof.slot);
  }
  function advance() {
    while(commands[0].has(slot+1) && commands[1].has(slot+1)){
      slot++;
      const pair=commands.map(buffer=>{const c=buffer.get(slot);buffer.delete(slot);return c;});
      poses=step(poses,components,pair).next;observed(pair);remember();inputs.push(pair);
      if(inputs.length===30){
        if(epochs.size>=receiptWindow)throw new Error('Peer race confirmation timed out.');
        const batch={first,start,components,commands:inputs},proof=replayPeerEpoch(batch);
        const receipt={t:'proof',slot,...(generation?{generation}:{}),...proof};
        epochs.set(slot,{batch,generation});
        sentProofs.push(receipt);
        if(sentProofs.length>receiptWindow)sentProofs.shift();
        try{send(receipt);}finally{agree(slot);}
        first=slot+1;start=poses;inputs=[];
      }
    }
  }
  return {
    input(value){pulse ||= Boolean(value.jump&&!held.jump);held={x:value.x||0,z:value.z||0,jump:!!value.jump};
      if(held.x || held.z)lastDirection={x:held.x,z:held.z};},
    tick(){if(paused || issued-slot>=8)return;const command={x:held.x,z:held.z,jump:pulse};pulse=false;
      commands[local].set(++issued,command);send({t:'input',slot:issued,...(generation?{generation}:{}),...command});advance();},
    hold(){paused=true;return slot;},
    missingProofs(){
      // A single in-flight batch is routine. A second outstanding batch
      // or a recovery hold is enough reason to ask for the missing proof.
      if(!epochs.size || !paused && epochs.size===1)return;
      const missing=[];
      for(const [slot,entry] of epochs)if(!entry.replay)missing.push({slot,generation:entry.generation});
      return missing.length?missing:undefined;
    },
    repair(request,receipts){
      if(!Array.isArray(request) || request.length>receiptWindow || !Array.isArray(receipts) || receipts.length>receiptWindow)return;
      for(const proof of receipts){
        if(proof && request.some(r=>r && r.slot===proof.slot && r.generation===(proof.generation??0)))recover(proof);
      }
    },
    proofsFor(request){
      if(!Array.isArray(request) || !request.length || request.length>receiptWindow)return;
      return sentProofs.filter(p=>request.some(r=>r?.slot===p.slot && r.generation===(p.generation??0)));
    },
    seam(at,round){
      const saved=snapshots.get(at);
      if(!saved)return false;
      turn=null;poses=saved;slot=issued=remote=at;generation=round;baseline=at;
      updater.rewind(at);
      for(const buffer of commands)buffer.clear();
      // An in-flight proof for a completed batch may arrive after the hold.
      // Only batches entirely before the shared cut remain eligible.
      for(const end of epochs.keys())if(end>at)epochs.delete(end);
      while(sentProofs.length && sentProofs.at(-1).slot>at)sentProofs.pop();
      proofs.clear();inputs=[];start=poses;first=at+1;earlyInputs.length=0;
      snapshots.clear();remember();return true;
    },
    draft(choice,ability,reaction,size,landing='continue'){
      const direction=held.x || held.z ? held : lastDirection;
      const sign=choice==='reverse'?-1:choice==='stop'?0:1;
      return {x:direction.x*sign,z:direction.z*sign,jump:ability==='jump' || ability==='input' && (held.jump || pulse),
        reaction,landing,length:size===1000?30:15};
    },
    turnStep(pair){
      const next=step(poses,components,pair),landed=poses.map((pose,index)=>pose.y>0 && next.next[index].y===0);
      poses=next.next;slot++;observed(pair);remember();
      if(turn){
        if(turn.played.commands.length>=30 || !validPair(pair,validInput))turn=null;
        else{
          turn.played.commands.push(pair.map(({x,z,jump})=>({x,z,jump})));
          if(next.contact)turn.contacts.push(slot);
        }
      }
      return {contact:next.contact,landed};
    },
    turnReceipt(){return poses.flatMap(snapshot);},
    recordDispute(batch,diagnosis){
      if(turn?.batch===batch)turn=null;
      if(batch)finish({...batch,status:'disputed',proof:replayPeerEpoch(batch),diagnosis});
    },
    finishTurn(batch){
      if(!turn || turn.batch!==batch)return;
      const {played,contacts}=turn;
      // A compatible history can end at the same pose even with a different
      // jump in flight. Only the actual steps of this turn can earn credit.
      if(!played.commands.length || slot!==played.first+played.commands.length-1 ||
          batch.first!==played.first || !Array.isArray(batch.commands) || batch.commands.length!==played.commands.length)return;
      for(const [i,pair] of played.commands.entries()){
        const supplied=batch.commands[i];
        if(!validPair(supplied,validInput) || pair.some((c,s)=>c.x!==supplied[s].x ||
            c.z!==supplied[s].z || c.jump!==supplied[s].jump))return;
      }
      const check=rationalizePeerEpoch(played,{end:poses.map(snapshot),contacts});
      if(check.status!=='verified')return;
      turn=null;confirmed=slot;hits+=contacts.length;
      finish({...played,status:'agreed',proof:check.replay});
    },
    turnStart(){
      const played=structuredClone({first:slot+1,start:poses,components,commands:[]});
      turn={played,batch:structuredClone(played),contacts:[]};
      return turn.batch;
    },
    prediction:updater.decision,proposePrediction:updater.propose,
    *predictions(draft){
      const origin=poses,at=slot,decision=updater.decision();
      for(const choice of new Set([draft.choice,'continue','reverse','stop'])){
        const plan=this.draft(choice,draft.ability,draft.reaction,draft.size,draft.landing);
        let forecast=origin,contact=false,landed=false;
        for(let i=0;i<150;i++){
          if(decision.revision!==updater.revision)return;
          const remoteCommand={x:0,z:0,...projectStrawman(decision,at+i+1),jump:false};
          const branch=reactionChoice('continue',contact,landed,plan);
          const input={...turnVector(plan.x,plan.z,branch),jump:plan.jump && i===0};
          const next=step(forecast,components,local===0?[input,remoteCommand]:[remoteCommand,input]);
          landed ||= forecast[local].y>0 && next.next[local].y===0;
          forecast=next.next;contact=contact||next.contact;
          if(i%5===4)yield {...forecast[local],choice,seconds:(i+1)/30};
        }
      }
    },
    // Still-unproved direct batches expire at resume. No old traffic may
    // grant credit once the new direct generation begins.
    resume(){
      turn=null;epochs.clear();proofs.clear();paused=false;pulse=false;baseline=slot;first=slot+1;issued=remote=slot;start=poses;inputs=[];
      for(const message of earlyInputs.splice(0))if(message.slot>slot)this.receive(message);},
    receive(m){
      if(paused && m.t==='proof'){recover(m);return;}
      if((m.generation??0)<generation)return;
      if(paused){
        if(generation && m.generation===generation && m.t==='input' && earlyInputs.length<12)earlyInputs.push(m);
        return;
      }
      if((m.generation??0)!==generation)throw Error('Peer race epoch changed.');
      if(m.t==='proof'){
        if(!Number.isSafeInteger(m.slot) || (m.slot-baseline)%30 || m.slot<=confirmed || m.slot>slot+30 ||
          proofs.has(m.slot) || !Array.isArray(m.end) || m.end.length!==2 || !Array.isArray(m.contacts) || m.contacts.length>30)
          throw new Error('Invalid peer race receipt.');
        proofs.set(m.slot,{end:m.end,contacts:m.contacts});agree(m.slot);return;
      }
      if(m.t!=='input' || m.slot!==remote+1 || m.slot>slot+12 || !validInput(m))throw new Error('Invalid peer race input.');
      remote=m.slot;commands[1-local].set(remote,{x:m.x,z:m.z,jump:m.jump});advance();
    },
    state:()=>({local:poses[local],remote:poses[1-local],slot,confirmed,hits,backlog:issued-slot})
  };
}

export function createPeerJournal(browser) {
  let opening;
  return (id,epoch)=>{
    if(!browser.indexedDB)return Promise.reject(new Error('Local replay storage unavailable.'));
    // Nearby peers reuse this writer across races. Share an active open,
    // but let the next receipt reopen after a failure or unexpected close.
    opening??=new Promise((resolve,reject)=>{
      const req=browser.indexedDB.open('backup-strats-peer-replays',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('epochs',{keyPath:['id','first']});
      req.onsuccess=()=>{
        const db=req.result;
        db.onclose=()=>{opening=null;};
        resolve(db);
      };
      req.onerror=()=>reject(req.error);
    }).catch(error=>{opening=null;throw error;});
    return opening.then(db=>new Promise((resolve,reject)=>{
      const tx=db.transaction('epochs','readwrite');tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
      tx.objectStore('epochs').put({id,...epoch});
    }));
  };
}
