import {canonicalJson} from '../local-world/cards/referee/state/canonical-json.js';
import {MAX_RECORDING_EVENTS, MAX_RECORDING_TICKS, replayRecording} from './records.js';

export const RECORDING_STORAGE_KEY = 'max.foundation.recording.v1';
// JSON text limit in UTF-16 code units, including whitespace. The v1 fields
// are ASCII. Even 3,600 packets plus 16,384 analog events fit in compact JSON.
export const MAX_RECORDING_CHARS = 4 * 1024 * 1024;

function checkRecordingLimits(recording) {
  if (recording?.end == null) {
    throw new TypeError('A completed foundation recording needs an ending checkpoint.');
  }
  const commands = recording.commands;
  if (!Array.isArray(commands) || !commands.length || commands.length > MAX_RECORDING_TICKS) {
    throw new RangeError('Invalid foundation recording duration.');
  }
  let eventCount = 0;
  for (const packet of commands) {
    if (!Array.isArray(packet?.events)) throw new TypeError('Invalid foundation command events.');
    eventCount += packet.events.length;
    if (eventCount > MAX_RECORDING_EVENTS) throw new RangeError('Invalid foundation recording event count.');
  }
}

// Parse a fresh candidate. Only the browser integration selects a recording.
export function parseRecording(text) {
  if (typeof text !== 'string') throw new TypeError('Expected foundation recording JSON text.');
  if (text.length > MAX_RECORDING_CHARS) {
    throw new RangeError('Foundation recording exceeds the 4,194,304-character JSON limit.');
  }
  const recording = JSON.parse(text);
  checkRecordingLimits(recording);
  replayRecording(recording);
  return recording;
}

export function serializeRecording(recording) {
  checkRecordingLimits(recording);
  // Reject non-JSON data and validate the exact snapshot destined for transfer.
  const text = canonicalJson(recording);
  parseRecording(text);
  return text;
}

// Supply a Web Storage-compatible adapter. setItem must replace atomically
// or throw with the old value intact, as browser Storage does.
export function saveRecording(storage, recording) {
  const text = serializeRecording(recording);
  storage.setItem(RECORDING_STORAGE_KEY, text);
}

export function loadRecording(storage) {
  const text = storage.getItem(RECORDING_STORAGE_KEY);
  return text === null ? null : parseRecording(text);
}
