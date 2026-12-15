import {COMMA_DIRECT_ORIGIN, commaObservedAt, deliverCommaInput, isCommaLocalOrigin, motionSample} from './comma-input.js';
import {importTrailStream} from './comma-trail-import.js';
import {cleanPreview, parseTrailChunk, trailObservationContext} from './comma-trail-store.js';
import {appendDrivingChunk, exportDrivingReplay, importDrivingFile, listDrivingSegments, readDrivingPages, readDrivingSamples} from './comma-replay-client.js';
import {createReplaySampler} from './character-path-replay.js';

const chunkSize = 512;
const replaySize = 4096;

// Only the tab opened by the comma's local Wi-Fi page can deliver a run.
export function localPair(fragment, opener) {
  if (!opener) return null;
  const params = new URLSearchParams(fragment.replace(/^#/, ''));
  const pair = params.get('pair');
  if (!/^[a-f0-9]{32}$/.test(pair ?? '')) return null;
  try {
    const origin = params.get('source');
    const url = new URL(origin);
    const octets = url.hostname.split('.').map(Number);
    const [a, b] = octets;
    if (origin !== url.origin || url.protocol !== 'http:' || url.port !== '12783' || !/^\d+\.\d+\.\d+\.\d+$/.test(url.hostname)
      || !(a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31))) return null;
    return {origin, pair, opener};
  } catch {
    return null;
  }
}

export function acceptsChunk(link, event) {
  return Boolean(link && !link.opener.closed && event.origin === link.origin && event.source === link.opener
    && event.data?.type === 'wf.comma.chunk' && event.data.pair === link.pair);
}

function emit(detail) {
  document.dispatchEvent(new CustomEvent('wf-comma-view', {detail}));
}

function element(tag, text) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}

function button(label, action) {
  const node = element('button', label);
  node.type = 'button';
  node.className = 'panel-option';
  node.addEventListener('click', action);
  return node;
}

const key = (trip, segment) => trip + '/' + segment;
const duration = ms => {
  const sec = Math.floor(ms / 1000);
  return String(Math.floor(sec / 3600)).padStart(2, '0') + ':' +
    String(Math.floor(sec / 60) % 60).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
};

async function loadPages(trip, segment, start, end) {
  const points = [];
  while (start < end) {
    const page = await readDrivingSamples(trip, segment, start, Math.min(chunkSize, end - start));
    if (!page.length) throw Error('Stored trail is incomplete.');
    points.push(...page);
    start += page.length;
  }
  return points;
}

export async function loadDrivingReplay(trip, segment, start, end, readPages = readDrivingPages) {
  const samples = [], samplers = [];
  let offset = start - start % 16;
  while (offset < end) {
    const records = await readPages(trip, segment, offset, Math.min(chunkSize, end-offset));
    if (!records.length) throw Error('Stored driving replay is incomplete.');
    for (const record of records) {
      if (record.start !== offset) throw Error('Stored driving replay is missing a page.');
      const sampler = createReplaySampler(record.artifact);
      samplers.push(sampler);
      samples.push(...sampler.samples.slice(Math.max(0,start-offset), end-offset));
      offset += sampler.samples.length;
    }
  }
  if (!samples.length || samples.length !== end-start) throw Error('Stored driving replay is incomplete.');
  return {samples, poseAt(time) {
    let lo = 0, hi = samplers.length-1;
    while (lo < hi) {
      const mid = Math.floor((lo+hi)/2);
      if (time > samplers[mid].samples.at(-1).tMs) lo = mid+1;
      else hi = mid;
    }
    return samplers[lo].at(Math.round(time));
  }};
}

// Keep multi-hour archives off the live feed. Read them only when a stored drive is selected.
async function* responseText(response) {
  const reader = response.body.getReader(), decoder = new TextDecoder('utf-8', {fatal:true});
  try {
    for (;;) {
      const {done,value} = await reader.read();
      if (done) break;
      yield decoder.decode(value,{stream:true});
    }
    yield decoder.decode();
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

// These phases describe the selected transfer. Even a complete archive can
// be a snapshot of an active drive. Silence never confirms a trip ending.
export async function importCommaDeviceDrive(trip,report){
  if(!isCommaLocalOrigin(location)||!/^[a-f0-9]{32}$/.test(trip))throw Error('Open a recorded drive on the nearby Comma.');
  let saved={trip};
  report?.({...saved,phase:'begin'});
  try{
    const result=await fetch('/wf-trails/archive?trip='+encodeURIComponent(trip),
      {mode:'same-origin',cache:'no-store',redirect:'error'});
    if(!result.ok)throw Error('The drive could not be read from the comma.');
    const transfer=await importTrailStream(responseText(result),async(chunk,context)=>{
      if(chunk.trip!==trip)throw Error('The Comma returned a different drive.');
      const receipt=await appendDrivingChunk(chunk,context);
      saved={trip,segment:receipt.segment,next:receipt.replayNext};
      report?.({...saved,phase:'progress'});
      return receipt;
    });
    report?.({...saved,phase:'final'});
    return transfer;
  }catch(error){
    report?.({...saved,phase:'interrupted'});
    throw error;
  }
}

export async function receivePairedDrive(data){
  const chunk=parseTrailChunk(data.chunk);
  const fresh=data.live===true && commaObservedAt(data.observedAtMs)!==null;
  if(fresh)deliverCommaInput(document,{
    trip:chunk.trip,segment:chunk.segment,sample:motionSample(chunk),preview:cleanPreview(data.preview),observedAtMs:data.observedAtMs
  });
  const handoff = trailObservationContext(data);
  if (typeof data.live === 'boolean') handoff.live = data.live;
  return {chunk,fresh,result:await appendDrivingChunk(data.chunk, {handoff})};
}

// The transfer page sends one unacknowledged chunk at a time. A prior
// visit can finish its own write after disconnect, but cannot claim the
// next visit's first packet, refresh its display or acknowledge a new send.
export function createPairedTransfer(browser, link, saved, failed) {
  let active = null;
  const send = (type, extra = {}) => link.opener.postMessage({type,pair:link.pair,...extra},link.origin);
  if (link) browser.addEventListener('message',async event=>{
    const visit=active;
    if (!visit || visit.busy || !acceptsChunk(link,event)) return;
    const current=()=>active===visit && !link.opener.closed;
    visit.busy=true;
    let receipt;
    try {
      const packet=await receivePairedDrive(event.data);
      if (!current()) return;
      const {chunk,result}=packet;
      receipt={trip:chunk.trip,segment:chunk.segment,next:result.next};
      await saved(packet,event.data,current);
    } catch(error) {
      if (!current()) return;
      failed(error);
      if (!receipt) send('wf.comma.error',{message:error.message});
    } finally {
      visit.busy=false;
      if (current() && receipt) send('wf.comma.ack',receipt);
    }
  });
  return {
    get active(){return active!==null;},
    begin(){
      if (!link || link.opener.closed) throw Error('Reopen the game from the Comma Wi-Fi page.');
      active={busy:false};
      send('wf.comma.ready');
    },
    disconnect(){
      if (!active) return;
      active=null;
      browser.document.dispatchEvent(new CustomEvent('wf-comma-stale',{detail:{reason:'disconnected'}}));
    }
  };
}

function deviceArchives(imported, status) {
  const details = element('details'), list = element('select'), download = element('a');
  list.setAttribute('aria-label','Drive on the comma');
  download.textContent = 'Download original capture';
  let offset = 0, generation = 0;
  const newer = button('Newer drives',() => show(Math.max(0,offset-50)));
  const older = button('Older drives',() => show(offset+50));
  const load = button('Import drive from comma',async () => {
    if (!list.value) return;
    load.disabled = true;
    try {
      const saved = await importCommaDeviceDrive(list.value,event=>{
        if (event.phase==='progress') status.textContent='Saved through point '+event.next.toLocaleString()+
          ' · '+event.trip.slice(0,8)+' · Segment '+(event.segment+1);
      });
      await imported(key(saved.trip,saved.segment));
      status.textContent = saved.added.toLocaleString() + ' observations fitted. Select a segment to replay.';
    } catch (error) {
      await imported().catch(() => {});
      status.textContent = error.message;
    } finally { load.disabled = !list.value; }
  });
  function select() {
    load.disabled = download.hidden = !list.value;
    if (list.value) download.href = '/wf-trails/archive?trip=' + encodeURIComponent(list.value);
    else download.removeAttribute('href');
  }
  async function show(start) {
    const ticket = ++generation;
    try {
      const res = await fetch('/wf-trails/runs?offset='+start,{mode:'same-origin',cache:'no-store'});
      if (!res.ok) throw Error('Recorded drives are unavailable on this link.');
      const page = await res.json();
      if (ticket !== generation) return;
      const options = page.runs.map(row => {
        if (typeof row.trip !== 'string' || !/^[a-f0-9]{32}$/.test(row.trip)) throw Error('Invalid drive ID.');
        return new Option(row.trip.slice(0,8) + ' · ' + row.segments.length + ' segment(s)',row.trip);
      });
      list.replaceChildren(...options);
      offset=start;
      newer.hidden = !start;
      older.hidden = !page.more;
      select();
      if (!options.length) status.textContent = 'No drives recorded on the comma yet.';
    } catch (error) { if (ticket === generation) status.textContent = error.message; }
  }
  list.addEventListener('change',select);
  details.append(element('summary','Recorded drives on the comma'),list,load,download,newer,older);
  details.addEventListener('toggle',() => { if (details.open) show(0); });
  return details;
}

export function createCommaTrailPanel() {
  const root = element('section'), status = element('p'), pick = element('select'), file = element('input');
  const fit = element('details'), fitText = element('p');
  fit.append(element('summary','Movement fit'),fitText);
  fit.hidden = true;
  status.setAttribute('role', 'status');
  pick.setAttribute('aria-label', 'Saved drive and segment');
  const part = element('select');
  part.setAttribute('aria-label', 'Replay part');
  part.hidden = true;
  file.type = 'file';
  file.accept = '.json,application/json';
  const fileLabel = element('label', 'Import a capture, observation archive or fitted replay');
  fileLabel.className = 'field-label';
  fileLabel.append(file);
  const notice = element('p', 'The car starts at a local origin after each signal break. Saved replays use fitted movement controls. PassApp keeps original observations separately.');
  const embedded = new URLSearchParams(location.hash.slice(1)).get('mode') === 'embedded' && window.parent !== window;
  const link = localPair(location.hash, embedded ? window.parent : window.opener);
  let follow = true, showing = '', shownNext = 0, revision = 0, listRevision = 0;
  const summaries = new Map();

  let replayKey = '', replayPart = 0;
  function showFit() {
    const row = summaries.get(pick.value)?.row, alignment = row?.alignment;
    fit.hidden = !row;
    if (!row) return;
    if (!alignment) {
      fitText.textContent = row.replayHash ? 'No saved comparison against original observations.'
        : 'Open the captured segment to fit its movement.';
      return;
    }
    const {maximum, endpointErrorMm, observedDisplacementMm, replayedDisplacementMm} = alignment;
    const distance = v => (Math.hypot(...v)/1000).toFixed(3) + ' m';
    fitText.textContent = 'Distance from segment start · observed ' + distance(observedDisplacementMm) +
      ', replayed ' + distance(replayedDisplacementMm) + '. Endpoint error (forward, right, up) ' +
      endpointErrorMm.join(', ') + ' mm. Largest errors · horizontal ' + maximum.horizontalMm +
      ' mm, elevation ' + maximum.verticalMm + ' mm, heading ' + maximum.headingMrad + ' mrad.';
  }
  function setParts() {
    const count = Math.ceil((summaries.get(pick.value)?.row.next ?? 0) / replaySize);
    if (part.options.length !== count) {
      const previous = part.selectedIndex;
      part.replaceChildren();
      for (let i = 0; i < count; i++) part.add(new Option('Replay part ' + (i + 1) + ' of ' + count, String(i)));
      if (count) part.selectedIndex = Math.max(0, Math.min(previous, count - 1));
    }
    part.hidden = count <= 1;
    showFit();
  }
  pick.addEventListener('change', () => { setParts(); part.selectedIndex = 0; });

  function updateOption(row) {
    const id = key(row.trip, row.segment);
    let item = summaries.get(id);
    if (!item) {
      item = {option: element('option'), row};
      item.option.value = id;
      pick.append(item.option);
      summaries.set(id, item);
    }
    item.row = row;
    item.option.textContent = row.trip.slice(0, 8) + ' · Segment ' + (row.segment + 1) +
      ' · ' + duration(row.lastMs - row.firstMs) + ' · ' + row.next.toLocaleString() + ' points';
  }

  async function refreshList(selected) {
    const ticket = ++listRevision;
    const rows = await listDrivingSegments();
    if (ticket !== listRevision) return;
    for (const row of rows) {
      const old = summaries.get(key(row.trip, row.segment));
      if (!old || old.row.next <= row.next) updateOption(row);
    }
    if (selected && summaries.has(selected)) pick.value = selected;
    setParts();
  }

  function handle(error) {
    status.textContent = error?.message || 'The trail could not be opened.';
  }

  document.addEventListener('wf-comma-replay-saved', event => {
    const row = event.detail;
    if (row?.trip && Number.isSafeInteger(row.firstMs) && Number.isSafeInteger(row.lastMs)) {
      const previous = summaries.get(key(row.trip, row.segment))?.row;
      if (!previous || previous.next <= row.next) updateOption(row);
      setParts();
    } else refreshList().catch(handle);
  });
  document.addEventListener('wf-comma-replay-error', event => handle(event.detail));

  async function replay() {
    const row = summaries.get(pick.value)?.row;
    if (!row) { status.textContent = 'Select a saved segment first.'; return; }
    follow = false;
    const ticket = ++revision;
    const index = Math.max(0, part.selectedIndex);
    const start = index * replaySize;
    const end = Math.min(start + replaySize, row.next);
    const run = await loadDrivingReplay(row.trip, row.segment, Math.max(start - 1, 0), end);
    if (row.replayNext !== row.next) await refreshList();
    if (ticket !== revision) return;
    showing = '';
    replayKey = key(row.trip, row.segment);
    replayPart = index;
    status.textContent = row.next === 1 ? 'Initial pose only.' : 'Playing fitted movement controls.';
    emit({trip:row.trip, segment:row.segment, ...run, preview:null, live:false, append:false, more:end < row.next});
  }

  document.addEventListener('wf-comma-next', () => {
    if (!follow && pick.value === replayKey && part.selectedIndex === replayPart && replayPart + 1 < part.options.length) {
      part.selectedIndex++;
      replay().catch(handle);
    }
  });
  const replayButton = button('Replay selected segment', () => replay().catch(handle));
  const exportButton = button('Export selected drive', async () => {
    const selected = summaries.get(pick.value)?.row;
    if (!selected) { status.textContent = 'Select a saved drive first.'; return; }
    exportButton.disabled = true;
    try {
      const rows = (await listDrivingSegments()).filter(r => r.trip === selected.trip);
      const {blob, hash} = await exportDrivingReplay(rows);
      const url = URL.createObjectURL(blob), download = element('a');
      download.href = url;
      download.download = 'max-replay-' + hash.slice(0,12) + '.json';
      download.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      status.textContent = 'Download requested · MAX replay · SHA-256 ' + hash;
    } catch (error) { handle(error); }
    finally { exportButton.disabled = false; }
  });

  file.addEventListener('change', async () => {
    const chosen = file.files[0];
    if (!chosen) return;
    file.disabled = true;
    try {
      const result = await importDrivingFile(chosen);
      if (result.observations !== undefined) {
        status.textContent = 'Imported raw observations · ' + result.observations + ' offsets · ' + result.added +
          ' newly saved. Open Saved drives in PassApp to inspect the capture.';
        return;
      }
      await refreshList(key(result.trip,result.segment));
      status.textContent = result.driveHash ? 'Verified MAX replay · SHA-256 ' + result.driveHash
        : result.added.toLocaleString() + ' observations fitted. Select a segment to replay.';
    } catch (error) {
      await refreshList().catch(() => {});
      handle(error);
    } finally { file.value = ''; file.disabled = false; }
  });

  const pairing = button('Connect to this comma', () => {
    if (!link || link.opener.closed) { status.textContent = 'Reopen the game from the comma Wi-Fi page.'; return; }
    follow = true;
    showing = '';
    revision++;
    transfer.begin();
    status.textContent = 'Waiting for the selected drive from ' + link.origin + '.';
  });

  const disconnect = button('Disconnect phone link', () => {
    transfer.disconnect();
    revision++;
    showing = '';
    status.textContent = 'Disconnected. Fitted replays are saved.';
    emit(null);
  });

  const transfer = createPairedTransfer(window,link,async ({chunk,fresh,result},data,current) => {
    const id = key(chunk.trip,chunk.segment);
    // The confirmed range can include a tail recovered from an earlier
    // transfer. Its clock and length both belong to the durable receipt.
    const old = summaries.get(id)?.row;
    if (!old || result.next > old.next) updateOption(result);
    status.textContent = 'Saved through point ' + result.next.toLocaleString() + ' · ' + chunk.trip.slice(0,8) +
      ' · Segment ' + (chunk.segment + 1);
    // A retry can acknowledge an already saved suffix. Never present
    // newer historical points as part of the incoming live observation.
    if (!follow || !fresh || result.next !== chunk.start + chunk.samples.length) return;
    const ticket = revision;
    const append = showing === id;
    if (append && result.next <= shownNext) return;
    // Joining an existing capture displays a recent window. The full segment stays available for replay.
    const start = append ? shownNext : Math.max(0, result.next - 2048);
    const end = result.next;
    const samples = start === chunk.start && end === start + chunk.samples.length ? chunk.samples
      : await loadPages(chunk.trip,chunk.segment,start,end);
    if (ticket !== revision || !current() || !follow) return;
    // Disk and worker latency consume the same interval as transmission.
    const now = Date.now(), observed = commaObservedAt(data.observedAtMs, 0, now);
    if (!samples.length || observed === null) return;
    const preview = cleanPreview(data.preview);
    showing = id;
    shownNext = end;
    pick.value = id;
    setParts();
    emit({trip:chunk.trip,segment:chunk.segment,samples,preview,live:true,append,ageMs:now-observed});
  },handle);
  if (link) {
    root.append(element('p', 'Wi-Fi source ' + link.origin), pairing, disconnect);
  } else if (isCommaLocalOrigin(location)) {
    root.append(deviceArchives(refreshList,status));
  } else {
    const connect = element('a','Open nearby comma');
    connect.href = COMMA_DIRECT_ORIGIN + '/';
    root.append(element('p','For the first connection, scan the Wi-Fi code on the parked comma, then open the nearby game.'),connect);
  }
  root.append(fileLabel, pick, part, replayButton, exportButton, fit, status, notice);
  refreshList().catch(handle);
  return root;
}
