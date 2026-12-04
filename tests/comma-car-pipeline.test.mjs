import test from 'node:test';
import assert from 'node:assert/strict';
import {liveCarWindow,measuredCarPoint,fitCaptureClip,fitMeasuredClip} from '../plate/comma-car-fit.js';
import {playCarInputs} from '../plate/comma-car-panel.js';
import {carReplay} from '../spacetimedb/src/car-replay-service.mjs';
import {createSpacetimeWorld} from '../plate/spacetime-world.js';

const trip='c0'.repeat(16);
const p=(t,x,y=0,z=0)=>({tMs:t,xMm:x,yMm:y,zMm:z,yawMrad:0});
const chunk=(segment,start,samples)=>({schema:'wf.comma.trail.v1',trip,segment,start,samples});
const file=value=>new Blob([JSON.stringify(value)]);
const archive=(...chunks)=>file({schema:'wf.comma.archive.v1',chunks});

test('measured clip uses original capture positions, one origin, signed horizontal speed and a bounded interval',async()=>{
  const telemetry={speedMmps:-4000,pitchMrad:100,gear:'reverse',standstill:false};
  const first=measuredCarPoint({...p(0,0),telemetry});
  assert.equal(first.speedMmps,-3980);assert.equal(first.gradePermille,100);
  assert.equal(measuredCarPoint(p(0,0)).speedMmps,undefined);
  const a=chunk(1,0,[p(500,0),p(750,2500)]), b=chunk(1,2,[p(1000,5000),p(1250,7500)]);
  const r=await fitCaptureClip(archive(chunk(0,0,[p(0,0)]),a,b),1,250,500);
  assert.equal(r.ok,true);assert.equal(r.startMs,750);
  assert.equal(r.endMs,1250);assert.equal(r.stats.observations,3);
  const {receipt}=playCarInputs(JSON.parse(JSON.stringify(r.tape)));
  assert.equal(receipt.ticks,60);assert.equal(receipt.end.xMm,7500);
  assert.deepEqual((await fitCaptureClip(file(a),1,0,250)).ok,true);
  await assert.rejects(fitCaptureClip(archive(a,{...b,start:3}),1,0,500),/offset/);
  await assert.rejects(fitCaptureClip(archive(a),0,0,250),/two original/);
});

test('live overlap is deduplicated and channel loss starts a new clip',()=>{
  const window=liveCarWindow();
  window.add(chunk(0,7,[p(0,0),p(250,2500)]));
  window.add(chunk(0,8,[p(250,2500),p(500,5000)]));
  assert.equal(window.read().length,3);
  window.add(chunk(0,12,[p(1500,15000)]));
  assert.equal(window.read().length,1);
  window.add(chunk(1,0,[p(2000,0)]));
  assert.deepEqual(window.read(),[p(2000,0)]);
  assert.equal(fitMeasuredClip(window.read()).ok,false);
});

test('browser transport sends only a fitted tape and fresh playback recovers the server result',async()=>{
  const fit=fitMeasuredClip([p(0,0),p(250,1000),p(500,2000)]);
  assert.equal(fit.ok,true);
  const rows=new Map(),calls=[];
  const table={owner:{find:who=>rows.get(who),update:row=>rows.set(row.owner,row)},insert:row=>rows.set(row.owner,row)};
  const storage=new Map();
  const browser={location:new URL('http://127.0.0.1:3181'),setTimeout,clearTimeout,crypto:globalThis.crypto,
    localStorage:{setItem:(k,v)=>storage.set(k,v),getItem:k=>storage.get(k)},
    async fetch(url,init) {
      if (url.endsWith('/v1/identity')) return Response.json({token:'anonymous-game-token'});
      assert.match(url,/\/call\/world_car_replay$/);
      assert.equal(init.headers.Authorization,'Bearer anonymous-game-token');
      const args=JSON.parse(init.body);calls.push(args);
      return Response.json(JSON.stringify(carReplay({sender:'player',db:{worldCarReplay:table}},...args)));
    }};
  const store=await createSpacetimeWorld(browser).carReplayStore();
  const saved=await store.save('0',fit.tape);
  const fresh=await (await createSpacetimeWorld(browser).carReplayStore()).read();
  const played=playCarInputs(fresh.tape);
  assert.deepEqual(played.receipt,{ticks:saved.ticks,end:saved.end});
  assert.deepEqual(Object.keys(JSON.parse(calls[0][1])).sort(),['model','runs','seed']);
  assert.equal(played.samples.length,saved.ticks+1);
});
