import test from 'node:test';
import assert from 'node:assert/strict';
import {createMovementQueue} from '../plate/movement-queue.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {BASIS_SCALE} from '../plate/plate-movement.js';

function repeat(queue, action, count) {
  for (let i=0; i<count; i++) assert.equal(queue.press(action), true);
}

test('fresh presses stay queued until admission, with one chord per admission', () => {
  const q = createMovementQueue(assert.fail);
  assert.equal(q.takeChord(), null);
  for (const key of ['jump','dash','clutch','toString',null]) assert.equal(q.press(key), false);
  repeat(q, 'forward', 3);
  repeat(q, 'right', 2);
  const snapshot = q.pending;
  assert.deepEqual(snapshot, {forward:3,right:2});
  assert.deepEqual(q.takeChord(), {forward:true,right:true});
  assert.deepEqual(q.takeChord(), {forward:true,right:true});
  assert.deepEqual(q.takeChord(), {forward:true});
  assert.equal(q.takeChord(), null);
  assert.deepEqual(snapshot, {forward:3,right:2});
  assert.deepEqual(q.pending, {});
});

test('partial cancellation spends steps until the configured press replaces the backlog', () => {
  for (let required=1; required<=5; required++) {
    const calls = [];
    const q = createMovementQueue(n => { calls.push(n); return required; });
    repeat(q, 'forward', 9);
    q.press('left');
    for (let count=1; count<required; count++) {
      q.press('backward');
      assert.deepEqual(q.pending, {forward:9-count,left:1});
    }
    q.press('backward');
    assert.deepEqual(calls, [9]);
    assert.deepEqual(q.takeChord(), {backward:true,left:true});
    assert.equal(q.takeChord(), null);
  }
});

test('a lone pending direction can always be replaced, including after admission', () => {
  const q = createMovementQueue(() => 5);
  q.press('left');
  q.press('right');
  assert.deepEqual(q.takeChord(), {right:true});
  repeat(q, 'backward', 4);
  q.press('forward');
  assert.deepEqual(q.takeChord(), {backward:true});
  assert.deepEqual(q.takeChord(), {backward:true});
  q.press('forward');
  assert.deepEqual(q.takeChord(), {forward:true});
  assert.equal(q.takeChord(), null);
});

test('renewed pressure resets opposition only on the matching axis', () => {
  const q = createMovementQueue(() => 2);
  repeat(q, 'left', 4);
  repeat(q, 'backward', 4);
  q.press('right');
  q.press('forward');
  q.press('left');
  q.press('right');
  q.press('forward');
  assert.deepEqual(q.pending, {left:3,forward:1});
  q.clear();
  assert.equal(q.takeChord(), null);
  repeat(q, 'left', 3);
  q.press('right');
  assert.deepEqual(q.pending, {left:2});
});

test('invalid opposition rules leave pending steps intact', () => {
  assert.throws(() => createMovementQueue(), TypeError);
  for (const value of [0,6,1.5,NaN,undefined]) {
    const q = createMovementQueue(() => value);
    q.press('right');
    assert.throws(() => q.press('left'), RangeError);
    assert.deepEqual(q.takeChord(), {right:true});
  }
});

// Observe the direction that actually reaches each accepted simulation scan.
// The first motion blend covers four scans, then three per blend at this phase.
function gatedCourt(t) {
  const game=createPlateGame(null,{cameraBasis:()=>({rightX:BASIS_SCALE,rightZ:0})});
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  const actor=()=>game.getState().actor;
  const start=actor(), scans=[];
  game.onMovementSample((_tick,_body,input)=>{
    scans.push(['left','right','forward','backward'].filter(key=>input[key]).join('+'));
  });
  const tap=(action,count=1)=>{
    for(let i=0;i<count;i++){game.press(action);game.press(action,false);}
  };
  const block=()=>{
    const count=scans.length, before=actor();
    game.setLocalStepAdmission(()=>false);
    game.step(60);
    assert.equal(scans.length,count);
    assert.deepEqual([actor().x,actor().z],[before.x,before.z]);
  };
  const open=(ticks=60)=>{game.setLocalStepAdmission(()=>true);game.step(ticks);};
  game.setLocalStepAdmission(()=>false);
  return {game,actor,start,scans,tap,block,open};
}

test('blocked key repeats carry one press, fresh taps carry one blend apiece across a second stall',t=>{
  const held=gatedCourt(t), repeated=gatedCourt(t);
  for(let i=0;i<3;i++){
    held.game.press('forward');
    repeated.tap('forward');
    held.block();repeated.block();
  }
  held.game.press('forward',false);
  held.open();
  repeated.open(2);
  repeated.block();
  repeated.open();
  assert.deepEqual(held.scans.filter(Boolean),Array(4).fill('forward'));
  assert.deepEqual(repeated.scans.filter(Boolean),Array(4+3+3).fill('forward'));
  assert.ok(repeated.actor().z<held.actor().z && held.actor().z<held.start.z);
  assert.equal(held.actor().vz,0);
  assert.equal(repeated.actor().vz,0);
});

test('partial opposition, replacement and a perpendicular modification reach the physical body',t=>{
  const partial=gatedCourt(t), replaced=gatedCourt(t);
  for(const sim of [partial,replaced]){
    sim.tap('forward',8);
    sim.block();
    sim.tap('backward',4);
    sim.block();
  }
  replaced.tap('backward');
  replaced.tap('right');
  partial.open();replaced.open();
  assert.deepEqual(partial.scans.filter(Boolean),Array(4+3*3).fill('forward'));
  assert.ok(partial.actor().z<partial.start.z);
  assert.deepEqual(replaced.scans.filter(Boolean),Array(4).fill('right+backward'));
  assert.ok(replaced.actor().z>replaced.start.z && replaced.actor().x>replaced.start.x);
});

test('holding through admission continues live movement, then release drains without extra presses',t=>{
  const {game,actor,scans,block,open}=gatedCourt(t);
  game.press('right');
  block();
  open(16);
  assert.ok(scans.every(direction=>direction==='right') && actor().vx>0);
  game.press('right',false);
  game.step(60);
  assert.ok(scans.slice(16).every(direction=>direction===''));
  assert.equal(actor().vx,0);
  const stopped=actor().x;
  game.step(30);
  assert.equal(actor().x,stopped);
});

test('a stalled simulation preserves coast velocity and resumes on the same accepted input blend',t=>{
  const uninterrupted=gatedCourt(t),stalled=gatedCourt(t);
  for(const sim of [uninterrupted,stalled]){
    sim.game.press('right');sim.open(50);
    sim.game.press('right',false);sim.open(15);
    assert.ok(sim.actor().vx>0);
  }
  stalled.block();
  for(let n=0;n<75;n++){
    if(n===6)stalled.block();
    for(const sim of [uninterrupted,stalled])sim.open(1);
    for(const key of ['x','y','z','vx','vy','vz']){
      assert.equal(stalled.actor()[key],uninterrupted.actor()[key]);
    }
  }
  assert.equal(stalled.actor().vx,0);
});

test('clear and pause discard blocked holds, pending taps and partial opposition before admission',t=>{
  for(const reset of [game=>game.clearInput(),game=>{game.setPaused(true);game.setPaused(false);}]){
    const {game,actor,start,scans,tap,block,open}=gatedCourt(t);
    tap('left',5);tap('right',2);game.press('forward');
    block();
    reset(game);
    open();
    assert.ok(scans.every(direction=>direction===''));
    assert.deepEqual([actor().x,actor().z],[start.x,start.z]);
    tap('right');
    game.step(30);
    assert.ok(actor().x>start.x);
    assert.equal(actor().z,start.z);
  }
});
