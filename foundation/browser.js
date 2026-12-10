import { PLATE_HZ } from './gravy-core.js';
import { createFoundationInput } from './input.js';
import { createReplayPlayback } from './replay-playback.js';
import { loadRecording, MAX_RECORDING_CHARS, parseRecording, saveRecording, serializeRecording } from './recording-store.js';
import { CHECKPOINT_STORAGE_KEY, createFoundationSession, MAX_RECORDING_TICKS } from './records.js';
import { createFoundationScene, readPreferences, updatePreference } from './scene.js';
import { captureSession, loadSession, MAX_SESSION_CHARS, parseSession, saveSession, serializeSession } from './session-record.js';
import { captureViewState, prepareViewRestore } from './view-state.js';

const root = document.getElementById('plate');
const view = root.querySelector('#foundation-view');
const canvas = root.querySelector('#scene');
const start = root.querySelector('#start');
const panel = root.querySelector('#foundation-panel');
const status = panel.querySelector('[role=status]');
let fileInput = panel.querySelector('[type=file]');
const pauseReplay = root.querySelector('#foundation-replay-pause');
const endReplay = root.querySelector('#foundation-replay-cancel');
const replayStatus = root.querySelector('#foundation-replay-status');
const field = name => panel.querySelector('[name="' + name + '"]');
const button = action => panel.querySelector('[data-action="' + action + '"]');
const sessionActions = ['save', 'load', 'export', 'import'];
const preferenceKey = 'max-level-madness.plate.v1';
const prefs = readPreferences(preferenceKey);
const mouseTurn = () => [2, 3].includes(prefs.mouseTurn) ? prefs.mouseTurn : 1;
const session = createFoundationSession();
const scene = createFoundationScene(canvas);
root.classList.toggle('hide-world-pointer', prefs.hideWorldPointer === true);

let started = false, blurred = false, board, lastTime = null, fraction = 0;
let playback = null, manuallyPaused = false;
let running = false, importRequest = 0;
let sessionReadRequest = null;
let viewRevision = 0;
let selectedRecording = null;
function shellPlaying() {
  return !root.hidden && document.body.classList.contains('playing') &&
    !document.body.classList.contains('paused');
}
function shellActive() { return shellPlaying() && !document.hidden && !blurred; }
function canPresent() { return started && shellActive() && !panel.open && !board?.blocking; }
function canPlay() { return !playback && canPresent(); }
// The canvas adapter handles camera look and zoom. Movement enters only via live controls.
const input = createFoundationInput(canvas, scene, canPresent, mouseTurn);

function release() {
  playback?.pause();
  board?.releaseInputs();
  input.clear();
  session.resume();
  lastTime = null;
  fraction = 0;
  running = false;
}
function syncShell() {
  if (!shellActive()) {
    release();
    if (panel.open && !shellPlaying()) panel.close();
  }
  board?.refresh();
}
function startPlay() {
  if (!shellActive()) return;
  if (board?.blocking) board.close();
  if (!started) {
    started = true;
    start.hidden = true;
    lastTime = null;
    board?.refresh(true);
  }
  canvas.focus({preventScroll:true});
}
function refreshForm() {
  field('mouse-turn').value = mouseTurn();
  field('world-pointer').value = prefs.hideWorldPointer === true ? 'hide' : 'show';
  field('camera').value = scene.lens.view;
  field('sightline').value = scene.height.sightline;
  const height = field('camera-height'), value = scene.height.at(scene.lens.zoom);
  height.querySelector('[data-interpolated]')?.remove();
  if (![-100, -50, 0, 25].includes(value)) {
    const option = new Option('Interpolated (' + Math.round(value) + ')', String(value));
    option.dataset.interpolated = ''; option.disabled = true;
    height.add(option);
  }
  height.value = value;
  height.disabled = scene.lens.zoom >= 5 || scene.height.sightline !== 'elevated';
  button('record').textContent = session.recording ? 'Stop recording' : 'Start recording';
  button('record').disabled = Boolean(playback);
  const busy = Boolean(playback) || session.recording;
  for (const action of ['replay', 'save-recording', 'export-recording']) {
    button(action).disabled = busy || !selectedRecording;
  }
  button('load-recording').disabled = button('import-recording').disabled = busy;
  for (const action of sessionActions) button(action).disabled = Boolean(playback);
  button('end-replay').hidden = !playback;
  pauseReplay.hidden = endReplay.hidden = !playback;
  pauseReplay.textContent = manuallyPaused ? 'Resume replay' : 'Pause replay';
  const ticks = session.recording ? session.recordedTicks : selectedRecording?.commands.length ?? 0;
  const seconds = (ticks / PLATE_HZ).toFixed(1);
  root.querySelector('#foundation-recording').textContent = session.recording ?
    'Recording · ' + seconds + ' s' : selectedRecording ?
    'Selected recording · ' + seconds + ' s' : 'Limit ' + (MAX_RECORDING_TICKS / PLATE_HZ) + ' seconds.';
}
function showReplayStatus(message) {
  replayStatus.textContent = message;
  if (panel.open) status.textContent = message;
}
function captureCompletedRecording() {
  const recording = session.stopRecording();
  if (!recording.commands.length) return false;
  selectedRecording = recording;
  importRequest++;
  return true;
}
function openPanel() {
  if (!shellActive() || panel.open) return;
  release();
  status.textContent = '';
  refreshForm();
  panel.showModal();
  board?.refresh();
}
panel.addEventListener('close', () => {
  importRequest++;
  release();
  board.refresh();
  if (shellActive()) canvas.focus({preventScroll:true});
});
root.querySelector('#foundation-menu').addEventListener('click', openPanel);
pauseReplay.addEventListener('click', togglePlaybackPause);
endReplay.addEventListener('click', cancelPlayback);
root.querySelector('#foundation-resume').addEventListener('click', () => { panel.close(); startPlay(); });
start.addEventListener('click', startPlay);

const actions = {};
for (const [id, action, label] of [
  ['up', 'forward', 'Move forward'], ['down', 'backward', 'Move backward'],
  ['left', 'left', 'Move left'], ['right', 'right', 'Move right'], ['jump', 'jump', 'Jump']
]) {
  actions[id] = {label, down:source => {
    if (!started) startPlay();
    if (canPlay()) input.hold(action, source, true);
  }, up:source => input.hold(action, source, false)};
}
actions.launch = {label:'Start', down:startPlay};
actions.camera = {label:'Camera', down:() => scene.nextCamera()};
actions.zoomIn = {label:'Zoom in', down:() => scene.lens.setZoom(scene.lens.zoom * 1.25)};
actions.zoomOut = {label:'Zoom out', down:() => scene.lens.setZoom(scene.lens.zoom * .8)};
const activeKeys = ['left', 'right', 'jump', 'up', 'down', 'camera', 'zoomIn', 'zoomOut'];
board = globalThis.MAXCommandBoard.create({
  root:view, canvas, actions, apps:[{id:'settings', label:'Session', run:openPanel}],
  readContext:() => ({id:'arcade', inputContext:'backup-strats:false',
    keys:started ? activeKeys : [...activeKeys, 'launch']}),
  isActive:() => shellActive() && !panel.open,
  onStick:(x, z) => {
    if ((x || z) && !started) startPlay();
    if (canPlay()) input.analog(x, z);
  },
  onKeyboardChange:visible => {
    document.body.classList.toggle('game-keyboard-visible', visible);
    if (board?.blocking) release();
  }
});
document.body.classList.add('command-board-ready');
document.addEventListener('max-plate-entry', startPlay);
// The normal shell emits this event on launch and again after fullscreen
// resume. Expose the established Start control without opening a modal board.
document.addEventListener('max-platform-menu', () => {
  if (!shellActive() || panel.open) return;
  if (board.blocking) board.close();
  (started ? canvas : start).focus({preventScroll:true});
});
document.addEventListener('shellgamekeyboard', () => { if (shellActive() && !panel.open) board.toggleMenu(); });
document.addEventListener('shellcontrollayout', () => {
  if (shellActive() && !panel.open) { release(); board.openLayout(); }
});
document.addEventListener('shellstatechange', syncShell);
document.addEventListener('visibilitychange', () => {
  // A native picker can hide the page before selection. Cancel only an in-flight session read.
  if (document.hidden && sessionReadRequest === importRequest) importRequest++;
  syncShell();
});
window.addEventListener('blur', () => { blurred = true; syncShell(); });
window.addEventListener('focus', () => { blurred = false; syncShell(); });
window.addEventListener('pagehide', () => { blurred = true; syncShell(); });
window.addEventListener('pagehide', () => { importRequest++; });
window.addEventListener('pageshow', () => { blurred = false; syncShell(); });

// Command-board remaps get first refusal. Unassigned arrow keys also move.
const arrows = {ArrowUp:'forward', ArrowDown:'backward', ArrowLeft:'left', ArrowRight:'right'};
window.addEventListener('keydown', event => {
  if (!shellActive() || panel.open || event.defaultPrevented || event.metaKey || event.ctrlKey ||
      event.altKey || event.isComposing || event.target.closest?.('input,textarea,select,[contenteditable=true]')) return;
  if (event.code === 'KeyM' && !event.repeat) {
    event.preventDefault(); board.toggleMenu(); return;
  }
  const action = arrows[event.code];
  if (!action || board.blocking || board.ownsCode(event.code)) return;
  event.preventDefault();
  if (event.repeat) return;
  if (!started) startPlay();
  if (canPlay()) input.hold(action, event.code, true);
});
window.addEventListener('keyup', event => {
  if (arrows[event.code]) input.hold(arrows[event.code], event.code, false);
});

panel.addEventListener('change', event => {
  const {name, value} = event.target;
  let viewEdited = false;
  if (name === 'mouse-turn' || name === 'world-pointer') {
    const key = name === 'mouse-turn' ? 'mouseTurn' : 'hideWorldPointer';
    prefs[key] = name === 'mouse-turn' ? Number(value) : value === 'hide';
    updatePreference(preferenceKey, key, prefs[key]);
    root.classList.toggle('hide-world-pointer', prefs.hideWorldPointer === true);
  } else if (name === 'camera') {
    const previous = scene.lens.view;
    scene.lens.select(value);
    viewEdited = scene.lens.view !== previous;
  } else if (name === 'sightline') {
    viewEdited = scene.height.setSightline(value);
  } else if (name === 'camera-height') {
    viewEdited = scene.height.set(scene.lens.view, scene.lens.zoom, Number(value));
  }
  if (viewEdited) viewRevision++;
  if (name) refreshForm();
});
panel.addEventListener('click', event => {
  const control = event.target.closest('[data-action]');
  if (!control || control.disabled || !panel.open) return;
  const action = control.dataset.action;
  if (sessionActions.includes(action) && (playback || !shellActive())) return;
  const request = ++importRequest;
  try {
    switch (action) {
      case 'save':
        saveSession(localStorage, captureLive());
        status.textContent = 'Saved tick ' + session.state.tick + '.';
        break;
      case 'load':
        loadSavedSession();
        status.textContent = 'Loaded tick ' + session.state.tick + '.';
        break;
      case 'export':
        downloadJSON(serializeSession(captureLive()), 'max-session-tick-' + session.state.tick + '.json');
        status.textContent = 'Exported tick ' + session.state.tick + '.';
        break;
      case 'import':
      case 'import-recording':
        pickFile(action === 'import' ? 'session' : 'recording', request);
        return;
      case 'record':
        if (session.recording) {
          status.textContent = captureCompletedRecording()
            ? 'Recording stopped at tick ' + session.state.tick + '.'
            : 'Recording stopped before the first tick.';
        } else {
          session.startRecording();
          showReplayStatus('');
          status.textContent = 'Recording starts on resume.';
        }
        break;
      case 'replay':
        startPlayback(selectedRecording);
        return;
      case 'end-replay':
        cancelPlayback();
        return;
      case 'save-recording':
        saveRecording(localStorage, selectedRecording);
        status.textContent = 'Recording saved.';
        break;
      case 'load-recording': {
        const candidate = loadRecording(localStorage);
        if (candidate) selectedRecording = candidate;
        status.textContent = candidate ? 'Saved recording selected.' : 'No saved recording.';
        break;
      }
      case 'export-recording':
        downloadJSON(serializeRecording(selectedRecording), 'max-gravy-recording-' + selectedRecording.end.state.tick + '.json');
        status.textContent = 'Recording exported.';
        break;
      case 'layout':
      case 'remap':
        panel.close();
        board.refresh(true);
        if (action === 'layout') board.openLayout();
        else board.openRemap();
        return;
    }
    refreshForm();
  } catch (error) { status.textContent = error.message; }
});
function downloadJSON(text, filename) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], {type:'application/json'}));
  link.download = filename;
  try { link.click(); }
  finally { setTimeout(() => URL.revokeObjectURL(link.href), 10000); }
}

function captureLive() {
  return captureSession(session.exportCheckpoint(), captureViewState(scene));
}

function loadSavedSession() {
  const saved = loadSession(localStorage);
  if (saved) return restoreSession(saved);
  const legacy = localStorage.getItem(CHECKPOINT_STORAGE_KEY);
  if (legacy === null) throw new Error('No saved session or checkpoint.');
  restoreLive(legacy);
}

function restoreSession({checkpoint, view}) {
  restoreLive(JSON.stringify(checkpoint), view);
}

function restoreLive(checkpointText, view) {
  const body = session.prepareCheckpointRestore(checkpointText);
  const applyView = view && prepareViewRestore(scene, view);
  // The height helper copies its stop map before the first live assignment.
  applyView?.();
  body.commit();
  if (body.completedRecording) selectedRecording = body.completedRecording;
  importRequest++;
  release();
}

function pickFile(kind, request) {
  // Bind the operation and generation to the picker itself, including a late change event.
  const picker = fileInput.cloneNode(false);
  fileInput.replaceWith(picker);
  fileInput = picker;
  const recording = kind === 'recording';
  const viewAtPick = viewRevision;
  const current = () => request === importRequest && panel.open && !playback &&
    (recording ? !session.recording : viewAtPick === viewRevision) && shellPlaying();
  picker.addEventListener('change', async () => {
    const file = picker.files[0];
    if (!file || !current()) return;
    try {
      if (file.size > (recording ? MAX_RECORDING_CHARS : MAX_SESSION_CHARS)) {
        throw new RangeError(recording ? 'Recording exceeds 4 MiB.' : 'Session file exceeds 8 MiB.');
      }
      if (!recording) sessionReadRequest = request;
      const json = await file.text();
      if (!current()) return;
      if (recording) {
        selectedRecording = parseRecording(json);
        status.textContent = 'Imported recording selected.';
      } else {
        restoreSession(parseSession(json));
        status.textContent = 'Imported tick ' + session.state.tick + '.';
      }
      refreshForm();
    } catch (error) { if (current()) status.textContent = error.message; }
    finally { if (sessionReadRequest === request) sessionReadRequest = null; }
  }, {once:true});
  picker.click();
}

function startPlayback(tape) {
  if (playback || session.recording) throw new Error('Finish the current recording or replay first.');
  const next = createReplayPlayback(tape);
  release();
  playback = next;
  manuallyPaused = false;
  panel.close();
  startPlay();
  showReplayStatus('Replaying recording.');
  refreshForm();
}

function togglePlaybackPause() {
  if (!playback) return;
  manuallyPaused = !manuallyPaused;
  if (manuallyPaused) playback.pause();
  else if (canPresent()) playback.resume();
  showReplayStatus(manuallyPaused ? 'Replay paused.' : 'Replaying recording.');
  refreshForm();
}

function returnToLive(outcome) {
  playback = null;
  manuallyPaused = false;
  release();
  const messages = {
    completed:'Replay complete. End state verified.',
    mismatch:'Replay ended with a different state.',
    cancelled:'Replay cancelled.'
  };
  showReplayStatus(messages[outcome]);
  refreshForm();
}

function cancelPlayback() {
  if (playback) returnToLive(playback.cancel());
}

function draw(now) {
  if (playback) {
    if (canPresent() && !manuallyPaused) playback.resume();
    else playback.pause();
    const outcome = playback.frame(now);
    if (shellActive()) scene.draw(playback.state);
    // The terminal pose owns this frame. The next live frame takes a fresh clock anchor.
    if (outcome === 'completed' || outcome === 'mismatch') returnToLive(outcome);
    requestAnimationFrame(draw);
    return;
  }
  if (canPlay()) {
    if (lastTime !== null) fraction += Math.max(0, Math.min(100, now - lastTime)) * PLATE_HZ / 1000;
    lastTime = now;
    running = true;
    const wasRecording = session.recording;
    while (fraction >= 1) {
      session.step(input.packet(session.state.tick));
      fraction--;
    }
    if (wasRecording && !session.recording) captureCompletedRecording();
  } else if (running) release();
  if (shellActive()) scene.draw(session.state);
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);
