import assert from 'node:assert/strict';
import test from 'node:test';
import {MOVEMENT_COMPONENTS, PLATE_HZ, PLATE_SCALE, WORLD_DASH_SPEED,
  compileMovement, gravyReplayPlan, spawnPlateBody, stepPlateBody} from '../plate/plate-movement.js';

const plan=compileMovement(MOVEMENT_COMPONENTS.gravy);
const skills={groundDash:true,airDash:true,groundJump:true,airJump:true};
const scale=PLATE_SCALE,half=100000,floor=430;
const right={right:true},left={left:true},forward={forward:true},dash={...right,dash:true};
const court={
  id:'backup-strats',campaign:'World’s Fastest',platforms:[[-half,floor,2*half]],
  space:{floor,spawnZ:0,minX:-half,minZ:-half,maxZ:half,radius:16,solids:[],
    gravityFluid:{bottom:floor},
    plates:[{id:'backup-strats',minX:-half,maxX:half,minZ:-half,maxZ:half,floor,thickness:12}]}
};

// Observe each resolved sweep rather than inferring physical speed from gear labels.
function fixture(map=court,component=plan) {
  const body=spawnPlateBody(500,floor,map);
  function tick(input) {
    const x=body.x;
    stepPlateBody(body,input,component,map,half*scale,skills);
    assert.ok(body.grounded && body.y===floor*scale);
    return {dx:body.x-x,dz:body.vz,gear:body.motion?.gear??1,speed:body.motion?.speed??0,
      spin:body.motion?.spinTravel??0,dashTicks:body.dashTicks,x:body.x};
  }
  const run=(input,ticks)=>Array.from({length:ticks},()=>tick(input));
  return {tick,run};
}

test('World Gravy builds through four gears and crawl holds first until release',()=>{
  const {run}=fixture();
  const straight=run(right,2*PLATE_HZ);
  assert.deepEqual([...new Set(straight.filter(s=>s.dx>0).map(s=>s.gear))],[1,2,3,4]);
  const crawl=run({...right,crawl:true},2*PLATE_HZ);
  assert.ok(crawl.every(s=>s.gear===1 && s.dx>0 && s.dx<scale));
  assert.equal(run(right,2*PLATE_HZ).at(-1).gear,4);
});

test('second-gear reversal reaches rest before relaunching faster than a fresh start',()=>{
  const {tick,run}=fixture();
  const start=[];
  while(start.length<PLATE_HZ && start.at(-1)?.gear!==2)start.push(tick(right));
  assert.equal(start.at(-1).gear,2);
  const reverse=run(left,PLATE_HZ);
  const stopped=reverse.findIndex(s=>s.dx===0);
  const back=reverse.findIndex(s=>s.dx<0);
  assert.ok(stopped>=0 && back>stopped);
  assert.equal(reverse[stopped].speed,0);
  assert.equal(reverse[back].gear,2);
  assert.ok(-reverse[back].dx>start.find(s=>s.dx>0).dx);
});

test('releasing in third settles through a lower gear and comes to rest',()=>{
  const {tick,run}=fixture();
  let approach;
  for(let t=0;t<PLATE_HZ && approach?.gear!==3;t++)approach=tick(right);
  assert.equal(approach.gear,3);
  const released=run({},PLATE_HZ);
  const settling=released.find(s=>s.speed<approach.speed);
  assert.ok(settling.dx>0 && settling.gear===2);
  assert.equal(released.at(-1).dx,0);
  assert.equal(released.at(-1).gear,1);
});

test('neutral coasts through the last pixels while an opposed direction still brakes promptly',()=>{
  for(const [ticks,gear] of [[16,2],[48,3],[160,4]]){
    const cruise=fixture(),brake=fixture();
    const approach=cruise.run(right,ticks).at(-1);
    assert.equal(approach.gear,gear);
    brake.run(right,ticks);
    const coast=cruise.run({},PLATE_HZ),reverse=brake.run(left,PLATE_HZ);
    const stop=coast.findIndex(s=>!s.dx),braked=reverse.findIndex(s=>s.dx<=0);
    assert.ok(braked>=0 && braked<=12 && stop>2*braked && stop<PLATE_HZ);
    assert.ok(coast.slice(stop).every(s=>!s.dx && !s.speed && s.gear===1));
    // No sudden drop from high third to the second-gear ceiling, or from
    // fourth to a standstill. Neutral spends at most one crawl near rest.
    for(const [i,s] of coast.entries()){
      const prior=i?coast[i-1]:approach;
      assert.ok(prior.speed-s.speed<=Math.max(6,Math.ceil(prior.speed/10)));
    }
    if(gear===4){
      assert.ok(coast[stop].x-approach.x>2*32*scale);
      assert.ok(coast[stop-1].dx>0 && coast[stop-1].dx<scale);
    }
  }
});

test('a quarter-turn preserves physical travel and releasing mid-turn keeps the resolved heading',()=>{
  for(const boosted of [false,true]){
    for(const release of [false,true]){
      const {run,tick}=fixture();
      if(boosted)tick(dash);
      const entry=run(right,160).at(-1);
      const arc=run(forward,9);
      const tail=run(release?{}:forward,30);
      const trace=[...arc,...tail];
      assert.ok(trace.some(s=>s.dx>0 && s.dz<0));
      for(const s of trace){
        const distance=Math.hypot(s.dx,s.dz);
        const target=s.speed*scale/48;
        assert.ok(Math.abs(distance-target)<=target/500+2);
        if(!release)assert.equal(s.speed,entry.speed);
      }
      if(release){
        const moving=tail.filter(s=>s.dx || s.dz);
        const end=moving.at(-1);
        assert.ok(end.dx>0 && end.dz<0 && end.speed<entry.speed);
      }else assert.ok(!tail.at(-1).dx && tail.at(-1).dz<0);
    }
  }
});

test('resuming forward during a dash coast carries excess speed without recovering spent boost',()=>{
  const keep=fixture(),release=fixture();
  for(const sim of [keep,release]){
    sim.tick(dash);sim.run(right,160);
    let s;
    for(let i=0;i<PLATE_HZ;i++){s=sim.tick({});if(s.speed<WORLD_DASH_SPEED)break;}
    assert.ok(s.speed>108 && s.speed<WORLD_DASH_SPEED);
  }
  const held=keep.run(right,PLATE_HZ),neutral=release.run({},PLATE_HZ);
  assert.ok(held.every((s,i)=>s.speed>=neutral[i].speed && s.speed<WORLD_DASH_SPEED));
  assert.equal(held.at(-1).speed,108);
  assert.equal(keep.tick(dash).speed,WORLD_DASH_SPEED);
});

test('repeated bends cannot earn fourth, but an earned fourth survives a corner',()=>{
  const {run}=fixture();
  const bends=Array.from({length:16},(_,i)=>run(i%2?right:forward,15)).flat();
  assert.ok(bends.some(s=>s.gear===3));
  assert.ok(bends.every(s=>s.gear<4));
  assert.equal(run(right,2*PLATE_HZ).at(-1).gear,4);
  const corner=run(forward,PLATE_HZ);
  assert.ok(corner.every(s=>s.gear===4));
  assert.ok(corner.at(-1).dz<0 && corner.at(-1).dx===0);
});

test('a dash launches at 960 px/s, carries through the exit and resets excess speed on a second dash',()=>{
  const {tick,run}=fixture();
  const threshold=960*scale/PLATE_HZ;
  const launch=[tick(dash),...run(right,11)];
  assert.ok(launch.every(s=>s.dx===threshold && s.speed===WORLD_DASH_SPEED));
  assert.equal(launch.at(-1).dashTicks,0);
  const held=run(right,PLATE_HZ);
  assert.ok(held.every(s=>s.dx>=threshold));
  let spin=0;
  for(const step of [...launch,...held]){
    assert.ok(step.spin>spin,'spin continues across the launch handoff');
    spin=step.spin;
  }
  assert.ok(held.at(-1).dx>threshold && held.at(-1).spin>launch.at(-1).spin);
  const redash=tick(dash);
  assert.equal(redash.dx,threshold);
  assert.equal(redash.speed,WORLD_DASH_SPEED);
});

test('braking slows spin with travel and freezes the angle at the dash threshold',()=>{
  const {tick,run}=fixture();
  tick(dash);
  const fast=run(right,PLATE_HZ).at(-1);
  assert.ok(fast.speed>WORLD_DASH_SPEED && fast.spin>0);
  const braking=run(left,PLATE_HZ);
  const edge=braking.findIndex(s=>s.speed===WORLD_DASH_SPEED);
  assert.ok(edge>0);
  for(let i=0;i<edge;i++) {
    const previous=i?braking[i-1]:fast;
    assert.equal(braking[i].spin-previous.spin,braking[i].dx);
  }
  assert.equal(braking[edge].spin,braking[edge-1].spin);
  assert.ok(braking[edge].dx>0);
  assert.ok(braking.slice(edge).some(s=>s.speed<WORLD_DASH_SPEED));
  assert.ok(braking.slice(edge).every(s=>s.spin===braking[edge].spin));
});

test('a blocked dash neither crosses a wall nor banks fourth gear at rest',()=>{
  const wall={x:550,z:0,top:390,halfWidth:10,halfDepth:30};
  const {tick,run}=fixture({...court,space:{...court.space,solids:[wall]}});
  const stop=(wall.x-wall.halfWidth-court.space.radius)*scale;
  const path=[tick(dash),...run(right,PLATE_HZ)];
  assert.ok(path.every(s=>s.x<=stop));
  assert.ok(path.slice(-12).every(s=>s.x===stop && s.dx===0 && s.speed===0 && s.gear===1));
  const departure=run(left,PLATE_HZ).find(s=>s.dx<0);
  assert.equal(departure.gear,1);
  assert.ok(-departure.dx<scale);
});

test('campaign movement, archived revision 14 and imported Gravy keep the original three gears',()=>{
  const imported=compileMovement(structuredClone(MOVEMENT_COMPONENTS.gravy));
  for(const [map,component] of [[{...court,id:'campaign'},plan],[court,gravyReplayPlan(14)],[court,imported]]) {
    const {tick,run}=fixture(map,component);
    tick(dash);
    const trace=run(right,5*PLATE_HZ);
    assert.ok(trace[11].dx<scale);
    assert.deepEqual([...new Set(trace.map(s=>s.gear))],[1,2,3]);
    assert.equal(trace.at(-1).dx*PLATE_HZ,270*scale);
    assert.ok(trace.every(s=>s.spin===0));
  }
});
