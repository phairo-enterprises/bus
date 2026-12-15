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

test('saved and raw route markers share shortest-arc motion without altering the selected evidence',()=>{
  const samples=[pose(900,300_000_111,-3300,400,3100),pose(1150,300_000_611,700,600,-3100),pose(1400,300_001_111,1100,-100,-2200)];
  const rows=samples.map((p,i)=>row(i,p)),original=structuredClone(rows);
  const record=createSavedTrailRecord(rows,[]);
  const stored=createTrailPlayback(),raw=createTrailPlayback();
  stored.receive({record});raw.receive({samples});
  for(const time of [900,1025,1057.75,1149,1150,1350,1400,1150,1025]){
    raw.seek(time);stored.seek(time);
    const saved=stored.frame(10),plain=raw.frame(10);
    assert.equal(saved.state.observed,samples[plain.index]);
    assert.deepEqual(saved.car,plain.car);
    assert.equal(saved.interpolated,time!==saved.state.observed.tMs);
    if(time===1025){
      assert.equal(saved.car.xMm,300_000_361);assert.equal(saved.car.yMm,-1300);
      assert.equal(saved.car.zMm,500);assert.ok(Math.abs(saved.car.yaw-Math.PI)<1e-12);
      saved.car.xMm=-100;
    }
  }
  assert.deepEqual(rows,original);
});

test('saved movement honors missing offsets, clocks, source changes, partial axes and exact repeated times',()=>{
  const stored=createTrailPlayback();
  const a=pose(10,1),b=pose(260,101),c=pose(260,350);
  const run=(rows,time)=>{
    stored.receive({record:createSavedTrailRecord(rows,[])});
    stored.seek(time);return stored.frame(0);
  };
  for(const next of [row(2,b),{...row(1,b),gapAfter:0},row(1,pose(6010,111))]){
    const blank=run([row(0,a),next],130);
    assert.equal(blank.car,null);
    assert.equal(blank.interpolated,false);
  }
  const changed=run([row(0,a),{...row(1,b),source:'Different recorder'}],130);
  assert.equal(changed.interpolated,false);assert.equal(changed.car.xMm,1);
  const missing=run([row(0,a),row(1,{tMs:260,xMm:101,yMm:0})],135);
  assert.deepEqual(missing.car,{xMm:51,yMm:0,zMm:null,yaw:null});
  stored.receive({record:createSavedTrailRecord([row(0,a),row(1,b),row(2,c)],[])});
  for(const [i,x] of [[1,101],[2,350],[1,101]]){
    stored.select(i);const frame=stored.frame(10);assert.equal(frame.car.xMm,x);
    assert.equal(frame.state.observation.index,i);assert.equal(frame.interpolated,false);
  }
});

test('declared recording breaks stop the route, marker, controls and preview at the last observed pose',()=>{
  const frame=id=>({scope:'segment',axes:['forward','right','up'],id});
  const changes=[
    ['point',{gapReason:'power loss'}],['point',{breakReason:'new run'}],
    ['metadata',{gapReason:'restart'}],['metadata',{breakReason:'recorder stopped'}],
    ['handoff',{gapReason:'packet lost'}],['archive',{breakReason:'new source'}],
    ['point',{sourceId:'B'},{sourceId:'A'}],['metadata',{sourceLineage:['B']},{sourceLineage:['A']}],
    ['metadata',{timeOrigin:2},{timeOrigin:1}],['metadata',{clock:'B'},{clock:'A'}],
    ['point',{frame:frame('B')},{frame:frame('A')}],['handoff',{clock:'B'},{clock:'A'}],
    ['archive',{frame:frame('B')},{frame:frame('A')}],['row',{trip:'B'},{trip:'A'}],
    ['row',{segment:2},{segment:1}]
  ];
  for(const [scope,after,before={}] of changes){
    const rows=[row(0,{...pose(0,0),telemetry:{gasPressed:true,preview:{path:[[0,0,0],[100,0,0]]}}}),
      row(1,pose(250,1000)),row(2,pose(500,1200))];
    for(const [i,r] of rows.entries()){
      const declaration=i===0?before:structuredClone(after);
      if(scope==='row') Object.assign(r,declaration);
      else if(scope==='point'){
        if(i<2 || !(after.gapReason || after.breakReason)) Object.assign(r.point,declaration);
      }else r.metadata=scope==='metadata'?declaration:{[scope]:declaration};
    }
    const original=structuredClone(rows),record=createSavedTrailRecord(rows,[]),player=createTrailPlayback();
    const label=scope+'.'+Object.keys(after)[0];
    player.receive({record});
    assert.deepEqual(record.paths.observed.map(p=>p.map(v=>v.xMm)),[[0],[1000,1200]],label);
    for(const [t,x] of [[0,0],[125,null],[250,1000],[375,1100],[125,null],[500,1200]]){
      player.seek(t);
      const f=player.frame(0);
      assert.equal(f.car?.xMm??null,x,label);
      assert.equal(f.interpolated,t===375,label);
      if(t>0){assert.equal(f.state.preview,null,label);assert.deepEqual(f.state.recordedControls,[],label);}
    }
    assert.deepEqual(rows,original);
  }
});

test('a fresh packet time keeps the local basis while repeated incompatible axes never create motion',()=>{
  const rows=[0,1,2].map(i=>({...row(i,pose(250*i,i*100)),metadata:{
    units:{tMs:'ms',xMm:'mm'},frame:{scope:'segment',axes:['forward','right','up']},
    handoff:{observedAtMs:12000+i*257,live:i>0}
  }}));
  const player=createTrailPlayback();
  for(const axes of [['forward','right','up'],['north','west','up']]){
    for(const r of rows) r.metadata.frame.axes=axes.slice();
    const record=createSavedTrailRecord(rows,[]);
    player.receive({record});
    const usable=axes[0]==='forward';
    assert.deepEqual(record.paths.observed.map(p=>p.length),usable?[3]:[1,1,1]);
    for(const t of [125,375]){
      player.seek(t);
      const f=player.frame(0);
      assert.equal(f.car?.xMm??null,usable?t*0.4:null);
      assert.equal(f.interpolated,usable);
    }
  }
});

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
