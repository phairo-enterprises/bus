import {worldMove} from './session-motion-replay.js';
import {packClaimsContact} from './pack-contact.js';
import {reactionChoice,turnVector,peerRewindSlots} from './strawman-turn.js';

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
// Both participants replay the same two ordered input streams from the
// agreed rendezvous. Only matching independently computed epochs count.
export function createPeerRace(anchor,initiator,send,finish) {
  const local=initiator?0:1,commands=[new Map(),new Map()],proofs=new Map(),epochs=new Map();
  const components=anchor.map(a=>a.component);
  let poses=anchor.map(a=>({...a.pose})),start=poses,inputs=[],first=1,slot=0,issued=0,remote=0,confirmed=0,hits=0;
  let held={x:0,z:0,jump:false},pulse=false;
  let generation=0,baseline=0,paused=false,lastDirection={x:0,z:0};
  const snapshots=new Map([[0,poses]]),earlyInputs=[];
  let lastPair=[{x:0,z:0,jump:false},{x:0,z:0,jump:false}];
  function remember() {
    snapshots.set(slot,poses);
    if(snapshots.size>peerRewindSlots)snapshots.delete(snapshots.keys().next().value);
  }
  function agree(id) {
    const batch=epochs.get(id),proof=proofs.get(id);
    if(!batch || !proof)return;
    const replay=replayPeerEpoch(batch);
    if(JSON.stringify(replay)!==JSON.stringify(proof)){
      finish({...batch,status:'disputed',proof:replay,peerProof:proof});
      throw new Error('Peer race replay disagreed. The disputed epoch is retained locally.');
    }
    hits+=replay.contacts.length;confirmed=id;
    finish({...batch,status:'agreed',proof:replay});epochs.delete(id);proofs.delete(id);
  }
  function advance() {
    while(commands[0].has(slot+1) && commands[1].has(slot+1)){
      slot++;
      const pair=commands.map(buffer=>{const c=buffer.get(slot);buffer.delete(slot);return c;});
      poses=step(poses,components,pair).next;lastPair=pair;remember();inputs.push(pair);
      if(inputs.length===30){
        if(epochs.size>=5)throw new Error('Peer race confirmation timed out.');
        const batch={first,start,components,commands:inputs},proof=replayPeerEpoch(batch);
        epochs.set(slot,batch);send({t:'proof',slot,...(generation?{generation}:{}),...proof});agree(slot);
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
    seam(at,round){
      const saved=snapshots.get(at);
      if(!saved)return false;
      poses=saved;slot=issued=remote=at;generation=round;baseline=at;
      for(const buffer of commands)buffer.clear();
      proofs.clear();epochs.clear();inputs=[];start=poses;first=at+1;earlyInputs.length=0;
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
      poses=next.next;lastPair=pair;slot++;remember();return {contact:next.contact,landed};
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
    *predictions(draft){
      const origin=poses, remoteCommand={...lastPair[1-local],jump:false};
      for(const choice of new Set([draft.choice,'continue','reverse','stop'])){
        const plan=this.draft(choice,draft.ability,draft.reaction,draft.size,draft.landing);
        let forecast=origin,contact=false,landed=false;
        for(let i=0;i<150;i++){
          const branch=reactionChoice('continue',contact,landed,plan);
          const input={...turnVector(plan.x,plan.z,branch),jump:plan.jump && i===0};
          const next=step(forecast,components,local===0?[input,remoteCommand]:[remoteCommand,input]);
          landed ||= forecast[local].y>0 && next.next[local].y===0;
          forecast=next.next;contact=contact||next.contact;
          if(i%5===4)yield {...forecast[local],choice,seconds:(i+1)/30};
        }
      }
    },
    resume(){paused=false;pulse=false;baseline=slot;first=slot+1;issued=remote=slot;start=poses;inputs=[];
      for(const message of earlyInputs.splice(0))if(message.slot>slot)this.receive(message);},
    receive(m){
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
