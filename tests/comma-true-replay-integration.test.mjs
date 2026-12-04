import assert from 'node:assert/strict';
import test from 'node:test';
import {exportDriveReplay} from '../plate/comma-replay-archive.js';
import {importTrailFile} from '../plate/comma-trail-import.js';
import {loadDrivingReplay} from '../plate/comma-trail-panel.js';
import {listTrailSegments, readReplayPages, readTrailSamples} from '../plate/comma-trail-store.js';
import {createTrailPlayback} from '../plate/comma-trail-view.js';

if (typeof globalThis.indexedDB === 'undefined') await import('fake-indexeddb/auto');
const trip = 'bc'.repeat(16);
const jsonFile = value => new Blob([JSON.stringify(value)], {type:'application/json'});

function samples(count, stride) {
  return Array.from({length:count}, (_, index) => ({
    tMs:index * 250, xMm:index * stride, yMm:0, zMm:0, yawMrad:0,
    telemetry:{speedMmps:stride * 4, pitchMrad:0, gear:stride < 0 ? 'reverse' : 'drive',
      standstill:false, gasPressed:false, steeringMdeg:5, preview:{path:[[1000,0,0]], lanes:[]}}
  }));
}

function chunk(segment, start, samples) {
  return {schema:'wf.comma.trail.v1', trip, segment, start, samples};
}

function clearPhoneStorage() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase('wf-comma-trails');
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(Error('Active driving store ignored a version change.'));
  });
}

function displayedSamples(recording, segment) {
  const player = createTrailPlayback();
  player.receive({trip, segment, ...recording, live:false, append:false}, 0);
  return recording.samples.map(point => {
    player.seek(point.tMs);
    const frame = player.frame(0);
    return [frame.car.xMm, frame.car.yMm, frame.car.zMm, frame.car.yaw];
  });
}

test('a device capture survives native export, empty-phone import and replay, including negative speed and independent origins', async t => {
  t.mock.getter(globalThis, 'crypto', () => undefined);
  const forward = samples(38, 1250), reverse = samples(9, -500);
  const departure = [0,0,625,1875].map((xMm, i) => ({tMs:i*250, xMm, yMm:0, zMm:0, yawMrad:0}));
  const source = jsonFile({schema:'wf.comma.archive.v1', chunks:[
    chunk(0, 0, forward.slice(0, 11)), chunk(0, 9, forward.slice(9)), chunk(1, 0, reverse), chunk(2, 0, departure)
  ]});
  const count = forward.length + reverse.length + departure.length;
  const first = await importTrailFile(source);
  assert.equal(first.added, count);
  assert.equal((await importTrailFile(source)).added, 0);
  const rows = await listTrailSegments();
  assert.equal(rows.length, 3);
  const {blob, hash} = await exportDriveReplay(rows, readReplayPages);
  assert.match(hash, /^[0-9a-f]{64}$/);
  const data = await blob.text();
  const archive = JSON.parse(data);
  assert.equal(archive.schema, 'wf.max.replay.archive.v1');
  assert.ok(data.includes(hash));
  assert.doesNotMatch(data, /"(?:telemetry|steeringMdeg|gasPressed|preview)"\s*:/);
  assert.doesNotMatch(data, /"samples"\s*:\s*\[/);

  await clearPhoneStorage();
  assert.deepEqual(await listTrailSegments(), []);
  // A damaged page, an omitted page, a missing seal and a truncated file must
  // all leave the target empty, including data from the first valid segment.
  const tampered = structuredClone(archive);
  const page = tampered.chunks.find(record => record.artifact);
  assert.ok(page, 'export contains movement pages');
  page.artifact.hash = '0'.repeat(64);
  const missingPage = structuredClone(archive);
  missingPage.chunks.splice(1, 1);
  const missingSeal = structuredClone(archive);
  missingSeal.chunks.pop();
  const badSeal = structuredClone(archive);
  badSeal.chunks.at(-1).hash = '0'.repeat(64);
  // Whitespace before the final brace takes the same valid document through
  // the multi-hour importer's bounded reads without fabricating extra records.
  const largeFile = value => new Blob([JSON.stringify(value).slice(0, -1), ' '.repeat(1024 * 1024), '}']);
  for (const file of [jsonFile(tampered), jsonFile(missingPage), jsonFile(missingSeal),
    blob.slice(0, -1), largeFile(badSeal)]) {
    await assert.rejects(importTrailFile(file));
    assert.deepEqual(await listTrailSegments(), []);
  }

  const imported = await importTrailFile(largeFile(archive));
  assert.equal(imported.added, count);
  assert.equal(imported.driveHash, hash);
  const retry = await importTrailFile(blob);
  assert.equal(retry.added, 0);
  assert.equal(retry.driveHash, hash);
  const restored = await listTrailSegments();
  assert.deepEqual(restored.map(row => row.replayHash), rows.map(row => row.replayHash));
  const again = await exportDriveReplay(restored, readReplayPages);
  assert.equal(again.hash, hash);
  assert.equal(await again.blob.text(), data);

  for (const [segment, target] of [forward, reverse, departure].entries()) {
    const generated = await readTrailSamples(trip, segment);
    assert.equal(generated.length, target.length);
    assert.deepEqual(generated.map(row => row.tMs), target.map(row => row.tMs));
    const recording = await loadDrivingReplay(trip, segment, 0, target.length, readReplayPages);
    const display = displayedSamples(recording, segment);
    for (const [index, [forwardMm, rightMm, upMm, yaw]] of display.entries()) {
      assert.ok(Math.hypot(forwardMm - target[index].xMm, rightMm) <= 75, `segment ${segment} sample ${index}`);
      assert.ok(Math.abs(upMm) <= 50 && Math.abs(yaw) <= 0.004);
    }
  }

  // At 250 ms the car is stopped. The fitted governor then accelerates by
  // 20 mm/s each millisecond. At 375 ms the integral is 157.5 mm. Endpoint
  // interpolation would incorrectly place the car at 312.5 mm.
  const recording = await loadDrivingReplay(trip, 2, 0, departure.length, readReplayPages);
  const player = createTrailPlayback();
  player.receive({trip, segment:2, ...recording, live:false, append:false}, 0);
  player.seek(375);
  const middle = player.frame(0).car;
  assert.ok(Math.abs(middle.xMm - 157.5) <= 1, `native accelerating pose at 375 ms: ${middle.xMm} mm`);
});
