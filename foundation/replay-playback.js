import {canonicalJson} from '../local-world/cards/referee/state/canonical-json.js';
import {
  FOUNDATION_FLOOR_VERSION, GRAVY_RULES_VERSION, PLATE_HZ,
  stepGravy, validateGravyCommand, validateGravyState
} from './gravy-core.js';
import {MAX_RECORDING_EVENTS, MAX_RECORDING_TICKS} from './records.js';

// records.js keeps the v1 envelope checks private. Validate the same wire
// format here without running the synchronous endpoint replay at startup.
function checkEnvelope(record, format, payloadKeys) {
  const header = {format, input:'max.gravy.input-tick.v1',
    movement:GRAVY_RULES_VERSION, environment:FOUNDATION_FLOOR_VERSION};
  if (!record || typeof record !== 'object' || Array.isArray(record) ||
      Object.keys(record).length !== Object.keys(header).length + payloadKeys.length ||
      !payloadKeys.every(key => Object.hasOwn(record, key))) {
    throw new TypeError('Invalid replay record structure.');
  }
  for (const [key, value] of Object.entries(header)) {
    if (!Object.hasOwn(record, key) || record[key] !== value) {
      throw new RangeError('Unsupported replay ' + key + '.');
    }
  }
}

/**
 * Start visible playback at the completed tape's start checkpoint.
 * Draw state as read-only. frame() takes the monotonic rAF timestamp in ms.
 * Pause at the last presented frame; the first frame after resume reanchors.
 * The controller never receives a live session, physical inputs, or a renderer.
 */
export function createReplayPlayback(recording) {
  checkEnvelope(recording, 'max.foundation.recording.v1', ['start', 'commands', 'end']);
  const {start, commands, end} = recording;
  if (!Array.isArray(commands) || commands.length < 1 || commands.length > MAX_RECORDING_TICKS) {
    throw new RangeError('Invalid replay duration.');
  }
  for (const checkpoint of [start, end]) {
    checkEnvelope(checkpoint, 'max.foundation.checkpoint.v1', ['state']);
  }
  validateGravyState(start.state, commands.length);
  validateGravyState(end.state);
  if (end.state.tick !== start.state.tick + commands.length) {
    throw new RangeError('Replay checkpoint ticks disagree.');
  }
  let eventCount = 0;
  for (const [index, packet] of commands.entries()) {
    validateGravyCommand(packet, start.state.tick + index);
    eventCount += packet.events.length;
    if (eventCount > MAX_RECORDING_EVENTS) throw new RangeError('Replay exceeds the recording event limit.');
  }

  const state = structuredClone(start.state);
  const packets = structuredClone(commands);
  const expectedEnd = canonicalJson(end.state);
  let status = 'playing', consumed = 0;
  let segmentStart = null, lastFrame = null, priorActiveMs = 0;

  return {
    get state() { return state; },
    get status() { return status; },

    frame(nowMs) {
      if (status !== 'playing') return status;
      if (!Number.isFinite(nowMs) || nowMs < 0 || (lastFrame !== null && nowMs < lastFrame)) {
        throw new RangeError('Replay frames require monotonic timestamps in milliseconds.');
      }
      segmentStart ??= nowMs;
      lastFrame = nowMs;
      const activeMs = priorActiveMs + (nowMs - segmentStart);
      const due = Math.min(packets.length, Math.floor(activeMs * PLATE_HZ / 1000));
      while (consumed < due) {
        stepGravy(state, packets[consumed]);
        consumed++;
      }
      if (consumed === packets.length) {
        status = canonicalJson(state) === expectedEnd ? 'completed' : 'mismatch';
      }
      return status;
    },

    pause() {
      if (status === 'playing') {
        if (segmentStart !== null) priorActiveMs += lastFrame - segmentStart;
        segmentStart = lastFrame = null;
        status = 'paused';
      }
      return status;
    },

    resume() {
      if (status === 'paused') status = 'playing';
      return status;
    },

    cancel() {
      if (status === 'playing' || status === 'paused') status = 'cancelled';
      return status;
    }
  };
}
