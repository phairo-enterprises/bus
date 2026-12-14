import {readFileSync} from 'node:fs';
import {recordedRunner} from '../plate/archived-runner.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {PLATE_SCALE,spawnPlateBody,stepPlateBody,MOVEMENT_COMPONENTS,compileMovement,GRAVY_PHYSICS_REVISION} from '../plate/plate-movement.js';
import {nativeMovementHistory} from '../plate/native-movement-history.js';
import {createSavedSceneRecording} from '../plate/saved-scene-recording.js';
import {inspectNativeReplay} from '../plate/native-replay-analysis.js';
import {compareNativeVariants,readNativeTrials} from '../plate/native-movement-trials.js';
import {inspectSceneDependencies} from '../plate/scene-dependency-inspection.js';
import {replayDigest} from '../plate/replay-digest.js';

// Unmodified #269 native capture. Includes locked and unlocked Runner steps.
const archive=JSON.parse(readFileSync(new URL('./fixtures/archived-runner-r11.json',import.meta.url),'utf8'));
const copy=value=>JSON.parse(JSON.stringify(value));
const runner={id:'runner',revision:GRAVY_PHYSICS_REVISION,
  definition:replayDigest(JSON.stringify(recordedRunner))};
function open(t,{registered=true,intercept}={}){
  const game=createPlateGame(null,registered?{sharedJungleGround:sharedJungleWorld}:{});
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  const history=nativeMovementHistory(),after=new Map();
  game.onMovementSample((tick,body,input,sample)=>{
    after.set(tick,copy(body));
    history.record(tick,body,input,sample);
  },(...args)=>history.prepare(...(intercept?intercept(args):args)));
  const scene=()=>JSON.parse(history.serializeScene({app:{room:'world'},session:{tick:game.getState().tick}}));
  return {game,history,after,scene};
}

test('the archived R11 Gravy → Runner → Gravy recording still decodes at every tick',t=>{
  const {game,after,history}=open(t),map=game.courtyardMap;
  const body=spawnPlateBody(...map.spawn,map),basis=game.eyeBasis();
  const maxX=Math.max(...map.platforms.map(([x,,w])=>x+w))*PLATE_SCALE;
  // Reconstruct the component track recorded before phase and equipment
  // became independent. Equipping an item today resets velocity explicitly.
  for(let tick=1;tick<=32;tick++){
    const oldRace=tick>4 && tick<=27;
    const plan=oldRace?recordedRunner:compileMovement(MOVEMENT_COMPONENTS.gravy);
    const skills=oldRace?tick>22:{groundJump:true,airJump:true,groundDash:true,airDash:true};
    const input={left:tick>4,backward:tick>4};
    const sample=history.prepare(body,plan,map,maxX,skills,basis,tick-1,tick);
    stepPlateBody(body,input,plan,map,maxX,skills,basis,tick-1,tick);
    after.set(tick,copy(body));history.record(tick,body,input,sample);
  }
  // Full body sequence captured from the unmodified #269 runtime.
  assert.equal(replayDigest(JSON.stringify([...after.values()])),
    '074c0742350768f248f8673ffdb0086ddf81613a10c05b8be6482392c5719339');
  const scene=()=>JSON.parse(history.serializeScene({app:{room:'world'},session:{tick:32}}));
  const saved=scene(),raw=saved.sharedPlate.nativeRecording;
  assert.deepEqual(raw,copy(history.save()));
  const h=nativeMovementHistory(copy(raw)),analysis=inspectNativeReplay(saved);
  const playback=createSavedSceneRecording(saved);
  assert.equal(analysis.firstUnavailable,null);
  for(const [tick,state] of after){
    const replay=h.replay(tick);
    assert.deepEqual(replay?.body,state,'step '+tick+' '+(replay?.dependency??''));
    const tag=analysis.frame(tick).component;
    if(tick>4 && tick<=27)assert.deepEqual(tag,{...runner,abilities:tick>22});
    else assert.equal(tag.id,'gravy');
    const frame=playback.inspect(tick);
    assert.equal(frame.mode,'exact');
    assert.match(frame.label,tick>4 && tick<=27 ? /replay · Runner ·/ : /replay · Gravy ·/);
  }
  const refs=inspectSceneDependencies(saved).filter(r=>r.id==='component · runner');
  assert.deepEqual(refs.map(r=>[r.tick,r.error]),[[5,undefined],[23,undefined]]);
});

test('a retained R11 trial reopens locked and unlocked inputs without offering a new Runner trial',()=>{
  const {scene,trial}=archive;
  const trials=readNativeTrials(scene,copy(trial));
  assert.deepEqual(trials,trial);
  assert.deepEqual(trials.actions[4].component,{...runner,abilities:false});
  assert.deepEqual(trials.actions[11].component,{...runner,abilities:true});
  assert.deepEqual(trials.trials[0].trajectory,trials.original.trajectory);
  assert.deepEqual(trials.trials[0].events,trials.original.events);
  assert.throws(()=>compareNativeVariants(scene,['runner']));
  trials.actions[6].component.abilities=true;
  assert.throws(()=>readNativeTrials(scene,trials),/differs/);
});

// Exercise historical decoding without installing a retired kit on a player.
function oldSteps(t,count,{registered=true,intercept}={}){
  const {game,history,after}=open(t,{registered}),map=game.courtyardMap;
  const body=spawnPlateBody(...map.spawn,map),basis=game.eyeBasis();
  const maxX=Math.max(...map.platforms.map(([x,,w])=>x+w))*PLATE_SCALE;
  history.retention(5);
  for(let tick=1;tick<=count;tick++){
    const input={left:tick>120 && tick<=144};
    const args=[body,recordedRunner,map,maxX,false,basis,tick-1,tick];
    const sample=history.prepare(...(intercept?intercept(args):args));
    stepPlateBody(body,input,recordedRunner,map,maxX,false,basis,tick-1,tick);
    after.set(tick,copy(body));history.record(tick,body,input,sample);
  }
  const scene=()=>JSON.parse(history.serializeScene({app:{room:'world'},session:{tick:count}}));
  return {scene,history,after};
}

test('missing or changed Runner identity cannot pass a stationary proof',t=>{
  const {scene}=oldSteps(t,4);
  for(const change of [
    s=>{delete s.component;},s=>{s.component=null;},s=>{s.component.revision++;},
    s=>{s.component.definition='changed';},s=>{s.component.abilities=true;},
    s=>{s.component.abilities={};},s=>{s.component.id='gravy';}
  ]){
    const data=scene(),saved=data.sharedPlate.nativeRecording;
    change(saved.exact.steps[1]);
    const h=nativeMovementHistory(saved);
    assert.ok(h.replay(1).body);
    assert.match(h.replay(2).dependency,/changed registered Runner|diverged/);
    assert.equal(h.replay(3).body,undefined);
    const frame=createSavedSceneRecording(data).inspect(2);
    assert.notEqual(frame.mode,'exact');
    assert.doesNotMatch(frame.label,/Runner|Gravy/);
  }
  const data=scene();
  data.sharedPlate.nativeRecording.exact.steps[2].component.definition='unavailable';
  assert.ok(inspectSceneDependencies(data).some(r=>r.tick===3&&r.error=== 'Unavailable historical component'));
  const saved=scene().sharedPlate.nativeRecording;
  saved.details[2][9]^=1;
  assert.equal(nativeMovementHistory(saved).replay(3).body,undefined);
});

test('recording stays closed outside the registered world or on a changed plan',t=>{
  for(const intercept of [
    a=>{a[2]={...a[2],worldFoundation:false};return a;},
    a=>{a[2]={...a[2],surveyRevision:7};return a;},
    a=>{a[2]={...a[2],sharedJungle:{id:'rat-002'}};return a;},
    a=>{a[1]={...a[1],speed:101};return a;},
    a=>{a[4]={groundJump:true};return a;}
  ]){
    const {history}=oldSteps(t,1,{intercept});
    assert.match(history.replay(1).dependency,/Unsupported movement component runner/);
  }
  const {history}=oldSteps(t,1,{registered:false});
  assert.match(history.replay(1).dependency,/Unsupported movement component runner/);
});

test('rolling and reopened five-second windows retain the exact Runner pre-step seed',t=>{
  const {after,history}=oldSteps(t,624);
  const saved=history.save();
  assert.equal(saved.details.length,600);
  assert.equal(saved.details[0][0],25);
  const reopened=nativeMovementHistory(copy(saved));
  for(const t of [25,120,144,624])assert.deepEqual(reopened.replay(t).body,after.get(t));
  reopened.expire(644);
  const next=nativeMovementHistory(copy(reopened.save()));
  assert.deepEqual(next.replay(45).body,after.get(45));
  assert.deepEqual(next.replay(624).body,after.get(624));
  next.retention(0);assert.equal(next.save().details.length,0);
});
