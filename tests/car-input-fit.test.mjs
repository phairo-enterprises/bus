import test from 'node:test';
import assert from 'node:assert/strict';
import {fitCarPath} from '../plate/car-input-fit.js';
import {CAR_MODEL,carPose,createCarState,stepCar} from '../spacetimedb/src/world/car-movement.mjs';

const p=(tMs,xMm,yMm=0,zMm=0,yawMrad=0)=>({tMs,xMm,yMm,zMm,yawMrad});
function play(tape) {
  let s=tape.seed;
  const poses=[carPose(s)];
  for (const [ticks,drive,brake,steer] of tape.runs) for (let i=0;i<ticks;i++) {
    s=stepCar(s,{drive,brake,steer});
    poses.push(carPose(s));
  }
  return poses;
}
function within(fit,points) {
  assert.equal(fit.ok,true,JSON.stringify(fit));
  assert.deepEqual(Object.keys(fit.tape).sort(),['model','runs','seed']);
  assert.equal(fit.tape.model,CAR_MODEL);
  const poses=play(JSON.parse(JSON.stringify(fit.tape)));
  for (const [i,sample] of points.entries()) {
    const precise=(sample.tMs-points[0].tMs)*120/1000;
    const lo=poses[Math.floor(precise)], hi=poses[Math.ceil(precise)], f=precise%1;
    const interpolate=k=>lo[k]+f*(hi[k]-lo[k]);
    const wrap=a=>a-Math.round(a/(Math.PI*2000))*Math.PI*2000;
    assert.ok(Math.hypot(interpolate('xMm')-sample.xMm,interpolate('yMm')-sample.yMm)<=75,`horizontal at ${i}`);
    assert.ok(Math.abs(interpolate('zMm')-sample.zMm)<=50,`vertical at ${i}`);
    assert.ok(Math.abs(wrap(lo.yawMrad+f*wrap(hi.yawMrad-lo.yawMrad)-sample.yawMrad))<=4,`heading at ${i}`);
  }
}

test('constant speed on an irregular clock fits one neutral run from timed positions alone',()=>{
  const points=[0,2,6,24,42,99,201,432,875].map(t=>p(t+7,12*t));
  const fit=fitCarPath(points);
  within(fit,points);
  assert.deepEqual(fit.tape.runs,[[105,0,0,0]]);
  assert.equal(fit.stats.initialSpeedSource,'estimated');
  assert.ok(fit.stats.attempts<=points.length+5);
});

test('a measured bend, grade, braking and reversal replay entirely from seed and held inputs',()=>{
  const seed=createCarState({xMm:0,yMm:0,zMm:50,yawMrad:3100,speedMmps:4500,gradePermille:40});
  const controls=[[24,500,0,510],[48,0,690,375],[48,-1000,0,250],[72,-700,0,-418]];
  const poses=play({seed,runs:controls});
  const points=poses.flatMap((pose,t)=>t%12===0?[{...pose,tMs:11+t*1000/120}]:[]);
  const options={initialSpeedMmps:4500,gradePermille:40};
  const fit=fitCarPath(points,options);
  within(fit,points);
  assert.deepEqual(fit,fitCarPath(points,options));
  assert.ok(fit.tape.runs.some(([,drive,brake,steer])=>(drive||brake)&&steer));
  assert.ok(carPose(seed).yawMrad>3000 && poses.some(s=>s.yawMrad<0));
});

test('independently constructed curved road fits within capture tolerances',()=>{
  const v=12000, curvature=.000051, points=[];
  for (let t=0;t<=1750;t+=125) {
    const yaw=v*t/1000*curvature;
    points.push(p(t,Math.round(Math.sin(yaw)/curvature),Math.round((1-Math.cos(yaw))/curvature),0,Math.round(yaw*1000)));
  }
  within(fitCarPath(points,{initialSpeedMmps:v}),points);
});

test('a sparse lane change with equal endpoint headings requires two different steering inputs',()=>{
  const speed=11000, seed=createCarState({xMm:0,yMm:0,zMm:0,yawMrad:0,speedMmps:speed});
  const segment=play({seed,runs:[[30,0,0,350],[30,0,0,-350]]});
  const points=[{...segment[0],tMs:0},{...segment[60],tMs:500}];
  const fit=fitCarPath(points,{initialSpeedMmps:speed});
  within(fit,points);
  assert.equal(fit.stats.splitIntervals,1);
  assert.ok(fit.tape.runs[0][3]>0 && fit.tape.runs.at(-1)[3]<0);
});

test('signed speed hints and a changing grade influence proposals without entering command runs',()=>{
  const speed=12000, seed=createCarState({xMm:0,yMm:0,zMm:0,yawMrad:0,speedMmps:speed,gradeChangePer100m:100});
  const segment=play({seed,runs:[[120,150,0,26],[120,0,500,-19],[120,-400,0,65]]});
  const points=segment.flatMap((pose,i)=>i%15===0?[{...pose,tMs:i*1000/120}]:[]);
  const fit=fitCarPath(points,{gradeChangePer100m:100});
  within(fit,points);
  assert.equal(fit.tape.seed.gradeChangePer100m,100);
  assert.ok(fit.tape.runs.every(run=>run.length===4));
  assert.equal(fitCarPath(points,{gradeChangePer100m:101}).reason,'unsupported-grade-change');
});

test('coordinate-boundary candidates and long gaps yield structured failures',()=>{
  const nearEdge=[p(0,2147483647),p(100,2147483647)];
  const fit=fitCarPath(nearEdge,{initialSpeedMmps:40000});
  assert.equal(fit.reason,'segment-coordinate-range');
  assert.ok(fit.stats.simulatedTicks>0);
  assert.equal(fitCarPath([p(0,0),p(70000,0)]).reason,'observation-gap');
});

test('reported gaps, elevation and unreachable lateral jumps cannot yield a publishable tape',()=>{
  for (const [points,reason] of [
    [[p(0,0),p(1300,0)],'observation-gap'],
    [[p(0,0),p(50,0,0,51)],'unsupported-elevation'],
    [[p(0,0),p(50,0,2000)],'fit-residual'],
    [[p(0,0),p(100,0,0,0,500)],'fit-residual'],
    [[p(10,0),p(10,0)],'observation-gap'],
    [[p(0,0),p(10,NaN)],'invalid-observation'],
  ]) {
    const fit=fitCarPath(points,{initialSpeedMmps:0});
    assert.equal(fit.reason,reason);
    assert.equal(fit.ok,false);
    assert.equal(fit.tape,undefined);
  }
  assert.equal(fitCarPath([p(0,0),p(50,0)],{gradePermille:301}).reason,'unsupported-grade');
  assert.equal(fitCarPath([p(0,0),p(50,0)],{tolerances:{headingMrad:-1}}).reason,'invalid-tolerance');
});
