import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlayTurnClock} from '../plate/play-turn-clock.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {PLATE_MAPS} from '../plate/plate-maps.js';
import {WORLD_ACTIVITY_MAPS} from '../plate/activities-world.js';
import {createPeerRace} from '../plate/peer-race.js';
import {createPeerTurns} from '../plate/peer-turns.js';
import {advanceRaceTurn,raceTurnView} from '../spacetimedb/src/world/race-turn.mjs';

test('ordinary 30 Hz display delivers 120 Hz physics and an isolated missed frame recovers',()=>{
  const clock=createPlayTurnClock(120);
  let ticks=0;
  for(let i=0;i<=30;i++)ticks+=clock.advance(i*1000/30);
  assert.equal(ticks,120);
  assert.equal(clock.advance(1075),9);
  assert.equal(clock.state,null);
});

test('sustained rendering pressure admits a bounded script and returns to real time after recovery',()=>{
  const clock=createPlayTurnClock(120);
  for(const t of [0,55,110,165])clock.advance(t);
  assert.equal(clock.state.source,'rendering');
  assert.equal(clock.state.phase,'planning');
  const due=clock.state.nextAt;
  const script={choice:'continue'};
  let ticks=0;
  for(let now=185;now<due;now+=20){
    assert.equal(clock.advance(now,null,true,()=>script),0);
    assert.equal(clock.state.phase,'planning');
  }
  assert.equal(clock.advance(due,null,true,()=>script),0);
  assert.equal(clock.state.phase,'playback');
  assert.equal(clock.state.script,script);
  for(let frame=1;frame<=15;frame++)ticks+=clock.advance(due+frame*1000/30);
  assert.equal(ticks,60);
  assert.equal(clock.state.remaining,0);
  clock.advance(due+520);
  assert.equal(clock.state,null);
});

test('manual one-second turns wait for submission and receipt, then play exactly 120 ticks',()=>{
  const clock=createPlayTurnClock(120),link={source:'network',waiting:true,interval:500};
  clock.advance(0);
  clock.advance(10,link);
  clock.configure(1000,false);
  assert.equal(clock.advance(2000,link),0);
  assert.equal(clock.state.phase,'planning');
  const script={choice:'reverse'};
  assert.ok(clock.submit(script));
  assert.equal(clock.submit({choice:'stop'}),false);
  assert.equal(clock.advance(2300,link),0);
  assert.equal(clock.state.phase,'waiting');
  assert.equal(clock.advance(2301),0);
  let ticks=0;
  for(let frame=1;frame<=30;frame++)ticks+=clock.advance(2301+frame*1000/30);
  assert.equal(clock.state.script,script);
  assert.equal(ticks,120);
  assert.equal(clock.state.remaining,0);
});

test('two Rat Race seats reveal both plans together, replay a common boundary and resume after equal receipts',async()=>{
  const link={kind:'race',phase:'open',turns:true},receipts=[[],[]];
  const anchor=[0,2000].map(x=>({component:{speed:24,gravity:5,jump:30},pose:{x,y:0,z:0,vy:0,steps:0}}));
  let now=0;
  const settings={size:500,automatic:false,choice:'continue',ability:'input',landing:'continue',reaction:'continue'};
  const drivers=receipts.map((journal,index)=>{
    const race=createPeerRace(anchor,index===0,()=>{},epoch=>journal.push(epoch));
    race.input({x:index===0?1:-1,z:0,jump:index===0});
    return createPeerTurns({race,now:()=>now,linkHealthy:()=>true,report:assert.fail,
      request:async command=>{
        const result=advanceRaceTurn(link,index,command);
        assert.equal(result.ok,true,JSON.stringify(result));
        return result;
      }});
  });
  const poll=()=>drivers.forEach((driver,index)=>driver.observe(raceTurnView(link,index)));
  for(const driver of drivers){driver.configure(settings);driver.begin('network');driver.tick();}
  await new Promise(setImmediate);
  poll();
  assert.ok(drivers.every(driver=>driver.state.phase==='planning'));
  now=1600;
  assert.equal(drivers[0].submit(settings),true);
  await new Promise(setImmediate);
  poll();
  assert.equal(raceTurnView(link,1).plans,null);
  assert.equal(drivers[0].state.phase,'waiting');
  assert.equal(drivers[1].submit({...settings,size:1000}),true);
  await new Promise(setImmediate);
  poll();
  assert.ok(drivers.every(driver=>driver.state.turnSizeMs===500 && driver.state.phase==='playback'));
  for(let i=0;i<15;i++){
    now+=1000/30;
    for(const driver of drivers)driver.tick();
  }
  await new Promise(setImmediate);
  poll();
  assert.equal(link.turn.resume,true);
  assert.deepEqual(link.turn.done[0].end,link.turn.done[1].end);
  assert.deepEqual(receipts[0],receipts[1]);
  assert.equal(receipts[0][0].commands.length,15);
  assert.ok(drivers.every(driver=>!driver.active));
});

function driver(mapId='world-rat'){
  let animate,link=null;
  const game=createPlateGame(null,{maps:[...PLATE_MAPS,...WORLD_ACTIVITY_MAPS],
    requestFrame:callback=>{animate=callback;return 1;},cancelFrame(){},
    readNetworkPressure:()=>link});
  game.start({mode:'play',mapId});
  return {game,frame:t=>animate(t),link:value=>{link=value;}};
}

test('spectator maps keep accepting local movement during late receipts and sustained slow frames',()=>{
  const spiral=PLATE_MAPS.find(map=>map.campaign==='Dev Spiral');
  for(const mapId of ['backup-strats','safeside-jungle',spiral.id,'world-proof-course']){
    const sim=driver(mapId);
    sim.frame(0);
    sim.game.press('right');
    const start=sim.game.getState().actor;
    sim.link({waiting:true,interval:500,retryAt:10000});
    for(const now of [25,50,75,100])sim.frame(now);
    assert.equal(sim.game.getState().tick,12,mapId);
    assert.equal(sim.game.playTurn,null,mapId);
    sim.link(null);
    for(const now of [180,260,340,420])sim.frame(now);
    const state=sim.game.getState();
    assert.equal(state.tick,50,mapId);
    assert.notDeepEqual([state.actor.x,state.actor.z],[start.x,start.z],mapId);
    assert.equal(sim.game.playTurn,null,mapId);
    sim.game.destroy();
  }
});

test('leaving a shared activity for Subgame Zero releases its outstanding turn',()=>{
  for(const mapId of ['rat-001','world-rat','world-house','world-cloud']){
    const sim=driver(mapId);
    sim.frame(0);
    sim.link({waiting:true,interval:500,retryAt:10000});
    sim.frame(25);
    assert.equal(sim.game.playTurn?.source,'network',mapId);
    assert.equal(sim.game.enterMap('safeside-jungle'),true);
    assert.equal(sim.game.playTurn,null,mapId);
    sim.frame(50);sim.frame(75);
    assert.equal(sim.game.getState().mapTick,3,mapId);
    sim.game.destroy();
  }
});

test('a stalled turn keeps the dash chord and ignores direction taps made before a neutral press',()=>{
  for(const [chord,heading] of [['released',null],['key','forward'],['stick','left']]){
    const sim=driver(),reference=driver();
    sim.game.setHasDash(true);
    reference.game.setHasDash(true);
    sim.frame(0);sim.frame(25);sim.link({waiting:true,interval:400,retryAt:750});sim.frame(40);
    reference.game.step(3);
    if(chord==='stick'){
      sim.game.setAnalog(-1,0);sim.game.press('dash');sim.game.setAnalog(1,0);
      reference.game.setAnalog(-1,0);reference.game.press('dash');reference.game.step();
      reference.game.setAnalog(1,0);
    }else{
      sim.game.press('forward');
      if(chord==='released')sim.game.press('forward',false);
      sim.game.press('dash');sim.game.press('forward',false);sim.game.press('backward');
      if(heading){
        reference.game.press('forward');reference.game.press('dash');reference.game.step();
        reference.game.press('forward',false);
      }else{
        reference.game.press('forward');reference.game.press('backward');reference.game.step();
        reference.game.press('forward',false);
      }
      reference.game.press('backward');
    }
    const due=sim.game.playTurn.nextAt;
    sim.frame(due);assert.equal(sim.game.playTurn.phase,'waiting');
    sim.link(null);sim.frame(due+1);sim.frame(due+1+1000/15);
    reference.game.step(7);
    assert.deepEqual(sim.game.getState().actor,reference.game.getState().actor,chord);
    sim.game.destroy();reference.game.destroy();
  }
});

test('released movement and clutch survive a stalled receipt for one tick, and pause clears pending input',()=>{
  const sim=driver(),reference=driver();
  sim.frame(0);sim.frame(25);
  reference.game.step(3);
  sim.link({waiting:true,interval:400,retryAt:750});
  sim.frame(40);
  assert.equal(sim.game.playTurn.source,'network');
  for(const key of ['right','clutch']){
    sim.game.press(key);sim.game.press(key,false);
  }
  const due=sim.game.playTurn.nextAt;
  sim.frame(600);sim.frame(due);assert.equal(sim.game.playTurn.phase,'waiting');
  assert.equal(sim.game.getState().tick,3);
  sim.link(null);sim.frame(due+1);sim.frame(due+1+1000/15);
  reference.game.press('right');reference.game.press('clutch');reference.game.step();
  reference.game.press('right',false);reference.game.press('clutch',false);reference.game.step(7);
  const moved=sim.game.getState(),expected=reference.game.getState();
  assert.equal(moved.tick,11);
  assert.deepEqual(moved.actor,expected.actor);
  sim.game.press('right');sim.game.press('clutch');
  sim.game.setPaused(true);sim.game.setPaused(false);sim.frame(20000);
  assert.equal(sim.game.playTurn,null);assert.equal(sim.game.getState().tick,11);
  sim.frame(20010);
  reference.game.step();
  assert.deepEqual(sim.game.getState().actor,reference.game.getState().actor);
  sim.game.destroy();reference.game.destroy();
});
