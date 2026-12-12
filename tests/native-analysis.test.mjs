import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {nativeMovementHistory} from '../plate/native-movement-history.js';
import {nativeReplayIdentity} from '../plate/native-exact-replay.js';
import {inspectNativeReplay} from '../plate/native-replay-analysis.js';
import {openNativeAnalysis} from '../plate/native-analysis-commands.js';

function fixture(t){
  const basis=()=>({rightX:1024,rightZ:0,invertedPitch:false});
  const game=createPlateGame(null,{cameraBasis:basis});
  game.start({mode:'play'});
  const world=createWorldPlay(game,basis,assert.fail);
  t.after(()=>game.destroy());
  game.press('right');game.step(12);
  game.setCourtyardGravity(false);game.step(3);
  game.setCourtyardGravity(true);game.step(5);
  return {game,world,capture:()=>JSON.parse(JSON.stringify(world.capture()))};
}

test('a pose mismatch retains exact prefix, original admissions, changed environment and both field values',t=>{
  const {game,world,capture}=fixture(t);
  const scene=capture(),record=scene.sharedPlate.nativeRecording;
  const original=world.recorder.history.save(),actor=game.getState().actor;
  record.details[12][1]+=2;
  const source=JSON.stringify(scene);
  const report=inspectNativeReplay(scene);
  assert.equal(report.firstDifference,13);
  assert.equal(report.prefixEnd,12);
  assert.equal(report.firstUnavailable,null);
  assert.equal(report.frame(12).status,'agrees');
  const row=report.frame(13);
  assert.deepEqual(row.differences,['x']);
  assert.deepEqual(row.fields[0],{name:'x',recorded:record.details[12][1],replayed:original.details[12][1]});
  assert.equal(row.events.sweepChanged,true);
  assert.equal(row.events.gravity,null);
  assert.deepEqual(row.admitted.buttons,['right']);
  assert.deepEqual(row.events.basis,record.exact.steps[12].basis);
  assert.deepEqual(report.identity,nativeReplayIdentity());
  assert.notEqual(row.proof,row.replayedProof);
  assert.equal(report.frame(14).status,'unavailable');
  assert.equal(report.frame(14).fields[0].replayed,undefined);
  assert.equal(nativeMovementHistory(record).replay(13).body,undefined);
  assert.equal(JSON.stringify(scene),source);
  assert.deepEqual(game.getState().actor,actor);
  assert.deepEqual(world.recorder.history.save(),original);
});

test('proof-only mismatch, missing dependencies and failed intervals have separate outcomes',t=>{
  const {game,capture}=fixture(t);
  for(const [change,message] of [
    [r=>r.exact.steps[6].collision='absent-tile',/absent-tile/],
    [r=>delete r.exact.steps[6].proof,/Missing authoritative proof/],
    [r=>r.details.splice(6,1),/Missing retained native input/],
    [r=>r.exact.steps.splice(6,1),/Missing admission step/]
  ]){
    const scene=capture();change(scene.sharedPlate.nativeRecording);
    const report=inspectNativeReplay(scene);
    assert.equal(report.firstDifference,null);
    assert.equal(report.prefixEnd,6);
    assert.equal(report.firstUnavailable,7);
    assert.match(report.frame(7).dependency,message);
  }
  game.setMovement('runner');game.step(2);game.setMovement('gravy');game.step(5);
  const scene=capture();
  scene.sharedPlate.nativeRecording.exact.steps[24].proof='changed';
  const report=inspectNativeReplay(scene);
  assert.equal(report.firstUnavailable,21);
  assert.equal(report.prefixEnd,20);
  assert.deepEqual(report.starts,[1,23]);
  assert.equal(report.firstDifference,25);
  assert.deepEqual(report.frame(25).differences,[]);
  assert.throws(()=>report.frame(28),/tick from/);
});

test('the keyboard lands at first divergence and navigates to inputs, environment and agreeing ticks',t=>{
  const {capture}=fixture(t),scene=capture();
  scene.sharedPlate.nativeRecording.details[12][1]+=2;
  const doc=globalThis.document;
  globalThis.document={createElement:()=>({style:{}})};
  t.after(()=>{if(doc)globalThis.document=doc;else delete globalThis.document;});
  let page,edit,closed=false;
  openNativeAnalysis({show:p=>{page=p;},edit:(_label,_value,accept)=>{edit=accept;}},scene,()=>{closed=true;});
  const press=id=>page.items.find(i=>i.id===id).run();
  assert.match(page.title,/tick 13 · diverged/);
  press('inputs');assert.match(page.content.textContent,/right/);
  press('environment');assert.match(page.content.textContent,/Sweep changed/);
  press('previous');assert.match(page.title,/tick 12 · agrees/);
  press('proof');assert.match(page.content.textContent,/gravy/);
  press('seek');edit('9');assert.match(page.title,/tick 9 · agrees/);
  press('difference');assert.match(page.content.textContent,/Differences in x/);
  press('back');assert.ok(closed);
});

test('a changed collision digest cannot supply environment details, including after a missing admission',t=>{
  const {capture}=fixture(t);
  for(const gap of [false,true]){
    const scene=capture(),record=scene.sharedPlate.nativeRecording;
    if(gap)record.details.splice(10,1);
    const id=record.exact.steps[12].collision;
    record.exact.collisions.find(row=>row.digest===id).data.space.gravityFluid={bottom:1111,traction:7};
    const before=JSON.stringify(scene),report=inspectNativeReplay(scene);
    assert.equal(report.prefixEnd,gap?10:12);
    assert.equal(report.firstDifference,null);
    const {events,status}=report.frame(13);
    assert.equal(status,'unavailable');
    assert.equal(events.collision,id);
    assert.equal(events.gravity,undefined);
    assert.equal(events.bounds,undefined);
    assert.equal(events.terrain,undefined);
    assert.ok(report.frame(12).events.bounds);
    assert.equal(JSON.stringify(scene),before);
  }
});
