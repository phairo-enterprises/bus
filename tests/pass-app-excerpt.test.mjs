import test from 'node:test';
import assert from 'node:assert/strict';
import {driveMarks} from '../plate/pass-app-marks.js';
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
