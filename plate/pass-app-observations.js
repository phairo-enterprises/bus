// Original samples have an independent lifetime from inverse-fit replay pages.
const tables = ['segments', 'samples'];
const pageSize = 128;
let opening;

function database() {
  if (!opening) opening = new Promise((resolve, reject) => {
    const request = indexedDB.open('max.passapp.observations', 2);
    request.onupgradeneeded = event => {
      const db = request.result;
      if (event.oldVersion === 0) {
        db.createObjectStore('segments', {keyPath:['trip', 'segment']});
        db.createObjectStore('samples');
      }
      db.createObjectStore('staged', {autoIncrement:true});
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); opening = undefined; };
      db.onclose = () => { opening = undefined; };
      resolve(db);
    };
  }).catch(error => { opening = undefined; throw error; });
  return opening;
}

// Keep successor requests inside active IDB callbacks. An exception in a later
// callback must roll back earlier writes just like a failed IDB request.
function transaction(db, names, mode, work) {
  const options = mode === 'readwrite' ? {durability:'strict'} : undefined;
  const tx = db.transaction(names, mode, options);
  return new Promise((resolve, reject) => {
    let failure, value;
    function guard(fn) {
      try { fn(); } catch (error) { failure = error; tx.abort(); }
    }
    function read(request, receive) {
      request.onsuccess = () => guard(() => receive(request.result));
    }
    tx.onabort = () => reject(failure || tx.error || Error('Observation transaction interrupted.'));
    tx.oncomplete = () => resolve(value);
    guard(() => work(tx, read, result => { value = result; }));
  });
}

// Key order in a JSON object is not part of an observation's identity.
function equal(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b, k) && equal(a[k], b[k]));
}

export {equal as sameDeclaration};

const clocks=['timeOrigin','timeBase','clock'];
const frames=['frame','referenceFrame','coordinateFrame'];
const units={tMs:'ms',xMm:'mm',yMm:'mm',zMm:'mm',yawMrad:'mrad',time:'ms',distance:'mm',heading:'mrad'};

// A saved segment uses the Comma local basis by default. Explicitly incompatible
// declarations disqualify the observation. No inferred epoch or interpolation.
export function compatibleObservation(row,origin) {
  const basisFrame=frames.map(name=>origin?.point?.[name]??origin?.metadata?.[name]).find(f=>f!=null);
  for (const source of [row.metadata,row.point,origin?.metadata,origin?.point]) {
    if (!source) continue;
    const clockOrigin=source.segmentMetadata?.clockOrigin;
    if (clockOrigin!==undefined && !equal(clockOrigin,
      origin?.point?.segmentMetadata?.clockOrigin??origin?.metadata?.segmentMetadata?.clockOrigin)) return false;
    if (source.units!=null && (typeof source.units!=='object' || Array.isArray(source.units) ||
      Object.keys(units).some(k=>source.units[k]!=null && source.units[k]!==units[k]))) return false;
    for (const name of frames) {
      const f=source[name];
      if (f==null) continue;
      if (f.scope!=='segment' || JSON.stringify(f.axes)!=='["forward","right","up"]' ||
          basisFrame && !equal(f,basisFrame)) return false;
    }
    for (const name of clocks) {
      const basis=origin?.point?.[name]??origin?.metadata?.[name];
      if (source[name]!==undefined && !equal(source[name],basis)) return false;
    }
  }
  return true;
}

function union(prior = [], incoming = []) {
  const values = prior.slice();
  for (const value of incoming) if (!values.some(item => equal(item, value))) values.push(value);
  return values;
}

function evidenceDetails({point, index, alternatives, corroborations, ...details}) {
  return details;
}

function mergeObservation(prior, incoming) {
  if (!prior) return incoming;
  let changed = false;
  // Keep the first retained value primary. Equal points from distinct sources
  // corroborate that value; only distinct points become conflicting alternatives.
  for (const candidate of [incoming, ...(incoming.alternatives ?? [])]) {
    const details = evidenceDetails(candidate);
    const matches = [prior, ...(prior.alternatives ?? [])].filter(entry => equal(entry.point, candidate.point));
    // A v1 store compared JSON strings and could keep equal points in two
    // slots. Prefer the original source slot when importing such a recording.
    const match = matches.find(entry => equal(evidenceDetails(entry), details) &&
      (candidate.corroborations ?? []).every(c => entry.corroborations?.some(saved => equal(saved, c)))) ??
      matches.find(entry => equal(evidenceDetails(entry), details)) ?? matches[0];
    if (!match) {
      const alternative = {point:candidate.point, ...details};
      if (candidate.corroborations) alternative.corroborations = candidate.corroborations;
      (prior.alternatives ??= []).push(alternative);
      changed = true;
    } else {
      const primary = evidenceDetails(match);
      for (const source of [details, ...(candidate.corroborations ?? [])]) {
        if (!equal(source, primary) && !match.corroborations?.some(entry => equal(entry, source))) {
          (match.corroborations ??= []).push(source);
          changed = true;
        }
      }
    }
  }
  return changed ? prior : null;
}

function segmentExtensions({trip, segment, count, firstIndex, lastIndex, firstMs, lastMs,
  sources, contexts, metadataEvidence, ...extensions}) {
  return extensions;
}

function mergeSegment(prior, incoming, added) {
  if (!prior) return {...incoming, count:added};
  const merged = {...incoming, ...prior, count:prior.count + added,
    firstIndex:Math.min(prior.firstIndex, incoming.firstIndex), lastIndex:Math.max(prior.lastIndex, incoming.lastIndex),
    firstMs:Math.min(prior.firstMs, incoming.firstMs), lastMs:Math.max(prior.lastMs, incoming.lastMs),
    sources:union(prior.sources, incoming.sources)};
  if (prior.contexts || incoming.contexts) merged.contexts = union(prior.contexts, incoming.contexts);

  // Archives may carry additional segment-level metadata from an older store.
  // Preserve conflicting declarations together with the original source groups.
  const previous = segmentExtensions(prior), next = segmentExtensions(incoming);
  if (prior.metadataEvidence || incoming.metadataEvidence || !equal(previous, next) || !equal(prior.sources, incoming.sources)) {
    const declarations = (meta, extensions) => meta.metadataEvidence ??
      (Object.keys(extensions).length ? [{sources:meta.sources, metadata:extensions}] : []);
    const evidence = union(declarations(prior, previous), declarations(incoming, next));
    if (evidence.length) merged.metadataEvidence = evidence;
  }
  return merged;
}

function mergeRows(samples, read, key, rows, finish) {
  let pending = rows.length, added = 0;
  for (const row of rows) {
    const address = [...key, row.index];
    read(samples.get(address), prior => {
      if (!prior) added++;
      const merged = mergeObservation(prior, row);
      if (merged) samples.put(merged, address);
      if (!--pending) finish(added);
    });
  }
}

export async function retainDriveObservations(chunks, source) {
  const db = await database();
  return transaction(db, tables, 'readwrite', (tx, read, finish) => {
    const segments = tx.objectStore('segments'), samples = tx.objectStore('samples');
    let cursor = 0;
    function next() {
      if (cursor === chunks.length) return;
      const {trip, segment, start, samples:points, metadata, segmentContext = metadata} = chunks[cursor++];
      const key = [trip, segment], context = source === undefined ? {} : {source};
      if (metadata !== undefined) context.metadata = metadata;
      const rows = points.map((point, i) => ({index:start + i, point, ...context}));
      const meta = {trip, segment, count:rows.length, firstIndex:start, lastIndex:start + rows.length - 1,
        firstMs:points[0].tMs, lastMs:points.at(-1).tMs, sources:source === undefined ? [] : [source]};
      if (segmentContext !== undefined) meta.contexts = [{...context, metadata:segmentContext}];
      read(segments.get(key), prior => mergeRows(samples, read, key, rows, added => {
        const merged = mergeSegment(prior, meta, added);
        if (added || !equal(prior, merged)) segments.put(merged);
        // The highest retained offset can lie beyond a gap. Only a verified
        // replay receipt can advance the contiguous playback cursor.
        if (chunks.length === 1) finish(merged.lastIndex);
        next();
      }));
    }
    next();
  });
}

export async function listDriveObservations() {
  const db = await database();
  return transaction(db, 'segments', 'readonly', (tx, read, finish) =>
    read(tx.objectStore('segments').getAll(), finish));
}

export async function readDriveObservations(trip, segment, start, count, maxRows) {
  const db = await database();
  const range = IDBKeyRange.bound([trip, segment, start], [trip, segment, start + count - 1]);
  return transaction(db, 'samples', 'readonly', (tx, read, finish) =>
    read(tx.objectStore('samples').getAll(range, maxRows), finish));
}

// Reverse cursors cross sparse offsets without scanning missing integer keys.
// Check the owning visit between reads so a later selection cancels old work.
export async function readObservationWindow({trip,segment,firstIndex,lastIndex},offset,reverse,limit,check) {
  const db=await database();
  check();
  const lo=reverse?firstIndex:offset,hi=reverse?offset:lastIndex;
  const range=IDBKeyRange.bound([trip,segment,lo],[trip,segment,hi]);
  return transaction(db,'samples','readonly',(tx,read,finish)=>{
    const store=tx.objectStore('samples');
    if (!reverse) {
      read(store.getAll(range,limit),rows=>{check();finish(rows);});
      return;
    }
    const rows=[];
    read(store.openCursor(range,'prev'),cursor=>{
      check();
      if (cursor) rows.push(cursor.value);
      if (cursor && rows.length<limit) cursor.continue();
      else finish(rows.reverse());
    });
  });
}

function prefixRange(prefix) {
  return IDBKeyRange.bound(prefix, [...prefix, []]);
}

// One readonly transaction gives the exporter a consistent snapshot even if
// another tab appends a correction between pages. Skip directly across gaps.
export async function visitObservationRecords(trip, visit) {
  const db = await database();
  return transaction(db, tables, 'readonly', (tx, read) => {
    const samples = tx.objectStore('samples');
    read(tx.objectStore('segments').openCursor(prefixRange([trip])), cursor => {
      if (!cursor) return;
      const meta = cursor.value, key = cursor.key;
      visit({kind:'segment', meta});
      function page(range) {
        read(samples.getAll(range, pageSize), rows => {
          if (rows.length) visit({kind:'samples', rows});
          if (rows.length < pageSize) cursor.continue();
          else page(IDBKeyRange.bound([...key, rows.at(-1).index], [...key, []], true));
        });
      }
      page(prefixRange(key));
    });
  });
}

// Only staged records are visible while the decoder checks the entire file.
// Promotion, merging and staging cleanup share one transaction across segments.
export async function stageObservationImport(decode,current) {
  function checkVisit() {
    if (current && !current()) throw new DOMException('Observation import superseded.','AbortError');
  }
  checkVisit();
  const db = await database();
  const started = Date.now();
  let staged = 0;
  const stageWrite = fn => transaction(db, 'staged', 'readwrite', tx => fn(tx.objectStore('staged')));
  // Reclaim orphaned scratch pages after a tab or process dies. A still-open
  // importer detects any reclaimed pages by sequence and aborts promotion.
  const importId = await transaction(db, 'staged', 'readwrite', (tx, read, finish) => {
    const store = tx.objectStore('staged');
    store.delete(IDBKeyRange.upperBound([started - 7 * 86400000]));
    // IDB allocates a unique import ID across tabs, including on HTTP devices.
    read(store.add(null), id => { store.delete(id); finish(id); });
  });
  const key = [started, importId], range = prefixRange(key);
  try {
    await decode(record => stageWrite(store => store.add(record, [...key, staged++])));
    return await transaction(db, [...tables, 'staged'], 'readwrite', (tx, read, finish) => {
      const scratch = tx.objectStore('staged'), samples = tx.objectStore('samples'), segments = tx.objectStore('segments');
      let sequence = 0, meta, prior, segmentAdded = 0, totalAdded = 0;
      function finishSegment() {
        if (meta) segments.put(mergeSegment(prior, meta, segmentAdded));
      }
      read(scratch.openCursor(range), cursor => {
        checkVisit();
        if (!cursor) {
          if (sequence !== staged) throw Error('Staged observation import is incomplete.');
          finishSegment();
          scratch.delete(range);
          finish(totalAdded);
          return;
        }
        if (cursor.key[2] !== sequence++) throw Error('A staged observation page is missing.');
        const record = cursor.value;
        if (record.kind === 'segment') {
          finishSegment();
          meta = record.meta;
          segmentAdded = 0;
          read(segments.get([meta.trip, meta.segment]), stored => { prior = stored; cursor.continue(); });
        } else if (record.kind === 'samples' && meta) {
          mergeRows(samples, read, [meta.trip, meta.segment], record.rows, added => {
            segmentAdded += added;
            totalAdded += added;
            cursor.continue();
          });
        } else throw Error('Unexpected staged observation record.');
      });
    });
  } catch (error) {
    await stageWrite(store => store.delete(range));
    throw error;
  }
}
