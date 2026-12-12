import {nativeRecorderPanel} from './native-recorder-panel.js';
import {readClassicRecorder} from './classic-recorder.js?v=local-world-20261202-2';

const storageKey = 'wf-local-save-v1';
const rooms = new Map([['world', 'Dev Spiral'], ['rat', 'Rat Race'], ['house', 'Jungle Skybox'], ['cloud', 'Turn cloud']]);

export function parseSceneSnapshot(text) {
  const data = JSON.parse(text.replace(/^\uFEFF/,''));
  const session = data?.session;
  const validPose = pose => pose && [pose.x, pose.y, pose.z].every(Number.isSafeInteger);
  const legacy = data?.format === 'wf-local-scene-1' && session?.format === 'worlds-fastest-session-v1' &&
    Array.isArray(session.receipts) && Array.isArray(session.checkpoints) && session.checkpoints.length > 0;
  const native = data?.format === 'wf-plate-scene-1' && session?.format === 'wf-plate-session-1';
  if (!(legacy || native) || !rooms.has(data.app?.room) || !Number.isSafeInteger(session.tick) ||
      session.tick < 0 || !validPose(session.actor) ||
      (data.app.room !== 'world' && !validPose(data.app.outer))) {
    throw new Error('This file is not a World’s Fastest scene snapshot.');
  }
  return data;
}

// The selected file belongs to the page, so closing the dialog to play does not discard it.
let selectedFile = null;

export function selectedScene(){return selectedFile;}
export function selectCatalogScene(entry){
  selectedFile=entry;
  return entry.branch;
}
export function selectSceneFile(text,filename,branch=null){
  if(new Blob([text]).size>36e6)throw Error('The snapshot exceeds 36 MB.');
  const scene=branch??parseSceneSnapshot(text);
  selectedFile={text,filename,branch,imported:true};
  return scene;
}
export function readDeviceScene(storage){
  const text=storage.getItem(storageKey);
  if(!text)throw Error('No scene has been saved on this device.');
  return selectSceneFile(text,'worlds-fastest-snapshot.json');
}
export function writeDeviceScene(storage,text){
  if(new Blob([text]).size>36e6)throw Error('The snapshot exceeds 36 MB.');
  storage.setItem(storageKey,text);
}
export function downloadScene(text,filename){
  const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
  const anchor=document.createElement('a');
  anchor.href=url;anchor.download=filename;
  document.body.append(anchor);anchor.click();anchor.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function createSnapshotPanel(onResume, capture, canCapture, recorderControls) {
  const section = document.createElement('section');
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const importLabel = document.createElement('label');
  importLabel.textContent = 'Open snapshot file ';
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  importLabel.append(input);
  const resume = document.createElement('button');
  resume.type = 'button';
  resume.textContent = 'Resume local scene';
  const download = document.createElement('button');
  download.type = 'button';
  download.textContent = 'Export original snapshot';
  resume.disabled = download.disabled = true;
  const save = document.createElement('button');
  const current = document.createElement('button');
  const device = document.createElement('button');
  for (const button of [save, current, device]) button.type = 'button';
  current.textContent = 'Export current scene';
  save.textContent = 'Save current scene on this device';
  device.textContent = 'Open device save';
  current.disabled = save.disabled = !canCapture;
  if (!canCapture) current.title = save.title = 'Available during local World, Rat Race, Jungle Skybox or Turn Cloud play.';
  section.append(status, importLabel, resume, download, current, save, device);

  if(recorderControls?.available())section.append(nativeRecorderPanel(recorderControls));

  const history=document.createElement('details'), heading=document.createElement('summary');
  heading.textContent='Historical recorder';
  const coverage=document.createElement('p'), tickLabel=document.createElement('label');
  const tick=document.createElement('input');
  tick.type='number'; tick.min='0'; tick.step='1';
  tickLabel.append('Recorded tick ',tick);
  const inspect=document.createElement('button'), audit=document.createElement('button'), claims=document.createElement('button');
  for (const button of [inspect,audit,claims]) button.type='button';
  inspect.textContent='Inspect tick'; audit.textContent='Audit recording'; claims.textContent='Compare saved claims';
  const result=document.createElement('p');
  result.setAttribute('role','status');
  const branch=document.createElement('fieldset');
  const legend=document.createElement('legend');
  legend.textContent='Local claim branch';
  const action=label=>Object.assign(document.createElement('button'),{type:'button',textContent:label});
  const begin=action('Open new interval'), submit=action('Submit proposal');
  const close=action('Close owner window'), exportBranch=action('Export claim branch');
  const claimant=document.createElement('select'), path=document.createElement('select');
  claimant.setAttribute('aria-label','Claimant'); path.setAttribute('aria-label','Proposed path');
  for (const [value,label] of [['proxy-a','Proxy A'],['proxy-b','Proxy B'],['self','Owner']]) claimant.add(new Option(label,value));
  path.add(new Option('Compatible path','witness'));path.add(new Option('Conflicting path','contradiction'));
  branch.append(legend,begin,claimant,path,submit,close,exportBranch);
  history.append(heading,coverage,tickLabel,inspect,audit,claims,branch,result);
  history.hidden=true;
  section.append(history);

  let original, snapshot, recorder;
  function openRecorder() {
    if (!snapshot || history.hidden || recorder) return;
    try {
      recorder=readClassicRecorder(snapshot);
      tick.max=String(recorder.lastTick);
      tick.value=tick.max;
      coverage.textContent='Recorded ticks 0–'+recorder.lastTick+'.'+(recorder.lastTick<recorder.through
        ? ' The original endpoint at tick '+recorder.through+' was unavailable in this save.' : '');
      tick.disabled=inspect.disabled=audit.disabled=false;
      claims.hidden=!snapshot.session.claimRound;
      branch.disabled=false;
      close.disabled=submit.disabled=claims.hidden;
    } catch (error) {
      coverage.textContent=error.message;
      tick.disabled=inspect.disabled=audit.disabled=true;
      claims.hidden=true;
      branch.disabled=true;
    }
  }
  history.addEventListener('toggle',()=>{if(history.open) openRecorder();});
  function reportReview(fn) {
    try { result.textContent=fn(); } catch(error) { result.textContent=error.message; }
  }
  function rememberBranch() {
    selectedFile={text:original,filename:name,branch:snapshot};
    exportBranch.disabled=false;
  }
  begin.onclick=()=>reportReview(()=>{
    const interval=recorder.beginClaims();
    claims.hidden=close.disabled=submit.disabled=false;
    rememberBranch();
    return 'Opened ticks '+interval.a.tick+'–'+interval.b.tick+'. Owner deadline at confirmation tick '+interval.deadline+'.';
  });
  submit.onclick=()=>reportReview(()=>{
    const entry=recorder.proposeClaim(claimant.value,path.value);
    rememberBranch();
    return 'Proposal '+entry.order+' from '+entry.author+' recorded at tick '+entry.confirmedTick+'.';
  });
  close.onclick=()=>reportReview(()=>{
    recorder.closeClaims();rememberBranch();return 'The owner window is closed.';
  });
  exportBranch.onclick=()=>downloadText(JSON.stringify(snapshot),'worlds-fastest-claims.json');
  inspect.addEventListener('click',()=>reportReview(()=>{
    const {mode,actor}=recorder.inspect(tick.valueAsNumber);
    const basis={checkpoint:'Stored checkpoint',exact:'Retained inputs',reconstructed:'One compatible reconstruction'}[mode];
    return 'Tick '+actor.tick+' · '+basis+' · x '+actor.x+', y '+actor.y+', z '+actor.z+' mm.';
  }));
  audit.addEventListener('click',()=>reportReview(()=>{
    const r=recorder.audit();
    return r.steps+' admitted steps · '+r.exact+' exact intervals · '+r.reconstructed+' reconstructed intervals.';
  }));
  claims.addEventListener('click',()=>reportReview(()=>{
    const r=recorder.compareSavedClaims();
    return 'Saved local claim window '+r.from+'–'+r.to+' · '+r.matched+' of '+r.total+' paths match.'+
      (r.winner?' '+r.winner+' wins by '+r.basis+'.':'');
  }));
  let name = 'worlds-fastest-snapshot.json';
  function select(text, filename, working = null) {
    const next = selectSceneFile(text,filename,working);
    original = text;
    snapshot = next;
    recorder=null;
    result.textContent='';
    exportBranch.disabled=!working;
    history.hidden=next.format!=='wf-local-scene-1';
    if (history.open) openRecorder();
    name = filename;
    const place = next.app.room === 'world' ? next.app.outerName || 'Dev Spiral' : rooms.get(next.app.room);
    status.textContent = String(place) + ' · Tick ' + next.session.tick.toLocaleString();
    resume.disabled = download.disabled = false;
  }

  function loadDevice() {
    const stored = localStorage.getItem(storageKey);
    if (stored) select(stored, 'worlds-fastest-snapshot.json');
    else status.textContent = 'Open a snapshot or save the current local scene.';
  }
  function report(error) {
    status.textContent = error instanceof SyntaxError ? 'The file is not valid JSON.' : error.message;
  }
  try {
    if (selectedFile) select(selectedFile.text, selectedFile.filename, selectedFile.branch);
    else loadDevice();
  } catch (error) { report(error); }

  device.addEventListener('click', () => {
    try { loadDevice(); } catch (error) { report(error); }
  });
  input.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file) return;
    try {
      if (file.size > 36e6) throw new Error('The snapshot exceeds 36 MB.');
      select(await file.text(), file.name);
    } catch (error) {
      status.textContent = error instanceof SyntaxError ? 'The file is not valid JSON.' : error.message;
    } finally {
      input.value = '';
    }
  });
  resume.addEventListener('click', () => {
    if (snapshot) onResume(structuredClone(snapshot));
  });
  function downloadText(text, filename) {
    downloadScene(text,filename);
  }
  download.addEventListener('click', () => { if (original) downloadText(original, name); });
  function writeCurrent(toDevice) {
    try {
      const scene = capture();
      if (!scene) throw new Error('This scene is no longer available for local capture.');
      const text = JSON.stringify(scene);
      if (new Blob([text]).size > 36e6) throw new Error('The current scene exceeds the 36 MB snapshot limit.');
      if (toDevice) {
        writeDeviceScene(localStorage,text);
        status.textContent = 'Saved current scene on this device at tick ' + scene.session.tick + '.';
      } else downloadText(text, 'worlds-fastest-' + scene.app.room + '-' + scene.session.tick + '.json');
    } catch (error) { report(error); }
  }
  current.addEventListener('click', () => writeCurrent(false));
  save.addEventListener('click', () => writeCurrent(true));
  return section;
}
