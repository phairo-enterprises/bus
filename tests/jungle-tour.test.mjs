import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createWorldPlay} from '../plate/world-play.js';
import {createWorldDemo} from '../plate/world-demo.js';
import {jungleBotKey} from '../plate/attract-bot-state.js';
import {jungleKey} from '../plate/jungle-device.js';
import {crossSection} from '../plate/survey-support.js';

const oldBot='max.local-demo.attract.v1';
function local(){
  const disk=new Map([[oldBot,'preserved bot'],[jungleKey,'preserved ticket']]);
  return {disk,localStorage:{getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v)},performance,clearTimeout};
}
function session(t,browser,connected){
  let world;
  const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld,externalDriver:m=>world?.drives(m)});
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
test('an interrupted Demo resumes midjump and takeover keeps the observed position',t=>{
  const browser=local(),a=session(t,browser,true);
  const watch=(s,n)=>{s.game.step(n);return s.world.view(s.game.getState());};
  a.world.beginDemo();
  for(let i=0;i<12;i++)watch(a,100);
  const airborne=watch(a,75); // The Gravy descent is in flight at tick 1275.
  assert.equal(airborne.demoSource,'bot');
  assert.equal(airborne.actor.grounded,false);
  a.world.takeOver();
  const position=b=>point(b).slice(0,3);
  assert.deepEqual(position(a.game.getState().actor),position(airborne.actor));
  const b=session(t,browser,true);
  b.world.beginDemo();
  const resumed=watch(b,0);
  assert.deepEqual(point(resumed.actor),point(airborne.actor));
  const reference=createWorldDemo(local());
  reference.start(a.state);
  for(let i=1;i<=12;i++)reference.view({...a.state,tick:a.state.tick+i*100});
  reference.view({...a.state,tick:a.state.tick+1275});
  for(let i=1;i<=12;i++){
    const expected=reference.view({...a.state,tick:a.state.tick+1275+i*100});
    assert.deepEqual(point(watch(b,100).actor),point(expected.actor));
  }
  assert.equal(browser.disk.get(oldBot),'preserved bot');
  assert.equal(browser.disk.get(jungleKey),'preserved ticket');
});

// Closing during a tour must keep the last actual play frame. The observed
// bot still owns the displayed pose until an explicit takeover.
for(const mode of ['reserved','racing','spectator','retry'])test('Demo keeps the last playable device checkpoint · '+mode,async t=>{
  const browser=local();
  browser.disk.delete(jungleKey);
  const open=async()=>{
    const s=session(t,browser,true);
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
  a.world.beginDemo();
  a.game.step(120);
  const view=a.world.view(a.game.getState());
  assert.ok(view.demoSource);
  assert.ok(j.persist());
  assert.ok(j.persist());
  assert.equal(attempts,mode==='retry'?2:1);
  const prior=browser.disk.get(jungleKey);
  assert.deepEqual(JSON.parse(prior).scene.sharedPlate.registeredRace,departure);
  const b=await open(),loaded=b.world.jungle;
  assert.ok(loaded.pendingResume);
  b.world.beginDemo();
  b.game.step(20);
  b.world.view(b.game.getState());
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
