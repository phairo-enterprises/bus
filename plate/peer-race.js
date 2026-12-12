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
export function replayPeerEpoch(epoch) {
  if(!epoch || !Array.isArray(epoch.commands) || epoch.commands.length>30)return null;
  let poses=epoch.start, contacts=[];
  for(const [i,inputs] of epoch.commands.entries()){
    if(!Array.isArray(inputs) || inputs.length!==2 || !inputs.every(validInput))return null;
    const {next,contact}=step(poses,epoch.components,inputs);poses=next;
    if(contact)contacts.push(epoch.first+i);
  }
  return {end:poses.map(snapshot),contacts};
}

// Rationalize a retained receipt, including a sparse copy missing at most
// two individual inputs. Enumerate the admitted alphabet, not just the most
// likely Strawman explanation. Compatible completions never earn agreement.
const alphabet=[];
for(const x of [-1,0,1])for(const z of [-1,0,1])for(const jump of [false,true])alphabet.push({x,z,jump});
export function rationalizePeerEpoch(epoch,proof){
  const pair=a=>Array.isArray(a) && a.length===2;
  if(!Number.isSafeInteger(epoch?.first) || epoch.first<1 ||
    !pair(epoch.start) || !epoch.start.every(p=>p && snapshot(p).every(Number.isSafeInteger)) ||
    !pair(epoch.components) || !epoch.components.every(c=>c && [c.speed,c.jump,c.gravity].every(Number.isSafeInteger)) ||
    !Array.isArray(epoch.commands) || !epoch.commands.length || epoch.commands.length>30 ||
    !pair(proof?.end) || !proof.end.every(row=>Array.isArray(row) && row.length===4 && row.every(Number.isSafeInteger)) ||
    !Array.isArray(proof.contacts) || proof.contacts.length>epoch.commands.length || !proof.contacts.every(Number.isSafeInteger))
    return {status:'invalid'};
  const missing=[],commands=[];
  for(const [index,row] of epoch.commands.entries()){
    if(!pair(row))return {status:'invalid'};
    commands.push(row.slice());
    for(const [seat,input] of row.entries()){
      if(input===null)missing.push({index,seat});
      else if(!validInput(input))return {status:'invalid'};
    }
  }
  if(missing.length>2)return {status:'unknown',missing:missing.length};
  const expected=JSON.stringify({end:proof.end,contacts:proof.contacts});
  const count=alphabet.length**missing.length;
  let matches=0,inferred;
  for(let n=0;n<count;n++){
    let code=n;
    for(const {index,seat} of missing){
      commands[index][seat]=alphabet[code%alphabet.length];
      code=Math.floor(code/alphabet.length);
    }
    const replay=replayPeerEpoch({...epoch,commands});
    const match=JSON.stringify(replay)===expected;
    if(!missing.length)return {status:match?'verified':'mismatch',replay};
    if(!match)continue;
    if(++matches===1)inferred=missing.map(({index,seat})=>({slot:epoch.first+index,seat,input:{...commands[index][seat]}}));
    else return {status:'ambiguous'};
  }
  return matches?{status:'compatible',inferred}:{status:'mismatch'};
}
// Both participants replay the same two ordered input streams from the
// agreed rendezvous. Only matching independently computed epochs count.
export function createPeerRace(anchor,initiator,send,finish) {
  const local=initiator?0:1,commands=[new Map(),new Map()],proofs=new Map(),epochs=new Map();
  const components=anchor.map(a=>a.component);
  let poses=anchor.map(a=>({...a.pose})),start=poses,inputs=[],first=1,slot=0,issued=0,remote=0,confirmed=0,hits=0;
  let held={x:0,z:0,jump:false},pulse=false;
  let generation=0,baseline=0,paused=false,lastDirection={x:0,z:0};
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
      poses=saved;slot=issued=remote=at;generation=round;baseline=at;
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
      poses=next.next;slot++;observed(pair);remember();return {contact:next.contact,landed};
    },
    turnReceipt(){return poses.flatMap(snapshot);},
    recordDispute(batch,diagnosis){
      if(batch)finish({...batch,status:'disputed',proof:replayPeerEpoch(batch),diagnosis});
    },
    finishTurn(batch){
      const replay=replayPeerEpoch(batch);
      if(replay){confirmed=slot;hits+=replay.contacts.length;finish({...batch,status:'agreed',proof:replay});}
    },
    turnStart(){return {first:slot+1,start:poses,components,commands:[]};},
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
      epochs.clear();proofs.clear();paused=false;pulse=false;baseline=slot;first=slot+1;issued=remote=slot;start=poses;inputs=[];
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
    opening??=new Promise((resolve,reject)=>{
      const req=browser.indexedDB.open('backup-strats-peer-replays',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('epochs',{keyPath:['id','first']});
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
    });
    return opening.then(db=>new Promise((resolve,reject)=>{
      const tx=db.transaction('epochs','readwrite');tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
      tx.objectStore('epochs').put({id,...epoch});
    }));
  };
}
