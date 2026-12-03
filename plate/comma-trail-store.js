// Coordinates are integral millimetres in one segment's forward/right/up frame.
// Every segment has its own origin; record boundaries survive imports and retries.
export const MAX_CHUNK_SAMPLES = 512;
// Frequent small live appends rewrite only the tail page, including its recorded lane lines.
const pageSamples = 16;
const gears = new Set(['unknown','park','drive','neutral','reverse','sport','low','brake','eco','manumatic']);
const chunkSchema = 'wf.comma.trail.v1';
const archiveSchema = 'wf.comma.archive.v1';
const uintMax = 0xffffffff;
const sampleFields = ['tMs', 'xMm', 'yMm', 'zMm', 'yawMrad'];

function integer(value, min, max, label) {
  if (!Number.isSafeInteger(value) || value < min || value > max)
    throw Error('Invalid driving trail ' + label + '.');
  return value;
}

function segmentKey(trip, segment) {
  if (typeof trip !== 'string' || !/^[a-f0-9]{32}$/.test(trip)) throw Error('Invalid driving trail ID.');
  return [trip, integer(segment, 0, uintMax, 'segment')];
}

export function cleanPreview(raw, maxPoints = 128, maxLanes = 8) {
  if (!raw || !Array.isArray(raw.path) || !Array.isArray(raw.lanes) || raw.lanes.length > maxLanes) return null;
  function cleanLine(points) {
    if (!Array.isArray(points) || points.length > maxPoints) return null;
    const result = [];
    for (const point of points) {
      if (!Array.isArray(point) || point.length !== 3) return null;
      const [x, y, z] = point;
      if (![x, y, z].every(value => Number.isSafeInteger(value) && Math.abs(value) <= 2_000_000)) return null;
      result.push([x, y, z]);
    }
    return result;
  }
  const path = cleanLine(raw.path), lanes = Array.from(raw.lanes, cleanLine);
  return path && lanes.every(Boolean) ? {path, lanes} : null;
}

function boolean(value, label) {
  if (typeof value !== 'boolean') throw Error('Invalid driving trail ' + label + '.');
  return value;
}

function parseTelemetry(raw) {
  if (!raw || typeof raw !== 'object' || !gears.has(raw.gear)) throw Error('Invalid driving trail gear.');
  const data = {
    speedMmps:integer(raw.speedMmps, -200_000, 200_000, 'speed'),
    pitchMrad:integer(raw.pitchMrad, -3142, 3142, 'pitch'),
    gear:raw.gear,
    standstill:boolean(raw.standstill, 'standstill flag')
  };
  if (raw.steeringMdeg !== undefined) data.steeringMdeg = integer(raw.steeringMdeg, -2_000_000, 2_000_000, 'steering angle');
  if (raw.accelMmps2 !== undefined) data.accelMmps2 = integer(raw.accelMmps2, -200_000, 200_000, 'acceleration');
  if (raw.commandAccelMmps2 !== undefined)
    data.commandAccelMmps2 = integer(raw.commandAccelMmps2, -100_000, 100_000, 'longitudinal acceleration request');
  if (raw.brakePressed !== undefined) data.brakePressed = boolean(raw.brakePressed, 'brake flag');
  if (raw.gasPressed !== undefined) data.gasPressed = boolean(raw.gasPressed, 'gas flag');
  if (raw.preview !== undefined) {
    data.preview = cleanPreview(raw.preview, 16, 4);
    if (data.preview === null) throw Error('Invalid stored driving trail path or lane lines.');
  }
  return data;
}

function parseSample(sample) {
  if (!sample || typeof sample !== 'object') throw Error('Invalid driving trail sample.');
  // Copy the named motion fields, so unrelated device data never enters the seed.
  const point = {
    tMs: integer(sample.tMs, 0, Number.MAX_SAFE_INTEGER, 'time'),
    xMm: integer(sample.xMm, -0x80000000, 0x7fffffff, 'forward coordinate'),
    yMm: integer(sample.yMm, -0x80000000, 0x7fffffff, 'right coordinate'),
    zMm: integer(sample.zMm, -0x80000000, 0x7fffffff, 'height'),
    yawMrad: integer(sample.yawMrad, -3142, 3142, 'heading')
  };
  if (sample.telemetry !== undefined) point.telemetry = parseTelemetry(sample.telemetry);
  return point;
}

export function parseTrailChunk(raw) {
  if (raw?.schema !== chunkSchema || !Array.isArray(raw.samples) ||
      raw.samples.length < 1 || raw.samples.length > MAX_CHUNK_SAMPLES)
    throw Error('Invalid driving trail chunk.');
  const [trip, segment] = segmentKey(raw.trip, raw.segment);
  const start = integer(raw.start, 0, uintMax - raw.samples.length, 'sample offset');
  const samples = Array.from(raw.samples, parseSample);
  for (let i = 1; i < samples.length; i++) {
    if (samples[i].tMs <= samples[i - 1].tMs) throw Error('Driving trail time must increase.');
  }
  return {schema:chunkSchema, trip, segment, start, samples};
}

function pageNumber(offset) { return Math.floor(offset / pageSamples); }

// Keep the validated prefix immutable, even on retries with different chunk boundaries.
export function mergeTrailPages(chunk, previous, pages) {
  const {trip, segment, start, samples} = chunk;
  const next = previous?.next ?? 0;
  if (start > next) throw Error('Driving trail is missing samples before offset ' + start + '.');
  const firstPage = pageNumber(start);
  const added = Math.max(0, start + samples.length - next);
  const firstNew = next - start;
  if (added && previous && samples[firstNew].tMs <= previous.lastMs)
    throw Error('Driving trail time must increase across chunks.');

  const writes = new Map();
  for (let i = 0; i < samples.length; i++) {
    const offset = start + i, page = pageNumber(offset), slot = offset % pageSamples;
    const data = writes.get(page) ?? pages[page - firstPage] ?? [];
    if (offset < next) {
      // Canonically ordered, sanitized telemetry includes optional arrays of vehicle-relative lane points.
      if (!data[slot] || sampleFields.some(key => data[slot][key] !== samples[i][key]) ||
          JSON.stringify(data[slot].telemetry) !== JSON.stringify(samples[i].telemetry))
        throw Error('Driving trail conflicts with stored sample ' + offset + '.');
    } else {
      if (slot !== data.length) throw Error('Stored driving trail has a missing page.');
      if (!writes.has(page)) writes.set(page, data.slice());
      writes.get(page).push(samples[i]);
    }
  }
  const meta = added ? {trip, segment, next:next + added, firstMs:previous?.firstMs ?? samples[0].tMs,
    lastMs:samples.at(-1).tMs} : previous;
  return {writes, meta, added};
}

let opening;
function database() {
  if (!globalThis.indexedDB) throw Error('Browser storage is unavailable. Keep the comma recording for import later.');
  if (!opening) opening = new Promise((resolve, reject) => {
    const req = indexedDB.open('wf-comma-trails', 1);
    let blocked = false;
    req.onupgradeneeded = () => {
      req.result.createObjectStore('segments', {keyPath:['trip','segment']});
      req.result.createObjectStore('pages');
    };
    req.onblocked = () => {
      blocked = true;
      reject(Error('Another window is holding the driving trail database open.'));
    };
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      if (blocked) { db.close(); return; }
      db.onversionchange = () => { db.close(); opening = undefined; };
      db.onclose = () => { opening = undefined; };
      resolve(db);
    };
  }).catch(error => { opening = undefined; throw error; });
  return opening;
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function readPages(store, key, start, length) {
  const first = pageNumber(start), last = pageNumber(start + length - 1);
  return store.getAll(IDBKeyRange.bound([...key,first], [...key,last]));
}

async function saveChunks(chunks) {
  const db = await database();
  const tx = db.transaction(['pages','segments'], 'readwrite', {durability:'strict'});
  const pages = tx.objectStore('pages'), segments = tx.objectStore('segments');
  return new Promise((resolve, reject) => {
    let i = 0, total = 0, receipt, failure;
    tx.oncomplete = () => resolve({...receipt, added:total, chunks:chunks.length});
    tx.onabort = () => reject(failure || tx.error || Error('Driving trail could not be saved.'));

    // Start the next read/write inside an IDB request callback, so the whole
    // archive uses one transaction even on browsers with eager auto-commit.
    function apply() {
      try {
        const chunk = parseTrailChunk(chunks[i]), key = [chunk.trip,chunk.segment];
        const prior = segments.get(key);
        const data = readPages(pages, key, chunk.start, chunk.samples.length);
        data.onsuccess = () => {
          try {
            const {writes, meta, added} = mergeTrailPages(chunk, prior.result, data.result);
            for (const [page, contents] of writes) pages.put(contents, [...key,page]);
            if (added) segments.put(meta);
            receipt = {trip:chunk.trip, segment:chunk.segment, next:meta.next};
            total += added;
            if (++i < chunks.length) apply();
          } catch (error) { failure = error; tx.abort(); }
        };
      } catch (error) { failure = error; tx.abort(); }
    }
    apply();
  });
}

export async function appendTrailChunk(chunk) {
  return saveChunks([chunk]);
}

export async function importTrailArchive(raw) {
  if (raw?.schema === chunkSchema) return appendTrailChunk(raw);
  if (raw?.schema !== archiveSchema || !Array.isArray(raw.chunks) || !raw.chunks.length || raw.chunks.length > 65536)
    throw Error('Choose a comma driving trail chunk or archive.');
  return saveChunks(raw.chunks);
}

export async function listTrailSegments() {
  const db = await database();
  return requestResult(db.transaction('segments').objectStore('segments').getAll());
}

export async function readTrailSamples(trip, segment, start = 0, limit = MAX_CHUNK_SAMPLES) {
  const key = segmentKey(trip, segment);
  integer(start, 0, uintMax, 'sample offset');
  integer(limit, 1, MAX_CHUNK_SAMPLES, 'page length');
  const db = await database();
  const pages = await requestResult(readPages(db.transaction('pages').objectStore('pages'), key, start, limit));
  const slot = start % pageSamples;
  return pages.flat().slice(slot, slot + limit);
}
