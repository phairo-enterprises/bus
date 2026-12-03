import {COMMA_DIRECT_ORIGIN, isCommaLocalOrigin} from './comma-input.js';
import {importTrailFile, importTrailStream} from './comma-trail-import.js';
import {appendTrailChunk, cleanPreview, listTrailSegments, parseTrailChunk, readTrailSamples} from './comma-trail-store.js';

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
  return Boolean(link && event.origin === link.origin && event.source === link.opener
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
    const page = await readTrailSamples(trip, segment, start, Math.min(chunkSize, end - start));
    if (!page.length) throw Error('Stored trail is incomplete.');
    points.push(...page);
    start += page.length;
  }
  return points;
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

function deviceArchives(imported, status) {
  const details = element('details'), list = element('select'), download = element('a');
  list.setAttribute('aria-label','Drive on the comma');
  download.textContent = 'Download drive seed';
  let offset = 0, generation = 0;
  const newer = button('Newer drives',() => show(Math.max(0,offset-50)));
  const older = button('Older drives',() => show(offset+50));
  const load = button('Import drive from comma',async () => {
    if (!list.value) return;
    load.disabled = true;
    try {
      const result = await fetch('/wf-trails/archive?trip=' + encodeURIComponent(list.value),{mode:'same-origin',cache:'no-store'});
      if (!result.ok) throw Error('The drive could not be read from the comma.');
      const saved = await importTrailStream(responseText(result));
      await imported(key(saved.trip,saved.segment));
      status.textContent = saved.added.toLocaleString() + ' new points saved. Select a segment to replay.';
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
  status.setAttribute('role', 'status');
  pick.setAttribute('aria-label', 'Saved drive and segment');
  const part = element('select');
  part.setAttribute('aria-label', 'Replay part');
  part.hidden = true;
  file.type = 'file';
  file.accept = '.json,application/json';
  const fileLabel = element('label', 'Import a comma trail file');
  fileLabel.className = 'field-label';
  fileLabel.append(file);
  const notice = element('p', 'The driven trail starts at a local origin. Each segment starts again after a break in motion data. Saved drives stay in this browser and can be exported for map placement.');
  const embedded = new URLSearchParams(location.hash.slice(1)).get('mode') === 'embedded' && window.parent !== window;
  const link = localPair(location.hash, embedded ? window.parent : window.opener);
  let connected = false, busy = false, follow = true, showing = '', shownNext = 0, revision = 0, listRevision = 0;
  const summaries = new Map();

  let replayKey = '', replayPart = 0;
  function setParts() {
    const count = Math.ceil((summaries.get(pick.value)?.row.next ?? 0) / replaySize);
    if (part.options.length !== count) {
      const previous = part.selectedIndex;
      part.replaceChildren();
      for (let i = 0; i < count; i++) part.add(new Option('Replay part ' + (i + 1) + ' of ' + count, String(i)));
      if (count) part.selectedIndex = Math.max(0, Math.min(previous, count - 1));
    }
    part.hidden = count <= 1;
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
    const rows = await listTrailSegments();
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

  async function replay() {
    const row = summaries.get(pick.value)?.row;
    if (!row) { status.textContent = 'Select a saved segment first.'; return; }
    follow = false;
    const ticket = ++revision;
    const index = Math.max(0, part.selectedIndex);
    const start = index * replaySize;
    const end = Math.min(start + replaySize, row.next);
    const samples = await loadPages(row.trip, row.segment, Math.max(start - 1, 0), end);
    if (ticket !== revision) return;
    showing = '';
    replayKey = key(row.trip, row.segment);
    replayPart = index;
    emit({trip:row.trip, segment:row.segment, samples, preview:null, live:false, append:false, more:end < row.next});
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
      const rows = (await listTrailSegments()).filter(r => r.trip === selected.trip).sort((a,b) => a.segment - b.segment);
      const parts = ['{"schema":"wf.comma.archive.v1","chunks":['];
      for (const row of rows) {
        for (let start = 0; start < row.next; start += chunkSize) {
          const samples = await readTrailSamples(row.trip, row.segment, start, Math.min(chunkSize,row.next-start));
          if (samples.length !== Math.min(chunkSize,row.next-start)) throw Error('Stored trail is incomplete.');
          if (parts.length > 1) parts.push(',');
          parts.push(new Blob([JSON.stringify({schema:'wf.comma.trail.v1',trip:row.trip,segment:row.segment,start,samples})]));
        }
      }
      parts.push(']}');
      const url = URL.createObjectURL(new Blob(parts,{type:'application/json'})), download = element('a');
      download.href = url;
      download.download = 'comma-' + selected.trip + '.json';
      download.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      status.textContent = 'Drive export prepared.';
    } catch (error) { handle(error); }
    finally { exportButton.disabled = false; }
  });

  file.addEventListener('change', async () => {
    const chosen = file.files[0];
    if (!chosen) return;
    file.disabled = true;
    try {
      const result = await importTrailFile(chosen);
      await refreshList(key(result.trip,result.segment));
      status.textContent = result.added.toLocaleString() + ' new points saved. Select a segment to replay.';
    } catch (error) {
      await refreshList().catch(() => {});
      handle(error);
    } finally { file.value = ''; file.disabled = false; }
  });

  const send = (type, extra = {}) => link.opener.postMessage({type, pair:link.pair, ...extra}, link.origin);
  const pairing = button('Connect to this comma', () => {
    if (!link || link.opener.closed) { status.textContent = 'Reopen the game from the comma Wi-Fi page.'; return; }
    connected = true;
    follow = true;
    showing = '';
    revision++;
    send('wf.comma.ready');
    status.textContent = 'Waiting for the selected drive from ' + link.origin + '.';
  });

  const disconnect = button('Disconnect phone link', () => {
    connected = false;
    revision++;
    showing = '';
    status.textContent = 'Disconnected. Previously received samples are saved.';
    emit(null);
  });

  window.addEventListener('message', async event => {
    if (!connected || !acceptsChunk(link, event) || busy) return;
    busy = true;
    let receipt;
    try {
      const chunk = parseTrailChunk(event.data.chunk);
      // Archive handoff can replay old trips. Only a currently measured sample
      // expressly marked fresh by the device may move the car-controlled ball.
      const age = Date.now() - event.data.observedAtMs;
      if (event.data.live === true && Number.isSafeInteger(event.data.observedAtMs) && age >= 0 && age <= 1500)
        document.dispatchEvent(new CustomEvent('wf-comma-input', {detail:{
        trip:chunk.trip, segment:chunk.segment, sample:chunk.samples.at(-1), preview:cleanPreview(event.data.preview)
      }}));
      const result = await appendTrailChunk(chunk);
      if (!connected) return;
      receipt = {trip:chunk.trip,segment:chunk.segment,next:result.next};
      const id = key(chunk.trip,chunk.segment);
      let old = summaries.get(id)?.row;
      if (!old && (chunk.start !== 0 || result.next !== chunk.samples.length)) {
        await refreshList();
        old = summaries.get(id)?.row;
      }
      if (!old || result.next > old.next) updateOption({...result,
        firstMs:old?.firstMs ?? chunk.samples[0].tMs, lastMs:chunk.samples.at(-1).tMs});
      status.textContent = 'Saved through point ' + result.next.toLocaleString() + ' · ' + chunk.trip.slice(0,8) +
        ' · Segment ' + (chunk.segment + 1);
      if (!connected || !follow) return;
      const ticket = revision;
      const append = showing === id;
      // Joining an existing capture displays a recent window. The full segment stays available for replay.
      const start = append ? shownNext : Math.max(0, result.next - 2048);
      const end = result.next;
      const samples = start === chunk.start && end === start + chunk.samples.length ? chunk.samples
        : await loadPages(chunk.trip,chunk.segment,start,end);
      if (ticket !== revision || !connected || !follow) return;
      if (!samples.length && end !== chunk.start + chunk.samples.length) return;
      const preview = end === chunk.start + chunk.samples.length ? cleanPreview(event.data.preview) : null;
      showing = id;
      shownNext = end;
      pick.value = id;
      setParts();
      emit({trip:chunk.trip,segment:chunk.segment,samples,preview,live:true,append});
    } catch (error) {
      handle(error);
      if (connected && !receipt) send('wf.comma.error', {message:status.textContent});
    } finally {
      busy = false;
      if (connected && receipt) send('wf.comma.ack', receipt);
    }
  });
  if (link) {
    root.append(element('p', 'Wi-Fi source ' + link.origin), pairing, disconnect);
  } else if (isCommaLocalOrigin(location)) {
    root.append(deviceArchives(refreshList,status));
  } else {
    const connect = element('a','Open nearby comma');
    connect.href = COMMA_DIRECT_ORIGIN + '/';
    root.append(element('p','For the first connection, scan the Wi-Fi code on the parked comma, then open the nearby game.'),connect);
  }
  root.append(fileLabel, pick, part, replayButton, exportButton, status, notice);
  refreshList().catch(handle);
  return root;
}
