import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createWorldPlay} from '../plate/world-play.js';
import {WORLD_ACTIVITY_MAPS} from '../plate/activities-world.js';
import {createWorldDemo} from '../plate/world-demo.js';
import {jungleBotKey} from '../plate/attract-bot-state.js';
import {jungleKey} from '../plate/jungle-device.js';
import {crossSection} from '../plate/survey-support.js';

const oldBot='max.local-demo.attract.v1';
function local(){
  const disk=new Map([[oldBot,'preserved bot'],[jungleKey,'preserved ticket']]);
  return {disk,localStorage:{getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v)},performance,clearTimeout};
}
function session(t,browser,connected,maps){
  let world;
  const game=createPlateGame(null,{maps,sharedJungleGround:sharedJungleWorld,externalDriver:m=>world?.drives(m)});
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  if(connected){
    assert.equal(game.getMovementSource(),'gravy');
    assert.ok(game.setRatRaceActive(true));
  }
  world=createWorldPlay(game,()=>null,()=>{},browser);
  return {game,world,state:game.getState()};
}
const point=b=>[b.x,b.y,b.z,b.vx,b.vy,b.vz,b.grounded];
for(const connected of [true,false])test('T descent, Spiral and Rat Race viewing stop · '+(connected?'race':'free'),t=>{
  const browser=local(),{state}=session(t,browser,connected);
  const demo=createWorldDemo(browser);
  demo.start(state);
  const spiral=state.map.worldLayout.places.find(p=>p.id==='spiral');
  const rat=state.map.devices.find(d=>d.id==='subgame-2');
  const watch={x:rat.x+90*rat.normalX,z:rat.z+90*rat.normalZ};
  const goals=[spiral,watch,spiral,{x:390,z:116}];
  let prior=state.actor,first=0,arrivals=0,stopped=0;
  for(let tick=1;tick<=9200 && arrivals<goals.length;tick++){
    const b=demo.view({...state,tick:state.tick+tick}).actor;
    assert.ok(Math.hypot(b.x-prior.x,b.z-prior.z)<10 && Math.abs(b.y-prior.y)<36,'continuous native movement at '+tick);
    if(!first && b.grounded && b.y===spiral.y)first=tick;
    if(!first){
      const hits=crossSection(state.map.space,b.x,b.z);
      assert.ok(!hits.some(h=>h.top<b.y && h.bottom>b.y-32),'body clearance at '+tick);
    }
    const goal=goals[arrivals];
    if(b.grounded && b.y===spiral.y && Math.hypot(b.x-goal.x,b.z-goal.z)<12)arrivals++;
    if(arrivals===2 && !b.vx && !b.vz && Math.hypot(b.x-watch.x,b.z-watch.z)<12)stopped++;
    prior=b;
  }
  assert.equal(first,2401);
  assert.equal(arrivals,4);
  assert.ok(stopped>=60);
  assert.equal(browser.disk.get(oldBot),'preserved bot');
  assert.equal(browser.disk.get(jungleKey),'preserved ticket');
  assert.equal(JSON.parse(browser.disk.get(jungleBotKey)).course,state.map.sharedJungle.raceRecordId);
});
// Historical navigation checkpoints are a component test only. They never take the World seat.
test('the descent component resumes midjump from its own checkpoint',t=>{
  const browser=local(),{state}=session(t,browser,true);
  const a=createWorldDemo(browser),b=createWorldDemo(browser);
  a.start(state);
  const sample=(driver,tick)=>driver.view({...state,tick:state.tick+tick});
  for(let i=1;i<=12;i++)sample(a,i*100);
  const airborne=sample(a,1275); // The Gravy descent is in flight at tick 1275.
  assert.equal(airborne.demoSource,'bot');
  assert.equal(airborne.actor.grounded,false);
  assert.deepEqual(point(a.stop()),point(airborne.actor));
  b.start(state);
  const resumed=sample(b,0);
  assert.deepEqual(point(resumed.actor),point(airborne.actor));
  const reference=createWorldDemo(local());
  reference.start(state);
  for(let i=1;i<=12;i++)sample(reference,i*100);
  sample(reference,1275);
  for(let i=1;i<=12;i++){
    const expected=sample(reference,1275+i*100);
    assert.deepEqual(point(sample(b,i*100).actor),point(expected.actor));
  }
  assert.equal(browser.disk.get(oldBot),'preserved bot');
  assert.equal(browser.disk.get(jungleKey),'preserved ticket');
});

test('pause and control return preserve the normal player in midjump',t=>{
  const browser=local(),a=session(t,browser,true),reference=session(t,local(),true);
  for(const {game} of [a,reference]){
    game.press('jump');game.step();game.press('jump',false);game.step(24);
  }
  const airborne=a.game.getState();
  assert.equal(airborne.actor.grounded,false);
  assert.equal(a.world.beginDemo,undefined);
  a.game.setPaused(true);
  a.game.step(120);
  a.game.setPaused(false);
  a.world.takeOver();
  assert.equal(a.game.getState().tick,airborne.tick);
  assert.deepEqual(a.game.getState().actor,airborne.actor);
  for(let i=0;i<120;i++){
    a.game.step();reference.game.step();
    assert.deepEqual(a.game.getState().actor,reference.game.getState().actor);
  }
  assert.equal(a.game.getState().actor.grounded,true);
  assert.equal(browser.disk.get(oldBot),'preserved bot');
  assert.equal(browser.disk.get(jungleKey),'preserved ticket');
});

for(const mode of ['reserved','racing','spectator','retry'])test('a house visit keeps the last playable device checkpoint · '+mode,async t=>{
  const browser=local();
  browser.disk.delete(jungleKey);
  const open=async()=>{
    const s=session(t,browser,true,WORLD_ACTIVITY_MAPS);
    s.world.openJungleDevice(browser.localStorage);
    if(mode!=='spectator')await s.world.jungle.prepare();
    return s;
  };
  const a=await open(),j=a.world.jungle;
  const ticket=j.request(mode==='spectator'?'spectator':'race');
  assert.equal(ticket.id,1);
  if(mode==='racing'){
    const move=(codes,ticks)=>{
      for(const code of codes)a.game.press(code);
      a.game.step(ticks);
      for(const code of codes)a.game.press(code,false);
    };
    move(['left','backward'],283);
    move(['backward'],538);
    move(['right','backward'],122);
    a.game.step(2657);
    assert.equal(j.ticket.phase,'racing');
    move(['forward'],46);
    assert.equal(a.game.captureRegisteredRace().elapsedTicks,46);
  }else{
    const ticks=mode==='reserved'?3598:120;
    a.game.step(ticks);
    assert.equal(j.ticket.remaining,3600-ticks);
  }
  const departure=a.game.captureRegisteredRace(),status=j.status;
  const write=browser.localStorage.setItem;
  let attempts=0;
  browser.localStorage.setItem=(key,value)=>{
    if(key===jungleKey && ++attempts===1 && mode==='retry')throw Error('One interrupted write.');
    write(key,value);
  };
  assert.equal(a.world.beginDemo,undefined);
  assert.ok(a.world.actions.some(([,key])=>key==='enterHouse'));
  assert.ok(a.world.action('enterHouse'));
  assert.equal(a.game.mapId,'world-house');
  a.game.step(120);
  assert.equal(j.active(),false);
  assert.deepEqual(j.status,status);
  assert.ok(j.persist());
  assert.ok(j.persist());
  assert.equal(attempts,mode==='retry'?2:1);
  const prior=browser.disk.get(jungleKey);
  assert.deepEqual(JSON.parse(prior).scene.sharedPlate.registeredRace,departure);
  const b=await open(),loaded=b.world.jungle;
  assert.ok(loaded.pendingResume);
  assert.equal(b.world.beginDemo,undefined);
  b.game.step(20);
  assert.ok(loaded.pendingResume);
  assert.equal(loaded.request('race'),false);
  assert.ok(loaded.persist());
  b.world.takeOver();
  assert.equal(browser.disk.get(jungleKey),prior);
  assert.ok(loaded.resume());
  assert.deepEqual(loaded.status,status);
  // The reopened World owns a new absolute motion clock. The saved body
  // and the elapsed race clock still belong to the departure frame.
  const normalized=r=>({...r,body:{dashDescending:false,...r.body}});
  const expected=normalized(departure);
  const shift=b.game.getState().tick-expected.body.logicTick;
  expected.body.logicTick+=shift;
  expected.body.motion.nextAdmission+=shift;
  expected.body.motion.retainUntil+=shift;
  for(const input of expected.body.motion.pending)input.at+=shift;
  assert.deepEqual(normalized(b.game.captureRegisteredRace()),expected);
  b.game.step(1);
  if(mode==='racing')assert.equal(b.game.captureRegisteredRace().elapsedTicks,47);
  else assert.equal(loaded.ticket.remaining,status.ticket.remaining-1);
});
