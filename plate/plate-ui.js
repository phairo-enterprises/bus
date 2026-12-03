import {createPlateGame, PLATE_DEVICES, MOVEMENT_COMPONENTS} from './plate-runtime.js?v=world-integrated-1';
import {createFallbackRenderer} from './render-fallback.js';
import {createPlateRenderer} from './plate-render.js?v=world-integrated-1';
import {PLATE_MAPS} from './plate-maps.js?v=courtyard-2';
import {WORLD_PLACES} from './world-landmarks.js';
import {WORLD_ACTIVITY_MAPS} from './activities-world.js';
import {createWorldSessionPanel} from './world-session-panel.js';
import {readWorldGuestName} from './world-online.js';
import {createWorldPlay} from './world-play.js';
import {createSnapshotPanel} from '../world/scene-snapshots.js';
import {NEAR_METRES, MIDDLE_DISTANCE_KEY, readMiddleDistance, saveMiddleDistance} from './plate-display.js';

const $ = id => document.getElementById(id);
const root = $('plate'), canvas = $('scene'), panel = $('panel'), panelBody = $('panel-body');
const hubId = 'backup-strats';
const integrated = document.body.classList.contains('single-shell');
const guestCabinet = $('guest-cabinet');
const shellVisible = () => !integrated || (!root.hidden && document.body.classList.contains('playing') &&
  !document.body.classList.contains('paused'));
const shellActive = () => shellVisible() && !guestCabinet.open;
const params = new URLSearchParams(location.search);
const program = params.get('view') === 'program';
const commandBoard = integrated && !program && window.MAXCommandBoard;
const maps = [...PLATE_MAPS,...WORLD_ACTIVITY_MAPS];
const knownMaps = new Map(maps.map(map => [map.id, map]));
const devices = new Map(PLATE_DEVICES.map(device => [device.id, device]));
const slotColors = {Blue:'#8cb7ff', Teal:'#71dbcf', Magenta:'#f893d6'};
const preferenceKey = 'max-level-madness.plate.v1';
let preferences;
try { preferences = JSON.parse(localStorage.getItem(preferenceKey)) || {}; } catch { preferences = {}; }
if (typeof preferences !== 'object' || Array.isArray(preferences)) preferences = {};
if (!preferences.files || typeof preferences.files !== 'object') preferences.files = {};
const save = () => { try { localStorage.setItem(preferenceKey, JSON.stringify(preferences)); } catch {} };
const formatDevice = device => device.category ?? (device.slot === null ? 'Card game' : 'Subgame ' + device.slot);
const deviceName = device => device.slot === null && !device.category
  ? device.name + (device.kind === 'handheld' ? ' Pocket' : ' Cards') : device.name;
const tex = (tag, value, className='') => {
  const element = document.createElement(tag);
  element.textContent = value;
  if (className) element.className = className;
  return element;
};
function button(label, action, className='panel-option') {
  const element = tex('button', label, className);
  element.type = 'button';
  element.addEventListener('click', action);
  return element;
}
function link(label, href) {
  const element = tex('a', label, 'panel-link');
  element.href = href;
  return element;
}
function list(...items) {
  const wrapper = document.createElement('div');
  wrapper.className = 'menu-list';
  wrapper.append(...items);
  return wrapper;
}
function makeSelect(label, items, value) {
  const wrapper = document.createElement('label');
  wrapper.className = 'field-label';
  wrapper.textContent = label;
  const select = document.createElement('select');
  select.setAttribute('aria-label',label);
  for (const [id, name] of items) select.add(new Option(name, id));
  if ([...select.options].some(option => option.value === value)) select.value = value;
  wrapper.append(select);
  return [wrapper, select];
}
let toastTimer, currentDialog = '', screenSource = null, screenObjectURL = '', sourceGeneration = 0;
let panelJumpButton = null, activeFile = null, lastNotice = '', previousHud = '';
let visibleSelection = null;
let broadcast, monitorState = null, receivedAt = 0, lastBroadcast = 0;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const rendererOptions = {
  onCabinet:pickCabinet,
  onLandmark:pickLandmark,
  canControl:() => shellActive() && !panel.open && !touchDeck?.blocking
};
const renderer = createPlateRenderer(canvas, rendererOptions) ?? createFallbackRenderer(canvas, rendererOptions);
if (!renderer) {
  if (!integrated) $('titlecard').replaceChildren(tex('p','3D rendering could not start on this device.'));
  throw new Error('3D rendering could not start on this device.');
}
let world;
const game = createPlateGame(canvas, {
  maps,
  externalDriver:map => world?.drives(map),
  cameraBasis: () => renderer?.movementBasis?.(),
  onDevice:openDevice,
  onAbility(map, abilities) {
    if (activeFile) saveStory(map, abilities);
  },
  onExit(mapId, result) {
    if (!result?.ticks) return;
    if (result.ranked && Number.isFinite(result.bestTicks)) {
      preferences.records = {...preferences.records, [mapId]: result.bestTicks};
      save();
    }
    const best = result.bestTicks ? ' / Best ' + raceTime(result.bestTicks) : '';
    toast((knownMaps.get(mapId)?.name || 'Course') + ' / ' + raceTime(result.ticks) + best);
  },
  onSecret() {
    preferences.unlocked = true;
    save();
    toast('Secret found. World’s Fastest is open on the plate.');
  }
});
world=createWorldPlay(game,()=>renderer.movementBasis(),toast);
function saveStory(map, abilities) {
  const slot = preferences.files[activeFile] || {};
  preferences.files[activeFile] = {...slot, map, abilities, hasDash:abilities.groundDash};
  save();
}
root.classList.toggle('program', program);

function toast(message) {
  if (program || !message) return;
  $('toast').textContent = message;
  $('toast').classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('visible'), 3600);
}
// The standalone plate keeps its native dialogs. The shell presents the same
// controls and handlers as keyboard choices, including children of select fields.
function showDialogKeys(id, title) {
  const pageId = 'plate-' + id;
  const slug = text => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const controls = [...panelBody.querySelectorAll('button,a[href],select')];
  const notes = [...panelBody.querySelectorAll('p,.panel-kicker')];
  const field = panelBody.querySelector('input[type="number"]')?.parentElement;
  const labelOf = control => control.tagName === 'SELECT'
    ? control.parentElement.firstChild.textContent.trim() : control.textContent.trim();
  const entries = controls.map(control => ({control, id: slug(labelOf(control))}));
  function render() {
    const items = entries.filter(({control}) => !control.closest('[hidden]') && !control.disabled).map(entry => {
      const {control, id: keyId} = entry, label = labelOf(control);
      if (control.tagName === 'SELECT') {
        return {id:keyId, label, run:() => touchDeck.openPage({
          id:pageId + '-' + keyId, title:label, back:render,
          items:[...control.options].map(option => ({
            id:option.value, label:option.text, run:() => {
              control.value = option.value;
              control.dispatchEvent(new Event('change', {bubbles:true}));
              render();
            }
          })), description:control.selectedOptions[0]?.text || ''
        })};
      }
      return {id:keyId, label, run:() => {
        control.click();
        if (touchDeck.pageId === pageId && currentDialog === id) render();
      }};
    });
    const descriptions = notes.filter(n => !n.hidden).map(n => n.textContent.trim()).filter(Boolean);
    if (id === 'zero-file') {
      const selected = controls.find(control => control.getAttribute('aria-pressed') === 'true');
      if (selected) descriptions.unshift(selected.textContent + ' file selected.');
    }
    if (id === 'camera') {
      const active = controls.filter(control => control.tagName === 'SELECT' && !control.closest('[hidden]'));
      descriptions.unshift(active.map(control => control.selectedOptions[0]?.text).filter(Boolean).join(' / '));
    }
    const description = descriptions.join(' ');
    touchDeck.openPage({id:pageId, title, items, field, description,
      back:['camera','screens','cabinet','instruments'].includes(id) ? openMenu : closeDialog});
  }
  render();
}
function openDialog(id, title, ...children) {
  if (program) return;
  releaseInputs();
  currentDialog = id;
  panelJumpButton = null;
  $('panel-title').textContent = title;
  panelBody.replaceChildren(...children);
  if (commandBoard && !['online','snapshots','world-session'].includes(id)) { showDialogKeys(id, title); return; }
  if (commandBoard) touchDeck.close();
  if (!panel.open) panel.showModal();
}
function closeDialog() {
  if (commandBoard) {
    currentDialog = '';
    panelJumpButton = null;
    touchDeck?.close();
  }
  if (panel.open) panel.close();
}
$('close-panel').onclick = closeDialog;
let pressedBackdrop=false;
function isBackdrop(event) {
  if (event.target!==panel) return false;
  const bounds=panel.getBoundingClientRect();
  return event.clientX<bounds.left || event.clientX>bounds.right || event.clientY<bounds.top || event.clientY>bounds.bottom;
}
panel.addEventListener('pointerdown',event=>{pressedBackdrop=event.button===0 && isBackdrop(event);});
panel.addEventListener('click', event => {
  // Mobile browsers can deliver a cabinet tap's compatibility click to the
  // dialog it just opened. Only a press begun on this backdrop can dismiss it.
  if (pressedBackdrop && isBackdrop(event)) closeDialog();
  pressedBackdrop=false;
});
panel.addEventListener('close', () => {
  pressedBackdrop=false;
  if (world.status().mode==='joining') world.leave();
  currentDialog = '';
  panelJumpButton = null;
  if (shellActive()) canvas.focus({preventScroll:true});
});

const railButtons = new Map();
for (const device of PLATE_DEVICES) {
  const entry = button('', () => selectDevice(device.id), 'slot');
  entry.dataset.device = device.id;
  const name = deviceName(device);
  const tag = device.slot ?? device.badge ?? (device.kind === 'handheld' ? 'HH' : 'BS');
  entry.setAttribute('aria-label', formatDevice(device) + ', ' + name + ', ' + device.kind);
  entry.append(tex('span', tag, 'slot-tag'), tex('span', name, 'slot-name'));
  $('rail').append(entry);
  railButtons.set(device.id, entry);
}
function selectDevice(id, travel=true) {
  if (!devices.has(id) || program) return;
  game.selectDevice(id,travel);
  preferences.device = id;
  save();
  updateHud(game.getState());
}
function pickCabinet(id) {
  const state=game.getState();
  if (program || state.mapId!==hubId || !devices.has(id)) return;
  if (state.mode==='demo') takeControl();
  selectDevice(id,false);
  if (!game.interact(id)) toast(devices.get(id).name+' selected. Move closer, then tap it or press Use.');
}
function stepDevice(delta) {
  const index = PLATE_DEVICES.findIndex(d => d.id === game.getState().selectedDeviceId);
  selectDevice(PLATE_DEVICES[(index + delta + PLATE_DEVICES.length) % PLATE_DEVICES.length].id);
}
$('previous').onclick = () => stepDevice(-1);
$('next').onclick = () => stepDevice(1);

function takeControl() {
  if (program) return;
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  world.takeOver();
  canvas.focus({preventScroll:true});
  updateHud(game.getState());
}
function startSelectedGame() {
  takeControl();
}
function switchToDemo() {
  closeDialog();
  releaseInputs();
  world.beginDemo();
  updateHud(game.getState());
  canvas.focus({preventScroll:true});
}
function enter(id, storyFile) {
  const map = knownMaps.get(id);
  if (!map && id !== hubId) return;
  if (id===hubId && game.getState().map.worldActivity) {
    closeDialog(); world.action('leaveRoom'); return;
  }
  if (map?.campaign === 'Dev Spiral' && !game.getState().unlocked) {
    message('World’s Fastest', 'Find the secret in Subgame Zero to enter the Dev Spiral.');
    return;
  }
  closeDialog();
  takeControl();
  if (game.enterMap(id, storyFile)) updateHud(game.getState());
}
function openOnline() {
  const session=world.status();
  if (session.mode==='live' || session.mode==='local') {
    openDialog('session','Online session',tex('p',session.message),
      ...(session.mode==='live'?[tex('p',world.peerCount+' nearby players'),
        button('Session details',()=>openDialog('world-session','Session details',createWorldSessionPanel(world)))]:[]),
      button('World destinations',openWorld),button('Demo mode',switchToDemo),
      button(session.mode==='local'?'Reconnect':'Leave online session',()=>{
        const retry=session.mode==='local';
        world.leave(); closeDialog();
        if (retry) openOnline(); else toast('Online session closed.');
      }));
    return;
  }
  const form=document.createElement('form');
  form.className='menu-list';
  const field=tex('label','Player name','field-label'), name=document.createElement('input');
  name.name='name';name.required=true;name.maxLength=40;name.autocomplete='off';
  name.value=readWorldGuestName() || '';
  field.append(name);
  const submit=tex('button','Play','start');submit.type='submit';
  const status=tex('p','');status.setAttribute('role','status');
  form.append(field,submit,status);
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled=true;
    status.textContent='Joining the game server…';
    const result=await world.join(name.value);
    if (!panel.open || !form.isConnected) return;
    submit.disabled=false;
    if (result.mode!=='live' && result.mode!=='local') {status.textContent=result.message;return;}
    closeDialog();
    if (game.getState().mapId!==hubId && result.mode==='local') game.enterMap(hubId);
    takeControl();
    toast(result.message);
  });
  openDialog('online','Play online',form);
  name.focus({preventScroll:true});
  return form;
}
function openWorld() {
  const activity=game.getState().map.worldActivity;
  const choices=activity ? [] : WORLD_PLACES.map(place=>button(place.name,()=>{
    closeDialog();world.go(place);
  }));
  for (const [label,cmd] of world.actions) choices.push(button(label,()=>{
    closeDialog();world.action(cmd);
  }));
  choices.push(button('Demo mode',switchToDemo),button('Scene snapshots',openSnapshots),
    button('Back to play',closeDialog));
  openDialog('world','World’s Fastest',...(world.summary?[tex('p',world.summary)]:[]),list(...choices));
}
function openSnapshots() {
  openDialog('snapshots','Scene snapshots',createSnapshotPanel(snapshot=>{
    closeDialog(); world.restore(snapshot); takeControl(); toast('Resumed local scene.');
  }));
}
function pickLandmark(id) {
  if (program || !shellActive()) return;
  const place=WORLD_PLACES.find(p=>p.id===id);
  if (!place) return;
  if (world.nearby(game.getState().actor)?.id===id) {takeControl();world.interact(place);}
  else openDialog('landmark',place.name,button('Visit '+place.name,()=>{closeDialog();world.go(place);}));
}
function interact() {
  if (game.interact()) return true;
  const local=game.getState();
  if (local.mapId===hubId) {
    const place=world.nearby(local.actor);
    if (place) return world.interact(place);
  }
  if (local.map.worldActivity) {openWorld();return true;}
  return false;
}
function message(title, text) {
  openDialog('message', title, tex('p', text), button('Back to play', closeDialog));
}
let guestProbe = null, soulCabinet = null, soulClient = null;
function mountCabinetBoard(container) {
  if (!commandBoard) return;
  if (touchDeck?.setMount) touchDeck.setMount(container);
  else {
    const board = root.querySelector('.command-board');
    if (board) (container || root).append(board);
  }
}
function stopSoulScene() {
  if (!soulCabinet) return;
  soulCabinet.destroy();
  soulCabinet = null;
  mountCabinetBoard(null);
  touchDeck?.suspend?.();
}
function openGuestCampaign() {
  if (!guestCabinet.open) return;
  guestProbe?.abort();
  guestProbe = null;
  guestContinue.hidden = true;
  stopSoulScene();
  const frame = document.createElement('iframe');
  frame.title = 'Hollow Soul';
  frame.addEventListener('load', () => {
    if (!guestCabinet.open || !frame.isConnected) return;
    frame.contentDocument?.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      guestCabinet.close();
    });
  });
  frame.src = '/guest/';
  $('guest-status').hidden = true;
  $('guest-screen').replaceChildren(frame);
  frame.focus();
}
const guestRetry = button('Try again', checkHollowSoul, 'guest-retry');
guestRetry.hidden = true;
$('guest-status').after(guestRetry);
const guestContinue = button('Open full campaign',openGuestCampaign);
guestContinue.hidden = true;
$('guest-return').before(guestContinue);

function openHollowSoul() {
  if (guestCabinet.open) return;
  releaseGuest();
  closeDialog();
  guestCabinet.showModal();
  syncShell();
  return checkHollowSoul();
}

async function checkHollowSoul() {
  if (!guestCabinet.open || guestProbe) return;
  const status = $('guest-status');
  status.hidden = false;
  status.textContent = 'Opening Hollow Soul…';
  if (document.activeElement === guestRetry) $('guest-return').focus({preventScroll:true});
  guestRetry.hidden = true;
  const probe = new AbortController();
  guestProbe = probe;
  const timer = setTimeout(() => probe.abort(), 2500);
  try {
    const response = await fetch('/guest/', {
      method:'HEAD', mode:'same-origin', credentials:'same-origin', redirect:'error',
      cache:'no-store', signal:probe.signal
    });
    if (guestProbe !== probe || !guestCabinet.open) return;
    if (probe.signal.aborted || response.status !== 200 ||
        response.headers.get('X-Hollow-Soul-Entry') !== 'isolated-guest-v1') {
      throw new Error('Guest unavailable');
    }
    clearTimeout(timer);
    guestContinue.hidden = false;
    try {
      const [{mountHollowSoulCabinet},{createHollowSoulGuestClient}] = await Promise.all([
        import('./hollow-soul-cabinet.js'), import('./hollow-soul-guest-client.js')
      ]);
      if (guestProbe !== probe || !guestCabinet.open) return;
      soulClient ||= createHollowSoulGuestClient();
      const campaign = await soulClient.open();
      if (guestProbe !== probe || !guestCabinet.open) return;
      soulCabinet = mountHollowSoulCabinet({screen:$('guest-screen'),dialog:guestCabinet,
        campaign,client:soulClient,renderer,readPad:readPadKeys,hasBoard:!!commandBoard,
        boardBlocking:() => !!(commandBoard && touchDeck?.blocking),
        continueCampaign:openGuestCampaign,returnToCourt:() => guestCabinet.close()});
      if (soulCabinet) {
        guestContinue.hidden = true;
        status.hidden = true;
        mountCabinetBoard(guestCabinet);
        if (commandBoard) touchDeck.refresh();
        return;
      }
    } catch {
      if (guestProbe !== probe || !guestCabinet.open) return;
    }
    openGuestCampaign();
  } catch {
    if (guestProbe === probe && guestCabinet.open) {
      status.textContent = 'Hollow Soul is currently unavailable.';
      guestRetry.hidden = false;
    }
  } finally {
    clearTimeout(timer);
    if (guestProbe === probe) guestProbe = null;
  }
}
function releaseGuest() {
  stopSoulScene();
  guestProbe?.abort();
  guestProbe = null;
  guestRetry.hidden = true;
  guestContinue.hidden = true;
  $('guest-screen').replaceChildren();
}
$('guest-return').onclick = () => guestCabinet.close();
guestCabinet.addEventListener('close', () => {
  if (guestCabinet.open) return;
  releaseGuest();
  const pad = readPadKeys();
  heldOnGuestExit = new Set(Object.keys(pad || {}).filter(action => pad[action]));
  syncShell();
  if (shellActive()) canvas.focus({preventScroll:true});
});

function openDevice(device) {
  if (!device || program) return;
  switch (device.id) {
    case 'hollow-soul':
      return openHollowSoul();
    case 'subgame-0': {
      const begin = button('Press Jump to Begin', () => zeroFiles(), 'start');
      openDialog('zero-begin', device.name, tex('div', 'Subgame Zero · Gravy Guy', 'panel-kicker'), begin);
      panelJumpButton = begin;
      begin.focus();
      return;
    }
    case 'subgame-1':
      return enter('dev-spiral');
    case 'subgame-2':
      return enter('rat-001');
    case 'subgame-3':
      openDialog('revive', device.name, tex('p', 'The multiplayer playtest runs on the game server. Entry depends on server availability and admission.'),
        list(link('Open Level Revive', '/revive/'), button('Back to the cabinet', closeDialog)));
      return;
    default:
      message(device.name, 'This cabinet is unavailable.');
  }
}
function zeroFiles(initial = preferences.file) {
  let file = Object.hasOwn(slotColors, initial) ? initial : 'Blue';
  const files = document.createElement('div');
  files.className = 'slot-files';
  const location = tex('p', '');
  const update = () => {
    for (const element of files.children) element.setAttribute('aria-pressed', String(element.textContent === file));
    const savedMap = knownMaps.get(preferences.files[file]?.map);
    location.textContent = savedMap?.campaign === 'Subgame Zero' ? 'Resume at ' + savedMap.name + '.' : 'Begin at Safeside Jungle.';
  };
  for (const [name,color] of Object.entries(slotColors)) {
    const element = button(name, () => { file = name; update(); });
    element.style.setProperty('--slot-color', color);
    files.append(element);
  }
  const loadFile = (resume) => {
    activeFile = file;
    preferences.file = file;
    save();
    const slot = preferences.files[file] || {};
    const savedMap = knownMaps.get(slot.map);
    previousHud = '';
    enter(resume && savedMap?.campaign === 'Subgame Zero' ? savedMap.id : 'safeside-jungle', slot);
  };
  const confirm = button('Play selected file', () => loadFile(true), 'start');
  const visitEntrance = button('Return to Safeside Jungle', () => loadFile(false));
  const refreshFile = () => { visitEntrance.hidden = !preferences.files[file]?.map || preferences.files[file].map === 'safeside-jungle'; };
  files.addEventListener('click', refreshFile);
  refreshFile();
  update();
  openDialog('zero-file', 'Select a file', location, files, list(confirm,visitEntrance));
  panelJumpButton = confirm;
}

function openHelp() {
  const table = document.createElement('table');
  table.className = 'help-table';
  for (const [binding, action] of [
    ['Drag the world view', 'Orbit the camera'], ['Wheel / pinch', 'Zoom'],
    ['Click or tap a cabinet', 'Select it from afar or use it up close'],
    ['Enter', 'Start or take control of the demo'], ['← → / A D', 'Select a device on the title screen or move in play'],
    ['W S / ↑ ↓', 'Move forward or back on the plate'], ['Space', 'Use an earned jump'], ['T', 'Warp forward on the plate'], ['Shift', 'Use an earned dash'],
    ['E / Enter', 'Use a nearby device'], ['Esc', 'Open the menu or close a panel']
  ]) {
    const row = table.insertRow();
    row.append(tex('th', binding), tex('td', action));
  }
  const pixelArtCredit = link('Pixel-art filtering · t3ssel8r', 'https://www.youtube.com/watch?v=d6tp43wZqps');
  pixelArtCredit.target = '_blank';
  pixelArtCredit.rel = 'noopener noreferrer';
  openDialog('help','Controls', button('Touch controls',e=>touchDeck?.openMenu(e.currentTarget)), button('Full keyboard',()=>touchDeck?.openFull()), table, tex('p', 'Gamepad: D-pad or left stick to move, A to jump, B to warp, X to interact, Start to take control.'),
    tex('p', 'Reach a finish portal to advance. Return to plate restores the outer actor.'), pixelArtCredit);
}
function nextPlateCamera() {
  if (!renderer || panel.open || program || !shellActive()) return;
  const {view,modes}=renderer.viewState();
  const i=modes.findIndex(([id])=>id===view);
  const [next,label]=modes[(i+1)%modes.length];
  renderer.setView(next); toast(label);
}
window.addEventListener('max-camera-next',nextPlateCamera);
window.addEventListener('max-camera-orbit',e=>{
  if (shellActive() && !program && !panel.open) renderer?.orbit((Number(e.detail?.x)||0)*22,(Number(e.detail?.y)||0)*16);
});
function openCameraViews() {
  if (!renderer) return;
  const {view,modes,slots,slot,zoom}=renderer.viewState();
  const [modeField,mode]=makeSelect('Camera view',modes,view);
  const percent=Math.round(zoom*100);
  const zoomStops=[...new Set([40,65,85,100,125,160,200,250,percent])].sort((a,b)=>a-b);
  const [zoomField,zoomSelect]=makeSelect('Zoom',zoomStops.map(n=>[String(n),n+'%']),String(percent));
  zoomSelect.onchange=()=>renderer.setZoom(Number(zoomSelect.value)/100);
  const [slotField,station]=makeSelect('Cinematic slot',[['auto','Automatic · nearest'],...slots.map(s=>[s.id,s.name])],slot);
  slotField.hidden=view!=='director';
  mode.onchange=()=>{
    renderer.setView(mode.value);slotField.hidden=mode.value!=='director';
    zoomSelect.value=String(Math.round(renderer.viewState().zoom*100));
  };
  station.onchange=()=>renderer.setView(mode.value,station.value);
  const distanceField=tex('label','Middle detail distance (metres)','field-label');
  const distance=document.createElement('input');
  distance.type='number'; distance.min=String(NEAR_METRES+1); distance.step='1';
  distance.required=true; distance.inputMode='numeric';
  distance.value=String(renderer.fields.inspect().middleDistance);
  distanceField.append(distance);
  const apply=button('Apply distance',()=>{
    if(!distance.reportValidity() || !saveMiddleDistance(distance.valueAsNumber)) return;
    renderer.fields.setDistance(distance.valueAsNumber);
    toast('Middle detail extends to '+distance.value+' m');
  });
  const observer=button(renderer.fields.inspect().observer ? 'Release observer' : 'Add observer',()=>{
    const active=renderer.toggleObserver(game.getState());
    observer.textContent=active ? 'Release observer' : 'Add observer';
    observer.setAttribute('aria-pressed',String(active));
  });
  observer.setAttribute('aria-pressed',String(Boolean(renderer.fields.inspect().observer)));
  const panHelp=tex('p','Shift-drag to move the free camera.');
  panHelp.hidden=view!=='free';
  mode.addEventListener('change',()=>{panHelp.hidden=mode.value!=='free';});
  const reset=button('Reset camera',()=>{renderer.resetView();closeDialog();});
  openDialog('camera','Camera',modeField,zoomField,reset,slotField,tex('p','Drag to orbit. Use the wheel or pinch to zoom.'),panHelp,distanceField,apply,observer);
}
window.addEventListener('storage',event=>{
  if(event.key===MIDDLE_DISTANCE_KEY || event.key===null) renderer?.fields.setDistance(readMiddleDistance());
});
function openMenu() {
  const state = game.getState();
  const canChooseMovement=state.mapId===hubId || state.map.campaign==='Dev Spiral';
  if (integrated) {
    const gameKeys = commandBoard ? button('Keyboard',openInstruments) : button('Game keys',e=>touchDeck?.openMenu(e.currentTarget));
    openDialog('settings','Settings',list(
      button('Camera',openCameraViews),...(commandBoard?[button('Map size',()=>touchDeck.openMapSize(openMenu))]:[]),
      ...(state.mapId!==hubId?[button('Return to plate',()=>enter(hubId))]:[]),button('Screens & OBS',openScreens),
      ...(canChooseMovement?[button('Movement component',openMovement)]:[]),
      gameKeys,button('Full keyboard',()=>touchDeck?.openFull()),
      button('Cabinets',openCabinets),button('World destinations',openWorld),button('Play online',openOnline),
      button(state.mode === 'demo' ? 'Take control' : 'Demo', () => { closeDialog(); state.mode === 'demo' ? takeControl() : switchToDemo(); })
    ));
    return;
  }
  openDialog('menu','Game menu',list(
    button('Controls', openHelp), button('Touch controls',e=>touchDeck?.openMenu(e.currentTarget)), button('Full keyboard',()=>touchDeck?.openFull()), button('Camera', openCameraViews),
    ...(canChooseMovement?[button('Movement component',openMovement)]:[]),button('Map blockouts', openMaps),
    button('Screens & OBS', openScreens),button('World destinations',openWorld),button('Play online',openOnline),
    link('Level Revive server entrance','/revive/'),
    button(state.mapId === hubId ? 'Return to title demo' : 'Return to the Backup Strats plate',
      () => { if (state.mapId !== hubId) enter(hubId); else switchToDemo(); })
  ));
}
function openCabinets() {
  const go = id => {
    closeDialog();
    if (game.getState().mapId !== hubId) enter(hubId);
    takeControl();
    if (world.live()) {openDevice(devices.get(id));return;}
    selectDevice(id);
  };
  if (commandBoard) {
    const items = PLATE_DEVICES.map(device => {
      const name = deviceName(device);
      return button(name, () => go(device.id));
    });
    openDialog('cabinet','Cabinets',list(...items));
  } else {
    const [field, select] = makeSelect('Cabinet', PLATE_DEVICES.map(device => [device.id, device.name]), game.getState().selectedDeviceId);
    openDialog('cabinet','Cabinets',field,button('Go to cabinet',() => go(select.value)));
  }
}
function openInstruments() {
  openDialog('instruments','Keyboard',list(
    button('Remap play keys',() => {touchDeck.close(); touchDeck.openRemap();}),
    button('Size and position',() => touchDeck.openLayout(openInstruments)),
    button('Search',() => touchDeck.openSearch()), button('Task manager',() => touchDeck.openTasks()),
    button('Mouse',() => {closeDialog(); window.dispatchEvent(new Event('max:toggle-pointer'));}),
    button('Move bar',() => {closeDialog(); window.dispatchEvent(new Event('max:toggle-bumper-lock'));})
  ));
}
function openMovement() {
  const controls = list();
  for (const [id, component] of Object.entries(MOVEMENT_COMPONENTS)) {
    const entry = button(component.name, () => {
      game.setMovement(id);
      closeDialog();
      toast('Movement component · ' + component.name);
    });
    entry.setAttribute('aria-pressed', String(game.getState().movement === id));
    controls.append(entry);
  }
  const sample = button('Download a sample script', () => {
    const data = {id:'custom-stride', name:'Custom Stride', script:[['stride',42],['leap',108],['gravity',3],['blink',96]]};
    const url = URL.createObjectURL(new Blob([JSON.stringify(data,null,2)], {type:'application/json'}));
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = 'movement-component.json'; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  const loader = button('Load movement JSON', () => input.click());
  const input = document.createElement('input');
  input.type = 'file'; input.accept = '.json,application/json'; input.hidden = true;
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    try {
      if (file.size > 65536) throw Error('The script exceeds 64 KB.');
      const component = JSON.parse((await file.text()).replace(/^\uFEFF/,''));
      if (!game.setMovement(component)) throw Error('The script could not be loaded.');
      closeDialog();
      toast('Movement component · ' + game.getState().movementName);
    } catch (error) { result.textContent = error.message; }
  };
  const result = tex('p','');
  result.setAttribute('role','status');
  controls.append(document.createElement('hr'), loader, sample, input, result);
  openDialog('movement', 'Movement component', controls);
}
function openMaps() {
  const groups = [...new Set(PLATE_MAPS.map(m => m.campaign))];
  const [groupField,group] = makeSelect('Collection', groups.map(g => [g,g]), game.getState().map.campaign);
  const [mapField,selection] = makeSelect('Map', []);
  const detail = tex('p',''), launch = button('Enter blockout', () => {
    activeFile = null;
    enter(selection.value);
  }, 'start');
  const describe = () => { detail.textContent = knownMaps.get(selection.value)?.description || ''; };
  const refresh = () => {
    const maps = PLATE_MAPS.filter(m => m.campaign === group.value);
    selection.replaceChildren(...maps.map(m => new Option(m.name, m.id)));
    if (maps.some(m => m.id === game.getState().mapId)) selection.value = game.getState().mapId;
    describe();
  };
  group.onchange = refresh;
  selection.onchange = describe;
  refresh();
  openDialog('maps', 'Map blockouts', groupField, mapField, detail, launch);
}

function clearSource() {
  sourceGeneration++;
  if (screenSource) {
    screenSource.onended = null;
    screenSource.pause();
    for (const track of screenSource.srcObject?.getTracks() || []) {
      track.onended = null;
      track.stop();
    }
    screenSource.srcObject = null;
    screenSource.removeAttribute('src');
    screenSource.load();
    screenSource = null;
  }
  if (screenObjectURL) URL.revokeObjectURL(screenObjectURL);
  screenObjectURL = '';
}
async function setScreen(streamOrFile) {
  clearSource();
  const version = sourceGeneration;
  const video = document.createElement('video');
  video.playsInline = true; video.muted = true; video.autoplay = true;
  if (streamOrFile instanceof Blob) {
    video.src = screenObjectURL = URL.createObjectURL(streamOrFile);
    video.loop = true;
  } else {
    video.srcObject = streamOrFile;
    streamOrFile.getVideoTracks()[0].onended = () => {
      clearSource();
      if ((panel.open && currentDialog === 'screens') || touchDeck?.pageId === 'plate-screens') openScreens();
      toast('The device screens returned to their game feeds.');
    };
  }
  screenSource = video;
  try { await video.play(); }
  catch (error) { if (version === sourceGeneration) clearSource(); throw error; }
  if (version === sourceGeneration) toast('The selected source is playing on the plate screens.');
}
function openScreens() {
  const url = new URL('/plate/', location.origin);
  url.search = '?view=program'; url.hash = '';
  const clean = link('Open clean program view', url.href);
  clean.target = '_blank'; clean.rel = 'noopener';
  const status = tex('p', screenSource ? 'Device screens are using the selected local source.' : 'Device screens are showing their game feeds.');
  status.setAttribute('role','status');
  const input = document.createElement('input');
  input.type = 'file'; input.accept = 'video/*'; input.hidden = true;
  async function attach(source) {
    try { await setScreen(source); status.textContent = 'The chosen source is now on the device screens.'; }
    catch (error) { status.textContent = 'Source unavailable. ' + error.message; }
    if (touchDeck?.pageId === 'plate-screens') showDialogKeys('screens','Screens & OBS');
  }
  input.onchange = () => { if (input.files[0]) attach(input.files[0]); };
  const items = [status, button('Choose a local video', () => input.click()), input];
  if (navigator.mediaDevices?.getDisplayMedia) items.push(button('Choose a window or screen', async () => {
    try { await attach(await navigator.mediaDevices.getDisplayMedia({video:true,audio:false})); }
    catch (error) {
      status.textContent = error.name === 'NotAllowedError' ? 'No screen was shared.' : error.message;
      if (touchDeck?.pageId === 'plate-screens') showDialogKeys('screens','Screens & OBS');
    }
  }));
  items.push(button('Restore game feeds', () => { clearSource(); openScreens(); }),
    document.createElement('hr'), clean,
    tex('p','Use the clean URL in an OBS Browser Source for an independent title demo. A clean tab in the same browser profile follows the active game. To include a chosen video feed in OBS, capture the game window.'));
  openDialog('screens','Screens & OBS',list(...items));
}

function raceTime(ticks) {
  const centis = Math.floor(ticks * 100 / 120);
  return Math.floor(centis / 6000) + ':' + String(Math.floor(centis / 100) % 60).padStart(2,'0') + '.' + String(centis % 100).padStart(2,'0');
}
let lastWarpSequence = 0;
function updateHud(state) {
  if (program) return;
  const hub = state.mapId === hubId, demo = state.mode === 'demo', title = demo && hub && !world.watching;
  if (state.race && !hub) {
    const race = state.race;
    const lines = [raceTime(race.elapsedTicks)];
    if (race.bestTicks) lines.push('Best ' + raceTime(race.bestTicks));
    if (race.gateCount) lines.push('Gates ' + race.gateIndex + '/' + race.gateCount);
    if (race.coins) lines.push('Coins ' + race.coins);
    $('race').textContent = lines.join('   ·   ');
  } else if ($('race').textContent) $('race').textContent = '';
  // Rebuild controls on a visible state transition. Physics can tick 120 times a second.
  if (state.warpSequence !== lastWarpSequence) {
    lastWarpSequence = state.warpSequence;
    toast(state.warpDistance ? 'Warp · moved '+state.warpDistance+' world pixels' : 'Warp blocked');
  }
  const nearPlace=hub ? world.nearby(state.actor) : null;
  const session=world.status();
  const worldSummary=world.summary;
  const fingerprint = [nearPlace?.id,world.demoSource,session.mode,session.connection,worldSummary,state.mapId,state.mode,state.selectedDeviceId,state.nearDeviceId,state.unlocked,
    state.hasDash,state.hasJump,state.movement,state.passage?.to,state.pickup?.kind].join('/');
  if (lastNotice !== state.notice) {
    lastNotice = state.notice;
    if (lastNotice.endsWith(' acquired') || lastNotice.startsWith('Fell to')) toast(lastNotice);
  }
  if (fingerprint === previousHud) return;
  previousHud = fingerprint;
  touchDeck?.refresh();
  root.classList.toggle('hub', hub); root.classList.toggle('demo', demo); root.classList.toggle('play', !demo);
  $('titlecard').hidden = !title; $('selector').hidden = !title;
  $('playhud').hidden = title; $('playbar').hidden = title; $('touchpad').hidden = demo;
  $('demobtn').hidden = demo; $('takeover').hidden = !demo; $('back').hidden = hub; $('use').hidden = demo || !hub;
  $('use').hidden = demo || (!hub && !state.passage);
  if (nearPlace || state.map.worldActivity) $('use').hidden=demo;
  $('use').disabled = !nearPlace && !state.map.worldActivity && !state.nearDeviceId && !state.passage; $('dashpad').hidden = !state.hasDash;
  root.querySelector('.jump-pad').hidden = !state.hasJump;
  root.querySelector('[data-hold="teleport"]').hidden = !state.canWarp;
  $('campaign').textContent = state.map.campaign + (demo ? ' · Demo' : '');
  $('mapname').textContent = state.map.name;
  const nearby = devices.get(state.nearDeviceId);
  $('mapobjective').textContent = hub ? (nearby ? formatDevice(nearby) + ' · ' + nearby.name : 'Explore the arcade.')
    : state.passage ? 'Use to enter '+state.passage.label : (state.pickup && state.map.objective || 'Reach the finish portal.');
  if (nearPlace && !nearby) $('mapobjective').textContent=nearPlace.name;
  if (state.map.worldActivity) $('mapobjective').textContent=worldSummary || state.map.description;
  if (world.watching) $('mapobjective').textContent=state.demoLabel || 'Demo mode';
  $('world-session').textContent=['local','live','error'].includes(session.mode) ? session.message : '';
  canvas.setAttribute('aria-label', state.map.name + ', ' + (demo ? 'attract mode' : 'playing') + ', ' + state.actor.name);
  const selected = devices.get(state.selectedDeviceId);
  if (selected) {
    const kind = selected.kind === 'handheld' ? 'Handheld' : 'Arcade cabinet';
    $('device-kind').textContent = kind + ' · ' + formatDevice(selected);
    for (const [id,entry] of railButtons) entry.setAttribute('aria-pressed', String(id === selected.id));
    if (!integrated && title && visibleSelection !== selected.id) railButtons.get(selected.id).scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
    visibleSelection = title ? selected.id : null;
  }
  if (state.mode === 'play' && activeFile && state.map.campaign === 'Subgame Zero') {
    const slot = preferences.files[activeFile] || {};
    if (slot.map !== state.mapId || !slot.abilities) saveStory(state.mapId,state.abilities);
  }
}

const bindings = new Map(Object.entries({
  ArrowLeft:'left', KeyA:'left', ArrowRight:'right', KeyD:'right',
  ArrowUp:'jump',KeyW:'jump',Space:'jump',KeyT:'teleport',ShiftLeft:'dash',ShiftRight:'dash'
}));
const hubBindings = {KeyW:'forward', ArrowUp:'forward', KeyS:'backward', ArrowDown:'backward'};
const heldSources = new Map();
function hold(action, source, down) {
  let holders = heldSources.get(action);
  if (!holders) { holders = new Set(); heldSources.set(action, holders); }
  const wasHeld = holders.size > 0;
  if (down) holders.add(source); else holders.delete(source);
  if (wasHeld !== (holders.size > 0)) {
    const downNow=holders.size>0;
    if (downNow && world.watching) takeControl();
    world.input(action,downNow);
    game.press(action,downNow);
  }
}
function releaseInputs() {
  heldSources.clear(); game.clearInput(); world?.clear();
  for (const button of document.querySelectorAll('[data-hold].held')) button.classList.remove('held');
}
const startOrUse = () => game.getState().mode === 'demo' ? startSelectedGame() : interact();
function keyboard(event, down) {
  if (!shellActive() || program || event.altKey || event.ctrlKey || event.metaKey) return;
  if (commandBoard && (touchDeck?.blocking || touchDeck?.ownsCode?.(event.code) ||
      event.target?.closest?.('input,textarea,select,[contenteditable="true"]'))) return;
  if (panel.open) {
    if (down && !event.repeat && panelJumpButton && ['Space','ArrowUp','KeyW'].includes(event.code) &&
        (event.code !== 'Space' || !(document.activeElement instanceof HTMLButtonElement) || document.activeElement === panelJumpButton)) {
      event.preventDefault(); panelJumpButton.click();
    }
    return;
  }
  const state = game.getState();
  if (event.code === 'KeyC' && down && !event.repeat) {event.preventDefault();nextPlateCamera();return;}
  if (event.code === 'Escape' && down && !event.repeat) { event.preventDefault(); openMenu(); return; }
  if (event.code === 'Enter' || event.code === 'KeyE') {
    if (event.code === 'Enter' && document.activeElement instanceof HTMLButtonElement &&
        document.activeElement.dataset.device !== state.selectedDeviceId) return;
    event.preventDefault();
    if (down && !event.repeat) startOrUse();
    return;
  }
  const action = (state.map.space && hubBindings[event.code]) || bindings.get(event.code);
  if (!action) return;
  if (!integrated && !world.watching && state.mode === 'demo' && state.mapId === hubId && ['left','right'].includes(action)) {
    event.preventDefault();
    if (down && !event.repeat) {
      stepDevice(action==='left' ? -1 : 1);
      canvas.focus({preventScroll:true});
    }
    return;
  }
  if ((commandBoard || world.watching) && state.mode === 'demo' && down && !event.repeat) takeControl();
  if (game.getState().mode === 'play') {
    event.preventDefault();
    if (!event.repeat) hold(action,event.code,down);
  }
}
window.addEventListener('keydown', e => keyboard(e,true));
window.addEventListener('keyup', e => keyboard(e,false));
window.addEventListener('blur',releaseInputs);
document.addEventListener('visibilitychange', () => { if (document.hidden) releaseInputs(); });
for (const key of document.querySelectorAll('[data-hold]')) {
  const action = key.dataset.hold;
  key.addEventListener('pointerdown',e => {
    e.preventDefault(); key.setPointerCapture(e.pointerId); hold(action,'touch'+e.pointerId,true); key.classList.add('held');
  });
  const release = e => {hold(action,'touch'+e.pointerId,false); key.classList.remove('held');};
  key.addEventListener('pointerup',release); key.addEventListener('lostpointercapture',release);
}
$('help').onclick = openHelp; $('menu').onclick = openMenu;
if (integrated) $('menu').textContent = 'Settings';
$('start').onclick = startSelectedGame; $('takeover').onclick = takeControl;
$('use').onclick = () => { interact(); canvas.focus({preventScroll:true}); };
$('back').onclick = () => { enter(hubId); };
$('demobtn').onclick = switchToDemo;

let lastPad = {};
let heldOnGuestExit = new Set();
function readPadKeys() {
  let pad;
  try {
    pad = navigator.getGamepads && [...navigator.getGamepads()].find(p => p?.mapping === 'standard');
  } catch {
    return null;
  }
  if (!pad) return null;
  const p = i => !!pad.buttons[i]?.pressed;
  return {left:p(14)||pad.axes[0]<-.45,right:p(15)||pad.axes[0]>.45,
    forward:p(12)||pad.axes[1]<-.45,backward:p(13)||pad.axes[1]>.45,
    jump:p(0),teleport:p(1),use:p(2),dash:p(5),start:p(9)};
}
function pollPad() {
  if (program || document.hidden) return;
  const keys = readPadKeys();
  if (!keys) {
    heldOnGuestExit.clear();
    if (Object.keys(lastPad).length) {
      for (const action of ['left','right','forward','backward','jump','teleport','dash']) hold(action,'pad',false);
      lastPad = {};
    }
    return;
  }
  for (const action of heldOnGuestExit) {
    if (!keys[action]) heldOnGuestExit.delete(action);
    keys[action] = false;
  }
  const edge = action => keys[action] && !lastPad[action];
  if (touchDeck?.blocking) {
    lastPad = keys;
    return;
  }
  if (panel.open) {
    if (edge('teleport')) closeDialog();
    else if (edge('jump') && panelJumpButton) panelJumpButton.click();
  } else {
    const state = game.getState();
    if (state.mode === 'demo') {
      if (!integrated && state.mapId === hubId && edge('left')) stepDevice(-1);
      if (!integrated && state.mapId === hubId && edge('right')) stepDevice(1);
      if (edge('start') || edge('jump') || (world.watching && ['left','right','forward','backward'].some(edge))) startSelectedGame();
    } else {
      for (const a of ['left','right','jump','teleport','dash']) hold(a,'pad',keys[a]);
      for (const a of ['forward','backward']) hold(a,'pad',Boolean(state.map.space) && keys[a]);
      if (edge('use')) interact();
      if (edge('start')) openMenu();
    }
  }
  lastPad = keys;
}
try {
  broadcast = new BroadcastChannel('backup-strats.plate.program.v1');
  if (program) broadcast.onmessage = event => {
    if (event.data?.actor && event.data?.map?.platforms && Array.isArray(event.data.devices)) {
      monitorState = event.data; receivedAt = performance.now();
    }
  };
} catch {}
const startup = {mapId:hubId,mode:'demo',actorName:'Gravy Guy',deviceId:devices.has(preferences.device) ? preferences.device : integrated ? undefined : 'subgame-0',
  unlocked:preferences.unlocked === true, records:preferences.records, storyFile:preferences.files[preferences.file]};
const pDeck=window.MAXTouchDeck;
let touchDeck=null;
if (commandBoard) {
  function movement(label, action) {
    return {label, down:source => {
      if (soulCabinet) { soulCabinet.input(action); return; }
      if (game.getState().mode === 'demo') takeControl();
      hold(action,source,true);
    }, up:source => {if (!soulCabinet) hold(action,source,false);}};
  }
  const actions = {
    up:movement('Forward','forward'), down:movement('Back','backward'),
    left:movement('Left','left'), right:movement('Right','right'),
    jump:movement('Jump','jump'), warp:movement('Warp','teleport'), dash:movement('Dash','dash'),
    use:{label:'Use',down:() => {
      if (soulCabinet) {soulCabinet.input('interact');return;}
      if (game.getState().mode === 'demo') takeControl();
      interact();
    }},
    launch:{label:'Start',down:startSelectedGame}, camera:{label:'Camera',down:nextPlateCamera}
  };
  const apps = [
    {id:'settings',label:'Settings',run:openMenu}, {id:'cabinets',label:'Cabinets',run:openCabinets},
    {id:'camera',label:'Camera',run:openCameraViews}, {id:'screens',label:'Screens & OBS',run:openScreens},
    {id:'online',label:'Play online',run:openOnline},
    {id:'world',label:'World destinations',run:openWorld},
    {id:'demo',label:'Demo mode',run:switchToDemo},
    {id:'keyboard',label:'Keyboard controls',run:openInstruments},
    {id:'plate',label:'Return to plate',run:() => enter(hubId)},
    {id:'immersion',label:'Back to immersion',run:() => $('close-game').click()}
  ];
  const boardActive = () => (shellActive() && !panel.open) || !!(soulCabinet && guestCabinet.open && shellVisible());
  touchDeck=commandBoard.create({root,canvas,actions,
    apps:() => soulCabinet ? [{id:'cabinet-return',label:'Return to cabinet',run:() => guestCabinet.close()}] : apps,
    isActive:boardActive,
    tasks:() => {
      if (soulCabinet) return [{id:'game',label:'Hollow Soul',run:() => touchDeck.close()}];
      const active = [{id:'game',label:game.getState().map.name,run:() => {closeDialog();canvas.focus({preventScroll:true});}}];
      if (screenSource) active.push({id:'screen-source',label:'Screen source',run:openScreens,close:clearSource});
      return active;
    },
    onKeyboardChange:visible => document.body.classList.toggle('game-keyboard-visible',visible),
    readContext:() => {
      if (soulCabinet) return {id:'arcade',keys:['up','down','left','right','use'],blocked:!boardActive()};
      const state=game.getState(), hub=state.mapId===hubId;
      const keys=['left','right'];
      if(state.hasJump) keys.push('jump');
      if(state.canWarp) keys.push('warp');
      if(state.map.space) keys.push('up','down');
      if(state.hasDash) keys.push('dash');
      if(!hub || state.nearDeviceId || world.nearby(state.actor)) keys.push('use');
      if(state.mode==='demo') keys.push('launch');
      return {id:hub?'arcade':'course',keys,blocked:!shellActive()};
    }
  });
  document.body.classList.add('command-board-ready');
  document.addEventListener('shellgamekeyboard',() => {if(boardActive()) touchDeck.toggleFull();});
} else if (pDeck && !program) {
  const virtual=(code,label,short,selector)=>pDeck.gameKey(canvas,code,label,short,selector && root.querySelector(selector));
  const cameraButton=pDeck.command('Change camera','Camera',()=>window.dispatchEvent(new Event('max-camera-next')));
  const look=(direction)=>pDeck.command(direction<0?'Look left':'Look right',direction<0?'Look ◀':'Look ▶',
    ()=>window.dispatchEvent(new CustomEvent('max-camera-orbit',{detail:{x:direction,y:0}})));
  const action={
    up:virtual('KeyW','Move forward','↑'),down:virtual('KeyS','Move backward','↓'),
    left:virtual('KeyA','Move left','◀','[data-hold="left"]'),right:virtual('KeyD','Move right','▶','[data-hold="right"]'),
    jump:virtual('Space','Jump','Jump','[data-hold="jump"]'),warp:virtual('KeyT','Teleport','Warp','[data-hold="teleport"]'),
    dash:virtual('ShiftLeft','Dash','Dash','[data-hold="dash"]'),use:virtual('KeyE','Use nearby device','Use'),
    previous:virtual('ArrowLeft','Previous game','◀'),next:virtual('ArrowRight','Next game','▶'),
    launch:virtual('Enter','Start game','Start'),camera:cameraButton,lookL:look(-1),lookR:look(1)
  };
  touchDeck=pDeck.create({root,canvas,actions:action,presets:pDeck.positions,
    defaultShown:integrated || undefined,sharedPointer:integrated,isActive:shellActive,
    onKeyboardChange:visible=>{if(integrated) document.body.classList.toggle('game-keyboard-visible',visible);},
    prepare:()=>{if(panel.open) closeDialog();},readContext:()=>{
      const state=game.getState(),isHub=state.mapId===hubId;
      let keys;
      if(state.mode==='demo') keys=isHub && !integrated?['previous','next','launch']:['launch'];
      else {
        keys=['left','right'];
        if(state.hasJump) keys.push('jump');
        if(state.canWarp) keys.push('warp');
        if(state.map.space) keys.push('up','down');
        if(!integrated) keys.push('camera','lookL','lookR');
        if(state.hasDash)keys.push('dash');
        if(state.nearDeviceId || state.passage)keys.push('use');
      }
      return {id:state.mode==='demo'?'title':isHub?'arcade':'course',keys,blocked:panel.open || !shellActive()};
    }
  });
  new MutationObserver(()=>touchDeck.refresh()).observe(panel,{attributes:true,attributeFilter:['open']});
  if(integrated) document.addEventListener('shellgamekeyboard',()=>{if(shellActive()) touchDeck.toggleFull();});
}

const observationMap = $('observationMap');
const followViews = new Set(['follow','close','wide']);
let lastMapDraw = -Infinity;
let displayFrame = null;
let commandsBlocked = false;
game.start(startup);
function frame(time) {
  displayFrame=null;
  if(!shellActive() || document.hidden) return;
  if (touchDeck?.blocking && !commandsBlocked) releaseInputs();
  commandsBlocked = Boolean(touchDeck?.blocking);
  pollPad();
  if (!program) world.tick(time);
  const local = world.view(game.getState());
  const state = program && monitorState && time - receivedAt < 2200 ? monitorState : local;
  renderer.draw(state,{screenSource:screenSource?.readyState >= 2 ? screenSource : null,reducedMotion:reducedMotion.matches,program});
  updateHud(local);
  if (program || local.mode!=='play' || panel.open || commandsBlocked || !followViews.has(renderer.viewState().view)) {
    ObservationMap.hide(observationMap);
  } else if (observationMap.hidden || time-lastMapDraw>=125) {
    ObservationMap.draw(observationMap,renderer.fields.mapSnapshot(local.selectedDeviceId));
    lastMapDraw=time;
  }
  if (!program && broadcast && time-lastBroadcast>50) {
    const scope=renderer.fields.inspect().observer;
    broadcast.postMessage({...local, observationAvatar:scope && {...scope,mapId:local.mapId}});
    lastBroadcast=time;
  }
  displayFrame=requestAnimationFrame(frame);
}
function syncShell() {
  if (!shellVisible() && guestCabinet.open) {
    guestCabinet.close();
    releaseGuest();
  }
  const active=shellActive() && !document.hidden;
  game.setPaused(!active);
  if(!active) {
    if(displayFrame!==null) cancelAnimationFrame(displayFrame);
    displayFrame=null;
    releaseInputs();lastPad={};
    if(integrated) {
      if (soulCabinet && !document.hidden) touchDeck?.refresh();
      else {closeDialog();touchDeck?.suspend();}
    }
    return;
  }
  touchDeck?.refresh();
  if(renderer && displayFrame===null) displayFrame=requestAnimationFrame(frame);
}
function openEntry() {
  if (program) return;
  const url=new URL(location.href), entry=url.searchParams;
  if (entry.get('open')==='hollow-soul') {
    entry.delete('open');
    history.replaceState(history.state,'',url);
    takeControl();selectDevice('hollow-soul');openHollowSoul();
  } else if (entry.get('preview')==='local') {
    world.go(WORLD_PLACES.find(place=>place.id==='spiral'));
  } else if (entry.get('play')==='online') {
    const form=openOnline();
    const hash=new URLSearchParams(url.hash.slice(1)), name=hash.get('name');
    if (form && name) {
      hash.delete('name');url.hash=hash.toString();history.replaceState(history.state,'',url);
      form.elements.namedItem('name').value=name;form.requestSubmit();
    }
  }
}
document.addEventListener('max-plate-entry',openEntry);
if (!integrated && !program) openEntry();
document.addEventListener('shellstatechange',syncShell);
document.addEventListener('visibilitychange',syncShell);
syncShell();
window.addEventListener('pagehide', event => {
  if (guestCabinet.open) {
    guestCabinet.close();
    releaseGuest();
  }
  if (event.persisted) return;
  clearSource(); broadcast?.close(); game.destroy(); renderer?.destroy();
});
