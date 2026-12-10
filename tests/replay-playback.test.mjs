import assert from 'node:assert/strict';
import test from 'node:test';
import {createReplayPlayback} from '../foundation/replay-playback.js';
import {createFoundationSession, MAX_RECORDING_TICKS} from '../foundation/records.js';
import {MAX_GRAVY_EVENTS} from '../foundation/gravy-core.js';

const basis = {rightX:1024, rightZ:0, invertedPitch:false};
const button = (action, down) => ({action, down});

function captureRun() {
  const live = createFoundationSession();
  const step = (events = []) => live.step({tick:live.state.tick, events, basis});
  step([button('forward', true)]);
  step();
  live.startRecording();
  const states = [structuredClone(live.state)];
  for (let i = 0; i < 24; i++) {
    if (i === 0) step([button('jump', true)]);
    else if (i === 11) step([button('forward', false), button('right', true)]);
    else step();
    states.push(structuredClone(live.state));
  }
  const tape = live.stopRecording();
  step([{action:'release'}]);
  return {live, states, tape};
}

function verifyTerminal(player, status) {
  assert.equal(player.status, status);
  const final = structuredClone(player.state);
  for (const action of [() => player.frame(90000), () => player.pause(), () => player.resume(), () => player.cancel()]) {
    assert.equal(action(), status);
    assert.deepEqual(player.state, final);
  }
}

test('visible replay snapshots the tape and displays intermediate and final live-recorded states', () => {
  const {live, states, tape} = captureRun();
  const originalLive = live.exportCheckpoint();
  const player = createReplayPlayback(tape);
  assert.equal(player.status, 'playing');
  assert.deepEqual(player.state, states[0]);
  tape.commands[0].events[0].down = false;
  tape.start.state.held.forward = false;
  tape.end.state.x++;
  assert.equal(player.frame(1000), 'playing');
  assert.deepEqual(player.state, states[0]);
  for (let i = 1; i <= 4; i++) {
    const status = player.frame(1000 + i * 50.1);
    assert.deepEqual(player.state, states[6 * i]);
    assert.equal(status, i === 4 ? 'completed' : 'playing');
  }
  verifyTerminal(player, 'completed');
  assert.equal(live.exportCheckpoint(), originalLive);
});

test('pause and resume preserve partial active ticks and discard time away', () => {
  const {states, tape} = captureRun();
  const player = createReplayPlayback(tape);
  player.frame(0);
  player.frame(4);
  assert.equal(player.pause(), 'paused');
  assert.equal(player.frame(60000), 'paused');
  assert.deepEqual(player.state, states[0]);
  assert.equal(player.resume(), 'playing');
  assert.equal(player.frame(120000), 'playing');
  assert.deepEqual(player.state, states[0]);
  player.frame(120004);
  assert.deepEqual(player.state, states[0]);
  player.frame(120005);
  assert.deepEqual(player.state, states[1]);
  assert.equal(player.cancel(), 'cancelled');
  verifyTerminal(player, 'cancelled');
});

test('a well-formed but divergent end checkpoint reports mismatch at completion', () => {
  const {live, states, tape} = captureRun();
  const originalLive = live.exportCheckpoint();
  tape.end.state.x++;
  const player = createReplayPlayback(tape);
  player.frame(0);
  assert.equal(player.frame(75), 'playing');
  assert.equal(player.frame(150), 'playing');
  assert.equal(player.frame(201), 'mismatch');
  assert.deepEqual(player.state, states.at(-1));
  verifyTerminal(player, 'mismatch');
  assert.equal(live.exportCheckpoint(), originalLive);
});

test('playback rejects malformed and oversized recordings before showing the first frame', () => {
  const {tape} = captureRun();
  for (const corrupt of [
    record => { record.format = 'unknown'; },
    record => { delete record.start.state.motion.samples; },
    record => { record.commands[5].tick++; },
    record => { record.commands[15].events = [{action:'unknown'}]; },
    record => { record.commands.length = MAX_RECORDING_TICKS + 1; },
    record => { record.commands.forEach(command => {
      command.events = Array(MAX_GRAVY_EVENTS).fill(button('right', true));
    }); }
  ]) {
    const malformed = structuredClone(tape);
    corrupt(malformed);
    assert.throws(() => createReplayPlayback(malformed));
  }
});
