import assert from 'node:assert/strict';
import test from 'node:test';
import {acceptsChunk, localPair, receivePairedDrive} from '../plate/comma-trail-panel.js';
import {readDriveObservations} from '../plate/pass-app-observations.js';

test('only the paired local Wi-Fi page and its exact opening window can post a run', () => {
  const pair = '12ab'.repeat(8), opener = {}, origin = 'http://192.168.44.12:12783';
  const fragment = address => '#'+new URLSearchParams({source:address,pair});
  const link = localPair(fragment(origin), opener);
  assert.deepEqual(link, {pair,origin,opener});
  const event = {origin,source:opener,data:{pair,type:'wf.comma.chunk'}};
  assert.equal(acceptsChunk(link,event), true);
  for (const invalid of [{...event,source:{}},{...event,origin:'https://backupstrats.com'},
    {...event,data:{pair,type:'wf.comma.ready'}},{...event,data:{type:'wf.comma.chunk'}}])
    assert.equal(acceptsChunk(link,invalid), false);
  assert.equal(localPair(fragment(origin),null), null);
  for (const address of ['http://example.com:12783','http://8.8.8.8:12783','http://127.0.0.1:12783',
    'http://172.32.0.1:12783','http://192.168.44.12:80','http://user@192.168.44.12:12783',
    'http://192.168.44.12:12783/path','null']) assert.equal(localPair(fragment(address),opener), null);
});

test('a synthetic paired packet retains the handoff clock separately from the capture clock', async () => {
  if (!globalThis.indexedDB) await import('fake-indexeddb/auto');
  const trip = '4f'.repeat(16);
  const point = {tMs:361, xMm:14, yMm:2, zMm:9, yawMrad:40, metadata:{channel:'fixture'}};
  const chunk = {schema:'wf.comma.trail.v1', trip, segment:3, start:9, source:'Fixture sensor',
    samples:[{...point, deviceIdentifier:'unrelated device detail'}]};
  const packet = {type:'wf.comma.chunk', pair:'fixture pairing token', chunk, live:false, observedAtMs:1750000000000,
    sourceLineage:['fixture relay']};
  await assert.rejects(receivePairedDrive(packet), /missing samples/i);
  const [row] = await readDriveObservations(trip, 3, 9, 1);
  assert.deepEqual(row.point, point);
  assert.equal(row.metadata.captureSchema, chunk.schema);
  assert.equal(row.metadata.source, 'Fixture sensor');
  assert.equal(row.metadata.units.tMs, 'ms');
  assert.deepEqual(row.metadata.frame, {scope:'segment', axes:['forward','right','up']});
  assert.deepEqual(row.metadata.handoff, {sourceLineage:['fixture relay'], observedAtMs:packet.observedAtMs, live:false});
  assert.doesNotMatch(JSON.stringify(row), /pairing token|unrelated device detail/);
});
