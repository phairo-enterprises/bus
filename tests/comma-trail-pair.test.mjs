import assert from 'node:assert/strict';
import test from 'node:test';
import {acceptsChunk, localPair, receivePairedDrive} from '../plate/comma-trail-panel.js';
import {readDriveObservations} from '../plate/pass-app-observations.js';
import {watchLiveCar} from '../plate/live-car.js';
import {listTrailSegments} from '../plate/comma-trail-store.js';

test('only the paired local Wi-Fi page and its exact opening window can post a run', () => {
  const pair = '12ab'.repeat(8), opener = {}, origin = 'http://192.168.44.12:12783';
  const fragment = address => '#'+new URLSearchParams({source:address,pair});
  const link = localPair(fragment(origin), opener);
  assert.deepEqual(link, {pair,origin,opener});
  const event = {origin,source:opener,data:{pair,type:'wf.comma.chunk'}};
  assert.equal(acceptsChunk(link,event), true);
  for (const invalid of [{...event,source:{}},{...event,origin:'https://backupstrats.com'},
    {...event,data:{pair,type:'wf.comma.ready'}},{...event,data:{type:'wf.comma.chunk'}}])
    assert.equal(acceptsChunk(link,invalid), false);
  assert.equal(localPair(fragment(origin),null), null);
  for (const address of ['http://example.com:12783','http://8.8.8.8:12783','http://127.0.0.1:12783',
    'http://172.32.0.1:12783','http://192.168.44.12:80','http://user@192.168.44.12:12783',
    'http://192.168.44.12:12783/path','null']) assert.equal(localPair(fragment(address),opener), null);
});

test('a synthetic paired packet retains the handoff clock separately from the capture clock', async () => {
  if (!globalThis.indexedDB) await import('fake-indexeddb/auto');
  const trip = '4f'.repeat(16);
  const point = {tMs:361, xMm:14, yMm:2, zMm:9, yawMrad:40, metadata:{channel:'fixture'}};
  const chunk = {schema:'wf.comma.trail.v1', trip, segment:3, start:9, source:'Fixture sensor',
    samples:[{...point, deviceIdentifier:'unrelated device detail'}]};
  const packet = {type:'wf.comma.chunk', pair:'fixture pairing token', chunk, live:false, observedAtMs:1750000000000,
    sourceLineage:['fixture relay']};
  await assert.rejects(receivePairedDrive(packet), /missing samples/i);
  const [row] = await readDriveObservations(trip, 3, 9, 1);
  assert.deepEqual(row.point, point);
  assert.equal(row.metadata.captureSchema, chunk.schema);
  assert.equal(row.metadata.source, 'Fixture sensor');
  assert.equal(row.metadata.units.tMs, 'ms');
  assert.deepEqual(row.metadata.frame, {scope:'segment', axes:['forward','right','up']});
  assert.deepEqual(row.metadata.handoff, {sourceLineage:['fixture relay'], observedAtMs:packet.observedAtMs, live:false});
  assert.doesNotMatch(JSON.stringify(row), /pairing token|unrelated device detail/);
});

test('paired capture keeps expired and repeated samples available for replay without renewing live motion',async t=>{
  if(!globalThis.indexedDB)await import('fake-indexeddb/auto');
  const trip='9d'.repeat(16),doc=new EventTarget(),timers=new Map();
  const prior=globalThis.document;
  globalThis.document=doc;
  t.after(()=>{if(prior===undefined)delete globalThis.document;else globalThis.document=prior;});
  let time=20000,serial=0;
  t.mock.method(Date,'now',()=>time);
  const feed=watchLiveCar({document:doc,Date,setTimeout(fn,dt){timers.set(++serial,{fn,dt});return serial;},
    clearTimeout(id){timers.delete(id);}});
  const packet=(start,ageMs,live=true)=>({live,observedAtMs:time-ageMs,
    chunk:{schema:'wf.comma.trail.v1',trip,segment:0,start,
      samples:[{tMs:200+start*100,xMm:start*120,yMm:0,zMm:0,yawMrad:0}]}});
  const first=await receivePairedDrive(packet(0,1499));
  assert.equal(first.fresh,true);
  assert.equal(feed.current.sample.tMs,200);
  const [key,task]=[...timers][0];
  assert.equal(task.dt,1);
  time++;timers.delete(key);task.fn();
  assert.equal(feed.state,'stale');
  const retry=await receivePairedDrive(packet(0,0));
  assert.equal(retry.result.added,0);assert.equal(retry.result.replayHash,first.result.replayHash);
  assert.equal(feed.state,'stale');
  for(const [i,age,live] of [[1,1500,true],[2,1501,true],[3,-1,true],[4,0,false]]){
    const receipt=await receivePairedDrive(packet(i,age,live));
    assert.equal(receipt.fresh,false);
    assert.equal(receipt.result.added,1);
    assert.equal(feed.current,null);
  }
  await receivePairedDrive(packet(5,42));
  assert.equal(feed.current.sample.tMs,700);
  const stored=(await listTrailSegments()).find(s=>s.trip===trip);
  assert.equal(stored.replayNext,6);
  assert.deepEqual((await readDriveObservations(trip,0,0,6)).map(row=>row.index),[0,1,2,3,4,5]);
});
