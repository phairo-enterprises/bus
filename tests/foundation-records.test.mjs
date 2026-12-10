import assert from 'node:assert/strict';
import test from 'node:test';
import {canonicalJson} from '../local-world/cards/referee/state/canonical-json.js';
import {MAX_GRAVY_EVENTS, MAX_GRAVY_TICK} from '../foundation/gravy-core.js';
import {
  createFoundationSession, replayRecording,
  MAX_CHECKPOINT_CHARS, MAX_RECORDING_TICKS, MAX_RECORDING_EVENTS
} from '../foundation/records.js';

const forwardBasis = {rightX:-1024, rightZ:0, invertedPitch:false};
const diagonalBasis = {rightX:-724, rightZ:724, invertedPitch:false};
const button = (action, down) => ({action, down});
const tick = (session, events = [], basis = forwardBasis) =>
  session.step({tick:session.state.tick, events, basis});

test('checkpoint transfers a moving, airborne tick boundary and continues through the same inputs', () => {
  const live = createFoundationSession();
  tick(live, [button('forward',true), button('right',true)], diagonalBasis);
  for (let i = 0; i < 8; i++) tick(live, [], diagonalBasis);
  tick(live, [button('jump',true)], diagonalBasis);
  assert.equal(live.state.grounded, false);
  assert.equal(live.state.held.jump, true);
  assert.equal(live.state.motion.pending.length, 1);
  const saved = live.exportCheckpoint();
  const portable = createFoundationSession();
  assert.equal(portable.importCheckpoint(saved), live.state.tick);
  assert.equal(portable.exportCheckpoint(), saved);
  for (let i = 0; i < 90; i++) {
    const events = i === 0 ? [button('jump',false)] :
      i === 6 ? [button('right',false), button('left',true)] : [];
    tick(live, events);
    tick(portable, events);
    assert.equal(portable.exportCheckpoint(), live.exportCheckpoint());
  }
  const prefs = new Map([['max.command-board.v1','existing controls']]);
  const storage = {setItem:(key,value) => prefs.set(key,value), getItem:key => prefs.get(key) ?? null};
  portable.save(storage);
  const restored = createFoundationSession();
  restored.load(storage);
  assert.equal(restored.exportCheckpoint(), portable.exportCheckpoint());
  assert.equal(prefs.get('max.command-board.v1'), 'existing controls');
  const exact = restored.exportCheckpoint();
  restored.resume();
  assert.equal(restored.exportCheckpoint(), exact);
  assert.deepEqual(tick(restored, [button('right',true)]).events, [{action:'release'}, button('right',true)]);
});

test('invalid JSON, unsupported versions and damaged canonical state preserve active play and recording', () => {
  const live = createFoundationSession();
  live.startRecording();
  tick(live, [button('forward', true)]);
  const exact = live.exportCheckpoint();
  const malformed = ['{', 'null', '[]', ' '.repeat(MAX_CHECKPOINT_CHARS + 1)];
  for (const key of ['format','input','environment','movement']) {
    const changed = JSON.parse(exact);
    changed[key] += '.unknown';
    malformed.push(JSON.stringify(changed));
  }
  const missing = JSON.parse(exact);
  delete missing.state.tick;
  malformed.push(JSON.stringify(missing));
  for (const text of malformed) {
    assert.throws(() => live.importCheckpoint(text));
    assert.equal(live.recording, true);
    assert.equal(live.recordedTicks, 1);
    assert.equal(live.exportCheckpoint(), exact);
  }
  assert.throws(() => live.load({getItem:() => null}));
  assert.throws(() => live.save({setItem:() => { throw Error('Quota exceeded'); }}));
  assert.equal(live.exportCheckpoint(), exact);
});

test('prepared restore stages a detached recording and leaves capture running until commit', t => {
  const live = createFoundationSession();
  const target = live.exportCheckpoint();
  live.startRecording();
  tick(live, [button('forward', true)]);
  const endpoint = live.exportCheckpoint();

  const clone = structuredClone;
  const failure = t.mock.method(globalThis, 'structuredClone', value => {
    if (value?.commands) throw Error('Cannot copy completed recording');
    return clone(value);
  });
  assert.throws(() => live.prepareCheckpointRestore(target), /Cannot copy completed recording/);
  failure.mock.restore();
  assert.equal(live.exportCheckpoint(), endpoint);
  assert.equal(live.recording, true);
  assert.equal(live.recordedTicks, 1);

  const prepared = live.prepareCheckpointRestore(target);
  assert.equal(live.recording, true);
  assert.equal(canonicalJson(prepared.completedRecording.end), endpoint);
  prepared.commit();
  assert.equal(live.exportCheckpoint(), target);
  assert.equal(live.recording, false);
  prepared.completedRecording.commands.length = 0;
  assert.equal(live.prepareCheckpointRestore(target).completedRecording, null);
  assert.equal(live.replay(), 1);
  assert.equal(live.exportCheckpoint(), endpoint);
});

test('recorded commands reproduce the full end checkpoint with exact tick order and resume edge', () => {
  const live = createFoundationSession();
  tick(live, [button('forward',true), button('right',true)]);
  tick(live);
  const start = live.exportCheckpoint();
  live.startRecording();
  const events = [button('jump',true)];
  tick(live, events, diagonalBasis);
  events[0].down = false;
  for (let i = 0; i < 80; i++) {
    if (i === 20) live.resume();
    tick(live, i === 25 ? [button('left',true)] : [], i < 32 ? diagonalBasis : forwardBasis);
  }
  const end = live.exportCheckpoint();
  const tape = live.stopRecording();
  assert.equal(canonicalJson(tape.start), start);
  assert.equal(canonicalJson(tape.end), end);
  assert.equal(tape.commands[0].events[0].down,true);
  assert.equal(tape.commands[21].events[0].action,'release');
  assert.equal(canonicalJson(replayRecording(tape)), canonicalJson(JSON.parse(end).state));
  tick(live, [button('right',true)]);
  assert.equal(live.replay(), 81);
  assert.equal(live.exportCheckpoint(), end);
  const wrongOrder = structuredClone(tape);
  wrongOrder.commands.reverse();
  assert.throws(() => replayRecording(wrongOrder));
  const wrongPose = structuredClone(tape);
  wrongPose.end.state.x++;
  assert.throws(() => replayRecording(wrongPose), /differs from the recorded end state/);
  tape.commands[0].events[0].down = false;
  tape.end = JSON.parse(start);
  assert.throws(() => replayRecording(tape));
  assert.equal(live.replay(), 81);
});

test('recording stops at the tick or event limit; restoring a checkpoint closes the old timeline', () => {
  const live = createFoundationSession();
  const start = live.exportCheckpoint();
  live.startRecording();
  for (let i = 0; i <= MAX_RECORDING_TICKS; i++) tick(live);
  assert.equal(live.recording, false);
  assert.equal(live.recordedTicks, MAX_RECORDING_TICKS);
  assert.equal(live.state.tick, MAX_RECORDING_TICKS + 1);
  assert.equal(live.replay(), MAX_RECORDING_TICKS);
  live.startRecording();
  const packet = Array.from({length:1024}, (_, i) => button('right', i % 2 === 0));
  for (let i = 0; i < MAX_RECORDING_EVENTS; i += packet.length) tick(live, packet);
  assert.equal(live.recording, false);
  assert.equal(live.replay(), MAX_RECORDING_EVENTS / packet.length);
  live.startRecording();
  tick(live, [button('forward',true)]);
  const end = live.exportCheckpoint();
  live.importCheckpoint(start);
  assert.equal(live.recording, false);
  assert.equal(live.exportCheckpoint(), start);
  assert.equal(live.replay(), 1);
  assert.equal(live.exportCheckpoint(), end);
});

test('a full input packet supports explicit resume and terminal checkpoints refuse interactive replacement', () => {
  const live = createFoundationSession();
  live.startRecording();
  const full = Array.from({length:MAX_GRAVY_EVENTS}, (_, i) => button('right', i % 2 === 0));
  live.resume();
  assert.equal(tick(live, full).events.length, MAX_GRAVY_EVENTS + 1);
  full[0] = {action:'release'};
  live.resume();
  assert.equal(tick(live, full).events.length, MAX_GRAVY_EVENTS);
  live.stopRecording();
  assert.equal(live.replay(), 2);
  const last = JSON.parse(live.exportCheckpoint());
  const delta = MAX_GRAVY_TICK - 1 - last.state.tick;
  last.state.tick += delta;
  last.state.motion.nextAdmission += delta;
  live.importCheckpoint(JSON.stringify(last));
  live.startRecording();
  tick(live);
  const record = live.stopRecording();
  assert.equal(replayRecording(record).tick, MAX_GRAVY_TICK);
  const healthy = createFoundationSession();
  const before = healthy.exportCheckpoint();
  assert.throws(() => healthy.importCheckpoint(live.exportCheckpoint()));
  assert.equal(healthy.exportCheckpoint(), before);
});
