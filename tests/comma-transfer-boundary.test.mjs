import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import {COMMA_DIRECT_ORIGIN} from '../plate/comma-input.js';
import {importCommaDeviceDrive} from '../plate/comma-trail-panel.js';
import {importTrailFile} from '../plate/comma-trail-import.js';
import {listTrailSegments} from '../plate/comma-trail-store.js';
import {readDriveObservations} from '../plate/pass-app-observations.js';

const prefix='{"schema":"wf.comma.archive.v1","chunks":[';
const capture=(trip,start)=>({schema:'wf.comma.trail.v1',trip,segment:2,start,
  samples:[{tMs:9080+start*250,xMm:start*4,yMm:0,zMm:-12,yawMrad:-30}]});
const record=(trip,start)=>JSON.stringify(capture(trip,start));
const stored=async trip=>(await listTrailSegments()).find(row=>row.trip===trip);
const spin=()=>new Promise(done=>setImmediate(done));
function device(t,trip){
  let control;
  const body=new ReadableStream({start(controller){control=controller;}});
  const before=Object.getOwnPropertyDescriptor(globalThis,'location');
  Object.defineProperty(globalThis,'location',{value:new URL(COMMA_DIRECT_ORIGIN),configurable:true});
  t.after(()=>{if(before)Object.defineProperty(globalThis,'location',before);else delete globalThis.location;});
  t.mock.method(globalThis,'fetch',async(path,options)=>{
    assert.equal(path,'/wf-trails/archive?trip='+trip);
    assert.equal(options.mode,'same-origin');assert.equal(options.cache,'no-store');
    return new Response(body);
  });
  return {write:s=>control.enqueue(new TextEncoder().encode(s)),close:()=>control.close(),lost:()=>control.error(Error('Link lost'))};
}

test('a delayed closing envelope confirms only the authorized snapshot after the final byte',async t=>{
  const trip='e1'.repeat(16),link=device(t,trip),events=[];
  let done=false;
  const reading=importCommaDeviceDrive(trip,event=>events.push(event)).finally(()=>{done=true;});
  link.write(prefix+record(trip,0));
  for(let i=0;i<100&&events.length<2;i++)await spin();
  assert.deepEqual(events.map(e=>e.phase),['begin','progress']);
  assert.equal((await stored(trip)).next,1);
  link.write(','+record(trip,1)+']');
  for(let i=0;i<100&&events.length<3;i++)await spin();
  assert.equal(events[2].next,2);assert.equal(events[2].segment,2);
  assert.equal(done,false);
  link.write('}');await spin();
  assert.equal(done,false);
  link.close();
  const result=await reading;
  assert.equal(result.added,2);
  assert.deepEqual(events.map(e=>e.phase),['begin','progress','progress','final']);
  assert.ok(events.every(e=>e.trip===trip && !('samples' in e)));
});

test('a link cut after the last complete chunk preserves the local cursor without declaring a final transfer',async t=>{
  const trip='e2'.repeat(16),link=device(t,trip),events=[];
  const result=importCommaDeviceDrive(trip,event=>events.push(event));
  link.write(prefix+record(trip,0)+',');
  for(let i=0;i<100&&events.length<2;i++)await spin();
  link.lost();
  await assert.rejects(result,/1 complete chunk is saved/);
  assert.deepEqual(events.map(e=>e.phase),['begin','progress','interrupted']);
  assert.equal(events.at(-1).next,1);
  assert.equal((await stored(trip)).replayNext,1);
  const file=new Blob([prefix+record(trip,0)+','+record(trip,1)+']}']);
  assert.equal((await importTrailFile(file)).added,1);
  assert.equal((await stored(trip)).replayNext,2);
});

test('a later chunk from a different drive never joins a selected transfer',async t=>{
  const trip='e3'.repeat(16),other='a8'.repeat(16),link=device(t,trip);
  const result=importCommaDeviceDrive(trip);
  link.write(prefix+record(trip,0)+','+record(other,0)+']}');link.close();
  await assert.rejects(result,/different drive/);
  assert.equal((await stored(trip)).next,1);
  assert.equal(await stored(other),undefined);
  assert.deepEqual(await readDriveObservations(other,2,0,1),[]);
});

test('a truncated short capture keeps only complete records and a retry appends only the missing part',async()=>{
  const trip='e4'.repeat(16);
  const file=new Blob([prefix,record(trip,0),',',record(trip,1),']}']);
  await assert.rejects(importTrailFile(file.slice(0,file.size-15)),/1 complete chunk is saved/);
  assert.equal((await stored(trip)).next,1);
  assert.equal((await importTrailFile(file)).added,1);
  assert.equal((await importTrailFile(file)).added,0);
  assert.equal((await stored(trip)).next,2);
});
