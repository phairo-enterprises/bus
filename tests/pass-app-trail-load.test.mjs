import assert from 'node:assert/strict';
import test from 'node:test';
import {retainDriveObservations,listDriveObservations} from '../plate/pass-app-observations.js';
import {listTrailSegments,MAX_CHUNK_SAMPLES} from '../plate/comma-trail-store.js';
import {readSavedDrive} from '../plate/pass-app-trail-load.js';

if(!globalThis.indexedDB)await import('fake-indexeddb/auto');
const point=i=>({tMs:100+50*i,xMm:10*i,yMm:0,zMm:0,yawMrad:0});

test('raw-only selection reads the whole sparse segment by bounded row count',async t=>{
  const trip='cf'.repeat(16),segment=1,far=0xfffffff0;
  const chunk=(start,samples)=>({trip,segment,start,samples});
  await retainDriveObservations([chunk(100,Array.from({length:MAX_CHUNK_SAMPLES},(_,i)=>point(i))),
    chunk(far,[point(MAX_CHUNK_SAMPLES)])],'Saved drive fixture');
  const observed=(await listDriveObservations()).find(row=>row.trip===trip);
  const limits=[],getAll=IDBObjectStore.prototype.getAll;
  t.mock.method(IDBObjectStore.prototype,'getAll',function(...args){
    if(this.name==='samples')limits.push(args[1]);
    return getAll.apply(this,args);
  });
  const {observationRows,replayPages}=await readSavedDrive({observed});
  assert.deepEqual(limits,[MAX_CHUNK_SAMPLES,MAX_CHUNK_SAMPLES]);
  assert.equal(observationRows.length,MAX_CHUNK_SAMPLES+1);
  assert.equal(observationRows[0].index,100);
  assert.equal(observationRows.at(-1).index,far);
  assert.deepEqual(replayPages,[]);
  const abort=new AbortController();
  abort.abort();
  await assert.rejects(readSavedDrive({observed},abort.signal),{name:'AbortError'});
  assert.equal(limits.length,2);
});

test('first inspection includes migrated observations and can recover a failed fit as raw only',async()=>{
  const good='d1'.repeat(16),bad='d2'.repeat(16);
  const request=indexedDB.open('wf-comma-trails',1);
  request.onupgradeneeded=()=>{
    request.result.createObjectStore('segments',{keyPath:['trip','segment']});
    request.result.createObjectStore('pages');
  };
  const db=await new Promise((resolve,reject)=>{
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
  const tx=db.transaction(['pages','segments'],'readwrite');
  for(const trip of [good,bad]){
    const samples=[point(0),point(1)];
    if(trip===bad)samples[1].xMm=1_000_000;
    tx.objectStore('segments').put({trip,segment:0,next:2,firstMs:100,lastMs:150});
    tx.objectStore('pages').put(samples,[trip,0,0]);
  }
  await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);});
  db.close();

  const rows=await listTrailSegments();
  const valid=await readSavedDrive({replay:rows.find(r=>r.trip===good)});
  assert.equal(valid.replayPages.length,1);
  assert.deepEqual(valid.observationRows.map(r=>r.point),[point(0),point(1)]);
  const raw=await readSavedDrive({replay:rows.find(r=>r.trip===bad)});
  assert.ok(raw.replayError);
  assert.deepEqual(raw.replayPages,[]);
  assert.equal(raw.observationRows[1].point.xMm,1_000_000);
});
