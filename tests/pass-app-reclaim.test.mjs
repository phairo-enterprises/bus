import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBObjectStore} from 'fake-indexeddb';
import 'fake-indexeddb/auto';
import * as trail from '../plate/comma-trail-store.js';
import {readDriveObservations,retainDriveObservations} from '../plate/pass-app-observations.js';
import {exportDrivingObservations,exportDrivingReplay} from '../plate/comma-replay-client.js';
import {fitReplayPage} from '../plate/character-path-replay.js';

function input(id,start=0,count=4,segment=1) {
  const trip=id.repeat(16);
  const samples=Array.from({length:count},(_,i)=>({
    tMs:100*(start+i),xMm:100*(start+i),yMm:0,zMm:0,yawMrad:0
  }));
  return {trip,segment,schema:'wf.comma.trail.v1',start,samples};
}
const list=async row=>(await trail.listTrailSegments()).find(r=>r.trip===row.trip && r.segment===row.segment);
const pages=({trip,segment})=>trail.readReplayPages(trip,segment,0,512);

async function useStore(name,table,work) {
  const db=await new Promise((resolve,reject)=>{
    const req=indexedDB.open(name);
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
  try {
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction(table,'readwrite'),request=work(tx.objectStore(table));
      tx.oncomplete=()=>resolve(request.result);tx.onabort=()=>reject(tx.error);
    });
  } finally {db.close();}
}
const count=row=>useStore('wf-comma-trails','pages',store=>store.count(
  IDBKeyRange.bound([row.trip,row.segment,0],[row.trip,row.segment,0xffffffff])));
const reclaim=row=>{
  assert.equal(typeof trail.reclaimDriveFit,'function','the existing replay store needs a verified fit reclamation operation');
  return trail.reclaimDriveFit(row);
};

test('reclaim only the chosen fit, retain original export and reconstruct the same sealed pages in bounded reads',async t=>{
  const a=input('71',0,512),b=input('71',512,17),other=input('71',0,4,2);
  await trail.appendTrailChunk(a);
  const row=await trail.appendTrailChunk(b);
  const second=await trail.appendTrailChunk(other);
  const before=(await exportDrivingReplay([row,second])).blob;
  const raw=(await exportDrivingObservations(row.trip)).blob;
  const reads=[],read=IDBObjectStore.prototype.getAll;
  t.mock.method(IDBObjectStore.prototype,'getAll',function(...args){
    if(this.name==='samples')reads.push(args[1]);
    return read.apply(this,args);
  });
  await reclaim(row);
  assert.equal(await count(row),0);
  assert.equal(await count(second),1);
  assert.ok((await list(row)).reclaimed);
  assert.ok(reads.length>=2 && reads.every(n=>n>0 && n<=512));
  assert.deepEqual(await (await exportDrivingObservations(row.trip)).blob.arrayBuffer(),await raw.arrayBuffer());
  const tail=await trail.readReplayPages(row.trip,row.segment,528,1);
  assert.equal(tail[0].start,528);
  assert.equal(await count(row),34);
  assert.equal((await list(row)).reclaimed,undefined);
  assert.deepEqual(await (await exportDrivingReplay([row,second])).blob.arrayBuffer(),await before.arrayBuffer());
});

test('an imported replay stays protected even beside matching observations',async()=>{
  const chunk=input('72'),{trip,segment,samples}=chunk;
  await retainDriveObservations([chunk],'Independent observation archive');
  const row=await trail.appendReplayPage({schema:'wf.max.replay.page.v1',trip,segment,start:0,artifact:fitReplayPage(samples)});
  const original=await pages(row);
  await assert.rejects(reclaim(row),/protected|imported/i);
  assert.deepEqual(await pages(row),original);
  assert.equal(await count(row),1);
});

test('an obsolete segment, changed primary, and a closed visit cannot remove an existing fit',async()=>{
  const a=input('73'),first=await trail.appendTrailChunk(a);
  const row=await trail.appendTrailChunk(input('73',4,2));
  const original=await pages(row);
  await assert.rejects(reclaim(first),/changed|reopen/i);
  await assert.rejects(trail.reclaimDriveFit(row,()=>false),/closed/i);
  const [source]=await readDriveObservations(row.trip,row.segment,1,1);
  source.point.xMm++;
  await useStore('max.passapp.observations','samples',s=>s.put(source,[row.trip,row.segment,1]));
  await assert.rejects(reclaim(row),/original|revision|protected/i);
  assert.deepEqual(await pages(row),original);
  assert.equal(await count(row),1);
});

test('a source change after reclamation cannot silently create a different replay',async()=>{
  const row=await trail.appendTrailChunk(input('74'));
  const [source]=await readDriveObservations(row.trip,row.segment,2,1);
  await reclaim(row);
  const put=value=>useStore('max.passapp.observations','samples',s=>s.put(value,[row.trip,row.segment,2]));
  await put({...source,point:{...source.point,xMm:source.point.xMm+1}});
  await assert.rejects(pages(row),/source|original|revision/i);
  assert.equal(await count(row),0);
  assert.ok((await list(row)).reclaimed);
  await put(source);
  assert.equal((await pages(row)).length,1);
  assert.equal((await list(row)).replayHash,row.replayHash);
});

test('an interrupted reclamation rolls the page removal and marker back together',async t=>{
  const row=await trail.appendTrailChunk(input('75',0,20));
  const before=await pages(row),remove=IDBObjectStore.prototype.delete;
  t.mock.method(IDBObjectStore.prototype,'delete',function(...args){
    const request=remove.apply(this,args);
    if(this.name==='pages')request.addEventListener('success',()=>this.transaction.abort());
    return request;
  });
  await assert.rejects(reclaim(row),/abort|interrupted/i);
  assert.equal(await count(row),2);
  assert.deepEqual(await pages(row),before);
  assert.equal((await list(row)).reclaimed,undefined);
});

test('a changed receipt prevents rebuilding even when the motion and fitted trajectory are identical',async()=>{
  const row=await trail.appendTrailChunk(input('78'));
  const [source]=await readDriveObservations(row.trip,row.segment,1,1);
  await reclaim(row);
  const telemetry={gear:'drive',standstill:false,pitchMrad:0,speedMmps:1000};
  const altered={...source,point:{...source.point,telemetry}};
  await useStore('max.passapp.observations','samples',s=>s.put(altered,[row.trip,row.segment,1]));
  await assert.rejects(pages(row),/source|revision/i);
  assert.ok((await list(row)).reclaimed);
  assert.equal(await count(row),0);
});

test('reopening after interruption in the final rebuild block verifies every page before the next append',async t=>{
  await trail.appendTrailChunk(input('79',0,512));
  const row=await trail.appendTrailChunk(input('79',512,5));
  const before=await pages(row);
  await reclaim(row);
  const put=IDBObjectStore.prototype.put;
  const fault=t.mock.method(IDBObjectStore.prototype,'put',function(...args){
    const request=put.apply(this,args);
    if(this.name==='pages' && args[1][2]===32)
      request.addEventListener('success',()=>this.transaction.abort());
    return request;
  });
  await assert.rejects(pages(row),/abort|interrupted/i);
  assert.ok((await list(row)).reclaimed);
  fault.mock.restore();
  const extended=await trail.appendTrailChunk(input('79',517,3));
  assert.equal(extended.next,520);
  assert.deepEqual(await pages(row),before);
  assert.equal((await list(row)).reclaimed,undefined);
  assert.equal(await count(row),33);
});

test('a different component proof cannot activate a reclaimed segment',async()=>{
  const row=await trail.appendTrailChunk(input('7a'));
  await reclaim(row);
  const removed=await list(row);
  removed.reclaimed.proofs[0]='0'.repeat(64);
  await useStore('wf-comma-trails','segments',s=>s.put(removed));
  await assert.rejects(pages(row),/component revision/);
  assert.ok((await list(row)).reclaimed);
  assert.equal(await count(row),0);
});
