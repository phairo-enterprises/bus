import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlayTurnClock} from '../plate/play-turn-clock.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {PLATE_MAPS} from '../plate/plate-maps.js';
import {WORLD_ACTIVITY_MAPS} from '../plate/activities-world.js';
import {createPeerRace} from '../plate/peer-race.js';
import {createPeerTurns} from '../plate/peer-turns.js';
import {advanceRaceTurn,raceTurnView} from '../spacetimedb/src/world/race-turn.mjs';
import {courtyardCadence} from '../plate/courtyard-cadence.js';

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

test('two measured expensive draws select a bounded horizon, prepare for 30 seconds and play every committed tick',()=>{
  for(const [cost,total,size] of [[75,5,500],[250,10,1000],[600,20,1000]]){
    const clock=createPlayTurnClock(120),automatic={choice:'stop'},chosen={choice:'reverse'};
    const frame=(t,link=null)=>clock.advance(t,link,true,()=>automatic,null,false);
    frame(0);clock.configure(500,false);
    clock.notePaint(100,100);frame(100);
    assert.equal(clock.state,null);
    clock.notePaint(220,cost);frame(240);
    const deadline=clock.state.nextAt;
    assert.equal(deadline,30240);
    assert.equal(clock.state.turnSizeMs,size);
    assert.deepEqual(clock.state.recovery,{index:1,total,size,planningMs:30000});
    assert.equal(clock.submit(chosen),true);
    assert.equal(frame(deadline-1),0);
    assert.equal(clock.state.phase,'waiting');
    let t=deadline;
    for(let i=1;i<=total;i++){
      frame(t);
      assert.equal(clock.state.phase,'playback');
      assert.equal(clock.state.recovery.index,i);
      assert.equal(clock.state.script,i===1?chosen:automatic);
      let ticks=0;
      for(let j=0;j<size/25;j++){t+=25;ticks+=frame(t);}
      assert.equal(ticks,size*120/1000);
      t+=10;frame(t);
      if(i<total){
        assert.equal(clock.state.phase,'planning');
        assert.equal(clock.state.recovery.total,total);
        t=clock.state.nextAt;
      }
    }
    assert.equal(clock.state,null);
  }
});

test('spectator networking stays independent during measured local rendering recovery',()=>{
  const sim=driver('backup-strats');
  sim.frame(0);
  sim.link({source:'network',waiting:true,interval:1000});
  sim.game.notePaint(50,55);sim.frame(75);
  assert.equal(sim.game.playTurn,null);
  sim.game.notePaint(140,70);sim.frame(150);
  assert.equal(sim.game.playTurn.source,'rendering');
  assert.equal(sim.game.networkTurn,null);
  const at=sim.game.playTurn.nextAt;
  sim.frame(at);
  assert.equal(sim.game.playTurn.phase,'playback','a late spectator receipt must not hold the local script');
  sim.game.enterMap('world-rat');
  assert.equal(sim.game.playTurn,null);
  sim.game.destroy();
});

test('ten committed turns release into an idle courtyard despite expensive redraws throughout playback and after release',()=>{
  const clock=createPlayTurnClock(120),cadence=courtyardCadence();
  const state={map:{},actor:{x:1,y:2,z:3}},view=['follow',0,0,1],script={choice:'stop'};
  let time=0,lastPaint=-1000,playTicks=0,release=null,idlePaints=0;
  const turns=new Set(),preparations=new Set();
  for(;time<85000;time+=16){
    const interval=cadence(time,state,view,[]);
    const owner=clock.state;
    if((!owner || owner.phase==='playback') && time-lastPaint>=Math.max(interval,64)){
      // During playback force the activity hint on as well: no render of
      // a committed script can qualify the next thirty-second preparation.
      clock.notePaint(time,time<200?225:90,16,false,Boolean(owner) || interval===0);
      lastPaint=time;
      if(release!==null)idlePaints++;
    }
    const dt=clock.advance(time,null,true,()=>script,null,false);
    if(owner?.phase==='playback'){playTicks+=dt;turns.add(owner.recovery.index);}
    if(clock.state?.recovery?.planningMs===30000)preparations.add(clock.state.round);
    if(owner && !clock.state){assert.equal(release,null);release=time;}
    if(release!==null)assert.equal(clock.state,null);
  }
  assert.deepEqual([...turns],[1,2,3,4,5,6,7,8,9,10]);
  assert.equal(playTicks,1200);assert.equal(preparations.size,1);
  assert.ok(release>50000 && time-release>16000);assert.ok(idlePaints>210);
});

test('same-scene demand continues with short plans until healthy active rendering or a map change rearms preparation',()=>{
  const clock=createPlayTurnClock(120),script={choice:'stop'};
  let time=0,scene='first';
  function paint(cost,active=true,interval=32){
    time+=interval;clock.notePaint(time,cost,interval,false,active,scene);
    clock.advance(time,null,true,()=>script,null,false);
  }
  paint(80);paint(80);
  assert.equal(clock.state.recovery.planningMs,30000);
  while(clock.state){time+=32;clock.advance(time,null,true,()=>script,null,false);}
  // A long healthy-looking frozen menu or idle view cannot re-arm analysis.
  clock.reset({sameScene:true});
  for(let i=0;i<100;i++)paint(2,false);
  paint(90);paint(90);
  assert.equal(clock.state.recovery.planningMs,1500);
  assert.equal(clock.state.recovery.total,5);
  while(clock.state){time+=32;clock.advance(time,null,true,()=>script,null,false);}
  for(let i=0;i<50;i++)paint(5);
  paint(90);paint(90);
  assert.equal(clock.state.recovery.planningMs,30000);
  while(clock.state){time+=32;clock.advance(time,null,true,()=>script,null,false);}
  scene='second';paint(90);paint(90);
  assert.equal(clock.state.recovery.planningMs,30000);
});

test('one expensive draw outside the repeat window and a late receipt do not start rendering analysis',()=>{
  const clock=createPlayTurnClock(120);
  clock.notePaint(0,500);clock.advance(0);
  clock.notePaint(11000,600);
  clock.advance(11001,{source:'network',waiting:true,interval:1000});
  assert.equal(clock.state.source,'network');
  assert.equal(clock.state.recovery,null);
  assert.ok(clock.state.nextAt<13000);
});

test('two over-budget GPU submissions with measured delayed delivery qualify once each',()=>{
  const clock=createPlayTurnClock(120);
  for(const t of [0,70,140]){
    clock.notePaint(t,2,70,true);
    clock.advance(t,null,true,()=>({choice:'stop'}),null,false);
    if(t<140)assert.equal(clock.state,null);
  }
  assert.equal(clock.state.recovery.total,5);
  clock.reset();
  for(const t of [0,70,140,210]){
    clock.notePaint(t,2,70,false);
    clock.advance(t,null,true,()=>({choice:'stop'}),null,false);
  }
  assert.equal(clock.state,null);
});

test('both peer seats see the rendering horizon, keep early plans sealed, and complete five agreed turns',async()=>{
  const link={kind:'race',phase:'open',turns:true};
  const anchor=[0,2000].map(x=>({component:{speed:24,gravity:5,jump:30},pose:{x,y:0,z:0,vy:0,steps:0}}));
  const settings={size:1000,automatic:false,choice:'continue',ability:'input',landing:'continue',reaction:'continue'};
  let time=0;
  const drivers=anchor.map((a,i)=>{
    const race=createPeerRace(anchor,i===0,()=>{},()=>{});
    return createPeerTurns({race,now:()=>time,linkHealthy:()=>true,report:assert.fail,request:async message=>{
      const result=advanceRaceTurn(link,i,message);
      assert.equal(result.ok,true,JSON.stringify(result));
      return result;
    }});
  });
  const exchange=async()=>{
    for(let k=0;k<3;k++){
      drivers.forEach((driver,i)=>driver.observe(raceTurnView(link,i)));
      await new Promise(setImmediate);
    }
  };
  drivers.forEach(d=>d.configure(settings));
  drivers[0].prepareRendering(5);
  drivers[0].tick();await exchange();
  drivers[1].tick();await exchange();
  for(let i=1;i<=5;i++){
    for(const d of drivers){assert.equal(d.state.recovery.total,5);assert.equal(d.state.recovery.index,i);}
    if(i===5)drivers.forEach(d=>d.prepareRendering(10));
    if(i===1){
      assert.equal(drivers[0].state.nextAt,30000);
      drivers[1].submit(settings);
      time=29999;
      drivers.forEach(d=>d.tick());await exchange();
      assert.deepEqual(link.turn.plans,[null,null]);
    }
    time=drivers[0].state.nextAt;
    drivers.forEach(d=>d.tick());await exchange();
    for(let j=0;j<15;j++){
      time+=1000/30;drivers.forEach(d=>d.tick());
    }
    await exchange();
    if(i<5){drivers.forEach(d=>d.tick());await exchange();}
  }
  assert.equal(link.turn.resume,true);
  assert.ok(drivers.every(d=>!d.active));
  drivers[0].prepareRendering(5,true);
  drivers[0].tick();await exchange();drivers[1].tick();await exchange();
  assert.ok(drivers.every(d=>d.state.recovery===null && d.state.nextAt-time<=1500));
});
