import test from 'node:test';
import assert from 'node:assert/strict';
import {createReplaySampler, extendReplayPage, fitReplayPage, measureReplayAlignment, prefixReplayPage,
  replayFitLimits, replayPage, verifyReplayContinuation} from '../plate/character-path-replay.js';
import {canonicalJson} from '../local-world/cards/referee/state/canonical-json.js';
import {replayDigest} from '../plate/replay-digest.js';

const point=(tMs,xMm,yMm=0,zMm=0,yawMrad=0)=>({tMs,xMm,yMm,zMm,yawMrad});
function road() {
  // Independent continuous solution at 13 m/s, uphill on a circular bend.
  // Cross both the wrapped heading and several capture-page boundaries.
  const samples=[], radius=26000, initial=2.9;
  let t=107;
  for (let i=0;i<110;i++) {
    const elapsed=(t-107)/1000, yaw=initial+elapsed*.5;
    samples.push(point(t,Math.round(radius*(Math.sin(yaw)-Math.sin(initial))),
      Math.round(radius*(Math.cos(initial)-Math.cos(yaw))),Math.round(13000*.06*elapsed),
      Math.round(Math.atan2(Math.sin(yaw),Math.cos(yaw))*1000)));
    t += [197,253,404,247,319][i%5];
  }
  return samples;
}
const sealAgain=body=>({...body,hash:replayDigest(canonicalJson(body))});

test('calibrated controls reproduce a 3D turn on its irregular source clock without observations',()=>{
  const observed=road();
  const page=fitReplayPage(observed.map(p=>({...p,telemetry:{speedMmps:13000,device:'private'}})));
  const decoded=replayPage(JSON.parse(JSON.stringify(page)));
  assert.equal(page.component.kind,'wf.ground-vehicle.v1');
  assert.deepEqual(page.component.gearLimitsMmps,[1024,4096,16384]);
  assert.equal(page.component.steeringLimitMradps,1024);
  assert.equal(decoded.length,observed.length);
  assert.deepEqual(decoded.map(p=>p.tMs),observed.map(p=>p.tMs));
  const {maximum}=measureReplayAlignment(page,observed);
  for (const key of Object.keys(maximum)) assert.ok(maximum[key]<=replayFitLimits[key]);
  assert.deepEqual(page,fitReplayPage(observed));
  assert.doesNotMatch(JSON.stringify(page),/telemetry|private|yawMrad|xMm/);
  assert.ok(page.inputs.some(([,gear,throttle,steer,,grade])=>gear>0 && throttle>0 && steer && grade));
});

test('streamed extensions preserve command identity and chained states without resetting drift',()=>{
  const observed=road();
  const first=fitReplayPage(observed.slice(0,23));
  const partial=fitReplayPage(observed.slice(23,32),first);
  const middle=extendReplayPage(partial,observed.slice(32,70));
  assert.deepEqual(middle,fitReplayPage(observed.slice(23,70),first));
  assert.deepEqual(prefixReplayPage(middle,9),partial);
  assert.deepEqual(prefixReplayPage(first,1),fitReplayPage([observed[0]]));
  const final=fitReplayPage(observed.slice(70),middle);
  assert.equal(verifyReplayContinuation(first),true);
  assert.equal(verifyReplayContinuation(middle,first),true);
  assert.equal(verifyReplayContinuation(final,middle),true);
  assert.throws(()=>verifyReplayContinuation(final,first),/continue/);
  const joined=[...replayPage(first),...replayPage(middle),...replayPage(final)];
  assert.deepEqual(joined,replayPage(fitReplayPage(observed)));
});

test('forward, braking, standstill and reverse drive an out-and-back with measured closure',()=>{
  const offsets=[0,50,200,450,800,1150,1400,1550,1600,1600,1550,1400,1150,800,450,200,50,3];
  const observed=offsets.map((x,i)=>point(i*100,x,0,Math.round(x/10)));
  const page=fitReplayPage(observed), replay=replayPage(page);
  assert.ok(page.inputs.some(([,gear])=>gear<0));
  assert.deepEqual(replay.at(-1),observed.at(-1));
  assert.notEqual(replay.at(-1).xMm,replay[0].xMm);
  assert.deepEqual(measureReplayAlignment(page,observed).endpointErrorMm,[0,0,0]);
});

test('unsupported paths and discontinuities fail before a replay can be sealed',()=>{
  for (const pair of [[point(0,0),point(250,0,6000)], [point(0,0),point(250,0,0,1000)],
    [point(0,0),point(250,0,0,0,2000)], [point(0,0),point(250,1000000)],
    [point(1,0),point(1,1)], [point(1,0),point(3000,1)],
    [point(0,0),point(250,0),point(500,30000)]])
    assert.throws(()=>fitReplayPage(pair),/alignment|limits|interval/);
});

test('digest, component authority and strict shape are checked before playback',()=>{
  const page=fitReplayPage(road().slice(0,4));
  const altered=structuredClone(page);
  altered.inputs[0][2]--;
  assert.throws(()=>replayPage(altered),/hash/);
  const {hash,...body}=page;
  assert.equal(hash,replayDigest(canonicalJson(body)));
  assert.throws(()=>replayPage(sealAgain({...body,telemetry:[]})),/structure/);
  assert.throws(()=>replayPage(sealAgain({...body,seed:{...body.seed,extra:1}})),/structure/);
  assert.throws(()=>replayPage(sealAgain({...body,component:{...body.component,gearLimitsMmps:[1024]}})),/authority/);
  const savedSingleton=fitReplayPage([point(0,0)]);
  assert.equal(verifyReplayContinuation(fitReplayPage([point(50,50)],savedSingleton),savedSingleton),true);
});

test('seeking inside an input executes its partial acceleration and turn, including across pages',()=>{
  const first=fitReplayPage([point(0,0),point(100,0)]);
  const next=fitReplayPage([point(300,400,40,0,200)],first);
  const sampler=createReplaySampler(next);
  const halfway=sampler.at(200);
  // A chord interpolation would yield (200,20). Bounded acceleration spends
  // the first half of this interval building speed, and the arc steers east.
  assert.ok(halfway.xMm>65 && halfway.xMm<140);
  assert.ok(halfway.yMm<15);
  assert.equal(halfway.yawMrad,100);
  assert.deepEqual(sampler.at(100),replayPage(first).at(-1));
  assert.deepEqual(sampler.at(300.9),sampler.samples[0]);
  next.inputs[0].fill(0);next.seed.x=123456;
  assert.deepEqual(sampler.at(200.8),halfway);
  assert.deepEqual(sampler.at(-1),point(100,0));
  assert.throws(()=>sampler.at(NaN),/seek time/);
});
