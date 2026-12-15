import assert from 'node:assert/strict';
import test from 'node:test';
import {createCommaReplayCatchup} from '../plate/comma-replay-catchup.js';

const trip = 'c1'.repeat(16), replayHash = 'bc'.repeat(32);
const record = (segment, start, count) => ({schema:'wf.comma.trail.v1', trip, segment, start,
  samples:Array.from({length:count}, (_, i) => ({tMs:(start+i)*250, xMm:start+i, yMm:0, zMm:0, yawMrad:0}))});
const receipt = r => ({trip, segment:r.segment, next:r.start+r.samples.length, replayHash, added:r.samples.length});

function device({segments, load, append = async r => receipt(r), rows = []}) {
  const timers = new Map(), requests = [], saved = [], errors = [], live = [];
  let id = 0, time = 0;
  const doc = new EventTarget();
  doc.addEventListener('wf-comma-replay-saved', e => saved.push(e.detail));
  doc.addEventListener('wf-comma-replay-error', e => errors.push(e.detail));
  doc.addEventListener('wf-comma-input', e => live.push(e.detail));
  const browser = {document:doc, setTimeout(fn, delay) { timers.set(++id, {fn, at:time+delay}); return id; },
    clearTimeout(token) { timers.delete(token); }, async fetch(path) {
      const url = new URL(path, 'http://comma'), p = url.searchParams;
      requests.push({path:url.pathname, segment:Number(p.get('segment')), start:Number(p.get('start')), at:time});
      const data = url.pathname.endsWith('/runs') ? {runs:[{trip,segments}],more:false}
        : {chunk:await load(Number(p.get('segment')), Number(p.get('start')))};
      return {ok:true, json:async () => data};
    }};
  const sync = createCommaReplayCatchup(browser, {list:async () => rows, append, now:() => time});
  async function advance() {
    const [key, task] = [...timers].sort((a,b) => a[1].at - b[1].at)[0];
    timers.delete(key); time = task.at; await task.fn();
  }
  async function drain() {
    let n = 0;
    while (timers.size) { assert.ok(++n < 20); await advance(); }
  }
  return {sync, advance, drain, requests, saved, errors, live, timers};
}

test('a late live cursor fits full device chunks, resumes the confirmed prefix and catches missed segments', async () => {
  const counts = [515,1,10];
  const d = device({segments:counts.map((count,segment) => ({count,segment})),
    rows:[{trip,segment:0,next:400}, {trip,segment:2,next:6,replayNext:6,replayHash}],
    load:(segment,start) => record(segment,start,Math.min(512,counts[segment]-start))});
  d.sync.observe({trip, segment:2, next:10});
  for (let i = 0; i < 12; i++) d.sync.observe({trip, segment:2, next:10});
  await d.drain();
  assert.equal(d.requests.filter(r => r.path.endsWith('/runs')).length, 1);
  assert.deepEqual(d.requests.filter(r => r.path.endsWith('/chunk')).map(r => [r.segment,r.start]).sort(),
    [[0,0],[0,512],[1,0],[2,6]]);
  assert.deepEqual(d.saved.map(r => r.next).sort((a,b)=>a-b), [1,10,512,515]);
  assert.equal(d.live.length, 0);
  assert.equal(d.errors.length, 0);
  d.sync.observe({trip, segment:2, next:10});
  assert.equal(d.timers.size, 0);
  counts[2] = 12;
  d.sync.observe({trip, segment:2, next:12});
  await d.drain();
  assert.equal(d.requests.at(-1).start, 10);
  assert.equal(d.requests.filter(r => r.path.endsWith('/runs')).length, 1);
});

test('wrong device offsets and unsuccessful fits back off and retry the identical prefix', async () => {
  let attempt = 0;
  const d = device({segments:[{segment:0,count:12}],
    load:(s,start) => record(s, ++attempt === 1 ? start+1 : start, 12),
    append:async r => attempt === 2 ? {...receipt(r),replayHash:undefined} : receipt(r)});
  d.sync.observe({trip,segment:0,next:12});
  await d.drain();
  const chunks = d.requests.filter(r => r.path.endsWith('/chunk'));
  assert.deepEqual(chunks.map(r => r.start), [0,0,0]);
  assert.ok(chunks[2].at - chunks[1].at >= 3000);
  assert.equal(d.errors.length, 1);
  assert.equal(d.saved.length, 1);
  assert.equal(d.live.length, 0);
});

test('a pause defers work and the final recording index catches the tail after live signal loss', async () => {
  const segments = [{segment:0,count:4}];
  const d = device({segments, load:(s,start) => record(s,start,segments[s].count-start)});
  d.sync.observe({trip,segment:0,next:4});
  d.sync.pause();
  assert.equal(d.timers.size, 0);
  d.sync.resume();
  await d.drain();
  segments[0].count = 9;
  d.sync.settled();
  await d.drain();
  assert.deepEqual(d.saved.map(r => r.next), [4,9]);
  assert.equal(d.requests.at(-1).start, 4);
});

test('a committed tail from a second window advances catch-up exactly once, without requesting saved points again',async()=>{
  const d=device({segments:[{segment:0,count:22}],
    load:(s,start)=>record(s,start,Math.min(4,22-start)),
    append:async r=>r.start===0?{...receipt(r),next:20,replayNext:20}:receipt(r)});
  d.sync.observe({trip,segment:0,next:22});
  await d.drain();
  assert.deepEqual(d.requests.filter(r=>r.path.endsWith('/chunk')).map(r=>r.start),[0,20]);
  assert.deepEqual(d.saved.map(r=>r.next),[20,22]);
  assert.equal(d.live.length,0);
});

test('partial, oversized or damaged replay receipts never skip the missing range',async()=>{
  let attempt=0;
  const d=device({segments:[{segment:0,count:6}],
    rows:[{trip,segment:0,next:2,replayNext:9,replayHash}],
    load:(s,start)=>record(s,start,6-start),
    append:async r=>({...receipt(r),replayNext:[3,7,null,6][attempt++]})});
  d.sync.observe({trip,segment:0,next:6});
  await d.drain();
  assert.deepEqual(d.requests.filter(r=>r.path.endsWith('/chunk')).map(r=>r.start),[0,0,0,0]);
  assert.deepEqual(d.saved.map(r=>r.next),[6]);
  assert.equal(d.errors.length,1);
});
