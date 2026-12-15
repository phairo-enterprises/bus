import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import {IDBObjectStore} from 'fake-indexeddb';
import {appendTrailChunk,listTrailSegments,readReplayPages} from '../plate/comma-trail-store.js';
import {listDriveObservations,readDriveObservations} from '../plate/pass-app-observations.js';
import {receivePairedDrive} from '../plate/comma-trail-panel.js';
import {readSavedDrive} from '../plate/pass-app-trail-load.js';
import {createSavedTrailRecord} from '../plate/pass-app-trail-record.js';

const slice=(trip,start,count,segment=0)=>({
  schema:'wf.comma.trail.v1',trip,segment,start,timeOrigin:{kind:'elapsed',id:'local-01'},
  samples:Array.from({length:count},(_,i)=>{
    const n=start+i;
    return {tMs:7100+n*250,xMm:360*n,yMm:n,zMm:0,yawMrad:0,
      telemetry:{pitchMrad:0,speedMmps:1440,gear:'drive',standstill:false,gasPressed:false,brakePressed:false}};
  })
});
const deliver=async chunk=>(await receivePairedDrive({chunk,live:false,observedAtMs:1732000000099})).result;
const find=trip=>row=>row.trip===trip&&row.segment===0;
const state=async trip=>({observed:(await listDriveObservations()).find(find(trip)),
  replay:(await listTrailSegments()).find(find(trip))});

test('a missing range delivered after reopening recovers the previously retained tail at the original offsets',async()=>{
  const trip='31'.repeat(16),tail=slice(trip,19,18);
  await assert.rejects(deliver(tail),/missing samples/);
  assert.equal((await state(trip)).observed.firstIndex,19);
  assert.equal((await state(trip)).replay,undefined);
  const first=await deliver(slice(trip,0,10));
  assert.equal(first.replayNext,10);
  const reopened=await import('../plate/comma-trail-store.js?restart');
  const receipt=await reopened.appendTrailChunk(slice(trip,9,10),'Comma capture',
    {handoff:{live:false,observedAtMs:1732000000861}});
  assert.equal(receipt.next,37);
  assert.equal(receipt.replayNext,37);
  assert.equal(receipt.added,27);
  const late=await deliver(tail);
  assert.equal(late.replayHash,receipt.replayHash);
  assert.equal(late.added,0);
  const rows=await state(trip);
  assert.equal(rows.observed.count,37);
  assert.equal(rows.replay.next,37);
  const loaded=await readSavedDrive(rows),raw=loaded.observationRows;
  assert.deepEqual(raw.map(row=>row.index),Array.from({length:37},(_,i)=>i));
  assert.deepEqual(raw.map(row=>row.point),slice(trip,0,37).samples);
  assert.deepEqual(raw[19].metadata.timeOrigin,tail.timeOrigin);
  assert.equal(raw[19].metadata.handoff.observedAtMs,1732000000099);
  const record=createSavedTrailRecord(raw,loaded.replayPages);
  assert.deepEqual(record.sampleTimes,raw.map(r=>r.point.tMs));
  assert.equal(record.at(raw[36].point.tMs).observation.index,36);
  const other='32'.repeat(16);
  await deliver(slice(other,0,37));
  const fitted=async id=>(await readReplayPages(id,0)).map(r=>r.artifact);
  assert.deepEqual(await fitted(trip),await fitted(other));
});

test('repeated packets produce identical receipts without another write to the observation or fit stores',async t=>{
  const trip='33'.repeat(16),packet=slice(trip,0,7);
  const first=await deliver(packet);
  const writes=[],put=IDBObjectStore.prototype.put;
  t.mock.method(IDBObjectStore.prototype,'put',function(...args){
    writes.push(this.transaction.db.name+'/'+this.name);
    return put.apply(this,args);
  });
  const duplicate=await deliver(packet);
  assert.equal(duplicate.added,0);
  assert.equal(duplicate.replayHash,first.replayHash);
  assert.deepEqual(writes,[]);
});

test('multiple late ranges fill up to each real gap without borrowing the next segment or re-sending retained pages',async()=>{
  const trip='35'.repeat(16);
  for(const [i,n] of [[542,11],[30,512],[12,10]]){
    await assert.rejects(deliver(slice(trip,i,n)),/missing samples/);
  }
  const second=await deliver(slice(trip,0,5,1));
  const partial=await deliver(slice(trip,0,12));
  assert.equal(partial.next,22);
  assert.equal(partial.lastMs,slice(trip,21,1).samples[0].tMs);
  const complete=await deliver(slice(trip,22,8));
  assert.equal(complete.replayNext,553);assert.equal(complete.added,531);
  assert.equal(complete.lastMs,slice(trip,552,1).samples[0].tMs);
  const rows=await listTrailSegments();
  assert.equal(rows.find(r=>r.trip===trip&&r.segment===1).replayHash,second.replayHash);
  assert.equal((await state(trip)).observed.count,553);
});

test('a retained tail from a different sample source stays inspectable without automatic replay admission',async()=>{
  for(const [i,key] of ['sourceId','source','sources','sourceLineage','lineage'].entries()){
    const trip=(81+i).toString().repeat(16),early=slice(trip,0,2),late=slice(trip,2,2);
    const id=value=>key==='sources'||key==='lineage'||key==='sourceLineage'?[value]:value;
    for(const point of early.samples) point[key]=id('A');
    for(const point of late.samples) point[key]=id('B');
    await assert.rejects(deliver(late),/missing samples/);
    const receipt=await deliver(early);
    assert.equal(receipt.replayNext,2,key);
    const after=await readDriveObservations(trip,0,0,4);
    assert.deepEqual(after.map(r=>r.point),early.samples.concat(late.samples));
  }
});

test('matching recorded origins can advance across different sample times and a repeated prefix',async()=>{
  const trip='86'.repeat(16),early=slice(trip,0,2),late=slice(trip,2,2);
  for(const p of early.samples.concat(late.samples)){
    p.sourceId='A';p.sourceLineage=['A'];p.timestampMs=10000+p.tMs;
  }
  await assert.rejects(deliver(late),/missing samples/);
  const receipt=await deliver(early);
  assert.equal(receipt.replayNext,4);
  const repeated=await deliver(early);
  assert.equal(repeated.added,0);
  assert.equal(repeated.replayHash,receipt.replayHash);
  assert.deepEqual((await readDriveObservations(trip,0,0,4)).map(r=>r.point),early.samples.concat(late.samples));
});

test('recovery cannot bridge a conflict, a clock reset, an explicit break, an unrelated archive or another segment',async()=>{
  for(const [i,kind] of ['conflict','clock','break','archive','segment','backward'].entries()){
    const trip=(40+i).toString(16).repeat(16),later=slice(trip,2,2,kind==='segment'?1:0);
    if(kind==='clock')later.timeOrigin.id='local-02';
    if(kind==='break')later.samples[0].breakReason='source break';
    if(kind==='backward')later.samples[0].tMs=100;
    await assert.rejects(kind==='archive'?appendTrailChunk(later,'Imported Comma archive'):deliver(later),/missing samples/);
    if(kind==='conflict'){
      const dispute=structuredClone(later);dispute.samples[0].xMm++;
      await assert.rejects(deliver(dispute),/missing samples/);
    }
    const receipt=await deliver(slice(trip,0,2));
    assert.equal(receipt.replayNext,2,kind);
    const after=await readDriveObservations(trip,later.segment,2,2);
    assert.equal(after.length,2);
    assert.deepEqual(after[0].point,later.samples[0]);
    if(kind==='conflict')assert.equal(after[0].alternatives.length,1);
  }
});
