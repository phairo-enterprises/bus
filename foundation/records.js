import {canonicalJson} from '../local-world/cards/referee/state/canonical-json.js';
import {
  createGravyState, stepGravy, validateGravyCommand, validateGravyState,
  GRAVY_RULES_VERSION, FOUNDATION_FLOOR_VERSION
} from './gravy-core.js';

const CHECKPOINT_FORMAT = 'max.foundation.checkpoint.v1';
const RECORDING_FORMAT = 'max.foundation.recording.v1';
const COMMAND_FORMAT = 'max.gravy.input-tick.v1';
export const CHECKPOINT_STORAGE_KEY = CHECKPOINT_FORMAT;
export const MAX_CHECKPOINT_CHARS = 65536;
export const MAX_RECORDING_TICKS = 3600;
export const MAX_RECORDING_EVENTS = 16384;

function versions(format) {
  return {format, movement: GRAVY_RULES_VERSION, environment: FOUNDATION_FLOOR_VERSION, input: COMMAND_FORMAT};
}

function validateEnvelope(record, format, payloadKeys) {
  const expected = versions(format);
  if (!record || typeof record !== 'object' || Array.isArray(record) ||
      Object.keys(record).length !== Object.keys(expected).length + payloadKeys.length ||
      !payloadKeys.every(key => Object.hasOwn(record, key))) {
    throw new TypeError('Invalid foundation record structure.');
  }
  for (const [key, value] of Object.entries(expected)) {
    if (!Object.hasOwn(record, key) || record[key] !== value) {
      throw new RangeError('Unsupported foundation record ' + key + '.');
    }
  }
}

// State lies between completed ticks. state.tick identifies the next packet.
// Physical input awaiting admission and the presentation clock live in the host.
function checkpoint(state) {
  validateGravyState(state);
  return {...versions(CHECKPOINT_FORMAT), state: structuredClone(state)};
}

function restoreCheckpoint(record, ticksAhead = 0) {
  validateEnvelope(record, CHECKPOINT_FORMAT, ['state']);
  validateGravyState(record.state, ticksAhead);
  return structuredClone(record.state);
}

function parseCheckpoint(text) {
  if (typeof text !== 'string' || text.length > MAX_CHECKPOINT_CHARS) {
    throw new RangeError('Checkpoint must be a JSON document of at most 65,536 characters.');
  }
  return restoreCheckpoint(JSON.parse(text), 1);
}

// Check the candidate on a detached state. A failed replay never mutates play.
export function replayRecording(record) {
  validateEnvelope(record, RECORDING_FORMAT, ['start', 'commands', 'end']);
  if (!Array.isArray(record.commands) || !record.commands.length ||
      record.commands.length > MAX_RECORDING_TICKS) {
    throw new RangeError('Invalid foundation recording duration.');
  }
  const candidate = restoreCheckpoint(record.start, record.commands.length);
  const expected = restoreCheckpoint(record.end);
  if (expected.tick !== candidate.tick + record.commands.length) {
    throw new RangeError('Recording tick boundaries disagree.');
  }
  let events = 0;
  for (const packet of record.commands) {
    if (!Array.isArray(packet?.events)) throw new TypeError('Invalid foundation command events.');
    events += packet.events.length;
    if (events > MAX_RECORDING_EVENTS) {
      throw new RangeError('Invalid foundation recording event count.');
    }
    stepGravy(candidate, packet);
  }
  if (canonicalJson(candidate) !== canonicalJson(expected)) {
    throw new Error('Replayed Gravy state differs from the recorded end state.');
  }
  return candidate;
}

export function createFoundationSession() {
  let state = createGravyState();
  let releaseOnNextTick = false;
  let tape = null;
  let eventCount = 0;

  function recording() { return tape !== null && tape.end === null; }

  function finishRecording() {
    if (recording()) tape.end = checkpoint(state);
  }

  function importCheckpoint(text) {
    const restored = parseCheckpoint(text);
    finishRecording();
    state = restored;
    releaseOnNextTick = false;
    return state.tick;
  }

  function prepareCheckpointRestore(text) {
    const restored = parseCheckpoint(text);
    const active = recording();
    // Close the old timeline at the current tick and detach the selection before a view change.
    const finishedTape = active ? {...tape, end: checkpoint(state)} : tape;
    const completedRecording = active && finishedTape.commands.length ? structuredClone(finishedTape) : null;
    return {
      completedRecording,
      commit() {
        tape = finishedTape;
        state = restored;
        releaseOnNextTick = false;
      }
    };
  }

  function exportCheckpoint() {
    return canonicalJson(checkpoint(state));
  }

  return {
    get state() { return state; },
    get recording() { return recording(); },
    get recordedTicks() { return tape?.commands.length ?? 0; },
    get hasRecording() { return Boolean(tape?.end && tape.commands.length); },

    resume() { releaseOnNextTick = true; },
    step(command) {
      const prependRelease = releaseOnNextTick && command.events[0]?.action !== 'release';
      const packet = prependRelease ?
        {...command, events: [{action: 'release'}, ...command.events]} : command;
      if (recording() && eventCount + packet.events.length > MAX_RECORDING_EVENTS) {
        validateGravyCommand(packet, state.tick);
        finishRecording();
      }
      const consumed = stepGravy(state, packet);
      releaseOnNextTick = false;
      if (recording()) {
        // Capture the tick packet after device mapping, before core voting/delay.
        // Replaying this packet calls the identical step exactly once.
        tape.commands.push(structuredClone(consumed));
        eventCount += consumed.events.length;
        if (tape.commands.length === MAX_RECORDING_TICKS || eventCount === MAX_RECORDING_EVENTS) finishRecording();
      }
      return consumed;
    },

    exportCheckpoint,
    importCheckpoint,
    prepareCheckpointRestore,
    save(storage) {
      storage.setItem(CHECKPOINT_STORAGE_KEY, exportCheckpoint());
      return state.tick;
    },
    load(storage) {
      const text = storage.getItem(CHECKPOINT_STORAGE_KEY);
      if (text === null) throw new Error('No foundation checkpoint has been saved.');
      return importCheckpoint(text);
    },

    startRecording() {
      if (recording()) throw new Error('Recording already in progress.');
      tape = {...versions(RECORDING_FORMAT), start: checkpoint(state), commands: [], end: null};
      eventCount = 0;
    },
    stopRecording() {
      if (!tape) throw new Error('No foundation recording.');
      finishRecording();
      return structuredClone(tape);
    },
    replay() {
      if (recording()) throw new Error('Stop recording before replay.');
      if (!tape?.commands.length) throw new Error('No recorded ticks to replay.');
      const verified = replayRecording(tape);
      validateGravyState(verified, 1);
      state = verified;
      releaseOnNextTick = false;
      return tape.commands.length;
    }
  };
}
