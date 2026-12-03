import {applyCommunityEvent, communitySummary, createCommunity, normalizeCommunityEvent, reviewEvidenceRow} from '../axiom-gauge/community.mjs';
import {hashReplay, replayBytes} from '../axiom-gauge/custody.mjs';

const actor = 'device-viewer';
const pageSize = 24;
const dbName = 'max-axiom-device-v1';
const budget = 65536;
const costReason = 'Device sandbox with 65,536 payload bytes. Viewing cost is the UTF-8 size of the public entry.';
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const encoder = new TextEncoder();
const samples = [
  {id:'sample-accessibility', title:'Accessibility', description:'Device sample definition. Review access to controls, information and play for a stated audience.'},
  {id:'sample-replayability', title:'Replayability', description:'Device sample definition. Review how repeated play changes the available routes, choices and challenges.'}
].map(item => normalizeCommunityEvent({...item, actor:'device-samples', type:'category', subject:'Video games'}));
const sampleIds = new Set(samples.map(item => item.id));
const volatileStores = new WeakMap();

function volatileStore(browser) {
  if (!volatileStores.has(browser)) volatileStores.set(browser, {records:[], requests:new Map()});
  return volatileStores.get(browser);
}

function openDatabase(browser) {
  return new Promise((resolve, reject) => {
    let request;
    try { request = browser.indexedDB.open(dbName, 1); }
    catch { resolve(null); return; }
    request.onupgradeneeded = () => {
      request.result.createObjectStore('history', {keyPath:'sequence'});
      request.result.createObjectStore('requests', {keyPath:'id'});
    };
    request.onerror = () => resolve(null);
    request.onblocked = () => reject(Error('Device storage is waiting for another tab to close.'));
    request.onsuccess = () => resolve(request.result);
  });
}

function snapshot(db, memory, id, cachedRows, keyRange) {
  if (!db) return {records:memory.records, prior:memory.requests.get(id)};
  return new Promise((resolve, reject) => {
    const tx = db.transaction(id ? ['history','requests'] : ['history'], 'readonly');
    const append = cachedRows.length > 0 && keyRange;
    const records = tx.objectStore('history').getAll(append ? keyRange.lowerBound(cachedRows.length + 1) : undefined);
    const prior = id && tx.objectStore('requests').get(id);
    tx.oncomplete = () => {
      let rows = records.result;
      if (append) rows = rows.length ? cachedRows.concat(rows) : cachedRows;
      resolve({records:rows, prior:prior?.result});
    };
    tx.onabort = () => reject(tx.error || Error('Device history could not be read.'));
  });
}

// Hash outside the transaction. Recheck both the log length and the request
// ID under the same write lock that appends the event and saves its receipt.
function commit(db, memory, length, request, record) {
  if (!db) {
    if (memory.records.length !== length || memory.requests.has(request.id)) return false;
    memory.records = [...memory.records, record];
    memory.requests.set(request.id, request);
    return true;
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['history','requests'], 'readwrite');
    const history = tx.objectStore('history'), requests = tx.objectStore('requests');
    const count = history.count(), prior = requests.get(request.id);
    let written = false;
    prior.onsuccess = () => {
      if (count.result !== length || prior.result) return;
      history.add(record);
      requests.add(request);
      written = true;
    };
    tx.oncomplete = () => resolve(written);
    tx.onabort = () => reject(tx.error || Error('Device history could not be saved.'));
  });
}

function page(items, offset) {
  const rows = items.slice(offset, offset + pageSize);
  const end = offset + rows.length;
  return {rows, nextOffset:end < items.length ? end : null};
}

function describe(entry, offset, preview = false) {
  const {rows, nextOffset} = preview ? {rows:[], nextOffset:entry.contributions.length ? 0 : null} : page(entry.contributions, offset);
  return {...entry, sample:sampleIds.has(entry.id), authoredByViewer:!sampleIds.has(entry.id),
    viewCost:replayBytes(entry).byteLength, contributionCount:entry.contributions.length, contributions:rows, nextOffset};
}

export function createLocalAxiom(browser = window) {
  const memory = volatileStore(browser), listeners = new Set();
  let database, channel, closed = false;
  let cachedRows = [], cachedState, projection;
  function notify() {
    for (const listener of listeners) {
      try { listener(); } catch (error) { browser.reportError?.(error); }
    }
  }
  async function open() {
    if (closed) throw Error('Device gauge is closed.');
    if (!database) database = openDatabase(browser).then(db => {
      if (db) {
        if (closed) { db.close(); throw Error('Device gauge is closed.'); }
        db.onversionchange = () => {
          channel?.close(); db.close(); database = null; cachedRows = []; cachedState = projection = undefined;
        };
        try { channel = new browser.BroadcastChannel(dbName); channel.onmessage = notify; } catch { /* Optional cross-tab refresh. */ }
      }
      return db;
    });
    return database;
  }
  async function call(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('Supply a gauge request.');
    const packet = structuredClone(raw);
    const db = await open(), persistent = Boolean(db);
    const meta = {scope:'device', persistent, unit:'payload bytes', decimals:0, viewCost:null, costReason};
    const read = ['summary','history','inspect','evidence'].includes(packet.type);
    const offset = packet.offset ?? 0;
    if (!Number.isSafeInteger(offset) || offset < 0) throw Error('Choose a valid page offset.');
    if (!read && (!uuid.test(packet.id) || packet.type === 'fund')) throw Error('Use a fresh UUID for a device gauge action.');
    const instruction = !read && normalizeCommunityEvent({...packet, actor, ...(packet.type === 'view' ? {viewCost:null} : {})});
    const encoded = !read && JSON.stringify(instruction);
    for (;;) {
      const {records, prior} = await snapshot(db, memory, read ? null : instruction.id, cachedRows, browser.IDBKeyRange);
      if (prior) {
        if (prior.instruction !== encoded) throw Error('That receipt already identifies another action.');
        return structuredClone(prior.response);
      }
      cachedRows = records;
      const head = records.at(-1)?.hash ?? null;
      if (packet.type === 'history') {
        const {rows, nextOffset} = page(records, offset);
        return {...meta, owner:actor, historyHead:head, records:structuredClone(rows), nextOffset};
      }
      // IndexedDB history is append-only. Catalog, calculation and receipt
      // pages at the same head can reuse one accounting projection.
      if (!projection || head !== projection.head) {
        cachedState = createCommunity({budget});
        cachedState.events = [...samples, ...records.map(record => record.payload.event)];
        const {categories, reviews, viewer} = communitySummary(cachedState, actor);
        const entries = new Map([...categories,...reviews].map(entry => [entry.id, entry]));
        const ids = [], comparisons = new Map();
        for (const event of cachedState.events) {
          if (!entries.has(event.id)) continue;
          ids.push(event.id);
          if (event.type === 'review') {
            const key = JSON.stringify([event.categoryId, event.subject.normalize('NFKC').toLowerCase()]);
            if (!comparisons.has(key)) comparisons.set(key, []);
            comparisons.get(key).push(event);
          }
        }
        projection = {entries, viewer, ids, comparisons, head};
      }
      const state = cachedState;
      const {entries, viewer, ids} = projection;
      if (packet.type === 'summary') {
        const {rows, nextOffset} = page(ids, offset);
        const visible = new Set(rows), items = rows.map(id => {
          const {description, timely, timeless, source, ...listing} = describe(entries.get(id), 0, true);
          return listing;
        });
        return {...meta, categories:items.filter(item => item.type === 'category'), reviews:items.filter(item => item.type === 'review'),
          nextOffset, viewer:{...viewer, targets:structuredClone(viewer.targets.filter(visit => visible.has(visit.targetId))), historyCount:records.length, historyHead:head}};
      }
      if (packet.type === 'evidence') {
        if (entries.get(packet.categoryId)?.type !== 'category') throw Error('Choose an existing category.');
        if (typeof packet.subject !== 'string' || !packet.subject.trim() || packet.subject.trim().length > 120) throw Error('Choose a valid review subject.');
        const limit = packet.limitTotal ?? Number.MAX_SAFE_INTEGER;
        if (!Number.isSafeInteger(limit) || limit < 0) throw Error('Choose a valid evidence page limit.');
        const subject = packet.subject.trim(), key = subject.normalize('NFKC').toLowerCase();
        const matches = projection.comparisons.get(JSON.stringify([packet.categoryId, key])) ?? [];
        const total = Math.min(matches.length, limit);
        const end = Math.min(offset + pageSize, total);
        return {...meta, categoryId:packet.categoryId, subject, total,
          reviews:structuredClone(matches.slice(offset, end).map(reviewEvidenceRow)), nextOffset:end < total ? end : null};
      }
      const target = entries.get(packet.targetId);
      if (packet.type === 'inspect') {
        if (!target) throw Error('Choose an existing gauge entry.');
        const visit = viewer.targets.find(row => row.targetId === target.id) ?? null;
        const entry = describe(target, offset);
        if (!visit && !entry.authoredByViewer) throw Error('Open this entry with a free view first.');
        return structuredClone({...meta, viewCost:entry.viewCost, entry, visit, contributions:entry.contributions, nextOffset:entry.nextOffset});
      }
      const viewCost = target ? replayBytes(target).byteLength : null;
      const event = packet.type === 'view' ? {...instruction, viewCost} : instruction;
      const next = applyCommunityEvent(state, event);
      if (next === state) return {ok:true, ...meta, unchanged:true, receipt:null};
      const visit = viewer.targets.find(row => row.targetId === target?.id);
      const fee = ['subscribe','super'].includes(event.type) && !visit?.subscribed ? visit.viewCost : 0;
      const contribution = ['super','allocate'].includes(event.type) ? event.amount : 0;
      const settlement = {targetId:target?.id ?? event.id, fee:String(fee), contribution:String(contribution), decimals:0,
        recipient:contribution ? 'device-samples' : null};
      const payload = {event, settlement, tariff:event.type === 'view' ? 'canonical-entry-bytes/v1' : null};
      const sequence = records.length + 1, previous = head;
      const hash = await hashReplay(encoder.encode(JSON.stringify(['wf-axiom-device-history/v1', actor, sequence, previous, payload])));
      const proof = {sequence, previous, hash};
      const record = {...proof, payload};
      const response = {ok:true, ...meta, viewCost, receipt:event.id, proof, settlement};
      if (await commit(db, memory, records.length, {id:instruction.id, instruction:encoded, response}, record)) {
        try { channel?.postMessage('changed'); } catch { /* The account transaction already committed. */ }
        return structuredClone(response);
      }
    }
  }
  call.onChange = listener => { listeners.add(listener); return () => listeners.delete(listener); };
  call.close = () => { closed = true; listeners.clear(); channel?.close(); database?.then(db => db?.close(), () => {}); };
  return call;
}
