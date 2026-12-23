import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {createWorldSandbox} from '../plate/world-sandbox.js';
import {createSavedSceneRecording} from '../plate/saved-scene-recording.js';
import {nativeMovementHistory} from '../plate/native-movement-history.js';
import {PLATE_SCALE,PLATE_HZ,GRAVY_PHYSICS_REVISION} from '../plate/plate-movement.js';
import {parseSceneSnapshot,readDeviceScene,writeDeviceScene} from '../world/scene-snapshots.js';

function run(t,withSandbox=false){
  const basis={rightX:1024,rightZ:0,invertedPitch:false};
  const camera=()=>basis;
  const storage=new Map([['max.sandbox.v1.seed','318']]);
  const browser={setTimeout,clearTimeout,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}};
  const sandbox=withSandbox?createWorldSandbox(browser):null;
  const game=createPlateGame(null,{cameraBasis:camera,stepSandbox:sandbox?.step});
  game.start({mode:'play'});
  const outputs=new Map(),listen=game.onMovementSample;
  // Observe the real runtime at the admission boundary, independently of
  // both the encoded evidence and the isolated replay's state.
  game.onMovementSample=(record,prepare)=>listen((tick,body,input,sample)=>{
    outputs.set(tick,JSON.parse(JSON.stringify(body)));
    record(tick,body,input,sample);
  },prepare);
  const world=createWorldPlay(game,camera,()=>{},browser,sandbox);
  t.after(()=>{game.destroy();sandbox?.housing.destroy();});
  return {game,world,basis,outputs,save:()=>parseSceneSnapshot(JSON.stringify(world.capture()))};
}

test('full native states agree through motion, jump, clutch, camera, analog and gravity revisions after reload',t=>{
  const {game,world,basis,outputs,save}=run(t,true);
  game.press('right');game.step(34);
  game.press('jump');game.step(22);game.press('jump',false);
  game.press('clutch');game.step(36);game.press('right',false);
  game.setAnalog(-.7,.25);basis.rightX=0;basis.rightZ=-1024;basis.invertedPitch=true;game.step(48);
  game.setCourtyardGravity(false);game.step(10);
  game.setCourtyardGravity(true);game.turnAvatar(48,12);game.step(30);
  const storage=new Map(),device={setItem:(k,v)=>storage.set(k,v),getItem:k=>storage.get(k)};
  writeDeviceScene(device,JSON.stringify(save()));
  const scene=readDeviceScene(device),record=scene.sharedPlate.nativeRecording,body=game.getState().actor;
  const original=JSON.stringify(scene),history=world.recorder.history.save();
  assert.equal(record.format,'wf-courtyard-movement-2');
  assert.equal(record.exact.identity.component.revision,GRAVY_PHYSICS_REVISION);
  assert.equal(record.exact.identity.numeric.positionScale,PLATE_SCALE);
  assert.equal(record.exact.identity.numeric.hz,PLATE_HZ);
  assert.equal(record.exact.steps.length,180);
  assert.ok(record.exact.steps[0].seed.grounded);
  assert.equal(record.exact.steps.filter(step=>step.seed).length,1);
  assert.ok(record.exact.steps.some(step=>step.basis.invertedPitch));
  assert.ok(record.exact.steps.some(step=>step.view));
  const windows=[...record.exact.collisions.filter(item=>item.data.space),...(record.exact.layouts??[])];
  assert.ok(windows.some(item=>item.data.space.gravityFluid===null));
  assert.ok(windows.some(item=>item.data.space.gravityFluid?.bottom===430));
  assert.ok(windows.some(item=>item.data.space.housingPlates.length));
  assert.ok(outputs.get(35).vy<0);
  assert.equal(outputs.get(60).clutchActive,true);
  const replay=createSavedSceneRecording(scene);
  assert.equal(replay.inspect(180).mode,'exact');
  for(const [tick,expected] of outputs){
    const result=replay.inspect(tick);
    assert.equal(result.mode,'exact',result.dependency);
    assert.deepEqual(JSON.parse(JSON.stringify(result.state)),expected,'Complete authoritative state at tick '+tick);
  }
  replay.inspect(35).state.motion.speed=0;
  assert.deepEqual(JSON.parse(JSON.stringify(replay.inspect(35).state)),outputs.get(35));
  assert.equal(JSON.stringify(scene),original);
  assert.deepEqual(game.getState().actor,body);
  assert.deepEqual(world.recorder.history.save(),history);
});

test('first divergence stops exact claims even on a later seek, while positions remain evidence',t=>{
  const {game,save}=run(t);
  game.press('forward');game.step(45);
  for(const [change,reason] of [
    [record=>record.details[14][9]^=1,/diverged/],
    [record=>record.details[14][1]++,/diverged/],
    [record=>record.exact.steps[14].basis.rightX=800,/diverged/],
    [record=>delete record.exact.steps[14].basis,/input basis/],
    [record=>record.exact.steps[14].collision='lost-geometry',/lost-geometry/],
    [record=>record.exact.steps[14].worldTick++,/clock gap/],
    [record=>record.exact.steps[14].proof='invalid',/diverged/]
  ]){
    const scene=save();change(scene.sharedPlate.nativeRecording);
    const replay=createSavedSceneRecording(scene),tail=replay.inspect(45);
    assert.equal(tail.mode,'detail');assert.match(tail.dependency,/tick 15/);
    assert.match(tail.dependency,reason);
    assert.match(tail.label,/Retained position/);
    assert.equal(replay.inspect(14).mode,'exact');
  }
});

test('missing dependencies, unsupported component, retention holes and explicit new seeds',t=>{
  const {game,save}=run(t);
  game.step(25);
  for(const [change,reason] of [
    [record=>record.exact.identity.environment.revision='missing-map-revision',/missing-map-revision/],
    [record=>record.exact.identity.component.revision++,/component/],
    [record=>record.exact.identity.numeric.hz=60,/timebase/],
    [record=>delete record.exact.steps[0].seed,/seed/],
    [record=>record.exact.collisions=[],/Missing collision dependency/],
    [record=>record.exact.collisions[0].data.space.plates[0].floor++,/Changed collision dependency/]
  ]){
    const scene=save();change(scene.sharedPlate.nativeRecording);
    const frame=createSavedSceneRecording(scene).inspect(25);
    assert.equal(frame.mode,'detail');assert.match(frame.dependency,reason);
  }
  const missing=save();missing.sharedPlate.nativeRecording.details.splice(14,1);
  const gap=createSavedSceneRecording(missing);
  assert.equal(gap.inspect(14).mode,'exact');
  assert.equal(gap.inspect(15).mode,'gap');assert.match(gap.inspect(15).dependency,/tick 15/);
  assert.match(gap.inspect(16).dependency,/retention gap/);
  assert.ok(game.setMovement('spring'));game.step(3);
  assert.ok(game.setMovement('gravy'));game.step(5);
  const replay=createSavedSceneRecording(save());
  assert.equal(replay.inspect(25).mode,'exact');
  assert.match(replay.inspect(26).dependency,/Unsupported movement component spring/);
  assert.match(replay.inspect(33).label,/ticks 29–33/);
});

test('unrecorded relocation breaks continuity and the next supported interval starts independently',t=>{
  const {game,save}=run(t);
  game.step(4);game.placeActor({x:400,y:430,z:120});game.step(3);
  const replay=createSavedSceneRecording(save());
  assert.equal(replay.inspect(4).mode,'exact');
  assert.match(replay.inspect(5).dependency,/External body change/);
  assert.match(replay.inspect(7).label,/ticks 6–7/);
});

test('retention rebases the real pre-step body after reload, then removes exact inputs with checkpoint-only mode',t=>{
  const {game,save,outputs}=run(t);
  game.press('right');game.step(48);game.press('right',false);game.step(612);
  const scene=save(),record=scene.sharedPlate.nativeRecording;
  const loaded=nativeMovementHistory(record);
  loaded.retention(5);
  const shortened=loaded.save();
  assert.equal(shortened.exact.steps.length,600);
  assert.equal(shortened.exact.steps[0].tick,61);
  assert.deepEqual(JSON.parse(JSON.stringify(shortened.exact.steps[0].seed)),outputs.get(60));
  scene.sharedPlate.nativeRecording=shortened;
  const replay=createSavedSceneRecording(scene);
  assert.equal(replay.inspect(60).mode,'gap');
  assert.equal(replay.inspect(61).mode,'exact');
  assert.equal(replay.inspect(660).mode,'exact');
  assert.equal(replay.inspect(1).mode,'checkpoint');
  loaded.retention(0);
  assert.equal(loaded.save().details.length,0);
  assert.equal(loaded.save().exact,undefined);
  assert.equal(loaded.replay(660),null);
});

test('a detached branch replays without replacing the original body or retained history',t=>{
  const {game,world,save}=run(t);
  game.press('left');game.step(23);game.press('left',false);
  const original=game.getState().actor,history=world.recorder.history.save();
  assert.ok(world.recorder.freeze());
  assert.equal(world.recorder.step('backward',12,true,true),12);
  const branch=save(),replay=createSavedSceneRecording(branch);
  const detached=game.getState().actor;
  assert.ok(world.recorder.return());
  assert.equal(replay.inspect(35).mode,'exact');
  assert.equal(replay.inspect(35).actor.y,detached.y);
  assert.equal(replay.inspect(35).state.clutchActive,true);
  assert.deepEqual(game.getState().actor,original);
  assert.deepEqual(world.recorder.history.save(),history);
});
test('the full courtyard keeps changing slabs for thirty seconds without overflowing the player checkpoint',t=>{
  const {game,world,outputs}=run(t,true);
  game.press('forward');game.step(58);game.press('forward',false);
  game.step(3580);
  const text=JSON.stringify(world.capture()),scene=parseSceneSnapshot(text),record=scene.sharedPlate.nativeRecording;
  assert.equal(record.exact.steps.length,3600);
  assert.equal(record.exact.steps.filter(step=>step.boundary).length,0,'No retention-budget loss');
  assert.ok(text.length<4*1024*1024,'A player checkpoint requires '+text.length+' characters');
  const replay=createSavedSceneRecording(scene);
  for(const tick of [39,88,3638]){
    const frame=replay.inspect(tick);
    assert.equal(frame.mode,'exact',frame.dependency);
    assert.deepEqual(JSON.parse(JSON.stringify(frame.state)),outputs.get(tick));
  }
  const loaded=nativeMovementHistory(record);
  assert.deepEqual(loaded.save(),record);
  loaded.retention(5);
  assert.equal(loaded.save().details.length,600);
  assert.deepEqual(JSON.parse(JSON.stringify(loaded.replay(3638).body)),outputs.get(3638));
  loaded.retention(0);assert.equal(loaded.save().exact,undefined);
});
test('shared layouts reject missing, changed or ambiguous terrain and preserve a valid prefix on a bad position',t=>{
  const {game,save}=run(t,true);
  game.step(26);
  const scene=save(),exact=scene.sharedPlate.nativeRecording.exact;
  assert.ok(exact.layouts.length<exact.collisions.length);
  const first=exact.steps[0].collision;
  const layout=exact.collisions.find(c=>c.digest===first).data.layout;
  assert.ok(layout);
  for(const [edit,message] of [
    [(table,row)=>table.splice(table.indexOf(row),1),/Missing collision layout/],
    [(table,row)=>row.data.space.plates[0].floor++,/Changed collision layout/],
    [(table,row)=>table.push(structuredClone(row)),/Ambiguous collision layout/]
  ]){
    const copy=structuredClone(scene),record=copy.sharedPlate.nativeRecording;
    const table=record.exact.layouts;
    edit(table,table.find(row=>row.digest===layout));
    assert.match(createSavedSceneRecording(copy).inspect(1).dependency,message);
    assert.match(nativeMovementHistory(nativeMovementHistory(record).save()).replay(1).dependency,message);
  }
  const tail=exact.steps.findLast(s=>s.collision!==first);
  const at=exact.steps.find(s=>s.collision===tail.collision).tick;
  exact.collisions.find(c=>c.digest===tail.collision).data.positions[0]+=1;
  const replay=createSavedSceneRecording(scene);
  assert.equal(replay.inspect(at-1).mode,'exact');
  assert.match(replay.inspect(at).dependency,/Changed collision dependency/);
});

for (const split of [false,true]) test('foreign recording expires at the original retention edge despite '+
    (split?'repeated short saves and reopens':'an uninterrupted new session'),t=>{
  const {game,world,save,outputs}=run(t);
  world.recorder.history.retention(5);
  game.step(25);
  const original=save(),before=original.sharedPlate.nativeRecording;
  const actual=structuredClone(before.exact.identity);
  before.exact.identity.environment.revision='archived-release';
  const bytes=JSON.stringify(before);
  assert.ok(world.restore(original));
  for(let i=0;i<4;i++){
    if(i && split)assert.ok(world.restore(save()));
    game.step(i===3?149:150);
    const record=save().sharedPlate.nativeRecording;
    assert.equal(record.exact.identity.environment.revision,'archived-release');
    assert.match(nativeMovementHistory(record).replay(25).dependency,/archived-release/);
  }
  const last=save();
  assert.equal(last.session.tick,624);
  assert.equal(last.sharedPlate.nativeRecording.details[0][0],25);
  if(split)assert.ok(world.restore(last));
  game.step(4);
  const next=save().sharedPlate.nativeRecording;
  assert.equal(next.details[0][0],29);
  assert.deepEqual(next.exact.identity,actual);
  const history=nativeMovementHistory(next);
  assert.match(history.replay(625).dependency,/archived-release/);
  assert.deepEqual(history.starts(),[626]);
  assert.deepEqual(JSON.parse(JSON.stringify(history.replay(628).body)),outputs.get(628));
  assert.equal(JSON.stringify(before),bytes);
});

test('missing collision payloads name the exact dependency and preserve the earlier interval',t=>{
  const {game,save}=run(t);
  game.step(6);game.setCourtyardGravity(false);game.step(26);
  for(const damage of ['absent','null']){
    const scene=save(),record=scene.sharedPlate.nativeRecording;
    const digest=record.exact.steps.find(step=>step.tick===7).collision;
    const row=record.exact.collisions.find(c=>c.digest===digest);
    if(damage==='absent')delete row.data;else row.data=null;
    const bytes=JSON.stringify(scene);
    for(const source of [record,nativeMovementHistory(record).save()]){
      const history=nativeMovementHistory(source);
      assert.ok(history.replay(6).body);
      assert.equal(history.replay(7).dependency,'Exact replay stopped at tick 7 · Missing collision dependency '+digest+'.');
      assert.equal(history.replay(32).dependency,history.replay(7).dependency);
      assert.equal(history.replay(32).body,undefined);
    }
    assert.equal(JSON.stringify(scene),bytes);
  }
});

test('a rolling unsupported interval preserves one stop reason across incremental expiration and reopens',t=>{
  const {game,save}=run(t);
  game.step(240);
  const record=save().sharedPlate.nativeRecording;
  record.exact.steps[6].proof='lost';
  const original=JSON.stringify(record);
  const a=nativeMovementHistory(record);
  const reason=a.replay(7).dependency;
  assert.match(reason,/tick 7 .*diverged/);
  a.expire(30*PLATE_HZ+199);
  let b=nativeMovementHistory(record);
  for(let tick=7;tick<=199;tick++){
    b.expire(30*PLATE_HZ+tick);
    if(tick%31===0)b=nativeMovementHistory(b.save());
  }
  const last=b.replay(240);
  assert.equal(last.body,undefined);
  assert.equal(last.dependency.length,reason.length);
  assert.equal(last.dependency,reason);
  assert.equal(a.replay(240).dependency,reason);
  assert.deepEqual(b.save(),a.save());
  assert.equal(JSON.stringify(record),original);
});

test('retained World inputs keep the source revision across a compatible Gravy handoff',async t=>{
  const {pairedEnvironment}=await import('../plate/world-drive-history.js');
  const {game,world,save}=run(t);
  world.recorder.history.retention(5);
  game.step(25);
  const scene=save(),before=scene.sharedPlate.nativeRecording;
  const active=before.exact.identity.environment,prior=pairedEnvironment(active);
  assert.ok(prior);
  before.exact.identity.environment=prior;
  const original=structuredClone(before);
  assert.ok(world.restore(scene));
  game.press('right');game.step(21);game.press('right',false);game.step(12);
  const captured=save(),record=captured.sharedPlate.nativeRecording;
  assert.deepEqual(before,original);
  assert.deepEqual(record.exact.identity,before.exact.identity);
  assert.deepEqual(record.exact.steps.slice(0,25),before.exact.steps);
  assert.equal(record.exact.steps[25].sourceScene,active.revision);
  const restored=nativeMovementHistory(record);
  for(let tick=1;tick<=58;tick++)assert.ok(restored.replay(tick).body,'reopen '+tick);
  for(const revision of ['missing',prior.revision,undefined]){
    const altered=structuredClone(record),step=altered.exact.steps[25];
    if(revision)step.sourceScene=revision;else delete step.sourceScene;
    const invalid=nativeMovementHistory(altered);
    assert.ok(invalid.replay(25).body);
    assert.ok(invalid.replay(26).dependency);
  }
  assert.ok(world.restore(captured));
  game.step(566);
  const edge=save();
  assert.equal(edge.sharedPlate.nativeRecording.details[0][0],25);
  assert.ok(nativeMovementHistory(edge.sharedPlate.nativeRecording).replay(25).body);
  assert.ok(world.restore(edge));
  game.step(4);
  const next=save().sharedPlate.nativeRecording,history=nativeMovementHistory(next);
  assert.equal(next.details[0][0],29);
  assert.deepEqual(next.exact.identity.environment,active);
  assert.ok(history.replay(29).body);
  assert.ok(history.replay(628).body);
});

test('old and restored title World files keep their own proofs after admission',async t=>{
  const {priorEnvironments,matchesEnvironment}=await import('../plate/world-drive-history.js');
  const {nativeReplayIdentity}=await import('../plate/native-exact-replay.js');
  const active=nativeReplayIdentity().environment;
  const revisions=priorEnvironments(active);
  assert.deepEqual(revisions.map(v=>v.revision),[
    '06d560153107a8ff87d33fb214824bb045571be76c9ad684858ac8a3816ea8d1',
    'be190eff0974d954644b4cfbdfacf56864fb82fdbac134cc672e43e0bf0653bf',
    '30710100b21ab541620c374b74c430ac570c2f3540937ec55683d419e3ecbe8e',
    '87b572d839ca8e113f53a2b1d35c2c43061f96eddeec6b5e5cd96ad3c690921e',
    '553360cc285d9fa61c6153aa3857d29820d0c97822282951390ea7b26e8f2b1b'
  ]);
  assert.equal(matchesEnvironment({...active,revision:'unmeasured'},active),false);
  for(const source of revisions){
    assert.equal(matchesEnvironment({...source,mapId:'other'},active),false);
    const {game,world,save,outputs}=run(t);
    game.step(25);
    const scene=save();
    scene.sharedPlate.nativeRecording.exact.identity.environment=source;
    const previous=structuredClone(scene.sharedPlate.nativeRecording.exact);
    assert.ok(world.restore(scene));
    game.press('right');game.step(21);game.press('right',false);game.step(12);
    const file=save(),record=file.sharedPlate.nativeRecording;
    assert.deepEqual(record.exact.identity,previous.identity);
    assert.deepEqual(record.exact.steps.slice(0,25),previous.steps);
    const reopened=nativeMovementHistory(record);
    for(let i=1;i<=58;i++)assert.deepEqual(reopened.replay(i).body,outputs.get(i));
    for(const revision of [undefined,...revisions.map(p=>p.revision),'unmeasured']){
      const copy=structuredClone(record),step=copy.exact.steps[25];
      if(revision)step.sourceScene=revision;else delete step.sourceScene;
      const invalid=nativeMovementHistory(copy);
      assert.ok(invalid.replay(25).body);
      assert.ok(invalid.replay(26).dependency);
    }
  }
});
