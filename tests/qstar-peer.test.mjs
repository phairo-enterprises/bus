import test from 'node:test';
import assert from 'node:assert/strict';
import {createQStarPeer,verifyQStarLink} from '../plate/qstar-peer.js';

async function group(){
  const venueId=crypto.randomUUID(),time={value:10000},peers=[],pending=[];
  const options={venueId,now:()=>time.value};
  const make=(name,extra)=>createQStarPeer({...options,name,...extra});
  for(const name of ['Rosa','Milo','Ari'])peers.push(await make(name));
  async function wire(a,b){
    await a.connect(b.id,p=>pending.push([b,a.id,p]));
    await b.connect(a.id,p=>pending.push([a,b.id,p]));
  }
  async function drain(){
    while(pending.length){
      const [to,from,packet]=pending.shift();
      await to.receive(from,packet);
    }
  }
  for(let i=0;i<peers.length;i++)for(let j=i+1;j<peers.length;j++)await wire(peers[i],peers[j]);
  await drain();
  async function tick(active=peers){
    time.value+=10;
    for(const peer of active){await peer.tick();await drain();}
  }
  await tick();
  const get=id=>peers.find(p=>p.id===id);
  const leader=get(peers[0].state().leader);
  assert(leader);assert(peers.every(p=>p.state().leader===leader.id));
  return {peers,get,leader,time,drain,tick,make,wire,venueId};
}
const roomTask=(peer,id)=>peer.state().tasks.find(t=>t.id===id);

async function timedOffer(op){
  const {leader:requester,get,drain,make,time}=await group();
  const task=await requester.create('Check offer clock');await drain();
  await requester.tick();await drain();
  const {to,token,expiresAt}=roomTask(requester,task).offer,driver=get(to);
  if(op==='confirm'){
    time.value+=10;
    await driver.accept(task,token);await drain();
  }
  const actor=op==='confirm'?requester:driver,journal=actor.snapshot();
  await actor.close();
  const resume=now=>make(actor.name,{identity:actor.identity,journal,now});
  return {resume,task,token,start:time.value,expiresAt,count:journal.length};
}

for(const op of ['accept','decline','confirm']){
  test('Q-Star '+op+' refuses a clock earlier than its prerequisite without signing',async()=>{
    const {resume,task,token,start,expiresAt,count}=await timedOffer(op);
    let clock=start-1;
    const peer=await resume(()=>clock);
    await assert.rejects(peer[op](task,token));
    assert.equal(peer.snapshot().length,count);
    clock=expiresAt;
    await assert.rejects(peer[op](task,token));
    assert.equal(peer.snapshot().length,count);
    clock=start;
    await peer[op](task,token);
    assert.equal(roomTask(peer,task).status,{accept:'accepted',decline:'open',confirm:'committing'}[op]);
  });

  test('Q-Star '+op+' signs at the instant validated before expiry',async()=>{
    const {resume,task,token,expiresAt}=await timedOffer(op);
    let clock=expiresAt-1;
    const peer=await resume(()=>clock++);
    await peer[op](task,token);
    const last=peer.snapshot().at(-1).body;
    assert.equal(last.at,expiresAt-1);
    assert.equal(last.op,op==='confirm'?'assign':op);
    assert.equal(roomTask(peer,task).history.at(-1).op,last.op);
  });
}

test('one sequencer routes one live offer, requester confirms its token, independent replica anchors physical assignment',async()=>{
  const {peers,get,leader,drain,tick,make,wire}=await group();
  const requester=peers.find(p=>p!==leader);
  const task=await requester.create('Collect a pickup');await drain();await tick();
  const offer=roomTask(requester,task).offer;
  const driver=get(offer.to),other=peers.find(p=>p!==driver && p!==requester);
  await assert.rejects(other.accept(task,offer.token));
  await assert.rejects(driver.accept(task,crypto.randomUUID()));
  await driver.accept(task,offer.token);await drain();
  assert.equal(roomTask(requester,task).status,'accepted');
  await assert.rejects(driver.confirm(task,offer.token));
  await assert.rejects(requester.confirm(task,crypto.randomUUID()));
  await requester.confirm(task,offer.token);
  assert.equal(roomTask(requester,task).status,'committing');
  assert.equal(roomTask(requester,task).owner,null);
  await drain();await tick();
  assert(peers.every(p=>roomTask(p,task).owner===driver.id));
  await assert.rejects(other.complete(task,'Unassigned completion'));
  await driver.progress(task,'At the pickup counter');await drain();
  await driver.complete(task,'Collection confirmed');await drain();
  assert(peers.every(p=>roomTask(p,task).status==='complete'));
  const saved=requester.snapshot(),restored=await make(requester.name,{identity:requester.identity,journal:saved});
  assert.equal(restored.id,requester.id);
  assert.equal(roomTask(restored,task).owner,driver.id);
  await assert.rejects(restored.confirm(task,offer.token));
  const forged=structuredClone(saved.find(e=>e.body.op==='complete'));
  forged.body.note='Forged';forged.body.id=crypto.randomUUID();
  await wire(restored,other);await drain();
  await restored.receive(other.id,{kind:'event',entry:forged});
  assert(!restored.snapshot().some(e=>e.body.id===forged.body.id));
});

test('expired offers rotate, escaped leaders leave one successor with retained progressing tasks',async()=>{
  const {peers,get,leader,time,drain,tick}=await group();
  const members=peers.filter(p=>p!==leader),[requester]=members;
  const task=await requester.create('Pickup with acceptance');await drain();await tick();
  const first=roomTask(requester,task).offer;
  // Advance the shared fixture clock and refresh heartbeats before routing.
  for(let i=0;i<31;i++){time.value+=1000;await tick();}
  const second=roomTask(requester,task).offer;
  assert(second);assert.notEqual(second.token,first.token);assert.notEqual(second.to,first.to);
  await assert.rejects(get(first.to).accept(task,first.token));
  await get(second.to).accept(task,second.token);await drain();
  await requester.confirm(task,second.token);await drain();await tick();
  const before=requester.state().epoch;
  for(const peer of members)await peer.disconnect(leader.id);
  await leader.close();
  for(let i=0;i<4;i++)await tick(members);
  assert(members.every(p=>p.state().leader===members[0].state().leader));
  assert.notEqual(members[0].state().leader,leader.id);assert(members[0].state().epoch>before);
  assert(members.every(p=>roomTask(p,task).owner===second.to));
  const another=await requester.create('Cancellable pickup');await drain();await tick(members);
  await requester.cancel(another);await drain();
  assert(members.every(p=>roomTask(p,another).status==='cancelled'));
});

test('disconnect, journal persistence failure and a different venue cannot forge an assignment or link',async()=>{
  const {peers,venueId,make}=await group();
  const message={nonce:crypto.randomUUID(),sdp:'Sample fixture'};
  const signature=await peers[0].signLink(message);
  assert(await verifyQStarLink(venueId,peers[0].id,message,signature));
  assert(!await verifyQStarLink(crypto.randomUUID(),peers[0].id,message,signature));
  assert(!await verifyQStarLink(venueId,peers[0].id,{...message,sdp:'Changed'},signature));
  const peer=await make('Save fault',{persist:async()=>{throw Error('Storage unavailable');}});
  await assert.rejects(peer.create('Must remain uncommitted'),/Storage/);
  assert.equal(peer.snapshot().length,0);
});
