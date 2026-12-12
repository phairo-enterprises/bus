import {test} from 'node:test';
import assert from 'node:assert/strict';
import {correctDrive} from '../plate/pass-app-correction.js';
import {fitReplayPage,replayPage} from '../plate/character-path-replay.js';
import {createSavedTrailRecord} from '../plate/pass-app-trail-record.js';
import {createTrailPlayback} from '../plate/comma-trail-view.js';
import {importDelayedObservations} from '../plate/pass-app-observation-archive.js';
import {readDriveObservations,listDriveObservations} from '../plate/pass-app-observations.js';

if (!globalThis.indexedDB) await import('fake-indexeddb/auto');
const pose=(tMs,xMm=tMs)=>({tMs,xMm,yMm:0,zMm:0,yawMrad:0});
const row=(point,index)=>({index,point,source:'Recorder'});

test('late evidence refits a changed suffix and retains independent pages after a gap',()=>{
  const points=[0,100,200,300,400,2500,2600].map(t=>pose(t));
  const prefix=fitReplayPage(points.slice(0,2)),middle=fitReplayPage(points.slice(2,5),prefix);
  const separate=fitReplayPage(points.slice(5));
  const original=[{start:0,artifact:prefix},{start:2,artifact:middle},{start:5,artifact:separate}];
  const rows=points.map(row);
  rows.push(row(pose(250,249),7));
  const {ordered,pages,correction}=correctDrive(rows,original);
  assert.equal(pages[0].artifact,prefix);
  assert.equal(pages.at(-1).artifact,separate);
  assert.equal(pages.at(-1).start,6);
  assert.deepEqual(correction.changed,[[250,400]]);
  assert.equal(correction.prefix,1);
  assert.deepEqual(pages.flatMap(p=>replayPage(p.artifact)).map(p=>p.tMs),[0,100,200,250,300,400,2500,2600]);
  const record=createSavedTrailRecord(ordered,pages);
  assert.equal(record.at(250).observed.xMm,249);
  assert.equal(record.at(600).fitted,null);
  assert.equal(record.at(2600).forecast.sourcePage,separate.hash);
  const restored=correctDrive(rows,original,structuredClone(correction));
  assert.deepEqual(restored.pages,pages);
  const late={point:pose(250,250),index:8,source:'New sensor'};
  const conflict=correctDrive([...rows,late],original,correction,ordered);
  assert.equal(conflict.ordered.find(r=>r.point.tMs===250).point.xMm,249);
  assert.deepEqual(conflict.correction.changed,[]);
  assert.equal(conflict.correction.previous,correction.id);
});

test('unsupported transitions retain raw points and never silently bridge a gap or rewind the clock',()=>{
  const points=[pose(0),pose(100),pose(200)];
  const pages=[{start:0,artifact:fitReplayPage(points)}];
  const playback=createTrailPlayback();
  playback.receive({record:createSavedTrailRecord(points.map(row),pages)});
  playback.seek(1200);
  const rows=[...points.map(row),row(pose(150,3_000_000),3)];
  const corrected=correctDrive(rows,pages);
  assert.ok(corrected.correction.problems.length);
  const record=createSavedTrailRecord(corrected.ordered,corrected.pages);
  assert.equal(record.at(150).observed.xMm,3_000_000);
  assert.equal(record.at(125).fitted,null);
  assert.equal(record.at(200).forecast,null);
  playback.revise(record);
  const frame=playback.frame(0);
  assert.equal(frame.time,1200);
  assert.equal(frame.state.predicted,null);
});

test('selected raw archive admits partial observations for the matching segment only',async()=>{
  const trip='d1'.repeat(16),selected={trip,segment:1};
  const chunks=[];
  for(const segment of [1,2]){
    const meta={trip,segment,count:1,firstIndex:0,lastIndex:0,firstMs:30,lastMs:30,sources:['Sensor']};
    chunks.push({kind:'segment',meta},{kind:'samples',rows:[{index:0,point:{tMs:30,xMm:90},source:'Sensor'}]});
  }
  chunks.push({kind:'end',segments:2,observations:2});
  const file=new Blob([JSON.stringify({schema:'wf.max.passapp.observations.v1',chunks})]);
  await importDelayedObservations(file,selected);
  assert.equal((await importDelayedObservations(file,selected)).added,0);
  assert.deepEqual((await listDriveObservations()).map(s=>s.segment),[1]);
  assert.deepEqual((await readDriveObservations(trip,1,0,1))[0].point,{tMs:30,xMm:90});
  await assert.rejects(importDelayedObservations(file,{trip,segment:3}),/different trip/);
});
