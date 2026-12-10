import { PLATE_HZ } from './gravy-core.js';
import { createFoundationInput } from './input.js';
import { createFoundationSession, MAX_CHECKPOINT_CHARS, MAX_RECORDING_TICKS } from './records.js';
import { createFoundationScene, readPreferences, updatePreference } from './scene.js';

const root = document.getElementById('plate');
const view = root.querySelector('#foundation-view');
const canvas = root.querySelector('#scene');
const start = root.querySelector('#start');
const panel = root.querySelector('#foundation-panel');
const status = panel.querySelector('[role=status]');
const fileInput = panel.querySelector('[type=file]');
const field = name => panel.querySelector('[name="' + name + '"]');
const button = action => panel.querySelector('[data-action="' + action + '"]');
const preferenceKey = 'max-level-madness.plate.v1';
const prefs = readPreferences(preferenceKey);
const mouseTurn = () => [2, 3].includes(prefs.mouseTurn) ? prefs.mouseTurn : 1;
const session = createFoundationSession();
const scene = createFoundationScene(canvas);
root.classList.toggle('hide-world-pointer', prefs.hideWorldPointer === true);

let started = false, blurred = false, board, lastTime = null, fraction = 0;
let running = false, importRequest = 0;
function shellActive() {
  return !root.hidden && document.body.classList.contains('playing') &&
    !document.body.classList.contains('paused') && !document.hidden && !blurred;
}
function canPlay() { return started && shellActive() && !panel.open && !board?.blocking; }
const input = createFoundationInput(canvas, scene, canPlay, mouseTurn);

function release() {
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
    if (panel.open && (!document.body.classList.contains('playing') || document.body.classList.contains('paused'))) panel.close();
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
  button('replay').disabled = !session.hasRecording;
  const seconds = (session.recordedTicks / PLATE_HZ).toFixed(1);
  root.querySelector('#foundation-recording').textContent = session.recording ?
    'Recording · ' + seconds + ' s' : session.hasRecording ?
    'Retained run · ' + seconds + ' s' : 'Limit ' + (MAX_RECORDING_TICKS / PLATE_HZ) + ' seconds.';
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
    if (board?.blocking && running) release();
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
document.addEventListener('visibilitychange', syncShell);
window.addEventListener('blur', () => { blurred = true; syncShell(); });
window.addEventListener('focus', () => { blurred = false; syncShell(); });
window.addEventListener('pagehide', () => { blurred = true; syncShell(); });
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
  input.hold(action, event.code, true);
});
window.addEventListener('keyup', event => {
  if (arrows[event.code]) input.hold(arrows[event.code], event.code, false);
});

panel.addEventListener('change', event => {
  const {name, value} = event.target;
  if (name === 'mouse-turn' || name === 'world-pointer') {
    const key = name === 'mouse-turn' ? 'mouseTurn' : 'hideWorldPointer';
    prefs[key] = name === 'mouse-turn' ? Number(value) : value === 'hide';
    updatePreference(preferenceKey, key, prefs[key]);
    root.classList.toggle('hide-world-pointer', prefs.hideWorldPointer === true);
  } else if (name === 'camera') scene.lens.select(value);
  else if (name === 'sightline') scene.height.setSightline(value);
  else if (name === 'camera-height') scene.height.set(scene.lens.view, scene.lens.zoom, Number(value));
  if (name) refreshForm();
});
panel.addEventListener('click', event => {
  const action = event.target.closest('[data-action]')?.dataset.action;
  if (!action) return;
  try {
    switch (action) {
      case 'save':
        status.textContent = 'Saved tick ' + session.save(localStorage) + '.';
        break;
      case 'load':
        status.textContent = 'Loaded tick ' + session.load(localStorage) + '.';
        release();
        break;
      case 'export': {
        const blob = new Blob([session.exportCheckpoint()], {type:'application/json'});
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = 'max-gravy-tick-' + session.state.tick + '.json';
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 10000);
        status.textContent = 'Exported tick ' + session.state.tick + '.';
        break;
      }
      case 'import':
        fileInput.value = '';
        fileInput.click();
        return;
      case 'record':
        if (session.recording) {
          session.stopRecording();
          status.textContent = 'Recording stopped at tick ' + session.state.tick + '.';
        } else {
          session.startRecording();
          status.textContent = 'Recording starts on resume.';
        }
        break;
      case 'replay':
        status.textContent = 'Replayed ' + session.replay() + ' ticks. End state verified.';
        release();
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
fileInput.addEventListener('change', async () => {
  const file = fileInput.files[0];
  if (!file) return;
  const request = ++importRequest;
  try {
    if (file.size > MAX_CHECKPOINT_CHARS) throw new RangeError('Checkpoint exceeds 64 KiB.');
    const json = await file.text();
    if (request !== importRequest || !panel.open) return;
    status.textContent = 'Imported tick ' + session.importCheckpoint(json) + '.';
    release();
    refreshForm();
  } catch (error) { if (request === importRequest) status.textContent = error.message; }
});

function draw(now) {
  if (canPlay()) {
    if (lastTime !== null) fraction += Math.max(0, Math.min(100, now - lastTime)) * PLATE_HZ / 1000;
    lastTime = now;
    running = true;
    while (fraction >= 1) {
      session.step(input.packet(session.state.tick));
      fraction--;
    }
  } else if (running) release();
  if (shellActive()) scene.draw(session.state);
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);
