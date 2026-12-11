import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {activityPose} from '../plate/activities-world.js';
import {PLATE_SCALE} from '../plate/plate-movement.js';
import {createSavedSceneRecording} from '../plate/saved-scene-recording.js';
import {nativeMovementHistory} from '../plate/native-movement-history.js';
import {worldToPlate} from '../plate/world-coordinates.js';

const classicText=readFileSync(new URL('./fixtures/classic-claim-scene.json',import.meta.url),'utf8');
const body={x:56*PLATE_SCALE,y:420*PLATE_SCALE,z:0,vx:100,vy:-210,vz:30,lookX:-1024,lookZ:0};

test('native sample poses stay in the courtyard through gaps, interior saves and backwards seeks',()=>{
  const history=nativeMovementHistory();
  history.record(100,body,{jump:true});
  history.retention(0);
  history.retention(5);
  history.record(103,{...body,x:body.x+315,y:body.y-90},{left:true,jumpHeld:true});
  const scene={format:'wf-plate-scene-1',app:{room:'house'},session:{tick:105},sharedPlate:{nativeRecording:history.save()}};
  const original=JSON.stringify(scene), recording=createSavedSceneRecording(scene);
  assert.deepEqual([recording.firstTick,recording.startTick,recording.lastTick,recording.hz],[0,100,105,120]);
  const movement=recording.inspect(103);
  assert.equal(movement.source,'native'); assert.equal(movement.room,'world'); assert.equal(movement.mode,'detail');
  assert.equal(movement.actor.x,56+315/PLATE_SCALE); assert.equal(movement.actor.y,420-90/PLATE_SCALE);
  assert.match(movement.label,/Retained position.*left, jumpHeld/);
  assert.match(movement.dependency,/component revision/);
  for(const tick of [104,101,105,102,99,0]){
    assert.equal(recording.inspect(tick).mode,'gap'); assert.equal(recording.inspect(tick).actor,null);
  }
  assert.equal(recording.inspect(100).mode,'checkpoint'); assert.deepEqual(recording.inspect(103),movement);
  assert.throws(()=>recording.inspect(-1)); assert.throws(()=>recording.inspect(103.5));
  assert.equal(JSON.stringify(scene),original);
});

test('classic replay distinguishes checkpoints, solved witnesses and retained-input simulation',()=>{
  const scene=JSON.parse(classicText);
  const recording=createSavedSceneRecording(scene);
  for (const [tick,mode,x,y] of [[0,'checkpoint',0,0],[16,'reconstructed',120,147],
    [121,'exact',600,966],[130,'exact',540,945],[136,'checkpoint',480,912]]) {
    const frame=recording.inspect(tick);
    assert.equal(frame.mode,mode);
    if (mode==='reconstructed') {
      assert.equal(frame.actor,null);
      assert.deepEqual(frame.witness,worldToPlate(x/1000,y/1000,0));
    } else assert.deepEqual(frame.actor,worldToPlate(x/1000,y/1000,0));
  }
  assert.match(recording.inspect(16).label,/inferred inputs/);
  assert.match(recording.inspect(121).label,/retained inputs/);
  assert.deepEqual(scene,JSON.parse(classicText));
  scene.app.room='rat';
  const interior=createSavedSceneRecording(scene).inspect(130);
  assert.deepEqual(interior.actor,activityPose('rat',{x:540,y:945,z:0}));
});

test('a classic continuation preserves an incomplete original prefix, a gap and native courtyard motion',()=>{
  const scene=JSON.parse(classicText), history=nativeMovementHistory();
  scene.app.room='cloud'; scene.session.tick=150;
  history.record(147,body,{forward:true});
  scene.sharedPlate={recorderThroughTick:136,nativeRecording:history.save()};
  const replay=createSavedSceneRecording(scene);
  assert.equal(replay.inspect(120).mode,'checkpoint');
  assert.equal(replay.inspect(120).actor,null);
  assert.match(replay.inspect(120).dependency,/room missing/);
  assert.match(replay.inspect(120).coordinates,/mm$/);
  assert.equal(replay.startTick,147);
  assert.match(replay.inspect(125).dependency,/endpoint missing/);
  assert.equal(replay.inspect(145).actor,null);
  assert.equal(replay.inspect(147).source,'native');
  assert.equal(replay.inspect(147).room,'world');
  assert.equal(replay.inspect(150).actor,null);
});

test('classic journal changes select the room at the recorded tick and survive a continuation',()=>{
  const scene=JSON.parse(classicText);
  scene.app.journal=[
    {tick:20,kind:'world entry',data:{room:'rat'}},
    {tick:90,kind:'return to body',data:{from:'rat'}},
    {tick:90,kind:'world entry',data:{room:'house'}},
    {tick:137,kind:'visit plate',data:{id:'some-later-place'}}
  ];
  scene.app.room='cloud'; scene.session.tick=145;
  scene.sharedPlate={recorderThroughTick:136,recorderRoom:'house'};
  const replay=createSavedSceneRecording(scene);
  for(const [tick,room] of [[0,'world'],[19,'world'],[20,'rat'],[89,'rat'],[90,'house'],[120,'house']]){
    assert.equal(replay.inspect(tick).room,room);
  }
  delete scene.sharedPlate.recorderRoom;
  assert.equal(createSavedSceneRecording(scene).inspect(120).room,'house');
});

test('unknown recorder and component versions preserve independent classic evidence',()=>{
  const scene=JSON.parse(classicText);
  scene.session.tick=148;
  scene.sharedPlate={recorderThroughTick:136,recorderRoom:'world',nativeRecording:{format:'wf-courtyard-movement-99'}};
  scene.session.checkpoints[1].component.version=99;
  const replay=createSavedSceneRecording(scene);
  assert.equal(replay.inspect(0).mode,'checkpoint');
  assert.match(replay.inspect(16).dependency,/component field version/);
  assert.equal(replay.inspect(120).mode,'checkpoint');
  assert.match(replay.inspect(141).dependency,/wf-courtyard-movement-99/);
});

test('missing classic components preserve stored observations and independent complete spans',()=>{
  const scene=JSON.parse(classicText);
  delete scene.session.checkpoints[1].component;
  const replay=createSavedSceneRecording(scene);
  assert.equal(replay.inspect(0).mode,'checkpoint');
  assert.equal(replay.inspect(16).actor,null);
  assert.match(replay.inspect(16).dependency,/component/);
  assert.equal(replay.inspect(130).mode,'exact');
  assert.equal(replay.inspect(136).mode,'checkpoint');
});

test('a partial classic export starts at the first retained observation and keeps terminal duplicates',()=>{
  const scene=JSON.parse(classicText);
  scene.session.checkpoints=scene.session.checkpoints.slice(2);
  scene.session.tick=120;
  scene.session.rawInputs=[];
  const terminal={x:23,y:45,z:12};
  scene.session.actor=terminal;
  delete scene.session.component;
  const replay=createSavedSceneRecording(scene);
  assert.equal(replay.firstTick,0); assert.equal(replay.startTick,120);
  assert.equal(replay.inspect(16).mode,'gap');
  assert.deepEqual(replay.inspect(120).actor,worldToPlate(.023,.045,.012));
});
