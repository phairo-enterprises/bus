import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import {createTrailPlayback} from '../plate/comma-trail-view.js';
import {fitReplayPage} from '../plate/character-path-replay.js';
import {appendTrailChunk} from '../plate/comma-trail-store.js';
import {importDelayedObservations,exportDriveObservations} from '../plate/pass-app-observation-archive.js';
import {readDriveObservations} from '../plate/pass-app-observations.js';
import {correctDrive} from '../plate/pass-app-correction.js';
import {createSavedTrailRecord} from '../plate/pass-app-trail-record.js';
import {driveBoundaries,inspection} from '../plate/pass-app-inspect.js';
import {scorePrediction} from '../plate/pass-app-analysis.js';
import {replayDigest} from '../plate/replay-digest.js';
import {consumedEvent,observationRevision} from '../plate/pass-app-predictions.js';

const point=tMs=>({tMs,xMm:tMs,yMm:0,zMm:0,yawMrad:0});
const row=(t,index)=>({index,point:point(t),source:'Saved evidence'});

test('stepping backwards during a loop selects the preceding sample, wrapping only at the actual start',()=>{
  const record=createSavedTrailRecord([0,100,200,300,400].map(row),[]);
  const playback=createTrailPlayback();
  playback.receive({record});playback.repeat(1,4);
  playback.frame(0);
  assert.equal(playback.frame(150).time,250);
  playback.step(-1);
  const stopped=playback.frame(150);
  assert.equal(stopped.state.observation.index,2);
  assert.equal(stopped.playing,false);
  assert.equal(stopped.loop.jumps,0);
  playback.step(-1);playback.step(-1);
  assert.equal(playback.frame(150).state.observation.index,4);
  assert.equal(playback.frame(150).loop.jumps,1);
});

test('capture and late imports retain supplied break declarations in navigation and original exports',async()=>{
  const trip='82'.repeat(16),segment=2,schema='wf.comma.trail.v1';
  await appendTrailChunk({schema,trip,segment,start:0,samples:[point(0),{...point(100),gapReason:'pause at source'}]});
  const delayed={schema,trip,segment,start:4,samples:[{...point(400),breakReason:'recorder restart'}]};
  await importDelayedObservations(new Blob([JSON.stringify(delayed)]),{trip,segment},()=>true);
  const raw=await readDriveObservations(trip,segment,0,5);
  const record=createSavedTrailRecord(raw,[]);
  const gaps=driveBoundaries(record,raw).map(b=>[b.time,...b.reasons]);
  assert.ok(gaps.find(e=>e[0]===100)?.includes('Declared · "pause at source"'));
  assert.ok(gaps.find(e=>e[0]===400)?.includes('Declared · "recorder restart"'));
  const text=await (await exportDriveObservations(trip)).blob.text();
  assert.match(text,/pause at source/);assert.match(text,/recorder restart/);
});

test('a refit with sparse source offsets does not erase the original gap or connect observed geometry',()=>{
  const raw=[row(0,0),row(100,1),row(300,4),row(400,5)];
  const {ordered,pages}=correctDrive(raw,[]);
  const record=createSavedTrailRecord(ordered,pages);
  const gap=driveBoundaries(record,raw).find(e=>e.time===300);
  assert.ok(gap?.reasons.has('2 missing offsets after 1'));
  assert.deepEqual(record.paths.observed.map(run=>run.map(p=>p.tMs)),[[0,100],[300,400]]);
  assert.equal(record.at(200).observation,null);
  assert.equal(record.at(300).observation.index,4);
  // Continuous source offsets with a late timestamp are still a single run.
  const late=correctDrive([row(0,0),row(200,1),row(100,2)],[]);
  assert.equal(createSavedTrailRecord(late.ordered,late.pages).paths.observed.length,1);
});

test('corroboration from another declared lineage stays distinct and repeated copies count once',()=>{
  const origin={...row(0,7),metadata:{sourceLineage:'recorder-A'}};
  const copy={source:'copy A',metadata:{sourceLineage:'recorder-A'}};
  const independent={source:'recorder B',metadata:{sourceLineage:'recorder-B'}};
  const data=[{...origin,corroborations:[copy,copy,independent]}];
  const report=inspection(data,origin);
  assert.equal(report.match(/Lineage · "recorder-A"/g)?.length,1);
  assert.equal(report.match(/Lineage · "recorder-B"/g)?.length,1);
  assert.equal(report.match(/Corroboration · copy A/g)?.length,1);
});

test('matching axes with explicitly different coordinate origins cannot score a retained forecast',()=>{
  const key={trip:'84'.repeat(16),segment:1};
  const raw=[0,100,200].map(row);
  const frame=origin=>({scope:'segment',axes:['forward','right','up'],origin});
  raw[2].metadata={frame:frame([0,0,0])};
  const page=fitReplayPage(raw.map(r=>r.point));
  const record=createSavedTrailRecord(raw,[{start:0,artifact:page}]);
  const event=consumedEvent(key,record.terminal,observationRevision(raw));
  const later=[{...row(300,3),metadata:{frame:frame([100,0,0])}},
    {...row(400,4),metadata:{frame:frame([0,0,0])}}];
  const result=scorePrediction(key,event,[...raw,...later]);
  assert.equal(result.scores[0].error,null);
  assert.equal(result.scores[1].error.horizontalMm,0);
  assert.equal(result.covered,1);
  assert.equal(result.endpoint,false);
});

test('a delayed partial pose with incompatible declarations cannot supply a missing measurement or score',()=>{
  const key={trip:'85'.repeat(16),segment:1};
  const frame=origin=>({scope:'segment',axes:['forward','right','up'],origin});
  const metadata={frame:frame([0,0,0]),timeBase:'monotonic-A',units:{time:'ms',distance:'mm',heading:'mrad'}};
  const raw=[0,100,200].map((t,i)=>({...row(t,i),metadata}));
  const page={start:0,artifact:fitReplayPage(raw.map(r=>r.point))};
  const record=createSavedTrailRecord(raw,[page]);
  const event=consumedEvent(key,record.terminal,observationRevision(raw));
  const first={index:3,source:'First',metadata,point:{tMs:300,xMm:300}};
  for(const incompatible of [
    {frame:frame([1,0,0])},{timeBase:'monotonic-B'},{units:{yMm:'m'}},
    {units:{distance:'m'}},{units:{time:'s'}},{units:{heading:'degrees'}}
  ]){
    const extra={source:'Late',metadata:{...metadata,...incompatible},point:{tMs:300,yMm:0,zMm:0,yawMrad:0}};
    const evidence=[...raw,{...first,alternatives:[extra]}];
    const before=structuredClone(evidence);
    const result=correctDrive(evidence,[page]);
    const retained=result.ordered.at(-1);
    assert.deepEqual(retained.point,first.point,JSON.stringify(incompatible));
    assert.equal(retained.alternatives.length,1);
    assert.deepEqual(retained.alternatives[0].point,extra.point);
    assert.equal(result.pages[0].artifact.hash,page.artifact.hash);
    assert.equal(scorePrediction(key,event,result.ordered).covered,0);
    assert.deepEqual(evidence,before);
    const restored=correctDrive(evidence,[page],structuredClone(result.correction));
    assert.deepEqual(restored.ordered,result.ordered);
  }
  const compatible={source:'Late',metadata:structuredClone(metadata),point:{tMs:300,yMm:0,zMm:0,yawMrad:0}};
  const accepted=correctDrive([...raw,{...first,alternatives:[compatible]}],[page]);
  assert.deepEqual(accepted.ordered.at(-1).point,point(300));
  assert.equal(scorePrediction(key,event,accepted.ordered).covered,1);
});

test('legacy unit and clock declarations govern retained forecast coverage at each actual horizon',()=>{
  const key={trip:'86'.repeat(16),segment:1};
  const metadata={units:{time:'ms',distance:'mm',heading:'mrad'},segmentMetadata:{clockOrigin:'sensor A'}};
  const raw=[0,100,200].map((t,i)=>({...row(t,i),metadata}));
  const page=fitReplayPage(raw.map(r=>r.point));
  const record=createSavedTrailRecord(raw,[{start:0,artifact:page}]);
  const event=consumedEvent(key,record.terminal,observationRevision(raw));
  const later=[
    {...row(300,3),metadata:{units:{distance:'m'}}},
    {...row(400,4),metadata:{segmentMetadata:{clockOrigin:'sensor B'}}},
    {...row(500,5),metadata:{units:{heading:'degrees'}}},
    {...row(600,6),metadata:structuredClone(metadata)},
    {...row(1200,7),metadata:{units:{time:'seconds'}}}
  ];
  const scored=scorePrediction(key,event,[...raw,...later]);
  assert.deepEqual(scored.scores.map(s=>s.error?.horizontalMm??null),[null,null,null,0,null]);
  assert.equal(scored.covered,1);
  assert.equal(scored.endpoint,false);
});

test('a pre-existing correction assembled across clocks cannot resurrect the mixed pose on reopen',()=>{
  const raw=[0,100,200].map(row);
  const source=[{start:0,artifact:fitReplayPage(raw.map(r=>r.point))}];
  const first={index:3,source:'First',point:{tMs:300,xMm:300}};
  const extra={source:'Late',point:{tMs:300,yMm:0,zMm:0,yawMrad:0}};
  // The original algorithm admitted the same four coordinates regardless of
  // declared units. Reproduce the resulting sealed correction without changing
  // the original pages or calling a provider.
  const old=correctDrive([...raw,{...first,alternatives:[extra]}],source);
  const evidence=[...raw,{...first,alternatives:[{...extra,metadata:{units:{time:'s'}}}]}];
  const parent=structuredClone(old.correction);
  parent.source=observationRevision(evidence);
  parent.id=replayDigest(JSON.stringify([parent.basis,parent.source,parent.result,parent.previous]));
  const sealed=structuredClone(parent);
  const revised=correctDrive(evidence,source,parent);
  assert.equal(createSavedTrailRecord(revised.ordered,revised.pages).fitSampleCount,3);
  assert.equal(revised.correction.previous,parent.id);
  assert.equal(revised.correction.result,source[0].artifact.hash);
  assert.deepEqual(parent,sealed);
  const reopened=correctDrive(evidence,source,structuredClone(revised.correction));
  assert.deepEqual(reopened,revised);
  const next=correctDrive([...raw,{...evidence[3],alternatives:[...evidence[3].alternatives,
    {...extra,source:'Compatible',point:{...extra.point,yMm:1}}]}],source,revised.correction);
  assert.equal(createSavedTrailRecord(next.ordered,next.pages).fitSampleCount,4);
  assert.equal(next.ordered.at(-1).point.yMm,1);
});
