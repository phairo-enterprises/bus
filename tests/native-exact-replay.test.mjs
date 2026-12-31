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
    '553360cc285d9fa61c6153aa3857d29820d0c97822282951390ea7b26e8f2b1b',
    'f9b6a5bc6906ed5c24fc6d4a3c8f3af5789ec65e341e52cdc571b4f1e63322bd',
    '69874af897f8225c0164ed681971339db0e112191485a014c69e2d85b5f53286',
    '6379c34be76443401942993089ebb695a3310a218c200c9a825adf6ce2288fa2',
    '405f14df564ef0a9ab5ae8b72d0dec6b5ba2801f3bb05d596fe50a5b0b62ee0e',
    '10c676a7c6d02ed945b0c8e8f67c264833b4bf8b208aabe2b754be9edecdf3f4',
    'b3b7799051d6ebdb3669ed99c52ed3dacaf9e98451fbcef3b33364c96cd2b260',
    'b99553ae8eacb66f06c0dab20cc884e83846ed76b7437059b66291e7ea4ef36b',
    'b09b8d90c6dc896886091c2bcc30d4d65148fdb380df2db618b7b35e737ed4bd'
  ]);
  assert.deepEqual(priorEnvironments({...active,mapId:'engine-tutorial'}),[]);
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

test('067.33 · signed World program aliases are measured, one-way and World-only',async()=>{
  const {priorEnvironments,measuredScene,usesWorldDriveProgram}=await import('../plate/world-drive-history.js');
  const {nativeReplayIdentity}=await import('../plate/native-exact-replay.js');
  const active=nativeReplayIdentity().environment;
  const signed='6379c34be76443401942993089ebb695a3310a218c200c9a825adf6ce2288fa2';
  const timed='405f14df564ef0a9ab5ae8b72d0dec6b5ba2801f3bb05d596fe50a5b0b62ee0e';
  const parked='10c676a7c6d02ed945b0c8e8f67c264833b4bf8b208aabe2b754be9edecdf3f4';
  const cabinet='b3b7799051d6ebdb3669ed99c52ed3dacaf9e98451fbcef3b33364c96cd2b260';
  const combined='b99553ae8eacb66f06c0dab20cc884e83846ed76b7437059b66291e7ea4ef36b';
  const earlier='69874af897f8225c0164ed681971339db0e112191485a014c69e2d85b5f53286';
  const previousSite='b09b8d90c6dc896886091c2bcc30d4d65148fdb380df2db618b7b35e737ed4bd';
  const site='669d9b5f59817d3c5eb7da0b0a5af0a0e3d6243d2581fbd87381e67e438cb291';
  assert.deepEqual(active,{mapId:'backup-strats',revision:site});
  assert.equal(usesWorldDriveProgram(site,previousSite),true);
  assert.equal(usesWorldDriveProgram(previousSite,site),false);
  assert.equal(usesWorldDriveProgram(previousSite,earlier),true);
  assert.equal(usesWorldDriveProgram(site,earlier),true);
  for(const writer of [signed,timed,parked,cabinet,combined,'unmeasured'])
    assert.equal(usesWorldDriveProgram(site,writer),false);
  assert.equal(measuredScene(active),earlier);
  for(const source of [signed,timed,parked]){
    assert.equal(usesWorldDriveProgram(cabinet,source),true);
    assert.equal(usesWorldDriveProgram(source,cabinet),false);
  }
  for(const source of [signed,timed,parked,cabinet]){
    assert.equal(usesWorldDriveProgram(combined,source),true);
    assert.equal(usesWorldDriveProgram(source,combined),false);
    assert.equal(usesWorldDriveProgram('unmeasured',source),false);
  }
  for(const source of ['unmeasured',earlier])assert.equal(usesWorldDriveProgram(combined,source),false);
  for(const mapId of ['engine-tutorial','phone-runner-plane','safeside-jungle','rat-001']){
    const scene={...active,mapId};
    assert.deepEqual(priorEnvironments(scene),[]);
    assert.equal(measuredScene(scene),site);
  }
});

test('Exercise 21.1 retains paid gear, a pending surveyed lip and both World proof programs',async()=>{
  const {createCourtyardMap}=await import('../plate/plate-runtime.js');
  const {sharedJungleWorld}=await import('../plate/shared-jungle-world.js');
  const {standingOn}=await import('../plate/survey-support.js');
  const {readBotBody,writeBotBody}=await import('../plate/attract-bot-state.js');
  const {compileMovement,MOVEMENT_COMPONENTS,spawnPlateBody,stepPlateBody,archivedWorldDrive,signedWorldDrive}=await import('../plate/plate-movement.js');
  const stock=signedWorldDrive,registered=compileMovement(MOVEMENT_COMPONENTS.gravy);
  assert.equal(registered,compileMovement(MOVEMENT_COMPONENTS.gravy));
  assert.notEqual(stock,registered);
  assert.deepEqual(stock,registered);
  assert.notEqual(stock,archivedWorldDrive);assert.deepEqual(stock,archivedWorldDrive);
  const map=sharedJungleWorld(createCourtyardMap(null,true)),S=PLATE_SCALE;
  const [,y]=standingOn(map.space,166,-4544,'s9-basin-04-003');
  const start=()=>spawnPlateBody(166,y,{...map,space:{...map.space,spawnZ:-4544}});
  const skills={groundJump:true,airJump:true,groundDash:true,airDash:true};
  const basis={rightX:1024,rightZ:0,invertedPitch:false};
  const args=(p,i)=>[p,map,map.space.width*S,skills,basis,i,i+1];
  const copy=b=>JSON.parse(JSON.stringify(writeBotBody(b)));
  const open=b=>readBotBody(b,stock,map,true);
  const powered=start();
  for(let i=0;i<4;i++)stepPlateBody(powered,{backward:true},...args(stock,i));
  assert.equal(powered.motion.gradeTarget,6);assert.equal(powered.motion.speed,5);
  const reopened=open(copy(powered));assert(reopened);
  assert.equal(open({...copy(powered),motion:{...powered.motion,gradeTarget:-1}}),null);
  for(let i=4;i<9;i++){
    for(const b of [powered,reopened]){
      const z=b.z;
      stepPlateBody(b,{backward:true},...args(stock,i));
      const travel=b.z-z;
      assert.equal(b.vz,travel+Math.round(-588*travel/S),'one supported step at tick '+(i+1));
    }
    assert.deepEqual(reopened.motion,powered.motion);
    assert.equal(reopened.z,powered.z);
  }
  assert.equal(powered.motion.gradeTarget,16,'the next input used the requested gear');
  const jump=Object.assign(start(),{vz:S});
  stepPlateBody(jump,{clutch:true,jump:true},...args(stock,0));
  assert(jump.pendingLip?.from?.shape==='triangle');
  const saved=copy(jump),lip=open(saved);
  assert.equal(lip.pendingLip.from,jump.pendingLip.from);
  saved.pendingLip.owner='unknown';assert.equal(open(saved),null);
  for(const b of [jump,lip])stepPlateBody(b,{clutch:true},...args(stock,1));
  assert.deepEqual([lip.z,lip.vy,lip.lipJump],[jump.z,jump.vy,jump.lipJump]);

  // The same signed input really diverges at the source boundary.
  const old=nativeMovementHistory(),actor=Object.assign(start(),{vz:S});
  function record(h,p,i){
    const input={clutch:true},a=args(p,i);
    const sample=h.prepare(actor,...a);assert(!sample.boundary,sample.boundary);
    stepPlateBody(actor,input,...a);h.record(i+1,actor,input,sample);
  }
  record(old,stock,0);assert.equal(actor.vz,3508);
  const data=old.save(),current=data.exact.identity.environment.revision;
  assert.ok(nativeMovementHistory(data).replay(1).dependency,'v14 cannot claim a signed proof');
  data.exact.identity.environment.revision='b99553ae8eacb66f06c0dab20cc884e83846ed76b7437059b66291e7ea4ef36b';
  const handoff=nativeMovementHistory(data);assert.equal(handoff.replay(1).body.vz,3508);
  record(handoff,registered,1);assert.equal(actor.vz,3508);
  const mixed=handoff.save();assert.equal(mixed.exact.steps[1].sourceScene,current);
  const restored=nativeMovementHistory(JSON.parse(JSON.stringify(mixed)));
  assert.equal(restored.replay(1).body.vz,3508);assert.equal(restored.replay(2).body.vz,3508);
  const legacy=nativeMovementHistory(),body=Object.assign(start(),{vz:S}),input={clutch:true};
  const sample=legacy.prepare(body,...args(archivedWorldDrive,0));
  stepPlateBody(body,input,...args(archivedWorldDrive,0));legacy.record(1,body,input,sample);
  assert.equal(legacy.replay(1).body.vz,S);
  const wrong=legacy.save();wrong.exact.identity.environment.revision=data.exact.identity.environment.revision;
  assert.ok(nativeMovementHistory(wrong).replay(1).dependency,'a signed writer cannot claim v14');
});

test('021 / 067 · first jump reopens across a retained stationary survey face and rejects substituted lips',async t=>{
  // Retained native left, jump and release from the signed writer.
  const {readFileSync}=await import('node:fs');
  const saved=JSON.parse(readFileSync(new URL('./fixtures/signed-tee-jump.json',import.meta.url),'utf8'));
  const actual=new Map(saved.bodies),history=nativeMovementHistory(saved.history);
  assert.equal(saved.history.exact.identity.environment.revision,'b99553ae8eacb66f06c0dab20cc884e83846ed76b7437059b66291e7ea4ef36b');
  for(let i=1;i<=59;i++)assert.deepEqual(history.replay(i).body,actual.get(i));
  const expected=actual.get(56);
  assert.equal(expected.pendingLip.from.owner,'s9-tee-01-005');
  assert.equal(actual.get(57).pendingLip,null);
  const bytes=JSON.stringify(history.save());
  const reopened=nativeMovementHistory(JSON.parse(bytes));
  for(const tick of [55,56,57,58,59]){
    const result=reopened.replay(tick);
    assert.ok(result.body,result.dependency);
    assert.deepEqual(result.body,actual.get(tick));
  }
  // Retention can leave this one-step reference as the new seed.
  for(const reader of [history,reopened]){
    reader.expire(56+reader.seconds*PLATE_HZ);
    const trimmed=JSON.parse(JSON.stringify(reader.save())),first=trimmed.exact.steps[0];
    assert.equal(first.tick,57);
    assert.deepEqual(first.seed,expected);
    const loaded=nativeMovementHistory(trimmed);
    assert.deepEqual(loaded.replay(57).body,actual.get(57));
    assert.deepEqual(loaded.replay(59).body,actual.get(59));
    for(const change of [
      b=>b.pendingLip.from.owner='s9-other',
      b=>b.pendingLip.from.vertices[0][1]++,
      b=>b.pendingLip.from.halfWidth++,
      b=>b.pendingLip.from.drifting=true,
      b=>b.pendingLip={edge:1,axis:'x',direction:1,from:null},
      b=>b.pendingLip.rolling=true,
      b=>b.grounded=true,
      b=>b.nookRide={id:'other'},
      b=>b.voidTrail={samples:[]}
    ]){
      const changed=structuredClone(trimmed);
      change(changed.exact.steps[0].seed);
      const bad=nativeMovementHistory(changed).replay(57);
      assert.ok(!bad.body);assert.match(bad.dependency,/unsupported authoritative seed/i);
    }
    const altered=structuredClone(trimmed);
    altered.exact.steps[0].proof='unverified';
    assert.match(nativeMovementHistory(altered).replay(57).dependency,/diverged/);
  }
  t.diagnostic(JSON.stringify({tick:56,face:expected.pendingLip.from.owner,retained:57,replayed:59}));
});
