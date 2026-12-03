import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeTrailPages, parseTrailChunk} from '../plate/comma-trail-store.js';

const trip = 'a123456789abcdef0123456789abcdef';
const sample = i => ({tMs:i * 50, xMm:i * 40, yMm:-i * 10, zMm:i * 2, yawMrad:1571});
const chunk = (start, length) => ({schema:'wf.comma.trail.v1', trip, segment:0, start,
  samples:Array.from({length}, (_, i) => sample(start + i))});

test('ingest retains only the named integer motion fields and detects invalid packets', () => {
  const source = chunk(0, 2);
  source.latitude = 30;
  source.samples[0].device = 'private';
  assert.deepEqual(parseTrailChunk(source), chunk(0, 2));
  for (const bad of [{trip:'A'.repeat(32)}, {start:-1}, {segment:'0'}, {samples:[]},
    {samples:Array(513).fill(sample(0))}, {samples:[sample(1), sample(1)]},
    {samples:[{...sample(0), xMm:0.01}]}, {samples:[{...sample(0), yawMrad:3143}]},
    {samples:[{...sample(0), zMm:null}]}, {samples:Array(1)}])
    assert.throws(() => parseTrailChunk({...source,...bad}));
});

test('segments retain a contiguous immutable prefix across split, overlapping and reordered chunks', () => {
  const boundary = 16;
  const initial = mergeTrailPages(chunk(0, boundary - 1), undefined, []);
  const next = mergeTrailPages(chunk(boundary - 3, 7), initial.meta, [initial.writes.get(0)]);
  assert.equal(next.added, 5);
  assert.equal(initial.writes.get(0).length, boundary - 1);
  assert.equal(next.writes.get(0).length, boundary);
  assert.equal(next.writes.get(1).length, 4);
  assert.equal(next.meta.firstMs, 0);
  assert.equal(next.meta.lastMs, sample(boundary + 3).tMs);
  assert.equal(next.meta.next, boundary + 4);
  const pages = [next.writes.get(0),next.writes.get(1)];
  const retry = mergeTrailPages(chunk(boundary - 2, 4), next.meta, pages);
  assert.equal(retry.added, 0);
  assert.equal(retry.writes.size, 0);
  assert.deepEqual(retry.meta, next.meta);
  const conflict = chunk(boundary - 2, 4);
  conflict.samples[2].xMm++;
  assert.throws(() => mergeTrailPages(conflict, next.meta, pages), /conflicts/);
  assert.throws(() => mergeTrailPages(chunk(next.meta.next + 1, 1), next.meta, [pages[1]]), /missing/);
  const resetTime = chunk(next.meta.next, 1);
  resetTime.samples[0].tMs = 0;
  assert.throws(() => mergeTrailPages(resetTime, next.meta, [pages[1]]), /time/);
});


test('motion channels and recorded geometry survive retries without accepting conflicts or extra fields', () => {
  const source = chunk(0, 1);
  const telemetry = {speedMmps:-1510, pitchMrad:70, gear:'reverse', standstill:false,
    accelMmps2:-20, commandAccelMmps2:-1200, steeringMdeg:2001, brakePressed:false, gasPressed:true,
    preview:{path:[[1,-2,3]],lanes:[[[4,-5,6],[7,8,9]]]}};
  source.samples[0].telemetry = {...telemetry, latitude:33, deviceIdentifier:'private'};
  const clean = parseTrailChunk(source);
  assert.deepEqual(clean.samples[0].telemetry,telemetry);
  source.samples[0].telemetry.preview.path[0][0]++;
  assert.equal(clean.samples[0].telemetry.preview.path[0][0],1);
  const initial = mergeTrailPages(clean,undefined,[]);
  const stored = [initial.writes.get(0)];
  assert.equal(mergeTrailPages(parseTrailChunk(clean),initial.meta,stored).added,0);
  assert.throws(() => mergeTrailPages(parseTrailChunk(source),initial.meta,stored), /conflicts/);
  for (const invalid of [{standstill:0}, {gear:'invalid'}, {speedMmps:1.4}, {pitchMrad:99999}, {commandAccelMmps2:100001}, {commandAccelMmps2:false},
    {preview:{path:Array(17).fill([1,2,3]),lanes:[]}}, {preview:{path:[],lanes:Array(5).fill([])}},
    {preview:{path:[Array(3)],lanes:[]}}, {preview:{path:[],lanes:Array(1)}}]) {
    source.samples[0].telemetry = {...telemetry,...invalid};
    assert.throws(() => parseTrailChunk(source));
  }
});

test('older sensor-only recordings preserve an unknown longitudinal request', () => {
  const old=chunk(0,1);
  old.samples[0].telemetry={speedMmps:100,pitchMrad:0,gear:'drive',standstill:false,brakePressed:true};
  assert.deepEqual(parseTrailChunk(old),old);
  const {meta,writes}=mergeTrailPages(old,undefined,[]);
  const changed=structuredClone(old);changed.samples[0].telemetry.commandAccelMmps2=0;
  assert.throws(()=>mergeTrailPages(parseTrailChunk(changed),meta,[writes.get(0)]),/conflicts/);
});
