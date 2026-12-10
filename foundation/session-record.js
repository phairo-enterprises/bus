import {canonicalJson} from '../local-world/cards/referee/state/canonical-json.js';
import {createCameraViewState, createFollowCameraHeight} from '../plate/plate-camera.js';
import {validateGravyState} from './gravy-core.js';
import {createFoundationSession, MAX_CHECKPOINT_CHARS} from './records.js';
import {captureViewState, prepareViewRestore} from './view-state.js';

export const SESSION_FORMAT = 'max.foundation.session.v1';
export const SESSION_STORAGE_KEY = SESSION_FORMAT;
// UTF-16 code units, including whitespace. Checkpoint v1 retains the original 64 Ki
// limit. View v1 has no stop-count limit, so only the total transfer is capped.
export const MAX_SESSION_CHARS = 8 * 1024 * 1024;
const CHECKPOINT_FORMAT = 'max.foundation.checkpoint.v1';
const emptyPreferences = {getItem: () => null};

function checkText(text) {
  if (typeof text !== 'string') throw new TypeError('Expected foundation session JSON text.');
  if (text.length > MAX_SESSION_CHARS) {
    throw new RangeError('Foundation session exceeds the 8,388,608-character JSON limit.');
  }
}

function validatedCheckpoint(text) {
  const detached = createFoundationSession();
  detached.importCheckpoint(text);
  return detached.exportCheckpoint();
}

// Check the bounded Gravy state before asking a generic serializer to walk a
// file's embedded checkpoint. Outside state, checkpoint v1 has only text metadata.
// importCheckpoint remains authoritative for the envelope, versions and size.
function embeddedCheckpointText(child) {
  validateGravyState(child?.state, 1);
  let metadataChars = 0;
  for (const key of Object.keys(child)) {
    if (key === 'state') continue;
    if (typeof child[key] !== 'string') throw new TypeError('Invalid checkpoint metadata.');
    metadataChars += key.length + child[key].length + 6;
    if (metadataChars > MAX_CHECKPOINT_CHARS) throw new RangeError('Checkpoint metadata exceeds the JSON limit.');
  }
  return canonicalJson(child);
}

function validatedView(view) {
  // Even the shortest JSON stop plus a separator costs six characters.
  // Reject impossible sizes before the camera allocates and sorts the stop map.
  if (Array.isArray(view?.heightStops) && view.heightStops.length > MAX_SESSION_CHARS / 6) {
    throw new RangeError('Camera height stops exceed the foundation session JSON limit.');
  }
  const detached = {
    eye: {},
    lens: createCameraViewState(),
    height: createFollowCameraHeight(emptyPreferences)
  };
  const apply = prepareViewRestore(detached, view);
  apply();
  return captureViewState(detached);
}

// View v1 admits finite fractions and signed zero. JSON.stringify(-0) loses
// the sign. atan2 can observe the difference in eye heading. Encode only plain
// data recaptured from the camera. Checkpoint bytes use the core's serializer.
function viewJson(value) {
  if (Object.is(value, -0)) return '-0';
  if (Array.isArray(value)) return '[' + value.map(viewJson).join(',') + ']';
  if (value !== null && typeof value === 'object') {
    const fields = Object.entries(value).map(([key, field]) => JSON.stringify(key) + ':' + viewJson(field));
    return '{' + fields.join(',') + '}';
  }
  return JSON.stringify(value);
}

function buildSession(checkpointText, view) {
  const canonical = validatedCheckpoint(checkpointText);
  const snapshot = validatedView(view);
  const text = '{"format":' + JSON.stringify(SESSION_FORMAT) +
    ',"checkpoint":' + canonical + ',"view":' + viewJson(snapshot) + '}';
  checkText(text);
  return {text, record: {format: SESSION_FORMAT, checkpoint: JSON.parse(canonical), view: snapshot}};
}

function checkedSession(record) {
  if (record?.format !== SESSION_FORMAT) throw new RangeError('Unsupported foundation session format.');
  if (Array.isArray(record) || Object.keys(record).length !== 3 ||
      !['format', 'checkpoint', 'view'].every(key => Object.hasOwn(record, key))) {
    throw new TypeError('Expected a foundation session containing a checkpoint and a view.');
  }
  return buildSession(embeddedCheckpointText(record.checkpoint), record.view);
}

// Supply the checkpoint text and captured view from the same suspended tick boundary.
export function captureSession(checkpointText, viewSnapshot) {
  return buildSession(checkpointText, viewSnapshot).record;
}

export function serializeSession(record) {
  return checkedSession(record).text;
}

function prepare(text, allowLegacy) {
  checkText(text);
  const candidate = JSON.parse(text);
  if (allowLegacy && candidate?.format === CHECKPOINT_FORMAT) {
    // Pass the original text (including whitespace) to the checkpoint validator.
    return {kind: 'checkpoint-only', checkpoint: JSON.parse(validatedCheckpoint(text)), viewAction: 'keep-current'};
  }
  const {record} = checkedSession(candidate);
  return {kind: 'session', checkpoint: record.checkpoint, view: record.view};
}

export function parseSession(text) {
  return prepare(text, true);
}

// A Web Storage-compatible setItem atomically replaces the old value or throws.
// The dedicated slot contains full sessions only. File import also accepts v1 checkpoints.
export function saveSession(storage, record) {
  const text = serializeSession(record);
  storage.setItem(SESSION_STORAGE_KEY, text);
}

export function loadSession(storage) {
  const text = storage.getItem(SESSION_STORAGE_KEY);
  return text === null ? null : prepare(text, false);
}
