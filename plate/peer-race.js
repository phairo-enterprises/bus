import {worldMove} from './session-motion-replay.js';
import {packClaimsContact} from './pack-contact.js';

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
      poses=step(poses,components,pair).next;inputs.push(pair);
      if(inputs.length===30){
        if(epochs.size>=5)throw new Error('Peer race confirmation timed out.');
        const batch={first,start,components,commands:inputs},proof=replayPeerEpoch(batch);
        epochs.set(slot,batch);send({t:'proof',slot,...proof});agree(slot);
        first=slot+1;start=poses;inputs=[];
      }
    }
  }
  return {
    input(value){pulse ||= Boolean(value.jump&&!held.jump);held={x:value.x||0,z:value.z||0,jump:!!value.jump};},
    tick(){if(issued-slot>=8)return;const command={x:held.x,z:held.z,jump:pulse};pulse=false;
      commands[local].set(++issued,command);send({t:'input',slot:issued,...command});advance();},
    receive(m){
      if(m.t==='proof'){
        if(!Number.isSafeInteger(m.slot) || m.slot%30 || m.slot<=confirmed || m.slot>slot+30 ||
          proofs.has(m.slot) || !Array.isArray(m.end) || m.end.length!==2 || !Array.isArray(m.contacts) || m.contacts.length>30)
          throw new Error('Invalid peer race receipt.');
        proofs.set(m.slot,{end:m.end,contacts:m.contacts});agree(m.slot);return;
      }
      if(m.t!=='input' || m.slot!==remote+1 || m.slot>slot+12 || !validInput(m))throw new Error('Invalid peer race input.');
      remote=m.slot;commands[1-local].set(remote,{x:m.x,z:m.z,jump:m.jump});advance();
    },
    state:()=>({local:poses[local],remote:poses[1-local],slot,confirmed,hits})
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
