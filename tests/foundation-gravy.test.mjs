import test from 'node:test';
import assert from 'node:assert/strict';
import {createGravyState, stepGravy, validateGravyCommand, validateGravyState} from '../foundation/gravy-core.js';
import {PLATE_SCALE, MOVEMENT_COMPONENTS, compileMovement, spawnPlateBody, stepPlateBody} from '../plate/plate-movement.js';

const plain = value => JSON.parse(JSON.stringify(value));
const basis = {rightX:-1024, rightZ:0, invertedPitch:false};
const button = (action, down) => ({action, down});
const neutral = () => ({left:false, right:false, forward:false, backward:false, jump:false, stick:null});
const floor = {
  platforms:[[-100000, 0, 200000]],
  space:{spawnZ:0, minX:-100000, minZ:-100000, maxZ:100000, radius:16, solids:[]}
};

test('ordinary flat-floor Gravy matches the released body at every sampled tick', () => {
  const plan = compileMovement(MOVEMENT_COMPONENTS.gravy);
  const body = spawnPlateBody(0, 0, floor);
  const state = createGravyState();
  const eventsAt = new Map([
    [109, [button('forward', true)]], [612, [button('forward', false)]],
    [620, [button('right', true)]], [648, [button('left', true), button('right', false)]],
    [653, [button('jump', true), button('jump', false)]], [672, [button('jump', true)]],
    [682, [button('forward', true)]], [690, [{action:'release'}]],
    [710, [{action:'stick', stick:{x:-724, z:724, strength:513}}]],
    [721, [button('left', true), button('right', true)]],
    [726, [button('right', false), button('left', false)]],
    [767, [button('jump', true)]], [840, [button('jump', true)]], [842, [button('jump', false)]],
    [860, [{action:'release'}]]
  ]);
  let held = neutral();
  let reachedTopGear = false;
  let sawRetention = false;
  let sawSignedResidue = false;
  let sawDelayedVote = false;
  let sawAir = false;
  for (let tick = 0; tick < 920; tick++) {
    const angle = tick >= 635 ? (tick - 635) * 0.017 : 0;
    const frame = {rightX:-Math.round(Math.cos(angle) * 1024), rightZ:Math.round(Math.sin(angle) * 1024),
      invertedPitch:tick >= 700 && tick < 748};
    const events = eventsAt.get(tick) || [];
    let jump = false;
    for (const event of events) {
      if (event.action === 'release') {
        held = neutral();
        jump = false;
      } else if (event.action === 'stick') {
        held.stick = event.stick;
      } else {
        if (event.action === 'jump' && !held.jump && event.down) jump = true;
        held[event.action] = event.down;
      }
    }
    stepPlateBody(body, {...held, jump}, plan, floor, 100000 * PLATE_SCALE,
      {groundJump:true}, frame, tick);
    stepGravy(state, {tick, basis:frame, events});
    validateGravyState(state);
    for (const key of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'coyote', 'grounded']) {
      assert.equal(state[key], body[key], key + ' at tick ' + tick);
    }
    assert.deepEqual(state.motion, plain(body.motion), 'motion at tick ' + tick);
    assert.deepEqual(state, plain(state), 'JSON stability at tick ' + tick);
    reachedTopGear ||= state.motion.gear === 3;
    sawRetention ||= state.motion.retentionTicks > 0;
    sawSignedResidue ||= state.motion.remainderX < 0 || state.motion.remainderZ < 0;
    sawDelayedVote ||= state.motion.pending.length > 0;
    sawAir ||= state.y < 0;
  }
  assert.ok(reachedTopGear && sawRetention && sawSignedResidue && sawDelayedVote && sawAir);
});

test('bad inputs fail before the tick changes and incomplete checkpoints fail validation', () => {
  const state = createGravyState();
  const start = plain(state);
  for (const events of [
    [button('jump', 1)], [{action:'stick', stick:{x:1024,z:1024,strength:512}}],
    [button('forward', true), {action:'release', extra:1}], Array(1025).fill({action:'release'})
  ]) {
    assert.throws(() => stepGravy(state, {tick:0, basis, events}));
    assert.deepEqual(state, start);
  }
  assert.throws(() => validateGravyCommand({tick:1, basis, events:[]}, 0));
  for (const breakState of [
    s => { delete s.motion.samples; }, s => { s.motion.remainderZ = 3072; },
    s => { s.held.jump = 1; }, s => { s.grounded = false; },
    s => { s.basis.rightX = 0; }, s => { s.motion.pending = [{at:9, code:3, length:3, stick:null}]; },
    s => {
      s.motion.pending = [{at:1, code:3, length:2, stick:null}];
      Object.assign(s.motion, {scanLength:4, scanStartup:true, samples:[1, 1, 1]});
    }
  ]) {
    const damaged = plain(start);
    breakState(damaged);
    assert.throws(() => validateGravyState(damaged));
  }
});
