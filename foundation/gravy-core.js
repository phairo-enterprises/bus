import {
  PLATE_SCALE, PLATE_HZ, BASIS_SCALE, scriptUnit, gravyPlan,
  newMotion, gearAt, gearEffort, respondToEffort
} from './gravy-rules.js';

export {PLATE_SCALE, PLATE_HZ, BASIS_SCALE};
export const GRAVY_RULES_VERSION = 'max.gravy.ordinary.r14.v1';
export const FOUNDATION_FLOOR_VERSION = 'max.foundation.flat-floor.v1';
export const MAX_GRAVY_EVENTS = 1024;

const actions = ['left', 'right', 'forward', 'backward', 'jump'];
const neutralHeld = () => ({left:false, right:false, forward:false, backward:false, jump:false, stick:null});
const defaultBasis = () => ({rightX:BASIS_SCALE, rightZ:0, invertedPitch:false});
// Bounds exceed every ordinary Gravy step, including rounded analog diagonals.
// Bound tick and position together to keep all future tick arithmetic exact.
const maxStep = 10000;
const maxTick = Math.floor(Number.MAX_SAFE_INTEGER / maxStep);
export {maxTick as MAX_GRAVY_TICK};

export function createGravyState() {
  return {
    tick:0, x:0, y:0, z:0, vx:0, vy:0, vz:0, grounded:true, coyote:0,
    basis:defaultBasis(), held:neutralHeld(), motion:newMotion()
  };
}

function requireField(ok, field) {
  if (!ok) throw new RangeError('Invalid ordinary Gravy ' + field);
}

function hasKeys(value, keys) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

const integer = (value, low, high) => Number.isSafeInteger(value) && value >= low && value <= high;
const boolean = value => typeof value === 'boolean';
const validCode = code => integer(code, 0, 10) && code !== 5;
const validBlend = value => integer(value, 2, 4);
const normalizedPair = (x, z) => integer(x, -BASIS_SCALE, BASIS_SCALE) &&
  integer(z, -BASIS_SCALE, BASIS_SCALE) && Math.abs(Math.hypot(x, z) - BASIS_SCALE) < 0.71;

function validStick(stick) {
  return stick === null || (hasKeys(stick, ['x', 'z', 'strength']) &&
    normalizedPair(stick.x, stick.z) && integer(stick.strength, 1, BASIS_SCALE));
}

function validBasis(basis) {
  return hasKeys(basis, ['rightX', 'rightZ', 'invertedPitch']) &&
    normalizedPair(basis.rightX, basis.rightZ) && boolean(basis.invertedPitch);
}

export function validateGravyCommand(command, expectedTick = command?.tick) {
  requireField(hasKeys(command, ['tick', 'basis', 'events']) &&
    integer(command.tick, 0, maxTick - 1) && command.tick === expectedTick, 'command tick');
  requireField(validBasis(command.basis), 'command basis');
  requireField(Array.isArray(command.events), 'event list');
  // A lifecycle release can precede a full host packet on interactive resume.
  // A release already at the head of a host packet serves the same purpose.
  const hasResumePrefix = command.events[0]?.action === 'release' && command.events[1]?.action !== 'release';
  requireField(command.events.length <= MAX_GRAVY_EVENTS + Number(hasResumePrefix), 'event list length');
  for (const event of command.events) {
    if (event?.action === 'release') {
      requireField(hasKeys(event, ['action']), 'release action');
    } else if (event?.action === 'stick') {
      requireField(hasKeys(event, ['action', 'stick']) && validStick(event.stick), 'stick action');
    } else {
      requireField(hasKeys(event, ['action', 'down']) && actions.includes(event.action) && boolean(event.down), 'button action');
    }
  }
  return command;
}

const motionKeys = Object.keys(newMotion());

function validateMotion(motion, tick) {
  requireField(hasKeys(motion, motionKeys), 'motion fields');
  requireField(integer(motion.speed, 0, 108) && motion.gear === gearAt(gravyPlan.gears, motion.speed) &&
    integer(motion.gainBlend, 0, 2 * BASIS_SCALE - 1), 'gear and gain');
  requireField(integer(motion.dirX, -1026, 1026) && integer(motion.dirZ, -1026, 1026), 'steering direction');
  const residueLimit = 3 * BASIS_SCALE - 1;
  requireField(integer(motion.remainderX, -residueLimit, residueLimit) &&
    integer(motion.remainderZ, -residueLimit, residueLimit), 'signed travel residues');
  requireField(integer(motion.retentionTicks, 0, 24) && integer(motion.retainUntil, 0, tick + 23) &&
    motion.retentionTicks === (tick ? Math.max(0, motion.retainUntil - (tick - 1)) : 0) &&
    integer(motion.retainedSpeed, 0, 62) &&
    motion.retainedGear === (motion.retentionTicks ? gearAt(gravyPlan.gears, motion.retainedSpeed) : 0) &&
    (motion.retentionTicks || motion.retainedSpeed === 0), 'retained speed');
  requireField(integer(motion.nextAdmission, tick, tick + 3) &&
    (tick ? validBlend(motion.blendLength) : motion.blendLength === 0), 'admission phase');
  requireField(boolean(motion.startup) && boolean(motion.scanStartup) && boolean(motion.steering) &&
    validCode(motion.activeCode) && (!motion.steering || motion.activeCode !== 0), 'active vote');
  requireField(validStick(motion.activeStick) && (motion.activeStick !== null) === (motion.activeCode === 10), 'active stick');
  requireField(motion.scanLength === 0 || validBlend(motion.scanLength), 'scan length');
  requireField(!motion.scanLength || motion.scanStartup === (motion.scanLength === 4), 'startup phase');
  requireField(Array.isArray(motion.samples) &&
    (motion.scanLength ? integer(motion.samples.length, 1, motion.scanLength - 1) : motion.samples.length === 0),
    'vote window');
  for (const code of motion.samples) requireField(validCode(code), 'vote sample');
  requireField(validStick(motion.sampleStick) && (motion.sampleStick !== null) === motion.samples.includes(10), 'sampled stick');
  requireField(Array.isArray(motion.followup) && motion.followup.length <= 2, 'startup schedule');
  for (const length of motion.followup) requireField(length === 2 || length === 3, 'follow-up blend');
  // A completed scan of length n becomes effective 4-n ticks after its
  // final sample. Scans last at least two ticks; at most one vote can wait.
  requireField(Array.isArray(motion.pending) && motion.pending.length <= 1, 'delayed vote queue');
  for (const vote of motion.pending) {
    requireField(hasKeys(vote, ['at', 'code', 'length', 'stick']) &&
      integer(vote.length, 2, 3) && integer(vote.at, tick, tick + 3 - vote.length) &&
      validCode(vote.code) && motion.samples.length <= tick + 3 - vote.length - vote.at &&
      validStick(vote.stick) && (vote.stick !== null) === (vote.code === 10), 'delayed vote');
  }
}

const stateKeys = Object.keys(createGravyState());
const heldKeys = Object.keys(neutralHeld());

// Boundary: after tick N-1 has finished and before packet N is admitted.
// Held buttons retain edge history. The scan, its delayed votes and the motion
// residues remain authoritative across restores. The wall clock is host state.
export function validateGravyState(state, ticksAhead = 0) {
  requireField(integer(ticksAhead, 0, maxTick) && hasKeys(state, stateKeys) &&
    integer(state.tick, 0, maxTick - ticksAhead), 'state fields or tick');
  const reach = state.tick * maxStep;
  requireField(integer(state.x, -reach, reach) && integer(state.z, -reach, reach) &&
    integer(state.vx, -maxStep, maxStep) && integer(state.vz, -maxStep, maxStep), 'planar pose');
  requireField(boolean(state.grounded) && integer(state.coyote, 0, 5) &&
    Number.isSafeInteger(state.y) && Number.isSafeInteger(state.vy), 'vertical pose');
  if (state.grounded) {
    requireField(state.y === 0 && state.vy === 0, 'floor contact');
  } else {
    // The fixed floor, one ordinary jump and the discrete gravity step define
    // every supported airborne pose. There is no external teleport in v1.
    const jumpTick = (state.vy + gravyPlan.leap) / gravyPlan.gravity;
    const y = -jumpTick * gravyPlan.leap + gravyPlan.gravity * jumpTick * (jumpTick + 1) / 2;
    requireField(integer(jumpTick, 1, 70) && jumpTick <= state.tick && state.y === y && state.coyote === 0, 'jump phase');
  }
  requireField(validBasis(state.basis), 'saved basis');
  requireField(hasKeys(state.held, heldKeys) && actions.every(key => boolean(state.held[key])) &&
    validStick(state.held.stick), 'held inputs');
  validateMotion(state.motion, state.tick);
  return state;
}

// The same packet enters here during live play and replay. Digital edges and
// normalized stick samples precede Gravy voting, three-tick delay and steering.
export function stepGravy(state, command) {
  validateGravyCommand(command, state.tick);
  let jumpPressed = false;
  for (const event of command.events) {
    if (event.action === 'release') {
      state.held = neutralHeld();
      jumpPressed = false;
    } else if (event.action === 'stick') {
      const sample = event.stick;
      state.held.stick = sample && {x:sample.x || 0, z:sample.z || 0, strength:sample.strength};
    } else {
      if (event.action === 'jump' && event.down && !state.held.jump) jumpPressed = true;
      state.held[event.action] = event.down;
    }
  }
  const {rightX, rightZ, invertedPitch} = command.basis;
  state.basis = {rightX:rightX || 0, rightZ:rightZ || 0, invertedPitch};
  const held = state.held;
  const side = Number(held.right) - Number(held.left);
  const depth = Number(held.backward) - Number(held.forward);
  const stick = held.right || held.left || held.backward || held.forward ? null : held.stick;
  const [targetX, targetZ] = gearEffort(state, side, depth, state.basis, gravyPlan,
    state.tick, stick, gravyPlan.handling.turnTicks);
  // JSON has one spelling for zero. Preserve exact portable state even when a
  // signed truncation produces JS negative zero.
  state.motion.dirX ||= 0;
  state.motion.dirZ ||= 0;
  state.vx = respondToEffort(state.vx, targetX, BASIS_SCALE) || 0;
  state.vz = respondToEffort(state.vz, targetZ, BASIS_SCALE) || 0;
  state.x += state.vx;
  state.z += state.vz;

  state.coyote = state.grounded ? 5 : Math.max(0, state.coyote - 1);
  if (jumpPressed && state.coyote) {
    state.vy = -gravyPlan.leap;
    state.coyote = 0;
  }
  state.vy = Math.min(210 * scriptUnit, state.vy + gravyPlan.gravity);
  state.y += state.vy;
  state.grounded = state.y >= 0;
  if (state.grounded) {
    state.y = 0;
    state.vy = 0;
  }
  state.tick++;
  return command;
}
