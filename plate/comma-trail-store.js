import {extendReplayPage, fitReplayPage, measureReplayAlignment, prefixReplayPage, replayPage, verifyReplayContinuation} from './character-path-replay.js';
import {compatibleObservation, readDriveObservations, retainDriveObservations, sameDeclaration} from './pass-app-observations.js';
import {replayDigest} from './replay-digest.js';
import {replayChainStart, replayChainNext} from './replay-archive.js';

// Coordinates are integral millimetres in one segment's forward/right/up frame.
// Every segment has its own origin; record boundaries survive imports and retries.
export const MAX_CHUNK_SAMPLES = 512;
// Fixed page boundaries make the saved replay independent of capture and import packet sizes.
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

// Native captures deliberately exclude unrelated device fields. Keep explicit
// evidence context off the fit input, including names used by older producers.
const segmentContextFields = ['segmentMetadata', 'units', 'frame', 'coordinateFrame',
  'referenceFrame', 'timeBase', 'timeOrigin', 'clock', 'source', 'sources', 'sourceId',
  'sourceLineage', 'lineage'];
const contextFields = [...segmentContextFields, 'metadata', 'timestamp', 'timestampMs', 'observedAtMs', 'gapReason', 'breakReason'];

export function trailObservationContext(raw, names = contextFields) {
  const context = {};
  for (const name of names) {
    if (Object.hasOwn(raw, name)) context[name] = raw[name];
  }
  return context;
}

const captureUnits = {
  tMs:'ms', xMm:'mm', yMm:'mm', zMm:'mm', yawMrad:'mrad',
  telemetry:{speedMmps:'mm/s', pitchMrad:'mrad', steeringMdeg:'mdeg',
    accelMmps2:'mm/s²', commandAccelMmps2:'mm/s²', preview:'mm'}
};
const captureFrame = {scope:'segment', axes:['forward','right','up']};

function observedChunk(raw, transportContext = {}) {
  const chunk = parseTrailChunk(raw);
  // These units and axes are declared by wf.comma.trail.v1. No clock epoch,
  // world origin or vertical datum is supplied by the native format.
  chunk.metadata = {captureSchema:chunkSchema, units:captureUnits, frame:captureFrame,
    ...trailObservationContext(raw), ...transportContext};
  // Handoff timestamps can change every packet. Preserve packet context on
  // its evidence rows and keep segment declarations independent of packet count.
  chunk.segmentContext = {captureSchema:chunkSchema, ...trailObservationContext(chunk.metadata, segmentContextFields)};
  if (transportContext.archive) {
    const archive = trailObservationContext(transportContext.archive, segmentContextFields);
    if (Object.keys(archive).length) chunk.segmentContext.archive = archive;
  }
  for (const [index, point] of chunk.samples.entries()) {
    const original = raw.samples[index];
    Object.assign(point, trailObservationContext(original));
    if (point.telemetry) Object.assign(point.telemetry, trailObservationContext(original.telemetry));
  }
  return chunk;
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

const portablePage = 'wf.max.replay.page.v1';
let opening;

function database() {
  if (!globalThis.indexedDB) throw Error('Browser storage is unavailable. Keep the comma recording for import later.');
  if (!opening) opening = new Promise((resolve, reject) => {
    const req = indexedDB.open('wf-comma-trails', 2);
    let blocked = false;
    req.onupgradeneeded = event => {
      // Leave version-one samples recoverable. Each legacy page is replaced only
      // after a successful fit, with its migration cursor in the same transaction.
      if (event.oldVersion === 0) {
        req.result.createObjectStore('segments', {keyPath:['trip','segment']});
        req.result.createObjectStore('pages');
      }
    };
    req.onblocked = () => { blocked = true; reject(Error('Close the older driving trail window to upgrade replay storage.')); };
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

function transaction(db, mode, work) {
  const tx = db.transaction(['segments','pages'], mode, mode === 'readwrite' ? {durability:'strict'} : undefined);
  return new Promise((resolve, reject) => {
    let result, failure;
    function guarded(fn) {
      try { fn(); } catch (error) { failure = error; tx.abort(); }
    }
    // All successor requests are scheduled from an active IDB request callback.
    const read = (req, receive) => { req.onsuccess = () => guarded(() => receive(req.result)); };
    tx.onabort = () => reject(failure || tx.error || Error('Driving replay transaction aborted.'));
    tx.oncomplete = () => resolve(result);
    guarded(() => work(tx.objectStore('segments'), tx.objectStore('pages'), read, value => { result = value; }));
  });
}

function range(pages, key, first, last) {
  return pages.getAll(IDBKeyRange.bound([...key, first], [...key, last]));
}

function makeRecord(artifact, receipts, before, start) {
  return {artifact, receipts, before, after:replayChainNext(before, start, artifact.hash)};
}

function verifyStored(record, start, key, predecessor, indexedCount) {
  if (!record?.artifact || record.after !== replayChainNext(record.before, start, record.artifact.hash))
    throw Error('Invalid stored replay page hash.');
  if (start === 0 || predecessor) {
    const before = predecessor?.after ?? replayChainStart(...key);
    if (before !== record.before) throw Error('Stored replay page chain is broken.');
    verifyReplayContinuation(record.artifact, predecessor?.artifact ?? null);
  }
  const points = replayPage(record.artifact);
  if (points.length !== indexedCount) throw Error('Stored replay page has an invalid sample count.');
  return points;
}

function capturePage(existing, predecessor, observations, slot, before, start) {
  const receipts = existing?.receipts?.slice() ?? [];
  const oldCount = existing ? replayPage(existing.artifact).length : 0;
  if (slot > oldCount) throw Error('Driving replay is missing samples before offset ' + (start + slot) + '.');
  const overlaps = Math.min(observations.length, oldCount - slot);
  const hashes = observations.map(observation => replayDigest(JSON.stringify(observation)));
  // Native archives carry only replay data. On overlap, verify against their
  // actual component and inputs by replaying the inverse fit from the same seed.
  for (let i = 0; i < overlaps; i++) {
    const n = slot + i;
    if (receipts[n] !== undefined && receipts[n] !== null) {
      if (receipts[n] === hashes[i]) continue;
    } else {
      const candidate = n === 0 ? fitReplayPage([observations[i]], predecessor?.artifact ?? null)
        : extendReplayPage(prefixReplayPage(existing.artifact, n), [observations[i]]);
      if (candidate.hash === prefixReplayPage(existing.artifact, n + 1).hash) continue;
    }
    throw Error('Driving trail conflicts with stored sample ' + (start + n) + '.');
  }
  if (overlaps === observations.length) return existing;
  const added = observations.slice(overlaps);
  const artifact = existing ? extendReplayPage(existing.artifact, added) : fitReplayPage(added, predecessor?.artifact ?? null);
  verifyReplayContinuation(artifact, predecessor?.artifact ?? null);
  for (let i = overlaps; i < observations.length; i++) receipts[slot + i] = hashes[i];
  return makeRecord(artifact, receipts, before, start);
}

// Keep only cumulative residuals and the current displacement. A native prefix
// has no measurements to compare, so subsequent observations cannot certify
// the maximum fit error for that entire segment.
function extendAlignment(prior, artifact, observed, start, pageOffset) {
  if (start && prior?.count !== start) return null;
  const {maximum, endpointErrorMm} = measureReplayAlignment(artifact, observed, pageOffset);
  if (prior) for (const axis of Object.keys(maximum)) maximum[axis] = Math.max(maximum[axis], prior.maximum[axis]);
  const coordinates = ['xMm', 'yMm', 'zMm'];
  const originMm = prior?.originMm ?? coordinates.map(axis => observed[0][axis]);
  const end = observed.at(-1);
  const observedDisplacementMm = coordinates.map((axis,i) => end[axis] - originMm[i]);
  const replayedDisplacementMm = observedDisplacementMm.map((value,i) => value + endpointErrorMm[i]);
  return {count:start + observed.length, originMm, maximum, endpointErrorMm, observedDisplacementMm, replayedDisplacementMm};
}

// A native replay can be the only source. A locally fitted page also has
// receipts for every original input. Its chain hash covers the exact CMC,
// seed and admitted inputs. Keep one proof per bounded range after removal.
function fitProof(records) {
  return replayDigest(JSON.stringify(records.map(({receipts,after})=>[receipts,after])));
}
function sameFit(row,expected) {
  return row && row.next===expected.next && row.replayNext===row.next && row.replayHash===expected.replayHash;
}
function requireVisit(current) {
  if (!current()) throw Error('The saved drive page closed.');
}
async function fitRanges(row,current,visit) {
  const {trip,segment,next}=row;
  let previous=null;
  for (let base=0;base<next;base+=MAX_CHUNK_SAMPLES) {
    requireVisit(current);
    const count=Math.min(next-base,MAX_CHUNK_SAMPLES);
    const raw=await readDriveObservations(trip,segment,base,count,count);
    requireVisit(current);
    if (raw.length!==count || raw.some((r,i)=>r.index!==base+i))
      throw Error('Fit protected. Exact original offsets are unavailable.');
    const records=[];
    try {
      for (let i=0;i<count;i+=pageSamples) {
        const points=raw.slice(i,i+pageSamples).map(r=>parseSample(r.point));
        const before=previous?.after??replayChainStart(trip,segment);
        previous=capturePage(null,previous,points,0,before,base+i);
        records.push(previous);
      }
    } catch { throw Error('Fit protected. The original inputs cannot reproduce this component revision.'); }
    if (base+count===next && previous.after!==row.replayHash)
      throw Error('Fit protected. Original data or component revision changed.');
    await visit(base,records,fitProof(records));
  }
}

export async function reclaimDriveFit(expected,current=()=>true) {
  const key=segmentKey(expected.trip,expected.segment),db=await database();
  const row=await transaction(db,'readonly',(segments,pages,read,result)=>read(segments.get(key),result));
  if (!sameFit(row,expected) || row.reclaimed) throw Error('Fit changed or not fully migrated. Reopen the drive.');
  const proofs=[];
  await fitRanges(row,current,(base,records,proof)=>{proofs.push(proof);});
  return transaction(db,'readwrite',(segments,pages,read,result)=>{
    read(segments.get(key),latest=>{
      if (!sameFit(latest,row) || latest.reclaimed) throw Error('Fit changed. Reopen the drive.');
      let prior=null;
      function check(base) {
        requireVisit(current);
        const first=pageNumber(base),end=Math.min(row.next,base+MAX_CHUNK_SAMPLES);
        const last=pageNumber(end-1);
        read(range(pages,key,first,last),records=>{
          if (records.length!==last-first+1) throw Error('Fit protected. Missing replay pages.');
          for (const [i,record] of records.entries()) {
            const start=base+i*pageSamples;
            verifyStored(record,start,key,prior,Math.min(pageSamples,row.next-start));
            prior=record;
          }
          if (fitProof(records)!==proofs[base/MAX_CHUNK_SAMPLES])
            throw Error('Fit protected. Imported replay or missing original input receipts.');
          if (end<row.next) return check(end);
          requireVisit(current);
          pages.delete(IDBKeyRange.bound([...key,0],[...key,last]));
          segments.put({...latest,reclaimed:{version:1,id:crypto.randomUUID(),proofs}});
          result(last+1);
        });
      }
      check(0);
    });
  });
}

// Refit lazily on demand. No partial result is visible to readers or writers.
// A retry after interruption starts at zero and rechecks every bounded block.
async function restoreDriveFit(db,key,row) {
  const {version,id,proofs}=row.reclaimed;
  if (version!==1 || !Array.isArray(proofs) || proofs.length!==Math.ceil(row.next/MAX_CHUNK_SAMPLES))
    throw Error('Missing source or component revision for the reclaimed fit.');
  await fitRanges(row,()=>true,async(base,records,proof)=>{
    const block=base/MAX_CHUNK_SAMPLES;
    if (proof!==proofs[block]) throw Error('Rebuild requires the exact original source and component revision.');
    await transaction(db,'readwrite',(segments,pages,read)=>{
      read(segments.get(key),latest=>{
        if (!sameFit(latest,row)) throw Error('Fit changed during rebuild. Reopen the drive.');
        if (!latest.reclaimed) return;
        if (latest.reclaimed.id!==id || latest.reclaimed.version!==version || latest.reclaimed.proofs[block]!==proof)
          throw Error('Fit revision changed during rebuild.');
        records.forEach((record,i)=>pages.put(record,[...key,pageNumber(base)+i]));
        if (block+1===proofs.length) {
          const {reclaimed,...ready}=latest;
          segments.put(ready);
        }
      });
    });
  });
}

// Old drives can be many hours long. Serialize small, independently retryable
// conversion batches with other tabs and downloads. Never expose a mixed page.
async function migrate(db, key, through) {
  let done = false;
  while (!done) {
    // Retain the source before replacing a legacy page. Another tab can
    // migrate concurrently, so only convert through this saved batch.
    const originals=await transaction(db,'readonly',(segments,pages,read,result)=>{
      read(segments.get(key),row=>{
        if (row?.reclaimed) {result({restore:row});return;}
        const offset=row?.replayNext??0,end=Math.min(through,row?.next??0);
        if(offset>=end){result([]);return;}
        const first=pageNumber(offset),last=Math.min(first+15,pageNumber(end-1));
        read(range(pages,key,first,last),rows=>{
          if(rows.length!==last-first+1)throw Error('Legacy driving trail is missing a page.');
          result(rows.map((samples,i)=>observedChunk({...trailObservationContext(row),schema:chunkSchema,trip:key[0],segment:key[1],
            start:(first+i)*pageSamples,samples})));
        });
      });
    });
    if (originals.restore) {await restoreDriveFit(db,key,originals.restore);continue;}
    if(!originals.length)return;
    await retainDriveObservations(originals,'Legacy Comma capture');
    const savedThrough=originals.at(-1).start+originals.at(-1).samples.length;
    done = await transaction(db, 'readwrite', (segments, pages, read, result) => {
      read(segments.get(key), row => {
        const offset = row?.replayNext ?? 0;
        if (!row || offset >= Math.min(through, row.next)) { result(true); return; }
        if (offset % pageSamples) throw Error('Invalid legacy driving trail boundary.');
        const first = pageNumber(offset);
        if(offset>=savedThrough){result(false);return;}
        const last = pageNumber(Math.min(through,row.next,savedThrough)-1);
        const from = Math.max(0, first - 1);
        read(range(pages, key, from, last), records => {
          if (records.length !== last - from + 1) throw Error('Legacy driving trail is missing a page.');
          let previous = first ? records[0] : null, alignment = row.alignment ?? null;
          if (previous) {
            verifyStored(previous, (first - 1) * pageSamples, key, null, pageSamples);
            if (previous.after !== row.replayHash) throw Error('Stored replay has a broken migration boundary.');
          }
          for (let n = first; n <= last; n++) {
            const raw = records[n - from], start = n * pageSamples;
            if (!Array.isArray(raw) || raw.length !== Math.min(pageSamples, row.next - start))
              throw Error('Invalid legacy driving trail page.');
            const {samples} = parseTrailChunk({schema:chunkSchema, trip:key[0], segment:key[1], start, samples:raw});
            previous = capturePage(null, previous, samples, 0, previous?.after ?? replayChainStart(...key), start);
            alignment = extendAlignment(alignment, previous.artifact, samples, start, 0);
            pages.put(previous, [...key, n]);
          }
          const replayNext = Math.min((last + 1) * pageSamples, row.next);
          segments.put({...row, replayNext, replayHash:previous.after, alignment});
          result(replayNext >= Math.min(through, row.next));
        });
      });
    });
  }
}

function nativeRecord(raw) {
  const key = segmentKey(raw.trip, raw.segment);
  const start = integer(raw.start, 0, uintMax, 'replay page offset');
  if (start % pageSamples) throw Error('Native replay pages must start at a page boundary.');
  const points = replayPage(raw.artifact);
  if (!points.length || points.length > pageSamples || start + points.length > uintMax)
    throw Error('Invalid native replay page size.');
  return {key, start, points, artifact:raw.artifact};
}

function importNativePage(input, existing, predecessor, before) {
  const {artifact, points, start} = input;
  verifyReplayContinuation(artifact, predecessor?.artifact ?? null);
  const oldCount = existing ? replayPage(existing.artifact).length : 0;
  const common = Math.min(oldCount, points.length);
  if (common && prefixReplayPage(existing.artifact, common).hash !== prefixReplayPage(artifact, common).hash)
    throw Error('Native driving replay conflicts with stored inputs.');
  if (points.length <= oldCount) return existing;
  return makeRecord(artifact, existing?.receipts ?? [], before, start);
}

async function saveChunks(chunks) {
  const db = await database(), keys = new Map();
  for (const raw of chunks) {
    const key = segmentKey(raw?.trip, raw?.segment);
    keys.set(key.join('/'), key);
  }
  for (const key of keys.values()) await migrate(db, key, uintMax);

  return transaction(db, 'readwrite', (segments, pages, read, result) => {
    let index = 0, added = 0;
    function next() {
      const raw = chunks[index];
      const native = raw.schema === portablePage;
      const chunk = native ? nativeRecord(raw) : parseTrailChunk(raw);
      const key = native ? chunk.key : [chunk.trip, chunk.segment];
      const points = native ? chunk.points : chunk.samples;
      const start = chunk.start, end = start + points.length;
      read(segments.get(key), row => {
        if (row?.reclaimed) throw Error('Fit changed. Reopen the drive.');
        const oldNext = row?.next ?? 0;
        if (start > oldNext) throw Error('Driving trail is missing samples before offset ' + start + '.');
        if (row && row.replayNext !== oldNext) throw Error('Driving replay migration is incomplete.');
        const first = pageNumber(start), last = pageNumber(end - 1), from = Math.max(0, first - 1);
        read(range(pages, key, from, last), records => {
          let previous = null, lastHash, alignment = row?.alignment ?? null;
          for (let n = from; n <= last; n++) {
            const pageStart = n * pageSamples;
            const expected = Math.min(pageSamples, Math.max(0, oldNext - pageStart));
            const existing = records[n - from];
            if (expected) {
              verifyStored(existing, pageStart, key, previous, expected);
              if (pageStart + expected === oldNext && existing.after !== row.replayHash)
                throw Error('Stored driving replay segment hash mismatch.');
            } else if (existing) throw Error('Unexpected replay page beyond the segment.');
            if (n < first) { previous = existing; continue; }
            const before = previous?.after ?? replayChainStart(...key);
            const offset = Math.max(start, pageStart), until = Math.min(end, pageStart + pageSamples);
            const record = native ? importNativePage(chunk, existing, previous, before)
              : capturePage(existing, previous, points.slice(offset - start, until - start), offset - pageStart, before, pageStart);
            if (record !== existing) {
              const addedStart = Math.max(offset, oldNext);
              alignment = native ? null : extendAlignment(alignment, record.artifact,
                points.slice(addedStart - start, until - start), addedStart, addedStart - pageStart);
              pages.put(record, [...key, n]);
            }
            previous = record;
            lastHash = record.after;
          }
          const nextOffset = Math.max(oldNext, end);
          const replayHash = end > oldNext ? lastHash : row.replayHash;
          const firstMs = row?.firstMs ?? points[0].tMs, lastMs = end > oldNext ? points.at(-1).tMs : row.lastMs;
          const summary = {trip:key[0], segment:key[1], firstMs, lastMs, next:nextOffset,
            replayNext:nextOffset, replayHash, alignment};
          if (end > oldNext) {
            if (row && points[oldNext - start].tMs <= row.lastMs) throw Error('Driving trail time must increase across chunks.');
            segments.put(summary);
            added += end - oldNext;
          }
          if (++index < chunks.length) next();
          else result({...summary, added, chunks:index});
        });
      });
    }
    next();
  });
}

// An out-of-order transfer can commit its original observations before a
// missing prefix prevents the fit. Resume only the same recording source.
// Imported alternatives and independently annotated rows stay evidence-only.
function sameCapture(row,origin) {
  if (row?.source!=='Comma capture' || row.metadata?.captureSchema!==chunkSchema ||
      row.alternatives?.length || !compatibleObservation(row,origin)) return false;
  for (const item of [row.point,row.metadata,row.metadata.handoff]) {
    if (item?.gapReason!=null || item?.breakReason!=null) return false;
  }
  const declarations = value => trailObservationContext(value ?? {},segmentContextFields);
  return sameDeclaration(declarations(row.point),declarations(origin.point)) &&
    sameDeclaration(declarations(row.metadata),declarations(origin.metadata)) &&
    sameDeclaration(declarations(row.metadata.handoff),declarations(origin.metadata.handoff));
}

async function resumeCapture(receipt,lastIndex) {
  const {trip,segment}=receipt;
  const [origin]=await readDriveObservations(trip,segment,0,1);
  if (!origin || !sameCapture(origin,origin)) return receipt;
  while (receipt.next<=lastIndex) {
    const start=receipt.next, count=Math.min(MAX_CHUNK_SAMPLES,lastIndex-start+1);
    const rows=await readDriveObservations(trip,segment,start,count,count);
    const samples=[];
    let time=receipt.lastMs;
    for (const row of rows) {
      if (row.index!==start+samples.length || !sameCapture(row,origin) || row.point.tMs<=time) break;
      samples.push(row.point);
      time=row.point.tMs;
    }
    if (!samples.length) break;
    const next=await saveChunks([{schema:chunkSchema,trip,segment,start,samples}]);
    receipt={...next,added:receipt.added+next.added};
    if (samples.length<count) break;
  }
  return receipt;
}

export async function appendTrailChunk(chunk,source='Comma capture',transportContext) {
  if (chunk?.schema !== chunkSchema) throw Error('Choose a driving capture chunk.');
  const last=await retainDriveObservations([observedChunk(chunk,transportContext)],source);
  const receipt=await saveChunks([chunk]);
  return source==='Comma capture' && last>=receipt.next ? resumeCapture(receipt,last) : receipt;
}

export async function appendReplayPage(raw) {
  if (raw?.schema !== portablePage) throw Error('Choose a native replay page.');
  return saveChunks([raw]);
}

export async function importTrailArchive(raw) {
  if (raw?.schema === chunkSchema) return appendTrailChunk(raw,'Imported Comma capture');
  if (raw?.schema !== archiveSchema || !Array.isArray(raw.chunks) ||
      !raw.chunks.length || raw.chunks.length > 65536) throw Error('Choose a driving capture or MAX replay archive.');
  if (raw.chunks.some(chunk => chunk?.schema !== chunkSchema)) throw Error('Invalid driving capture archive.');
  const archiveContext = trailObservationContext(raw);
  const transportContext = Object.keys(archiveContext).length ? {archive:archiveContext} : undefined;
  await retainDriveObservations(raw.chunks.map(chunk => observedChunk(chunk, transportContext)),'Imported Comma archive');
  return saveChunks(raw.chunks);
}

export async function listTrailSegments() {
  const db = await database();
  return transaction(db, 'readonly', (segments, pages, read, result) => read(segments.getAll(), result));
}

async function readRange(trip, segment, start, limit) {
  const key = segmentKey(trip, segment);
  integer(start, 0, uintMax, 'sample offset');
  integer(limit, 1, MAX_CHUNK_SAMPLES, 'page length');
  const db = await database();
  await migrate(db, key, start + limit);
  return transaction(db, 'readonly', (segments, pages, read, result) => {
    read(segments.get(key), row => {
      if (row?.reclaimed) throw Error('Fit changed. Reopen the drive.');
      if (!row || start >= row.next) { result([]); return; }
      const first = pageNumber(start), last = pageNumber(Math.min(start + limit, row.next) - 1);
      const from = Math.max(0, first - 1);
      read(range(pages, key, from, last), records => {
        if (records.length !== last - from + 1) throw Error('Driving replay is missing a stored page.');
        const checked = [];
        for (let n = from; n <= last; n++) {
          const record = records[n - from], pageStart = n * pageSamples;
          const count = Math.min(pageSamples, row.next - pageStart);
          const points = verifyStored(record, pageStart, key, records[n - from - 1], count);
          if (pageStart + count === row.replayNext && row.replayHash !== record.after)
            throw Error('Stored driving replay segment hash mismatch.');
          if (n >= first) checked.push({start:pageStart, artifact:record.artifact, points});
        }
        result(checked);
      });
    });
  });
}

export async function readReplayPages(trip, segment, start = 0, limit = MAX_CHUNK_SAMPLES) {
  const pages = await readRange(trip, segment, start, limit);
  return pages.map(page => ({schema:portablePage, trip, segment, start:page.start, artifact:page.artifact}));
}

export async function readTrailSamples(trip, segment, start = 0, limit = MAX_CHUNK_SAMPLES) {
  const pages = await readRange(trip, segment, start, limit);
  const slot = start % pageSamples;
  return pages.flatMap(page => page.points).slice(slot, slot + limit);
}
