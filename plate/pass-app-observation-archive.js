import {maxRecordChars, readFileBlocks, readRecords} from './comma-archive-reader.js';
import {cleanPreview,trailObservationContext,MAX_CHUNK_SAMPLES} from './comma-trail-store.js';
import {stageObservationImport, visitObservationRecords} from './pass-app-observations.js';

export const observationArchiveSchema = 'wf.max.passapp.observations.v1';
const maxIndex = 0xffffffff;
const maxPage = 128;
const gears = new Set(['unknown','park','drive','neutral','reverse','sport','low','brake','eco','manumatic']);

function requireValue(condition, description) {
  if (!condition) throw Error('Invalid observation archive: ' + description + '.');
}

function object(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function fields(value, names) {
  requireValue(object(value) && Object.keys(value).every(key => names.includes(key)), 'unexpected record fields');
}

function integer(value, min, max, field) {
  requireValue(Number.isSafeInteger(value) && value >= min && value <= max, field);
}

function optionalInteger(record, field, min, max) {
  if (record[field] != null) integer(record[field], min, max, field);
}

// JSON.parse accepts overflowing numbers. IDB can also store values JSON cannot represent.
// Reject lossy conversion even for metadata extensions outside the known motion schema.
function checkJson(value) {
  const pending = [value];
  const checked = new Set();
  while (pending.length) {
    const item = pending.pop();
    if (item === null || typeof item === 'boolean' || typeof item === 'string') continue;
    if (typeof item === 'number') {
      requireValue(Number.isFinite(item), 'non-finite number');
      continue;
    }
    requireValue(Array.isArray(item) || (object(item) && Object.getPrototypeOf(item) === Object.prototype), 'non-JSON value');
    if (checked.has(item)) continue;
    checked.add(item);
    for (const child of Object.values(item)) pending.push(child);
  }
}

function checkPoint(point) {
  requireValue(object(point), 'sample point');
  integer(point.tMs, 0, Number.MAX_SAFE_INTEGER, 'sample timestamp');
  for (const axis of ['xMm','yMm']) optionalInteger(point,axis,-0x80000000,0x7fffffff);
  requireValue(['xMm','yMm','zMm','yawMrad','telemetry'].some(field=>point[field]!=null),'empty observation');
  optionalInteger(point, 'zMm', -0x80000000, 0x7fffffff);
  optionalInteger(point, 'yawMrad', -3142, 3142);
  const telemetry = point.telemetry;
  if (telemetry == null) return;
  requireValue(object(telemetry), 'sample telemetry');
  optionalInteger(telemetry, 'speedMmps', -200000, 200000);
  optionalInteger(telemetry, 'pitchMrad', -3142, 3142);
  optionalInteger(telemetry, 'steeringMdeg', -2000000, 2000000);
  optionalInteger(telemetry, 'accelMmps2', -200000, 200000);
  optionalInteger(telemetry, 'commandAccelMmps2', -100000, 100000);
  if (telemetry.gear != null) requireValue(gears.has(telemetry.gear), 'gear');
  for (const flag of ['standstill','brakePressed','gasPressed']) {
    if (telemetry[flag] != null) requireValue(typeof telemetry[flag] === 'boolean', flag);
  }
  if (telemetry.preview != null) requireValue(cleanPreview(telemetry.preview, 16, 4), 'telemetry preview');
}

function sourceLabel(source) {
  return source == null || (typeof source === 'string' && source.length > 0);
}

// Summaries include all evidence clocks, even when the primary and an alternative disagree.
// Segment source lists may include labels from older stores that coalesced identical points.
function verifier() {
  let trip, meta, sources, previousIndex, segmentCount, minTime, maxTime;
  let segments = 0, observations = 0, ended = false;

  function checkSource(evidence) {
    requireValue(sourceLabel(evidence.source) && (evidence.source == null || sources.has(evidence.source)), 'sample source');
  }

  function evidence(record) {
    checkSource(record);
    if (record.corroborations !== undefined) {
      requireValue(Array.isArray(record.corroborations), 'corroborating sources');
      for (const corroboration of record.corroborations) {
        fields(corroboration, ['source','metadata']);
        checkSource(corroboration);
      }
    }
    checkPoint(record.point);
    minTime = Math.min(minTime, record.point.tMs);
    maxTime = Math.max(maxTime, record.point.tMs);
  }

  function closeSegment() {
    if (!meta) return;
    requireValue(segmentCount === meta.count && previousIndex === meta.lastIndex, 'segment sample count or last index');
    requireValue(minTime === meta.firstMs && maxTime === meta.lastMs, 'segment time range');
  }

  function startSegment(record) {
    fields(record, ['kind','meta']);
    closeSegment();
    const next = record.meta;
    requireValue(object(next) && typeof next.trip === 'string' && /^[a-f0-9]{32}$/.test(next.trip), 'trip ID');
    integer(next.segment, 0, maxIndex, 'segment number');
    requireValue(!meta || (trip === next.trip && next.segment > meta.segment), 'trip or segment order');
    integer(next.firstIndex, 0, maxIndex, 'segment first index');
    integer(next.lastIndex, next.firstIndex, maxIndex, 'segment last index');
    integer(next.count, 1, next.lastIndex - next.firstIndex + 1, 'segment count');
    integer(next.firstMs, 0, Number.MAX_SAFE_INTEGER, 'segment first timestamp');
    integer(next.lastMs, next.firstMs, Number.MAX_SAFE_INTEGER, 'segment last timestamp');
    requireValue(Array.isArray(next.sources) && next.sources.every(sourceLabel), 'segment sources');
    sources = new Set(next.sources);
    requireValue(sources.size === next.sources.length, 'repeated segment source');
    if (next.contexts !== undefined) {
      requireValue(Array.isArray(next.contexts), 'segment contexts');
      for (const context of next.contexts) {
        fields(context, ['source','metadata']);
        checkSource(context);
      }
    }
    if (next.metadataEvidence !== undefined) {
      requireValue(Array.isArray(next.metadataEvidence), 'segment metadata evidence');
      for (const entry of next.metadataEvidence) {
        fields(entry, ['sources','metadata']);
        requireValue(object(entry.metadata) && Array.isArray(entry.sources) &&
          entry.sources.every(source => sourceLabel(source) && sources.has(source)), 'segment metadata sources');
      }
    }
    trip = next.trip;
    meta = next;
    segments++;
    previousIndex = -1;
    segmentCount = 0;
    minTime = Infinity;
    maxTime = -Infinity;
  }

  function samples(record) {
    fields(record, ['kind','rows']);
    requireValue(meta && Array.isArray(record.rows) && record.rows.length > 0 && record.rows.length <= maxPage, 'sample page length');
    for (const row of record.rows) {
      fields(row, ['index','point','source','metadata','corroborations','alternatives']);
      integer(row.index, Math.max(meta.firstIndex, previousIndex + 1), meta.lastIndex, 'sample index or order');
      requireValue(segmentCount > 0 || row.index === meta.firstIndex, 'first retained index');
      evidence(row);
      if (row.alternatives !== undefined) {
        requireValue(Array.isArray(row.alternatives), 'alternatives');
        for (const alternative of row.alternatives) {
          fields(alternative, ['point','source','metadata','corroborations']);
          evidence(alternative);
        }
      }
      previousIndex = row.index;
      segmentCount++;
      observations++;
    }
    requireValue(segmentCount <= meta.count, 'too many samples');
  }

  function totals() {
    requireValue(meta, 'no retained observations');
    closeSegment();
    return {kind:'end', segments, observations};
  }

  function accept(record) {
    requireValue(!ended, 'record after archive end');
    checkJson(record);
    switch (record?.kind) {
      case 'segment': startSegment(record); break;
      case 'samples': samples(record); break;
      case 'end': {
        fields(record, ['kind','segments','observations']);
        totals();
        requireValue(record.segments === segments && record.observations === observations, 'archive totals');
        ended = true;
        break;
      }
      default: throw Error('Invalid observation archive: unknown record kind.');
    }
  }

  function finish() {
    requireValue(ended, 'missing end record');
    return {trip, observations};
  }
  return {accept, totals, finish};
}

// Rich metadata can make a legal database page too large for a single file record.
// Split at row boundaries and release each serialized page into a Blob as soon as possible.
function appendBlob(parts, record) {
  if (record.kind !== 'samples') {
    const json = JSON.stringify(record);
    requireValue(json.length <= maxRecordChars, 'segment metadata exceeds the record size limit');
    parts.push(new Blob([json, ',']));
    return;
  }
  const prefix = '{"kind":"samples","rows":[';
  const suffix = ']}';
  let rows = [], length = prefix.length + suffix.length;
  function flush() {
    parts.push(new Blob([prefix, rows.join(','), suffix, ',']));
    rows = [];
    length = prefix.length + suffix.length;
  }
  for (const row of record.rows) {
    const json = JSON.stringify(row);
    requireValue(json.length + prefix.length + suffix.length <= maxRecordChars, 'sample exceeds the record size limit');
    if (rows.length && length + json.length + 1 > maxRecordChars) flush();
    length += json.length + (rows.length ? 1 : 0);
    rows.push(json);
  }
  flush();
}

export async function exportDriveObservations(trip) {
  const check = verifier();
  const parts = ['{"schema":"' + observationArchiveSchema + '","chunks":['];
  await visitObservationRecords(trip, record => {
    check.accept(record);
    appendBlob(parts, record);
  });
  parts.push(JSON.stringify(check.totals()), ']}');
  return {trip, blob:new Blob(parts, {type:'application/json'})};
}

export async function importObservationFile(file,selected,current) {
  const check = verifier();
  let summary, take = !selected, matched=false;
  const added = await stageObservationImport(async append => {
    await readRecords(readFileBlocks(file), observationArchiveSchema, async record => {
      check.accept(record);
      if (selected && record.kind==='segment') {
        take = record.meta.trip===selected.trip && record.meta.segment===selected.segment;
        if (take) matched=true;
      }
      if (take && record.kind !== 'end') await append(record);
      return {added:0};
    }, false, {strictEnvelope:true});
    summary = check.finish();
    if (selected && !matched) throw Error('Delayed observations belong to a different trip or segment.');
  },current);
  return {...summary, added};
}

// Admit only the selected vehicle. Do not send delayed data to the live pose
// setter or the append-only legacy fitter. Partial fields remain absent.
export async function importDelayedObservations(file,selected,current) {
  const prefix = await file.slice(0,4096).text();
  if (/^\s*\{\s*"schema"\s*:\s*"wf\.max\.passapp\.observations\.v1"/.test(prefix))
    return importObservationFile(file,selected,current);
  requireValue(file.size<=maxRecordChars,'delayed chunk size');
  const raw=JSON.parse(await file.text());
  checkJson(raw);
  const {trip,segment,start,samples}=raw;
  if (trip!==selected.trip || segment!==selected.segment)
    throw Error('Delayed observations belong to a different trip or segment.');
  requireValue(raw.schema==='wf.comma.trail.v1' && Array.isArray(samples) && samples.length &&
    samples.length<=MAX_CHUNK_SAMPLES,'choose an observation archive or a Comma trail chunk');
  integer(start,0,maxIndex-samples.length+1,'sample offset');
  const metadata=trailObservationContext(raw);
  const source=typeof raw.source==='string' && raw.source ? raw.source : 'Delayed Comma capture';
  const rows=samples.map((point,i)=>{
    checkPoint(point);
    const fields=['tMs','xMm','yMm','zMm','yawMrad','telemetry'];
    const keep = (value,names)=>Object.fromEntries(names.filter(k=>Object.hasOwn(value,k)).map(k=>[k,value[k]]));
    const evidence={...keep(point,fields),...trailObservationContext(point)};
    if (point.telemetry) evidence.telemetry={...keep(point.telemetry,['speedMmps','pitchMrad','gear','standstill',
      'steeringMdeg','accelMmps2','commandAccelMmps2','brakePressed','gasPressed','preview']),
      ...trailObservationContext(point.telemetry)};
    return {index:start+i,point:evidence,source,metadata};
  });
  const times=rows.map(row=>row.point.tMs);
  const meta={trip,segment,count:rows.length,firstIndex:start,lastIndex:start+rows.length-1,
    firstMs:Math.min(...times),lastMs:Math.max(...times),sources:[source],contexts:[{source,metadata}]};
  const added=await stageObservationImport(async append=>{
    await append({kind:'segment',meta});
    for(let i=0;i<rows.length;i+=maxPage) await append({kind:'samples',rows:rows.slice(i,i+maxPage)});
  },current);
  return {trip,observations:rows.length,added};
}
