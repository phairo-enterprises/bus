import test from 'node:test';
import assert from 'node:assert/strict';
import {importTrailFile, importTrailStream} from '../plate/comma-trail-import.js';
import {mergeTrailPages, parseTrailChunk} from '../plate/comma-trail-store.js';

const trip = 'ab'.repeat(16);
const chunk = start => ({schema:'wf.comma.trail.v1', trip, segment:0, start,
  samples:[{tMs:start * 250,xMm:start * 150,yMm:0,zMm:10,yawMrad:0}]});
const begin = '{"schema":"wf.comma.archive.v1","chunks":[';
const archive = chunks => begin + chunks.map(c => JSON.stringify(c)).join(',') + ']}';

function memoryStore() {
  const pages = [];
  let meta;
  return async raw => {
    const c = parseTrailChunk(raw);
    const saved = mergeTrailPages(c, meta, pages);
    meta = saved.meta;
    for (const [offset, values] of saved.writes) pages[offset] = values;
    return {trip, segment:0, next:meta.next, added:saved.added};
  };
}

test('handles every token split, escaped quotes, nested fields and archived retries', async () => {
  const records = [chunk(0), chunk(1)];
  records[0].extra = [{note:'Unicode 🌊, closing delimiters ]} and escapes \\"', details:{key:'{'}}, null];
  const chars = Array.from(archive(records));
  const append = memoryStore();
  assert.deepEqual(await importTrailStream(chars, append), {trip,segment:0,next:2,added:2,chunks:2});
  assert.equal((await importTrailStream(chars, append)).added, 0);
});

test('streamed capture metadata stays attached to the archive that declared the context', async () => {
  const sourceLineage = ['fixture recorder', 'fixture relay'];
  const frame = {axes:['forward', 'right', 'up'], datum:null};
  const file = JSON.stringify({schema:'wf.comma.archive.v1', sourceLineage, frame, chunks:[chunk(0)]});
  await importTrailStream([file], (record, context) => {
    assert.deepEqual(record, chunk(0));
    assert.deepEqual(context, {archive:{sourceLineage, frame}});
    return {added:0};
  });
});

test('commits the validated prefix on truncated, malformed and conflicting records', async () => {
  const first = JSON.stringify(chunk(0)), second = JSON.stringify(chunk(1));
  const conflict = chunk(0);
  conflict.samples[0].xMm++;
  for (const tail of [',' + JSON.stringify(conflict) + ']}', ',{"samples":[', ',{}]}', ',', ',]}', ',{"broken":}]}', ']']) {
    const append = memoryStore();
    await assert.rejects(importTrailStream([begin, first + tail], append), /1 complete chunk is saved/);
    assert.equal((await importTrailStream([begin + first + ',' + second + ']}'], append)).added, 1);
  }
});

test('requires the full archive envelope and refuses trailing records, invalid whitespace and oversized headers', async () => {
  for (const input of [begin + ']}', '{}', begin.slice(0,-1), begin.replace('archive.v1','archive.v2') + '{}]}',
    ' '.repeat(4097) + archive([chunk(0)]), archive([chunk(0)]) + '{}', archive([chunk(0)]) + '\u00a0']) {
    await assert.rejects(importTrailStream([input], memoryStore()));
  }
  assert.deepEqual(await importTrailStream(['\n' + archive([chunk(0)]) + '\r\n'], memoryStore()),
    {trip,segment:0,next:1,added:1,chunks:1});
});

test('enforces the per-record limit on a string split into blocks', async () => {
  const text = 'x'.repeat(64 * 1024);
  function* hugeRecord() {
    yield begin + '{"unknown":"';
    for (let i = 0; i < 257; i++) yield text;
  }
  await assert.rejects(importTrailStream(hugeRecord(), memoryStore()), /record size/);
});

test('large files read bounded slices and never call whole-file text', async () => {
  const file = new Blob([begin, ' '.repeat(1024*1024), 'oops']);
  let reads = 0, largest = 0;
  const observed = {size:file.size, text(){throw Error('unexpected full read');}, slice(start, end) {
    largest = Math.max(largest, end-start); reads++;
    return file.slice(start, end);
  }};
  await assert.rejects(importTrailFile(observed), /Unexpected data/);
  assert.ok(reads > 10);
  assert.ok(largest <= 64*1024);
});
