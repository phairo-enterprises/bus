import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import {IDBFactory} from 'fake-indexeddb';
import {createQStarPeer} from '../plate/qstar-peer.js';
import {encodeQStarArchive,readQStarArchive} from '../plate/qstar-archive.js';

// Separate module instances stand in for tabs sharing the same store and Web Locks.
async function fixture(t){
  const original=Object.getOwnPropertyDescriptor(navigator,'locks'),factory=globalThis.indexedDB;
  globalThis.indexedDB=new IDBFactory();
  const held=new Set(),tabs=[];
  Object.defineProperty(navigator,'locks',{configurable:true,value:{
    async request(name,options,callback){
      assert.equal(options.ifAvailable,true);
      if(held.has(name))return callback(null);
      held.add(name);
      try{return await callback({name});}finally{held.delete(name);}
    }
  }});
  t.mock.method(globalThis,'setInterval',()=>undefined);
  t.after(async()=>{
    for(const tab of tabs)await tab.currentPickupGroup()?.leave();
    globalThis.indexedDB=factory;
    if(original)Object.defineProperty(navigator,'locks',original);
    else delete navigator.locks;
    assert.equal(held.size,0);
  });
  async function tab(){
    const session=await import('../plate/qstar-group-session.js?journal='+crypto.randomUUID());
    tabs.push(session);
    return session;
  }
  return {id:crypto.randomUUID(),held,tab,...await tab()};
}

async function database(version){
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('max.qstar.venues',version);
    request.onupgradeneeded=()=>request.result.createObjectStore('venues',{keyPath:'id'});
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
}
async function access(store,operation,version){
  const db=await database(version);
  try{
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction(store,'readwrite'),request=operation(tx.objectStore(store));
      tx.oncomplete=()=>resolve(request.result);
      tx.onabort=()=>reject(tx.error);
    });
  }finally{db.close();}
}
function abortAfterSuccess(t,method,store){
  const original=IDBObjectStore.prototype[method];
  let aborted=0;
  const failure=t.mock.method(IDBObjectStore.prototype,method,function(...args){
    const request=original.apply(this,args);
    if(this.name===store)request.addEventListener('success',()=>{aborted++;this.transaction.abort();});
    return request;
  });
  return ()=>{failure.mock.restore();assert.equal(aborted,1);};
}

test('interrupted receipt resumes from durable IDs and archives exactly the verified prefix',async t=>{
  const {id,openPickupGroup,currentPickupGroup}=await fixture(t);
  const source=await createQStarPeer({venueId:id,name:'Ari'});
  for(let i=0;i<85;i++)await source.create('Parcel '+i);
  const original=source.snapshot(),network=[],payloads=[],receipts=[];
  const put=IDBObjectStore.prototype.put;
  const failure=t.mock.method(IDBObjectStore.prototype,'put',function(row,...args){
    const request=put.call(this,row,...args);
    if(this.name==='heads' && row.length===16)
      request.addEventListener('success',()=>this.transaction.abort());
    return request;
  });
  async function wire(){
    const {peer}=await openPickupGroup(id,'Kitchen','Rae');
    await source.connect(peer.id,packet=>network.push([peer,source.id,packet]));
    await peer.connect(source.id,packet=>network.push([source,peer.id,packet]));
    return peer;
  }
  async function drain(){
    let budget=100;
    while(network.length){
      assert(--budget>0);
      const [peer,from,packet]=network.shift();
      if(packet.kind==='batch')payloads.push(...packet.entries);
      if(packet.kind==='missing' && !packet.ids.length)receipts.push(packet.start);
      await peer.receive(from,packet);
    }
  }
  const first=await wire();
  await assert.rejects(drain(),/transaction failed/);
  failure.mock.restore();
  assert.deepEqual(receipts,[]);
  const retained=await readQStarArchive(await encodeQStarArchive(first));
  assert.deepEqual(retained.events,original.slice(0,15));
  await source.disconnect(first.id);
  await currentPickupGroup().leave();
  network.length=payloads.length=0;
  const second=await wire();
  assert.equal(second.id,first.id);
  assert.deepEqual(second.snapshot(),retained.events);
  await drain();
  assert.deepEqual(payloads,original.slice(15));
  await currentPickupGroup().leave();
  const reopened=await openPickupGroup(id,'Kitchen','Rae');
  assert.deepEqual(reopened.peer.snapshot(),original);
  assert.deepEqual((await readQStarArchive(await encodeQStarArchive(reopened.peer))).events,original);
  await source.close();
});

test('verified v1 migration rolls back as a unit, retries with the original identity and preserves order',async t=>{
  const {id,held,openPickupGroup,savedPickupGroups}=await fixture(t);
  const peer=await createQStarPeer({venueId:id,name:'Rey'});
  const task=await peer.create('Counter');
  await peer.cancel(task);
  const journal=peer.snapshot(),venue={id,name:peer.name,label:'Shop'};
  await access('venues',s=>s.add({...venue,identity:peer.identity,journal}),1);
  assert.deepEqual(await savedPickupGroups(),[venue]);
  const restore=abortAfterSuccess(t,'add','events');
  await assert.rejects(openPickupGroup(id,'Changed','Sam'),/transaction failed/);
  restore();
  assert.equal(held.size,0);
  assert.deepEqual((await access('venues',s=>s.get(id))).journal,journal);
  for(const store of ['events','heads'])assert.equal(await access(store,s=>s.count()),0);
  const group=await openPickupGroup(id,'Changed','Sam');
  assert.equal(group.peer.id,peer.id);
  assert.equal(group.peer.state().tasks[0].status,'cancelled');
  assert.deepEqual(group.peer.snapshot(),journal);
  assert.equal('journal' in await access('venues',s=>s.get(id)),false);
  const next=await group.peer.create('Desk');
  await group.leave();
  const reopened=await openPickupGroup(id,'Changed','Sam');
  assert.equal(reopened.peer.id,peer.id);
  assert.deepEqual(reopened.peer.snapshot(),group.peer.snapshot());
  assert.equal(reopened.peer.snapshot().at(-1).body.id,next);
  assert.deepEqual(await savedPickupGroups(),[venue]);
});

test('invalid signed legacy history remains intact and does not block independent venues',async t=>{
  const {id,held,openPickupGroup}=await fixture(t);
  const peer=await createQStarPeer({venueId:id,name:'Lee'});
  await peer.create('Counter');
  const journal=peer.snapshot();
  journal[0].body.title='Edited';
  await access('venues',s=>s.add({id,name:peer.name,label:'Shop',identity:peer.identity,journal}),1);
  await assert.rejects(openPickupGroup(id,'Shop','Lee'),/verification/);
  assert.deepEqual((await access('venues',s=>s.get(id))).journal,journal);
  assert.equal(held.size,0);
  const other=await openPickupGroup(crypto.randomUUID(),'Station','Dee');
  assert.deepEqual(other.peer.snapshot(),[]);
});

test('steady-state writes add one signed row and one small head per event, without journal reads or identity rewrites',async t=>{
  const {id,openPickupGroup}=await fixture(t);
  const {peer}=await openPickupGroup(id,'Kitchen','Jo');
  const methods=['add','put','get','getAll'],operations=[];
  for(const method of methods){
    const original=IDBObjectStore.prototype[method];
    t.mock.method(IDBObjectStore.prototype,method,function(...args){
      operations.push([method,this.name,args[0]]);
      return original.apply(this,args);
    });
  }
  const ids=await Promise.all(Array.from({length:40},(_,i)=>peer.create('Parcel '+i)));
  const rows=operations.filter(([op,store])=>op==='add' && store==='events').map(([, ,row])=>row);
  assert.equal(operations.length,3*ids.length);
  assert.deepEqual(rows.map(row=>row.entry.body.id),ids);
  assert.deepEqual(rows.map(row=>row.position),ids.map((_,i)=>i));
  assert.equal(operations.filter(([op,store])=>op==='get' && store==='heads').length,ids.length);
  assert.deepEqual(operations.filter(([op,store])=>op==='put' && store==='heads').map(([, ,head])=>head),
    ids.map((_,i)=>({id,participant:peer.id,length:i+1})));
});

test('an aborted append never broadcasts or changes admitted state and the next write survives reopening',async t=>{
  const {id,openPickupGroup}=await fixture(t);
  const group=await openPickupGroup(id,'Cafe','Lou'),packets=[];
  const remote=await createQStarPeer({venueId:id,name:'Nia'});
  const peer=group.peer;
  await peer.connect(remote.id,packet=>packets.push(packet));
  await peer.receive(remote.id,{kind:'presence',name:remote.name,head:0});
  const task=await peer.create('First');
  const saved=peer.snapshot(),revision=group.revision;
  packets.length=0;
  const restore=abortAfterSuccess(t,'put','heads');
  await assert.rejects(peer.cancel(task),/transaction failed/);
  restore();
  assert.deepEqual(peer.snapshot(),saved);
  assert.equal(group.revision,revision);
  assert.deepEqual(packets,[]);
  assert.equal(await access('events',s=>s.count()),1);
  assert.equal((await access('heads',s=>s.get(id))).length,1);
  await peer.cancel(task);
  assert(packets.some(packet=>packet.kind==='event' && packet.entry.body.op==='cancel'));
  await group.leave();
  const reopened=await openPickupGroup(id,'Cafe','Lou');
  assert.deepEqual(reopened.peer.snapshot(),peer.snapshot());
  assert.equal(reopened.peer.state().tasks[0].status,'cancelled');
});

test('received events survive a failed transaction, retry and duplicate delivery without double admission',async t=>{
  const {id,openPickupGroup}=await fixture(t);
  const {peer}=await openPickupGroup(id,'Cafe','Lou');
  const remote=await createQStarPeer({venueId:id,name:'Ada'});
  await remote.create('Incoming');
  await peer.connect(remote.id,()=>{});
  await peer.receive(remote.id,{kind:'presence',name:remote.name,head:1});
  const deliver=()=>peer.receive(remote.id,{kind:'event',entry:remote.snapshot()[0]});
  const restore=abortAfterSuccess(t,'put','heads');
  await assert.rejects(deliver(),/transaction failed/);
  restore();
  assert.deepEqual(peer.snapshot(),[]);
  await deliver();await deliver();
  assert.deepEqual(peer.snapshot(),remote.snapshot());
  assert.equal(await access('events',s=>s.count()),1);
});

test('the venue lock covers pending writes and stale leave callbacks cannot release a newer session',async t=>{
  const {id,tab,held,openPickupGroup,currentPickupGroup}=await fixture(t);
  const second=await tab(),args=[id,'Depot','Sal'];
  const first=await openPickupGroup(...args);
  await assert.rejects(second.openPickupGroup(...args),/another tab/);
  const pending=first.peer.create('Last parcel');
  const closing=first.leave();
  assert.equal(currentPickupGroup(),null);
  await assert.rejects(openPickupGroup(...args),/Leave/);
  await closing;
  const task=await pending;
  assert.equal(held.size,0);
  const next=await openPickupGroup(...args);
  await first.leave();
  assert.equal(currentPickupGroup(),next);
  await assert.rejects(second.openPickupGroup(...args),/another tab/);
  await next.leave();
  const group=await second.openPickupGroup(...args);
  assert.equal(group.peer.id,first.peer.id);
  assert.equal(group.peer.state().tasks[0].id,task);
  await assert.rejects(first.peer.create('Late parcel'),/closed/);
});

test('a damaged journal cannot reopen as shorter history or reset the requester identity',async t=>{
  const {id,openPickupGroup}=await fixture(t);
  const group=await openPickupGroup(id,'Cafe','Mo');
  await group.peer.create('First');
  await group.leave();
  await access('events',s=>s.delete([id,0]));
  await assert.rejects(openPickupGroup(id,'Cafe','Mo'),/incomplete/);
  assert.equal((await access('heads',s=>s.get(id))).participant,group.peer.id);
});

test('a stale participant or append position stops a write before the retained journal changes',async t=>{
  const {id,openPickupGroup}=await fixture(t);
  const {peer}=await openPickupGroup(id,'Depot','May');
  await peer.create('Admitted');
  const before=peer.snapshot(),head=await access('heads',s=>s.get(id));
  for(const patch of [{participant:'replaced'},{length:2}]){
    await access('heads',s=>s.put({...head,...patch}));
    await assert.rejects(peer.create('Stale'),/history changed/);
    assert.deepEqual(peer.snapshot(),before);
    assert.equal(await access('events',s=>s.count()),1);
  }
});
