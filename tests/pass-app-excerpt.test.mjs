import test from 'node:test';
import assert from 'node:assert/strict';
import {driveMarks} from '../plate/pass-app-marks.js';
import {correctDrive} from '../plate/pass-app-correction.js';
import {driveBoundaries} from '../plate/pass-app-inspect.js';
import {evidenceExcerpt} from '../plate/pass-app-excerpt.js';
import {createSavedTrailRecord} from '../plate/pass-app-trail-record.js';
import {fitReplayPage} from '../plate/character-path-replay.js';
import {createTrailPlayback} from '../plate/comma-trail-view.js';
if(!globalThis.indexedDB)await import('fake-indexeddb/auto');

test('overlapping excerpts preserve absolute offsets, references and source lineage without exporting private labels',async()=>{
  const key={trip:'c3'.repeat(16),segment:2,name:'Private local name'};
  const raw=[0,100,200,300,400].map((tMs,i)=>({index:i+5,source:'alpha',point:{xMm:tMs,yMm:0,zMm:0,yawMrad:0,tMs}}));
  raw[2].alternatives=[{source:'beta',point:{tMs:200,xMm:201}},{source:'outside',point:{tMs:900,xMm:0}}];
  const pages=[{start:5,artifact:fitReplayPage(raw.map(r=>r.point))}];
  const record=createSavedTrailRecord(raw,pages);
  const playback=createTrailPlayback();
  playback.receive({record});
  const snapshot=()=>({record,raw,frame:playback.frame(0),pages,revision:'test'});
  const marks=driveMarks(key,snapshot,playback,()=>{},()=>true);
  async function excerpt(i,j) {
    playback.select(i);marks.begin();playback.select(j);await marks.finish();
    return evidenceExcerpt(key,marks.interval(),snapshot());
  }
  const a=await excerpt(0,2),b=await excerpt(1,3);
  assert.equal(a.completeTrip,false);
  assert.deepEqual(a.observations.slice(1),b.observations.slice(0,2));
  assert.deepEqual(b.omitted.offsetRangesInclusive,[[5,5],[9,9]]);
  assert.deepEqual(b.omitted.partialOffsets,[7]);
  assert.equal(b.observations[1].candidates.length,2);
  assert.equal(b.replay[0].revision,pages[0].artifact.hash);
  assert.doesNotMatch(JSON.stringify(b),/outside|Private local name/);
  raw[1].point.xMm=202;
  assert.throws(()=>marks.interval(),/unavailable/);
});

test('a revised excerpt uses exact duplicate endpoints without changing the fit or inventing a gap',async()=>{
  const key={trip:'89'.repeat(16),segment:2};
  const raw=[0,100,100,100,300,300,200].map((tMs,index)=>({
    index,source:'archive',point:{xMm:tMs,yMm:0,zMm:0,yawMrad:0,tMs}
  }));
  raw[2].point.telemetry={gear:'park'};
  raw[2].alternatives=[{source:'other',point:{...raw[2].point,xMm:140}}];
  raw[3].point.xMm=800;
  raw[5].point.xMm=900;
  const {ordered,pages}=correctDrive(raw,[]);
  const record=createSavedTrailRecord(ordered,pages);
  assert.deepEqual(ordered.map(r=>r.index),[0,1,6,4]);
  assert.deepEqual(record.sampleTimes,[0,100,100,100,200,300,300]);
  assert.deepEqual(record.sampleTimes.map((t,i)=>record.sampleRow(i).index),[0,1,2,3,6,4,5]);
  assert.deepEqual(record.paths.observed.map(run=>run.map(p=>p.xMm)),[[0,100,200,300]]);
  assert.equal(record.at(100).observed.xMm,100);
  assert.equal(record.at(100,3).observed.xMm,800);
  assert.equal(record.at(101,3).observed.xMm,100);
  assert.equal(record.at(100,2).recordedControls[0],'gear park');
  assert.equal(record.fitSampleCount,4);
  const events=driveBoundaries(record,raw);
  assert.equal(events.some(e=>e.kinds.has('gap')),false);
  const playback=createTrailPlayback();
  playback.receive({record});
  const snapshot=()=>({record,raw,frame:playback.frame(0),pages,revision:'test'});
  const marks=driveMarks(key,snapshot,playback,()=>{},()=>true);
  playback.select(2);marks.begin();playback.select(5);await marks.finish();
  const excerpt=evidenceExcerpt(key,marks.interval(),snapshot());
  assert.deepEqual(excerpt.selections.map(s=>s.offset),[2,3,6,4]);
  assert.deepEqual(excerpt.observations.map(r=>r.index),[2,3,4,6]);
  assert.deepEqual(excerpt.omitted.offsetRangesInclusive,[[0,1],[5,5]]);
  assert.equal(excerpt.observations[0].candidates.length,2);
});
