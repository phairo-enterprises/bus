import assert from 'node:assert/strict';
import test from 'node:test';
import {replayChainNext, replayChainStart} from '../plate/replay-archive.js';
import {appendReplayPage, appendTrailChunk, importTrailArchive, listTrailSegments,
  readReplayPages, readTrailSamples} from '../plate/comma-trail-store.js';

if (!globalThis.indexedDB) await import('fake-indexeddb/auto');

const request = req => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});
const committed = tx => new Promise((resolve, reject) => {
  tx.oncomplete = resolve;
  tx.onabort = () => reject(tx.error);
});
const point = i => ({
  tMs:100 + 250 * i, xMm:i * 100, yMm:0, zMm:0, yawMrad:0,
  telemetry:{gear:'drive', speedMmps:400, pitchMrad:0, standstill:false, brakePressed:false}
});
const capture = (trip, start, count, segment=0) => ({schema:'wf.comma.trail.v1', trip, segment, start,
  samples:Array.from({length:count}, (_, i) => point(start + i))});
const getRow = async (trip, segment=0) => (await listTrailSegments()).find(row => row.trip === trip && row.segment === segment);

test('IDB capture, concurrent retries, native copies, legacy migration and damaged storage', async () => {
  const legacy = '11'.repeat(16), badLegacy = '22'.repeat(16), live = '33'.repeat(16);
  const native = '44'.repeat(16), split = '55'.repeat(16), atomic = '66'.repeat(16);
  const previous = indexedDB.open('wf-comma-trails', 1);
  previous.onupgradeneeded = () => {
    previous.result.createObjectStore('segments', {keyPath:['trip','segment']});
    previous.result.createObjectStore('pages');
  };
  const old = await request(previous), seed = old.transaction(['segments','pages'], 'readwrite');
  for (const trip of [legacy, badLegacy]) {
    const original = capture(trip, 0, 19).samples;
    if (trip === badLegacy) original[18].xMm = 2_000_000_000;
    seed.objectStore('segments').put({trip,segment:0,next:19,firstMs:original[0].tMs,lastMs:original[18].tMs});
    seed.objectStore('pages').put(original.slice(0,16), [trip,0,0]);
    seed.objectStore('pages').put(original.slice(16), [trip,0,1]);
  }
  await committed(seed);
  old.close();

  assert.equal((await getRow(legacy)).replayHash, undefined);
  const migratedFirst = await readTrailSamples(legacy,0,0,3);
  assert.equal(migratedFirst.length, 3);
  assert.equal((await getRow(legacy)).replayNext,16);
  await assert.rejects(readTrailSamples(badLegacy,0));
  const inspect = await request(indexedDB.open('wf-comma-trails',2));
  const rawPage = (trip, i) => request(inspect.transaction('pages').objectStore('pages').get([trip,0,i]));
  assert.equal((await rawPage(badLegacy,1))[2].xMm,2_000_000_000);
  assert.equal((await rawPage(badLegacy,0))[0].telemetry.gear,'drive');
  assert.equal((await readTrailSamples(badLegacy,0,0,16)).length,16);
  await assert.rejects(readReplayPages(badLegacy,0,16,3));
  assert.equal((await getRow(badLegacy)).replayNext,16);
  assert.equal((await getRow(badLegacy)).alignment.count,16);
  assert.equal((await rawPage(badLegacy,1))[2].xMm,2_000_000_000);

  await appendTrailChunk(capture(live,0,3));
  const repeated = await Promise.all([appendTrailChunk(capture(live,2,19)), appendTrailChunk(capture(live,2,19))]);
  assert.equal(repeated.reduce((total, r) => total + r.added,0),18);
  await appendTrailChunk(capture(live,17,24));
  const originalPages = await readReplayPages(live,0);
  assert.deepEqual(originalPages.map(p => p.start),[0,16,32]);
  const expectedSeal = originalPages.reduce((hash,page) => replayChainNext(hash,page.start,page.artifact.hash),replayChainStart(live,0));
  assert.equal((await getRow(live)).replayHash,expectedSeal);
  await assert.rejects(appendTrailChunk(originalPages[0]));
  await assert.rejects(importTrailArchive(originalPages[0]));
  await assert.rejects(importTrailArchive({schema:'wf.comma.archive.v1',chunks:[originalPages[0]]}));
  assert.ok(originalPages.every(p => !('receipts' in p)));
  const saved = await rawPage(live,0);
  assert.equal(saved.receipts.length, 16);
  assert.ok(saved.receipts.every(value => /^[a-f0-9]{64}$/.test(value)));
  assert.doesNotMatch(JSON.stringify(saved), /telemetry|brakePressed|"preview"/);
  const generated = await readTrailSamples(live,0);
  assert.equal(generated.length,41);
  assert.ok(generated.every((p,i) => p.tMs === point(i).tMs && Math.abs(p.xMm-point(i).xMm) < 100));
  assert.deepEqual(await readTrailSamples(live,0,14,5),generated.slice(14,19));
  const conflict = capture(live,7,1);
  conflict.samples[0].telemetry.gear='park';
  await assert.rejects(appendTrailChunk(conflict), /conflicts/);

  const direct = await appendTrailChunk(capture(split,0,41));
  assert.match(direct.replayHash,/^[a-f0-9]{64}$/);
  assert.deepEqual(direct.alignment,(await getRow(live)).alignment);
  assert.deepEqual([direct.firstMs,direct.lastMs,direct.replayNext],[point(0).tMs,point(40).tMs,41]);
  assert.deepEqual((await readReplayPages(split,0)).map(p => p.artifact),originalPages.map(p => p.artifact));
  await appendTrailChunk(capture(split,0,19,1));
  const migratedPages = await readReplayPages(legacy,0);
  assert.deepEqual(migratedPages.map(p => p.artifact), (await readReplayPages(split,1)).map(p => p.artifact));
  assert.deepEqual((await getRow(legacy)).alignment,(await getRow(split,1)).alignment);

  for (const page of originalPages) await appendReplayPage({...page,trip:native});
  assert.deepEqual(await readTrailSamples(native,0), generated);
  assert.equal((await appendReplayPage({...originalPages[0], trip:native})).added, 0);
  assert.equal((await appendTrailChunk(capture(native,7,20))).added,0);
  assert.equal((await getRow(native)).alignment,null);
  const mixed = '99'.repeat(16);
  await appendTrailChunk(capture(mixed,0,7));
  assert.equal((await getRow(mixed)).alignment.count,7);
  await appendReplayPage({...originalPages[0],trip:mixed});
  await appendTrailChunk(capture(mixed,16,2));
  assert.equal((await getRow(mixed)).alignment,null);
  const foreign = structuredClone(originalPages[0]);
  foreign.artifact.extraTelemetry = point(1).telemetry;
  await assert.rejects(appendReplayPage({...foreign,trip:native}));
  await assert.rejects(appendReplayPage({...originalPages[2],start:16,trip:native}));
  const invalid = capture(atomic,2,3);
  invalid.samples[1].xMm=1_999_999_999;
  await assert.rejects(importTrailArchive({schema:'wf.comma.archive.v1',chunks:[capture(atomic,0,2),invalid]}));
  assert.equal(await getRow(atomic),undefined);

  // Nonzero origin, intermittent lateral error, and a return to the measured
  // start. Check the full residual envelope, including errors before retries.
  const outBack = capture('77'.repeat(16),0,33);
  for (const [i,p] of outBack.samples.entries()) {
    p.xMm = 1430 + (16-Math.abs(16-i))*100;
    p.yMm = 712 + (i%2)*45;
    p.zMm = 20;
  }
  const part = (start,end) => ({...outBack,start,samples:outBack.samples.slice(start,end)});
  await appendTrailChunk(part(0,7));
  await appendTrailChunk(part(4,19));
  const closure = await appendTrailChunk(part(19,33));
  const q = await readTrailSamples(outBack.trip,0);
  const errors = q.map((v,i) => {
    const p = outBack.samples[i];
    return Math.ceil(Math.hypot(v.xMm-p.xMm,v.yMm-p.yMm));
  });
  assert.ok(Math.max(...errors)>0);
  const last = q.at(-1);
  const displacement = [last.xMm-1430,last.yMm-712,last.zMm-20];
  assert.deepEqual(closure.alignment,{count:33,originMm:[1430,712,20],
    maximum:{horizontalMm:Math.max(...errors),verticalMm:0,headingMrad:0},
    endpointErrorMm:displacement,observedDisplacementMm:[0,0,0],replayedDisplacementMm:displacement});
  assert.deepEqual((await appendTrailChunk(part(7,25))).alignment,closure.alignment);
  const portable = await readReplayPages(outBack.trip,0);
  assert.ok(portable.every(page => !JSON.stringify(page).includes('DisplacementMm')));
  assert.deepEqual((await appendReplayPage(portable.at(-1))).alignment,closure.alignment);

  const changed = structuredClone(saved);
  changed.artifact.hash='0'.repeat(64);
  const damage = inspect.transaction('pages','readwrite');
  damage.objectStore('pages').put(changed,[live,0,0]);
  await committed(damage);
  await assert.rejects(readTrailSamples(live,0,0,1), /hash|digest|seal/i);
  inspect.close();
});
