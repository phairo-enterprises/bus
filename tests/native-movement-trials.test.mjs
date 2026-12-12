import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {compileMovement,MOVEMENT_COMPONENTS,PLATE_SCALE,stepPlateBody} from '../plate/plate-movement.js';
import {createSavedSceneRecording} from '../plate/saved-scene-recording.js';
import {nativeMovementHistory,nativeInputNames} from '../plate/native-movement-history.js';
import {compareNativeVariants,nativeVariant,readNativeTrials} from '../plate/native-movement-trials.js';
import {inspectNativeReplay} from '../plate/native-replay-analysis.js';
import {replayDigest} from '../plate/replay-digest.js';
import {parseSceneSnapshot} from '../world/scene-snapshots.js';

const json=value=>JSON.parse(JSON.stringify(value));
const hash=value=>replayDigest(JSON.stringify(value));
const pose=body=>['x','y','z','vx','vy','vz','lookX','lookZ','grounded'].map(k=>body[k]);

// Listen independently at the native admission point, keeping the full
// authored map for an oracle which never consumes the recording's geometry.
function fixture(t,{obstacle='box',extra={},observe=false,notify=assert.fail}={}){
  const basis={rightX:1024,rightZ:0,invertedPitch:false},camera=()=>basis;
  const game=createPlateGame(null,{cameraBasis:camera});
  game.start({mode:'play'});
  t.after(()=>game.destroy());
  const admissions=[],actual=[],listen=game.onMovementSample;
  let before;
  if(observe)game.onMovementSample=(record,prepare)=>listen((tick,actor,input,sample)=>{
    actual.push(json(actor));
    admissions.push({...before,tick,input:structuredClone(input)});
    record(tick,actor,input,sample);
  },(actor,component,map,maxX,skills,basis,frame,worldTick)=>{
    before={seed:json(actor),map,maxX,skills,basis:{...basis},frame,worldTick};
    return prepare(actor,component,map,maxX,skills,basis,frame,worldTick);
  });
  const world=createWorldPlay(game,camera,notify,{setTimeout,clearTimeout});
  const {space}=game.getState().map;
  const wall={x:432,z:116,halfWidth:6,halfDepth:30,top:180};
  const floor={id:'authored-floor',minX:-2100,maxX:2100,minZ:-1300,maxZ:1300,floor:430,thickness:18};
  game.setWorldLayout({signature:'private-native-trial',places:[],space:{...space,plates:[floor],
    solids:obstacle==='box'?[wall]:[],
    roundSolids:obstacle==='column'?[{...wall,bottom:440,shape:'column'}]:[],...extra}},true);
  assert.ok(game.placeActor({x:390,y:430,z:116}));
  const save=()=>parseSceneSnapshot(JSON.stringify(world.capture()));
  return {game,world,basis,save,admissions,actual};
}
function jumpRun(game){
  game.press('right');game.press('crawl');game.step(12);
  game.press('jump');game.step(1);game.press('jump',false);game.step(7);
  game.press('crawl',false);game.step(83);game.press('right',false);game.step(5);
}
function oracle(admissions,source){
  const body=structuredClone(admissions[0].seed);
  const plan=compileMovement(typeof source==='string'?MOVEMENT_COMPONENTS[source]:source);
  const trajectory=[],events=[];
  for(const {tick,input,map,maxX,skills,basis,frame,worldTick} of admissions){
    const grounded=body.grounded,outcome={contact:false};
    stepPlateBody(body,input,plan,map,maxX,skills,basis,frame,worldTick,outcome);
    trajectory.push([tick,...pose(body)]);
    if(outcome.contact)events.push({tick,kind:'contact'});
    if(!grounded && body.grounded)events.push({tick,kind:'landing'});
  }
  return {trajectory,events};
}

test('the same 108 native admissions produce exact original, runner and authored paths, with independent contact and landing ticks',t=>{
  const {game,world,admissions,actual,save}=fixture(t,{observe:true});
  jumpRun(game);
  const scene=save(),snapshot=JSON.stringify(scene),record=scene.sharedPlate.nativeRecording;
  const names=['gravy','runner',{id:'portable',name:'Short hop',script:[['stride',16],['leap',48],['gravity',4]]}];
  const histories=names.map(source=>oracle(admissions,source));
  // Keep driving the independently controlled character after the recording.
  game.press('left');game.step(11);
  const actor=game.getState().actor,history=world.recorder.history.save();
  const comparison=compareNativeVariants(scene,names);
  assert.deepEqual(comparison.seed,admissions[0].seed);
  assert.equal(comparison.actions.length,108);
  assert.equal(comparison.original.kind,'historical');
  assert.deepEqual(comparison.original.trajectory,histories[0].trajectory);
  assert.deepEqual(comparison.original.events,histories[0].events);
  assert.equal(comparison.actions[11].mask,16386);
  assert.deepEqual(comparison.actions[11].buttons,['right','crawl']);
  assert.deepEqual(comparison.actions[12].buttons,['right','jump','jumpHeld','crawl']);
  assert.ok(comparison.actions.slice(20).every(a=>!a.buttons.includes('crawl')));
  for(const [i,row] of record.details.entries()){
    const {tick,mask,stick,buttons,frame,worldTick,basis,collision}=comparison.actions[i];
    assert.deepEqual([tick,mask,stick,buttons],[row[0],row[9],row.slice(10),nativeInputNames(row)]);
    assert.deepEqual([frame,worldTick,basis],[admissions[i].frame,admissions[i].worldTick,admissions[i].basis]);
    assert.equal(collision,record.exact.steps[i].collision);
  }
  for(const [i,path] of comparison.trials.entries()){
    assert.equal(path.kind,'counterfactual');
    assert.deepEqual(path.trajectory,histories[i].trajectory);
    assert.deepEqual(path.events,histories[i].events);
    assert.ok(path.events.some(e=>e.kind==='contact'));
    assert.ok(path.events.some(e=>e.kind==='landing'));
  }
  assert.notEqual(comparison.trials[1].events[0].tick,comparison.trials[0].events[0].tick);
  assert.notDeepEqual(comparison.trials[1].trajectory,comparison.original.trajectory);
  const saved=JSON.stringify(comparison);
  names[2].script[0][1]=58;
  comparison.trials[0].trajectory[0][1]=0;
  comparison.actions[0].basis.rightX=0;
  comparison.seed.x=0;
  const retained=readNativeTrials(scene,saved);
  assert.equal(JSON.stringify(retained),saved);
  const replay=createSavedSceneRecording(scene);
  for(let i=107;i>=0;i--)assert.deepEqual(json(replay.inspect(i+1).state),actual[i]);
  assert.equal(JSON.stringify(scene),snapshot);
  assert.deepEqual(game.getState().actor,actor);
  assert.deepEqual(world.recorder.history.save(),history);
  game.step(3);assert.equal(game.getState().tick,122);
});

test('a rounded workshop obstacle absent from the original path is present in a diverging movement trial',t=>{
  const {game,save,admissions}=fixture(t,{observe:true,obstacle:'column'});
  game.press('right');game.press('crawl');game.step(18);
  const scene=save(),comparison=compareNativeVariants(scene,['runner']);
  const expected=oracle(admissions,'runner');
  assert.deepEqual(comparison.original.events,[]);
  assert.ok(expected.events.some(e=>e.kind==='contact'));
  assert.deepEqual(comparison.trials[0].events,expected.events);
  assert.deepEqual(comparison.trials[0].trajectory,expected.trajectory);
  assert.equal(inspectNativeReplay(scene).frame(1).events.shapes,1);
  assert.equal(comparison.trials[0].trajectory.at(-1)[1],410*PLATE_SCALE);
});

test('revisioned PB-01 sources, built-in Gravy and an authored copy keep distinct drive semantics after reopening',t=>{
  const {game,save}=fixture(t,{obstacle:null});
  game.press('right');game.press('crawl');game.step(46);
  const source=json(MOVEMENT_COMPONENTS.gravy),sourceDigest=hash(source);
  const variant={format:'max-movement-variant',version:1,id:'variant-123',name:'Kept Gravy',source,preset:'gravy',
    origin:'gravy@'+sourceDigest,sourceDigest,revision:7};
  const scene=save(),run=compareNativeVariants(scene,[variant,source]);
  const [preset,authored]=run.trials;
  assert.equal(preset.component.revision.revision,7);
  assert.equal(preset.component.preset,'gravy');
  assert.equal(preset.component.definition,run.identity.component.definition);
  assert.notEqual(authored.component.definition,preset.component.definition);
  assert.deepEqual(preset.trajectory,run.original.trajectory);
  assert.notDeepEqual(authored.trajectory,preset.trajectory);
  source.name='Changed locally';
  assert.throws(()=>nativeVariant(variant),/changed source/);
  assert.throws(()=>nativeVariant({...variant,sourceDigest:hash(source)}),/preset/);
  assert.throws(()=>nativeVariant('unknown-preset'),/Unknown movement preset/);
  assert.deepEqual(readNativeTrials(scene,JSON.stringify(run)),run);
  for(const mutate of [
    c=>c.trials[1].trajectory[4][1]++,
    c=>c.trials[0].events.push({tick:42,kind:'landing'}),
    c=>c.actions[4].mask=0,
    c=>c.seed.x++,
    c=>c.identity.numeric.hz=60,
    c=>c.original.kind='counterfactual'
  ]){
    const tamper=json(run);mutate(tamper);
    assert.throws(()=>readNativeTrials(scene,tamper),/differs/);
  }
  game.step(1);assert.throws(()=>readNativeTrials(save(),run),/original recording/);
});

test('a trajectory cannot leave recorded coverage or borrow geometry from an independently controlled actor',t=>{
  const {game,world,save}=fixture(t,{obstacle:null});
  game.press('left');game.press('crawl');game.step(45);
  const scene=save(),original=JSON.stringify(scene),actor=game.getState().actor;
  const history=world.recorder.history.save();
  const fast={id:'fast',name:'Full stride',script:[['stride',300],['gravity',3]]};
  assert.throws(()=>compareNativeVariants(scene,[fast]),/Full stride stopped at tick \d+ · Outside the recorded collision window/);
  const short=compareNativeVariants(scene,[fast],{first:1,last:5});
  assert.equal(short.trials[0].trajectory.length,5);
  assert.equal(JSON.stringify(scene),original);
  assert.deepEqual(game.getState().actor,actor);
  assert.deepEqual(world.recorder.history.save(),history);
});

test('a missing input at a checkpoint or either detailed edge is a dependency, never a new start or a differing body',t=>{
  const {game,save}=fixture(t);
  game.step(125);
  for(const tick of [1,121,125]){
    const scene=save(),record=scene.sharedPlate.nativeRecording;
    record.details.splice(tick-1,1);
    const report=inspectNativeReplay(scene);
    assert.equal(report.firstUnavailable,tick);
    assert.equal(report.firstDifference,null);
    assert.equal(report.prefixEnd,tick===1?null:tick-1);
    assert.equal(report.frame(tick).admitted,null);
    assert.match(report.frame(tick).dependency,/Missing retained native input/);
    assert.throws(()=>compareNativeVariants(scene,['runner'],{first:1,last:125}),new RegExp('tick '+tick));
  }
});

test('a changed component or scene revision stays missing, including a detached load and resave',t=>{
  const {game,save}=fixture(t);
  game.step(4);
  for(const [key,value] of [['environment','5436b67118ef76e77861464f18a745f0fbdd7af0ccd23823ec89ebdcbdcf39c7'],['component',777]]){
    const scene=save(),record=scene.sharedPlate.nativeRecording;
    record.exact.identity[key].revision=value;
    const reopened=nativeMovementHistory(record);
    assert.deepEqual(reopened.save(),record);
    const report=inspectNativeReplay(scene);
    assert.equal(report.prefixEnd,null);
    assert.equal(report.firstDifference,null);
    assert.equal(report.firstUnavailable,1);
    assert.match(report.frame(1).dependency,new RegExp(String(value)));
    assert.throws(()=>compareNativeVariants(scene,['runner']),new RegExp(String(value)));
  }
});

test('missing seed fields name the missing dependency before any simulated pose or divergence is reported',t=>{
  const {game,save}=fixture(t,{obstacle:null});
  game.press('left');game.step(12);
  const scene=save();
  for(const field of ['grounded','motion','rollRemainderX','clutchForced','airJumpSpent','lookX']){
    const broken=structuredClone(scene);
    delete broken.sharedPlate.nativeRecording.exact.steps[0].seed[field];
    const report=inspectNativeReplay(broken);
    assert.equal(report.firstDifference,null,field);
    assert.equal(report.firstUnavailable,1);
    assert.match(report.frame(1).dependency,new RegExp('seed field '+field));
    assert.equal(report.frame(1).fields[0].replayed,undefined);
    assert.throws(()=>compareNativeVariants(broken,['runner']),new RegExp('seed field '+field));
  }
  game.step(603);
  const rebased=save(),h=nativeMovementHistory(rebased.sharedPlate.nativeRecording);
  h.retention(5);
  const record=rebased.sharedPlate.nativeRecording=h.save();
  assert.equal(record.exact.steps[0].tick,16);
  delete record.exact.steps[0].seed.motion.remainderX;
  const report=inspectNativeReplay(rebased);
  assert.equal(report.firstDifference,null);
  assert.equal(report.firstUnavailable,16);
  assert.match(report.frame(16).dependency,/seed field motion\.remainderX/);
});

test('the unsupported active component and its clocks stay visible, then a separate verified seed permits a new trial',t=>{
  const {game,save}=fixture(t);
  game.step(6);game.setMovement('runner');game.step(4);
  game.setMovement('gravy');game.step(9);
  const scene=save(),report=inspectNativeReplay(scene);
  assert.equal(report.prefixEnd,6);
  assert.equal(report.firstUnavailable,7);
  assert.equal(report.firstDifference,null);
  assert.deepEqual(report.intervals,[{first:1,last:6},{first:11,last:19}]);
  const unavailable=report.frame(7);
  assert.equal(unavailable.component?.id,'runner');
  assert.equal(unavailable.component.definition,hash(compileMovement(MOVEMENT_COMPONENTS.runner)));
  assert.equal(unavailable.events.frame,6);
  assert.equal(unavailable.events.worldTick,7);
  assert.equal(unavailable.events.basis.rightX,1024);
  assert.equal(unavailable.fields[0].replayed,undefined);
  assert.equal(report.frame(11).component.id,'gravy');
  assert.throws(()=>compareNativeVariants(scene,['runner'],{first:1,last:19}),/tick 7.*runner/);
  const second=compareNativeVariants(scene,['runner'],{first:11});
  assert.equal(second.actions[0].tick,11);
  assert.equal(second.actions.length,9);
  assert.deepEqual(second.seed,scene.sharedPlate.nativeRecording.exact.steps[10].seed);
});

test('conflicting copies of a later collision identity invalidate only its dependent interval',t=>{
  const {game,save}=fixture(t);
  game.step(19);game.setCourtyardGravity(false);game.step(6);
  const scene=save(),record=scene.sharedPlate.nativeRecording,proof=record.exact;
  const duplicate=structuredClone(proof.collisions.at(-1));
  duplicate.data.space.plates[0].floor++;
  proof.collisions.push(duplicate);
  const source=JSON.stringify(scene),report=inspectNativeReplay(scene);
  assert.equal(report.prefixEnd,19);
  assert.equal(report.firstUnavailable,20);
  assert.equal(report.firstDifference,null);
  const changed=report.frame(20);
  assert.match(changed.dependency,/Ambiguous collision dependency/);
  assert.match(changed.dependency,new RegExp(duplicate.digest));
  assert.equal(changed.events.gravity,undefined);
  const replay=createSavedSceneRecording(scene);
  assert.equal(replay.inspect(19).mode,'exact');
  assert.equal(replay.inspect(20).mode,'detail');
  assert.equal(compareNativeVariants(scene,['runner']).last,19);
  assert.deepEqual(nativeMovementHistory(record).save(),record);
  assert.equal(JSON.stringify(scene),source);
});

test('the full 30-second rolling window keeps one real seed with steering residues and releases expired gravity references',t=>{
  const {game,world,save,actual,admissions}=fixture(t,{obstacle:null,observe:true});
  game.setCourtyardGravity(false);game.step(4);game.setCourtyardGravity(true);
  game.press('left');game.press('crawl');game.step(25);
  game.press('left',false);game.press('crawl',false);game.step(3587);
  const scene=save(),record=scene.sharedPlate.nativeRecording;
  assert.equal(scene.session.tick,3616);
  assert.equal(record.details.length,3600);
  assert.equal(record.exact.steps.length,3600);
  assert.equal(record.exact.steps[0].tick,17);
  assert.deepEqual(record.exact.steps[0].seed,admissions[16].seed);
  assert.ok(record.exact.steps[0].seed.motion);
  assert.ok(record.exact.collisions.every(item=>item.data.space.gravityFluid!==null));
  assert.deepEqual([...new Set(record.exact.steps.map(step=>step.collision))],
    record.exact.collisions.map(item=>item.digest));
  const history=nativeMovementHistory(record);
  assert.equal(history.replay(16),null);
  assert.deepEqual(json(history.replay(3616).body),actual[3615]);
  const trial=compareNativeVariants(scene,['gravy'],{first:17,last:54});
  assert.deepEqual(trial.trials[0].trajectory,trial.original.trajectory);
  assert.equal(trial.actions[0].frame,16);
  assert.deepEqual(trial.actions[0].buttons,['left','crawl']);
  world.recorder.history.retention(0);
  assert.equal(world.recorder.history.save().exact,undefined);
  assert.equal(record.exact.steps.length,3600);
});

test('an authored moving slab is admitted, removed and replayed at the original world ticks on an alternative path',t=>{
  const moving={id:'shutter',minX:432,maxX:440,minZ:60,maxZ:170,floor:220,thickness:233,hp:0};
  const {game,save,admissions}=fixture(t,{obstacle:null,observe:true,extra:{movingPlates:[moving]}});
  game.press('right');game.press('crawl');game.step(4);
  moving.hp=1;game.step(20);
  moving.hp=0;game.step(11);
  const scene=save(),report=inspectNativeReplay(scene);
  const captures=admissions.map(a=>({...a,map:{...a.map,space:{...a.map.space,
    movingPlates:[{...moving,hp:a.tick>=5 && a.tick<=24?1:0}]}}}));
  const expected=oracle(captures,'runner');
  moving.hp=1;moving.minX=400;moving.maxX=415;
  assert.equal(report.prefixEnd,35);
  assert.equal(report.frame(4).events.moving,0);
  assert.equal(report.frame(5).events.moving,1);
  assert.equal(report.frame(5).events.sweepChanged,true);
  assert.equal(report.frame(25).events.moving,0);
  assert.equal(report.frame(25).events.sweepChanged,true);
  const comparison=compareNativeVariants(scene,['runner']);
  const trial=comparison.trials[0];
  assert.deepEqual(comparison.original.events,[]);
  assert.deepEqual(trial.trajectory,expected.trajectory);
  assert.deepEqual(trial.events,expected.events);
  assert.equal(trial.events.at(-1).tick,24);
  assert.ok(trial.trajectory[24][1]>trial.trajectory[23][1]);
  assert.equal(comparison.actions[4].worldTick,5);
  assert.equal(comparison.actions[24].worldTick,25);
});

test('a v1 scene continued under the new recorder retains its original samples without inventing an exact prefix',t=>{
  const {game,world,save}=fixture(t,{obstacle:null,notify:message=>assert.match(message,/^Resumed Backup Strats/)});
  game.press('left');game.step(9);game.press('left',false);
  const original=save(),v1=original.sharedPlate.nativeRecording;
  v1.format='wf-courtyard-movement-1';delete v1.exact;
  const before=JSON.stringify(original);
  assert.ok(world.restore(original));
  game.step(8);
  const scene=save(),record=scene.sharedPlate.nativeRecording,report=inspectNativeReplay(scene);
  assert.deepEqual(record.details.slice(0,9),v1.details);
  assert.equal(report.firstUnavailable,1);
  assert.equal(report.firstDifference,null);
  assert.equal(report.prefixEnd,null);
  assert.deepEqual(report.intervals,[{first:10,last:17}]);
  const replay=createSavedSceneRecording(scene);
  assert.equal(replay.inspect(9).mode,'detail');
  assert.equal(replay.inspect(10).mode,'exact');
  const comparison=compareNativeVariants(scene,['runner']);
  assert.equal(comparison.actions[0].tick,10);
  assert.equal(comparison.actions[7].tick,17);
  assert.equal(JSON.stringify(original),before);
});

test('PB-01 distinguishes a canonical native preset object from JSON copies and rejects invalid revision identities',t=>{
  const {game,save}=fixture(t,{obstacle:null});
  game.press('right');game.press('crawl');game.step(34);
  const preset=MOVEMENT_COMPONENTS.gravy,portable=structuredClone(preset);
  const scene=save(),comparison=compareNativeVariants(scene,[preset,portable]);
  const [builtIn,authored]=comparison.trials;
  assert.equal(builtIn.component.preset,'gravy');
  assert.equal(builtIn.component.definition,hash(compileMovement(preset)));
  assert.deepEqual(builtIn.trajectory,comparison.original.trajectory);
  assert.equal(authored.component.preset,null);
  assert.notDeepEqual(authored.trajectory,builtIn.trajectory);
  assert.deepEqual(readNativeTrials(scene,JSON.stringify(comparison)),comparison);
  const bad={format:'max-movement-variant',version:1,id:'not a PB-01 identity',
    name:'Invalid identity',origin:'gravy',revision:3,source:portable,sourceDigest:hash(portable)};
  assert.throws(()=>nativeVariant(bad),/Invalid movement variant/);
  const file=nativeVariant({...bad,id:'file/local-gear'});
  assert.equal(file.component.revision.id,'file/local-gear');
  assert.equal(file.component.preset,null);
});

test('an unreadable later collision entry leaves the verified prefix available for a retained trial',t=>{
  const {game,save}=fixture(t);
  game.step(6);game.setCourtyardGravity(false);game.step(4);
  const scene=save(),record=scene.sharedPlate.nativeRecording;
  const missing=record.exact.steps[6].collision;
  record.exact.collisions[record.exact.collisions.findIndex(row=>row.digest===missing)]=null;
  const before=JSON.stringify(scene),report=inspectNativeReplay(scene);
  assert.deepEqual(report.intervals,[{first:1,last:6}]);
  assert.equal(report.firstUnavailable,7);
  assert.match(report.frame(7).dependency,new RegExp(missing));
  const run=compareNativeVariants(scene,['runner']);
  assert.deepEqual(run.actions.map(a=>a.tick),[1,2,3,4,5,6]);
  assert.deepEqual(readNativeTrials(scene,JSON.stringify(run)),run);
  assert.throws(()=>compareNativeVariants(scene,['runner'],{last:7}),new RegExp('tick 7.*'+missing));
  assert.equal(JSON.stringify(scene),before);
});

test('an admission gap leaves intact shared layouts inspectable but excludes damaged layout data',t=>{
  const moving={id:'shutter',minX:432,maxX:440,minZ:60,maxZ:170,floor:220,thickness:233,hp:0};
  const {game,save}=fixture(t,{obstacle:null,extra:{movingPlates:[moving]}});
  game.step(2);moving.hp=1;game.step(3);
  const scene=save(),record=scene.sharedPlate.nativeRecording;
  record.details.splice(1,1);
  const good=inspectNativeReplay(scene);
  assert.equal(good.firstUnavailable,2);
  assert.equal(good.frame(3).events.moving,1);
  const {steps,collisions,layouts}=record.exact;
  const window=collisions.find(row=>row.digest===steps[2].collision);
  layouts.find(row=>row.digest===window.data.layout).data.space.plates[0].floor++;
  const bad=inspectNativeReplay(scene);
  assert.equal(bad.prefixEnd,1);
  assert.equal(bad.firstDifference,null);
  assert.equal(bad.frame(3).events.moving,undefined);
  assert.equal(bad.frame(3).events.terrain,undefined);
  assert.equal(good.frame(3).events.moving,1);
});

test('retained single-tick trials require a saved component and complete admission evidence',t=>{
  const {game,save}=fixture(t);
  game.step(3);game.setMovement('runner');game.step(2);game.setMovement('gravy');game.step(1);
  const scene=save(),run=compareNativeVariants(scene,['runner'],{first:6,last:6});
  assert.deepEqual(readNativeTrials(scene,JSON.stringify(run)),run);
  assert.equal(run.actions.length,1);
  for(const change of [r=>r.trials[0]=null,r=>delete r.trials[0].component,r=>delete r.trials[0].component.source]){
    const saved=json(run);change(saved);
    assert.throws(()=>readNativeTrials(scene,JSON.stringify(saved)),/Missing retained movement component/);
  }
  for(const change of [r=>delete r.last,r=>r.actions.push(r.actions[0]),r=>delete r.actions[0].proof]){
    const saved=json(run);change(saved);
    assert.throws(()=>readNativeTrials(scene,JSON.stringify(saved)),/differs/);
  }
});
