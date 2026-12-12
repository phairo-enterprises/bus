import assert from 'node:assert/strict';
import test from 'node:test';
import {createReplaySampler, fitReplayPage, forecastReplayPage} from '../plate/character-path-replay.js';
import {recentDriver, strawmanDriver, pairing} from '../plate/pass-app-driver.js';
import {driveBoundaries,residualTrace} from '../plate/pass-app-inspect.js';
import {predictionRequests} from '../plate/pass-app-predictions.js';
import {createSavedTrailRecord} from '../plate/pass-app-trail-record.js';
import {createTrailPlayback} from '../plate/comma-trail-view.js';

const pose = (tMs, xMm, yMm = 0, zMm = 0, yawMrad = 0) => ({tMs, xMm, yMm, zMm, yawMrad});
const row = (index, point) => ({index, point, source:'Imported Comma capture'});

test('a raw-only clock retains observations, holes, unknown height and measured control provenance', () => {
  const a = {...pose(120, 1000, 2000, 300, 1571), telemetry:{gear:'drive', gasPressed:false, steeringMdeg:0,
    preview:{path:[[0,0,0],[1000,0,20]], lanes:[]}}};
  const missing = {tMs:1170, telemetry:{brakePressed:true}};
  const raw = [row(2, a), row(3, pose(370, 1100, 2000, null)), row(5, pose(870, 4000)),
    row(6, missing), row(7, pose(1420, 5000)), row(8, pose(3420, 7000))];
  const original = structuredClone(raw);
  const record = createSavedTrailRecord(raw, []);
  assert.deepEqual(record.sampleTimes, [120,370,870,1170,1420,3420]);
  assert.deepEqual(record.paths.observed.map(run => run.map(p => p.tMs)), [[120,370],[870],[1420],[3420]]);
  assert.equal(record.usesPlane, true);
  assert.equal(record.paths.observed[0][1].zMm, null);
  assert.equal(record.bounds.max[2], 320);
  assert.ok(record.bounds.max[1] > 2999);
  assert.deepEqual(record.at(251).observed, a);
  assert.deepEqual(record.at(251).recordedControls, ['gear drive','gas pedal released','steering angle 0°']);
  assert.equal(record.at(370).preview.fromMs, 120);
  assert.equal(record.at(370).preview.path.at(-1).tMs, undefined);
  assert.equal(record.at(370).preview, record.at(120).preview);
  assert.equal(record.at(400).observed, null);
  assert.equal(record.at(400).preview, null);
  assert.equal(record.at(870).preview, null);
  assert.equal(record.at(1170).observation.point, missing);
  assert.equal(record.at(1170).observed, null);
  assert.deepEqual(record.at(1170).recordedControls, ['brake pedal pressed']);
  assert.equal(record.at(251).fitted, null);
  assert.equal(record.at(251).derivedInput, null);
  assert.equal(record.at(3420).forecast, null);
  assert.equal(record.endTime, 3420);
  assert.deepEqual(raw, original);
});

test('current observation, true CMC pose, active fitted input and forecast use independent timestamps', () => {
  const raw = [row(0, pose(100, 0)), row(1, pose(300, 0)), row(2, pose(550, 1000000))];
  const corrected = pose(550, 625);
  raw[2].alternatives = [{point:corrected,source:'Corrected capture'}];
  const page = fitReplayPage([raw[0].point, raw[1].point, corrected]);
  const fitted = createReplaySampler(page);
  const record = createSavedTrailRecord(raw, [{start:0,artifact:page}]);
  assert.equal(record.conflicts, 1);
  assert.deepEqual(record.at(100).derivedInput, null);
  assert.equal(record.at(425).observed, raw[1].point);
  assert.deepEqual(record.at(425).fitted, fitted.at(425));
  assert.ok(record.at(425).fitted.xMm < 200);
  assert.deepEqual(record.at(425).derivedInput, {fromMs:300,toMs:550,input:page.inputs[1]});
  assert.equal(record.at(549).forecast, null);
  const terminal = record.at(550);
  assert.equal(terminal.observation.alternatives.length, 1);
  assert.equal(terminal.observed.xMm, 1000000);
  assert.ok(terminal.fitted.xMm < 1000);
  assert.equal(terminal.predicted.tMs, 550);
  assert.deepEqual(terminal.predicted, terminal.fitted);
  assert.deepEqual(record.sampleTimes, [100,300,550]);
  assert.equal(record.endTime, 1550);
  assert.equal(terminal.forecast.fromMs, 550);
  assert.equal(terminal.forecast.predicted.tMs, 1550);
  assert.equal(record.at(650).fitted, null);
  assert.equal(record.at(650).observed, null);
  assert.deepEqual(record.at(650).predicted, forecastReplayPage(page, recentDriver, 100).predicted);
  assert.deepEqual(record.at(1550).predicted, terminal.forecast.predicted);
  assert.equal(record.at(1551).forecast, null);
});

test('CMC page seams use the completed input and missing offsets stay disconnected', () => {
  const a = fitReplayPage([pose(700, 0), pose(900, 500)]);
  const b = fitReplayPage([pose(1100, 1000)], a);
  const pages = [{start:0,artifact:a}, {start:2,artifact:b}];
  const complete = createSavedTrailRecord([], pages);
  assert.equal(complete.paths.fitted.length, 1);
  assert.equal(complete.at(900).derivedInput.input, a.inputs[0]);
  assert.equal(complete.at(901).derivedInput.input, b.inputs[0]);
  assert.equal(complete.at(1000).fitted.tMs, 1000);
  assert.equal(complete.at(1000).observed, null);
  assert.deepEqual(complete.at(1000).recordedControls, []);
  const separated = createSavedTrailRecord([], [pages[0], {start:8,artifact:b}]);
  assert.equal(separated.paths.fitted.length, 2);
  assert.equal(separated.at(1000).fitted, null);
  assert.equal(separated.at(1100).fitted.tMs, 1100);
  const longerRaw = createSavedTrailRecord([row(4, pose(1450, 1800))], pages);
  assert.equal(longerRaw.at(1100).forecast, null);
});

test('a turning terminal forecast traces the same native pose as playback at every stored vertex', () => {
  const page = fitReplayPage([pose(0, 0), pose(250, 990, 125, 10, 250)]);
  const rec = createSavedTrailRecord([], [{start:0,artifact:page}]);
  assert.equal(rec.fitSampleCount, 2);
  assert.ok(rec.paths.fitted[0].length > rec.fitSampleCount);
  const prediction = rec.paths.predicted[0];
  assert.ok(prediction.length > 2);
  assert.ok(prediction[1].yMm > prediction[0].yMm);
  for (const point of prediction) assert.deepEqual(rec.at(point.tMs).predicted, point);
});

test('separate indexed observations survive backwards and duplicate clocks', () => {
  const raw = [row(0, pose(400, 0)), row(1, pose(300, 5)), row(2, pose(400, 900))];
  const record = createSavedTrailRecord(raw, []);
  assert.deepEqual(record.paths.observed.map(run => run.map(point => point.xMm)), [[0],[5,900]]);
  assert.deepEqual(record.sampleTimes, [300,400,400]);
  assert.equal(record.at(400, 1).observation.index, 0);
  assert.equal(record.at(400, 2).observation.index, 2);
  assert.equal(record.at(300, 1).observation.index, 1);
  const playback = createTrailPlayback();
  playback.receive({record});
  for (const [direction,offset] of [[1,0],[1,2],[-1,0],[-1,1]]) {
    playback.step(direction);
    assert.equal(playback.frame(0).state.observation.index,offset);
  }
});

test('a sparse gap exposes each known cause and heading wraps without inventing missing altitude',()=>{
  const raw=[row(1,pose(0,0)),{...row(4,pose(2000,100,0,null,-3141)),metadata:{gapReason:'power loss'}}];
  const fit=fitReplayPage([pose(2000,100,0,0,3141)]);
  const record=createSavedTrailRecord(raw,[{start:0,artifact:fit}]);
  const [gap]=driveBoundaries(record,raw);
  assert.equal(gap.index,1);
  const reasons=[...gap.reasons].join(' · ');
  assert.match(reasons,/2 missing offsets/);assert.match(reasons,/2000 ms between observations/);
  assert.match(reasons,/power loss/);
  const [residual]=residualTrace(record);
  assert.deepEqual(residual.error,{horizontalMm:0,verticalMm:null,headingMrad:1});
});

test('direct Comma continuity allows unexported device events without bridging missing motion', () => {
  const raw = [0,749,1499].map((ms, index) => ({...row(index, pose(ms, index)),source:'Comma capture'}));
  assert.deepEqual(createSavedTrailRecord(raw, []).paths.observed.map(run => run.length), [2,1]);
  assert.equal(createSavedTrailRecord(raw.map(r => ({...r,source:'Imported Comma archive'})), []).paths.observed.length, 1);
});

test('an invalid replay cannot erase valid raw observations or leave partial fit clocks', () => {
  const page = fitReplayPage([pose(0, 0), pose(125, 450)]);
  const pages = [{start:0,artifact:page}, {start:2,artifact:{...page,hash:'0'.repeat(64)}}];
  const record = createSavedTrailRecord([row(0, pose(10, 1000))], pages);
  assert.match(record.fitError, /hash/i);
  assert.equal(record.fitSampleCount, 0);
  assert.deepEqual(record.paths.fitted, []);
  assert.deepEqual(record.sampleTimes, [10]);
  assert.equal(record.at(10).observed.xMm, 1000);
  assert.throws(() => createSavedTrailRecord([], pages), /hash/i);
});

test('driver identity survives independent CMC parameter changes and fitted limits bind proposals',()=>{
  const slow=fitReplayPage([pose(0,0),pose(100,10)]);
  const fast=fitReplayPage([pose(0,0),pose(100,1010)]);
  const a=pairing(slow.component,strawmanDriver.id), b=pairing(fast.component,strawmanDriver.id);
  assert.notEqual(a.cmc.parameterHash,b.cmc.parameterHash);
  assert.deepEqual(a.driver,b.driver);
  assert.throws(()=>pairing(slow.component,'missing'),/Unsupported MAX driver/);
  assert.throws(()=>pairing({kind:'missing'}),/Unsupported vehicle CMC/);
  assert.throws(()=>forecastReplayPage(slow,{propose:()=>[1000,2,100,0,0,0]},1000),/authority/);
  assert.throws(()=>forecastReplayPage(slow,{propose:()=>[1001,1,100,0,0,0]},1000),/horizon/);
  assert.deepEqual(forecastReplayPage(slow,strawmanDriver,1000).input,[1000,...slow.inputs.at(-1).slice(1)]);
});

test('delayed A cannot replace A → B → A or a newer source revision',async()=>{
  const gate=predictionRequests();
  let resolve,shown;
  const first=gate.begin('v1','A');
  const pending=new Promise(done=>{resolve=done;}).then(value=>{if(first('v1','A'))shown=value;});
  gate.begin('v1','B');
  const latest=gate.begin('v1','A');
  if(latest('v1','A'))shown='current';
  resolve('old');await pending;
  assert.equal(shown,'current');
  assert.equal(latest('v2','A'),false);
  assert.equal(latest('v1','B'),false);
  gate.close();
  assert.equal(latest('v1','A'),false);
});
