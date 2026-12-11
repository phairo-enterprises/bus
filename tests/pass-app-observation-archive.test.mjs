import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import 'fake-indexeddb/auto';
import {forceCloseDatabase, IDBFactory} from 'fake-indexeddb';
import {appendTrailChunk, listTrailSegments} from '../plate/comma-trail-store.js';
import {importDrivingFile} from '../plate/comma-replay-client.js';
import {exportDriveObservations} from '../plate/pass-app-observation-archive.js';
import {listDriveObservations, readDriveObservations, retainDriveObservations} from '../plate/pass-app-observations.js';

const fixtureFile = new URL('./fixtures/passapp-raw-only-synthetic.json', import.meta.url);
const trip = 'f1'.repeat(16);
const otherTrip = 'f2'.repeat(16);
const primary = 'Synthetic fixture / primary recorder';
const correction = 'Synthetic fixture / second recorder';
const witness = 'Synthetic fixture / independent copy';
const sparseIndex = 65538;
const point = (tMs, xMm) => ({tMs, xMm, yMm:-15, zMm:22, yawMrad:-3});
const first = {...point(100, 10), telemetry:{gear:'drive', speedMmps:500, pitchMrad:2, standstill:false, gasPressed:false}};
const original = point(200, 1000010);
const competing = point(201, 999995);
const far = point(503, -44);
const isolated = {tMs:40, xMm:211, yMm:7};
const metadata = {
  units:{time:'ms', distance:'mm', heading:'mrad'},
  frame:{axes:['forward', 'right', 'up'], verticalDatum:null},
  segmentMetadata:{label:'Synthetic gap and conflicting report', clockOrigin:'fixture clock A'}
};
const altMetadata = {
  ...metadata, segmentMetadata:{...metadata.segmentMetadata, clockOrigin:'fixture clock B'}
};
const chunk = (segment, start, samples, fields = {}) => ({schema:'wf.comma.trail.v1', trip, segment, start, samples, ...fields});
const file = value => new Blob([JSON.stringify(value)], {type:'application/json'});

async function captureFixture() {
  // The higher segment has an independent clock and unknown altitude and heading.
  await retainDriveObservations([chunk(7, 9, [isolated])], primary);
  await assert.rejects(appendTrailChunk(chunk(2, sparseIndex, [far], metadata), primary), /missing samples/i);
  await assert.rejects(appendTrailChunk(chunk(2, 0, [first, original], metadata), primary), /travel limits|alignment/i);
  await assert.rejects(appendTrailChunk(chunk(2, 1, [competing], altMetadata), correction), /missing samples/i);
  await assert.rejects(appendTrailChunk(chunk(2, 1, [competing], altMetadata), witness), /missing samples/i);
  assert.deepEqual(await listTrailSegments(), []);
  return (await exportDriveObservations(trip)).blob;
}

// Close the real connections used by production modules before switching origins or reopening.
class TestDevice extends IDBFactory {
  connections = new Set();
  open(...args) {
    const request = super.open(...args);
    if (['max.passapp.observations', 'wf-comma-trails'].includes(args[0]))
      request.addEventListener('success', () => this.connections.add(request.result));
    return request;
  }
  async closeConnections() {
    const closing = [...this.connections].map(db => new Promise(resolve => {
      db.addEventListener('close', resolve, {once:true});
      forceCloseDatabase(db);
    }));
    this.connections.clear();
    await Promise.all(closing);
  }
}

async function readSegment(trip, segment) {
  const [meta] = (await listDriveObservations()).filter(row => row.trip === trip && row.segment === segment);
  const rows = await readDriveObservations(trip, segment, 0, 10);
  if (meta.lastIndex >= 10) rows.push(...await readDriveObservations(trip, segment, meta.lastIndex, 1));
  return {meta, rows};
}

// A long drive file must be consumed through bounded Blob slices. Exercise the trailing
// validation after the first block, including an early row capable of changing a saved drive.
function longFile(value, truncated = false) {
  const text = JSON.stringify(value);
  return new class extends Blob {
    text() { throw Error('Whole-file text read'); }
    arrayBuffer() { throw Error('Whole-file byte read'); }
    slice(start, end) {
      assert.ok(end - start <= 1024 * 1024, 'bounded import slice');
      return super.slice(start, end);
    }
  }([text.slice(0, -1), ' '.repeat(1024 * 1024), truncated ? '' : '}']);
}

test('raw-only fixture exports, imports on an empty device, reopens, and survives retries and rejected files', async t => {
  t.mock.getter(globalThis, 'crypto', () => undefined);
  const source = globalThis.indexedDB = new TestDevice();
  t.after(() => source.closeConnections());
  const capture = await captureFixture();
  const archived = JSON.parse(await capture.text());
  const committedFixture = await readFile(fixtureFile, 'utf8');
  assert.deepEqual(JSON.parse(committedFixture), archived);
  assert.equal(archived.schema, 'wf.max.passapp.observations.v1');
  assert.deepEqual(archived.chunks.filter(c => c.kind === 'segment').map(c => c.meta.segment), [2, 7]);
  assert.deepEqual(archived.chunks.filter(c => c.kind === 'samples').flatMap(c => c.rows.map(r => r.index)),
    [0, 1, sparseIndex, 9]);
  assert.doesNotMatch(committedFixture, /"(artifact|selectedFit|predicted|inputs)"\s*:/);
  const before = await Promise.all([readSegment(trip, 2), readSegment(trip, 7)]);
  const [{meta, rows}] = before;
  assert.deepEqual([meta.count, meta.firstIndex, meta.lastIndex, meta.firstMs, meta.lastMs],
    [3, 0, sparseIndex, 100, 503]);
  assert.deepEqual(rows.map(r => r.index), [0, 1, sparseIndex]);
  assert.deepEqual(rows.map(r => r.point), [first, original, far]);
  assert.equal(rows[1].source, primary);
  for (const field of ['units', 'frame', 'segmentMetadata'])
    assert.deepEqual(rows[1].metadata[field], metadata[field]);
  const [alternative] = rows[1].alternatives;
  assert.equal(rows[1].alternatives.length, 1);
  assert.deepEqual(alternative.point, competing);
  assert.equal(alternative.source, correction);
  assert.deepEqual(alternative.metadata.segmentMetadata, altMetadata.segmentMetadata);
  assert.deepEqual(alternative.corroborations.map(c => c.source), [witness]);
  assert.deepEqual(before[1].rows.map(r => [r.index, r.point]), [[9, isolated]]);

  await source.closeConnections();
  const destination = globalThis.indexedDB = new TestDevice();
  t.after(() => destination.closeConnections());
  assert.deepEqual(await listDriveObservations(), []);
  const accepted = await importDrivingFile(new Blob([committedFixture]));
  assert.deepEqual([accepted.trip, accepted.added, accepted.observations], [trip, 4, 4]);
  await destination.closeConnections();
  assert.deepEqual(await Promise.all([readSegment(trip, 2), readSegment(trip, 7)]), before);
  assert.deepEqual(await listTrailSegments(), []);
  assert.deepEqual(JSON.parse(await (await exportDriveObservations(trip)).blob.text()), archived);

  // Put a second, usable fitted drive on the destination before the duplicate and invalid imports.
  await appendTrailChunk(chunk(0, 0, [point(40, 5)], {trip:otherTrip}), primary);
  const unrelated = await readSegment(otherTrip, 0);
  const fitted = await listTrailSegments();
  assert.deepEqual(fitted.map(r => r.trip), [otherTrip]);
  assert.equal((await importDrivingFile(longFile(archived))).added, 0);

  const changed = structuredClone(archived);
  changed.chunks.find(c => c.kind === 'samples').rows[0].point.xMm++;
  const badEnd = structuredClone(changed);
  badEnd.chunks.at(-1).observations++;
  const wrongIndex = structuredClone(changed);
  wrongIndex.chunks.findLast(c => c.kind === 'samples').rows.at(-1).index = -1;
  for (const damaged of [file(badEnd), file(wrongIndex), longFile(changed, true)]) {
    await assert.rejects(importDrivingFile(damaged));
    assert.deepEqual(await Promise.all([readSegment(trip, 2), readSegment(trip, 7)]), before);
    assert.deepEqual(await readSegment(otherTrip, 0), unrelated);
    assert.deepEqual(await listTrailSegments(), fitted);
  }
  await destination.closeConnections();
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase('wf-comma-trails');
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
  });
  assert.deepEqual(await listTrailSegments(), []);
  assert.deepEqual(await Promise.all([readSegment(trip, 2), readSegment(trip, 7)]), before);
  assert.deepEqual(await readSegment(otherTrip, 0), unrelated);
  await destination.closeConnections();
});

test('a long raw segment exports bounded sample pages for the selected trip', async t => {
  const device = globalThis.indexedDB = new TestDevice();
  t.after(() => device.closeConnections());
  const selected = chunk(3, 1, [], {trip:'f3'.repeat(16)});
  const samples = Array.from({length:1100}, (_, i) => point(500 + i, 200 + i));
  for (let i = 0; i < samples.length; i += 512) {
    await assert.rejects(appendTrailChunk({...selected, start:i + 1, samples:samples.slice(i, i + 512)}, primary),
      /missing samples/i);
  }
  await appendTrailChunk(chunk(1, 0, [point(10, 1)], {trip:otherTrip}), primary);
  const getAll = IDBObjectStore.prototype.getAll;
  t.mock.method(IDBObjectStore.prototype, 'getAll', function(query, count) {
    if (['samples', 'segments'].includes(this.name)) {
      assert.equal(query?.lower?.[0], selected.trip, 'read begins in the selected drive');
      assert.equal(query?.upper?.[0], selected.trip, 'read ends in the selected drive');
      if (this.name === 'samples') {
        const window = query.upper[2] - query.lower[2] + 1;
        assert.ok((count > 0 && count <= 512) || window <= 512, 'bounded sample read');
      }
    }
    return getAll.call(this, query, count);
  });
  const {blob} = await exportDriveObservations(selected.trip);
  const {chunks} = JSON.parse(await blob.text());
  const pages = chunks.filter(c => c.kind === 'samples');
  assert.ok(pages.length > 1);
  assert.deepEqual(pages.flatMap(page => page.rows.map(row => [row.index, row.point])),
    samples.map((p, i) => [i + 1, p]));
  assert.deepEqual(chunks.filter(c => c.kind === 'segment').map(c => c.meta.trip), [selected.trip]);
  await device.closeConnections();
});

test('an occupied version-one store rolls back a promotion failure and merges each source on retry', async t => {
  const device = globalThis.indexedDB = new TestDevice();
  t.after(() => device.closeConnections());
  const legacySource = 'Synthetic fixture / version-one recorder';
  const legacyWitness = 'Synthetic fixture / version-one witness';
  const oldFirst = point(198, 17);
  const extra = point(350, 91);
  const reordered = Object.fromEntries(Object.entries(competing).reverse());
  // Version one could record key-order differences as competing reports.
  const extraRow = {index:2, point:extra, source:legacySource,
    alternatives:[{point:Object.fromEntries(Object.entries(extra).reverse()), source:legacyWitness}]};
  // Seed the original on-disk layout before any version-two module opens the database.
  const open = device.open('max.passapp.observations', 1);
  open.onupgradeneeded = () => {
    open.result.createObjectStore('segments', {keyPath:['trip', 'segment']});
    open.result.createObjectStore('samples');
  };
  const previous = await new Promise((resolve, reject) => {
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  const tx = previous.transaction(['segments', 'samples'], 'readwrite');
  tx.objectStore('segments').put({trip, segment:2, count:2, firstIndex:1, lastIndex:2,
    firstMs:198, lastMs:350, sources:[legacySource, legacyWitness], legacyTag:'version-one fixture'});
  const rows = tx.objectStore('samples');
  rows.put({index:1, point:oldFirst, source:legacySource,
    alternatives:[{point:reordered, source:legacyWitness}]}, [trip, 2, 1]);
  rows.put(extraRow, [trip, 2, 2]);
  await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onabort = () => reject(tx.error); });
  previous.close();

  const archive = new Blob([await readFile(fixtureFile)]);
  const put = IDBObjectStore.prototype.put;
  const failure = t.mock.method(IDBObjectStore.prototype, 'put', function(value, key) {
    if (this.name === 'samples' && key?.[0] === trip && key[1] === 7)
      throw new DOMException('Synthetic fixture quota interruption', 'QuotaExceededError');
    return put.apply(this, arguments);
  });
  // The real importer performs the database upgrade. The injected failure occurs while
  // promoting the second segment, after writes to the occupied first segment.
  await assert.rejects(importDrivingFile(archive), /fixture quota interruption/);
  failure.mock.restore();
  assert.deepEqual((await listDriveObservations()).map(s => [s.segment, s.count]), [[2, 2]]);
  const afterAbort = await readSegment(trip, 2);
  assert.deepEqual(afterAbort.rows, [
    {index:1, point:oldFirst, source:legacySource, alternatives:[{point:reordered, source:legacyWitness}]},
    extraRow
  ]);
  const [firstReceipt, secondReceipt] = await Promise.all([importDrivingFile(archive), importDrivingFile(archive)]);
  assert.deepEqual([firstReceipt.added, secondReceipt.added].sort(), [0, 3]);
  const merged = await readSegment(trip, 2);
  assert.equal(merged.meta.legacyTag, 'version-one fixture');
  assert.deepEqual(merged.meta.metadataEvidence,
    [{sources:[legacySource, legacyWitness], metadata:{legacyTag:'version-one fixture'}}]);
  assert.equal(merged.meta.count, 4);
  assert.deepEqual(merged.rows.map(r => [r.index, r.point]), [[0, first], [1, oldFirst], [2, extra], [sparseIndex, far]]);
  const overlapping = merged.rows[1];
  assert.equal(overlapping.source, legacySource);
  assert.equal(overlapping.alternatives.length, 2);
  const [priorAlternative, archivedPrimary] = overlapping.alternatives;
  assert.deepEqual(priorAlternative.point, competing);
  assert.equal(priorAlternative.source, legacyWitness);
  assert.deepEqual(priorAlternative.corroborations.map(c => c.source), [correction, witness]);
  assert.deepEqual(priorAlternative.corroborations.map(c => c.metadata.segmentMetadata), [altMetadata.segmentMetadata, altMetadata.segmentMetadata]);
  assert.deepEqual(archivedPrimary.point, original);
  assert.equal(archivedPrimary.source, primary);
  assert.deepEqual(archivedPrimary.metadata.segmentMetadata, metadata.segmentMetadata);
  const snapshot = JSON.parse(await (await exportDriveObservations(trip)).blob.text());
  assert.equal((await importDrivingFile(file(snapshot))).added, 0);
  assert.equal((await importDrivingFile(archive)).added, 0);
  await device.closeConnections();
  assert.deepEqual(JSON.parse(await (await exportDriveObservations(trip)).blob.text()), snapshot);
  await device.closeConnections();
});
