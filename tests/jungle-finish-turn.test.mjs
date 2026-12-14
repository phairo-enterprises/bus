import {startRace,cliffHops} from './start-race.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {PLATE_MAPS} from '../plate/plate-maps.js';
import {cabinetExhibit,exhibitGate,setExhibitDestination} from '../plate/cabinet-exhibit.js';

const race=PLATE_MAPS.find(m=>m.id==='rat-001'),next=PLATE_MAPS.find(m=>m.id===race.next);
// Existing direct approach to the last landing. 2 holds Right, 6 adds Jump.
const approach=cliffHops.flatMap(([walk,flight,coast])=>[[2,walk],[6,1],[2,flight-1],[0,coast]]);
function approachTo(game,at){
  for(const [mask,n] of [...approach,[2,201]]){
    const remaining=at-game.getState().tick;if(!remaining)break;
    game.press('right',!!(mask&2));game.press('jump',!!(mask&4));
    game.step(Math.min(n,remaining));
  }
  game.press('right',false);game.press('jump',false);
}
function driver(t,at,{deferred=false,held=false}={}){
  let callback,link=null;
  const exits=[],admitted=[],plays=[];
  let load=Promise.withResolvers();
  const maps=[race,deferred?{id:next.id,name:next.name,campaign:next.campaign,chunk:6}:next];
  const game=createPlateGame(null,{maps,loadMap:()=>load.promise,
    requestFrame:fn=>{callback=fn;return 1;},cancelFrame(){},readBudgetPressure:()=>link,
    onTurnPlayback:turn=>plays.push(turn.remaining),onExit:(id,result)=>exits.push({id,...result})});
  t.after(()=>game.destroy());
  startRace(game,race.id);
  approachTo(game,at);
  game.setLocalStepAdmission((map,pose,tick)=>{admitted.push([map.id,tick]);return true;});
  callback(0);link={waiting:true,interval:500};callback(25);
  game.configureTurn({size:500,automatic:false});game.press('right');
  assert.ok(game.submitTurn());if(!held)game.press('right',false);
  const start=game.playTurn.nextAt+1;
  callback(start-1);assert.equal(game.playTurn.phase,'waiting');
  link=null;callback(start);
  assert.equal(game.getState().tick,at);assert.deepEqual(plays,[60]);
  function automatic(){
    link={interval:500};callback(start+550);
    game.configureTurn({automatic:true});const due=game.playTurn.nextAt;
    callback(due);link=null;callback(due+100);
  }
  return {game,exits,admitted,plays,frame:ms=>callback(start+ms),automatic,
    pressure(ms){link={interval:500};callback(start+ms);link=null;},
    async reject(){load.reject(Error('offline'));load=Promise.withResolvers();await new Promise(setImmediate);},
    async resolve(){load.resolve(next);await new Promise(setImmediate);}};
}

test('a Jungle gate keeps the full turn but the finish retires it on the exact crossing tick',t=>{
  for(const frames of [30,5]){
    const gate=driver(t,2673),finish=driver(t,2992);
    for(let i=1;i<=frames;i++){
      gate.frame(i*500/frames);
      if(!finish.exits.length)finish.frame(i*500/frames);
    }
    assert.equal(gate.game.getState().race.gateIndex,3);
    assert.equal(gate.admitted.length,60);assert.equal(gate.game.playTurn.remaining,0);
    assert.deepEqual(finish.exits,[{id:race.id,ticks:3018,bestTicks:3018,ranked:true,gateCount:3}]);
    assert.deepEqual(finish.admitted,Array.from({length:26},(_,i)=>[race.id,2993+i]));
    const s=finish.game.getState();
    assert.equal(finish.game.playTurn,null);
    assert.deepEqual([s.mapId,s.tick,s.mapTick,s.actor.x],[next.id,3018,0,next.spawn[0]]);
  }
});

test('Return during Jungle playback cannot steer the reopened course with a released direction',t=>{
  const sim=driver(t,2689),{game}=sim;
  sim.frame(100);
  assert.equal(game.getState().race.gateIndex,3);assert.equal(game.playTurn.remaining,48);
  game.takeControl();assert.ok(game.enterMap('backup-strats'));assert.equal(game.playTurn,null);
  game.takeControl();assert.ok(game.enterMap(race.id));sim.automatic();
  const s=game.getState();
  assert.deepEqual([s.mapTick,s.actor.x,s.race.coins],[12,race.spawn[0],0]);
  assert.equal(sim.exits.length,0);
});

test('loading the next map preserves held input without reusing a released direction',async t=>{
  for(const held of [true,false]){
    const sim=driver(t,3014,{deferred:true,held});
    sim.frame(100);sim.frame(200);
    assert.ok(sim.game.getState().courseLoading);assert.equal(sim.admitted.length,4);
    await sim.resolve();assert.equal(sim.game.playTurn,null);
    sim.automatic();
    const s=sim.game.getState();
    assert.deepEqual([s.mapId,s.mapTick,s.actor.x],[next.id,12,next.spawn[0]+(held ? .60400390625 : 0)]);
    assert.equal(sim.exits.length,1);
  }
});

function firstTurn(t){
  let frame,pressure;
  const game=createPlateGame(null,{maps:[race,next],cameraBasis:()=>game.eyeBasis(),
    requestFrame:f=>{frame=f;return 1;},cancelFrame(){},readBudgetPressure:()=>pressure,
    onDevice(device){
      const zone=cabinetExhibit(game.getState(),device,1,race);
      assert.ok(game.enterExhibit(zone));
      setExhibitDestination(zone,{map:race});
    }});
  t.after(()=>game.destroy());
  function play(){
    pressure={source:'network',interval:500,waiting:false};
    frame(0);
    const at=game.playTurn.nextAt;
    pressure=null;
    frame(at);frame(at+100);
    return game.getState();
  }
  return {game,play};
}

test('the first turn after the green crossing uses race inputs only',t=>{
  for(const right of [false,true]){
    const {game,play}=firstTurn(t);
    game.start({mode:'demo'});game.takeControl();game.selectDevice('subgame-2');
    assert.ok(game.interact());
    for(const [key,count] of [['left',183],['backward',444],['right',53],['backward',45]]){
      game.press(key);game.step(count);game.press(key,false);
    }
    const gate=game.getState();
    assert.equal(exhibitGate(gate.map,gate.actor),'enter');
    game.clearInput();game.takeControl();assert.equal(game.getMovementSource(),'gravy');game.enterMap(race.id);
    if(right)game.press('right');
    const s=play();
    assert.deepEqual([s.mapTick,s.actor.x,s.actor.y,s.actor.z,s.actor.grounded,s.race.coins],
      [12,race.spawn[0]+(right ? .60400390625 : 0),race.spawn[1],0,true,0]);
  }
});

for(const mode of ['start','reenter','courtyard']){
  test('fresh Jungle '+mode+' does not collect coins with an earlier direction',t=>{
    const {game,play}=firstTurn(t);
    const start=()=>startRace(game,mode==='courtyard'?null:race.id);
    start();
    game.press('right');game.step(2);game.press('right',false);
    if(mode==='start')start();else game.enterMap(race.id);
    const s=play();
    assert.deepEqual([s.mapTick,s.actor.x,s.actor.z,s.race.coins],[12,race.spawn[0],0,0]);
  });
}

test('restarting the current race releases the submitted script at the new start',t=>{
  const sim=driver(t,2689);
  sim.frame(100);
  assert.equal(sim.game.playTurn.remaining,48);
  assert.ok(sim.game.enterMap(race.id));
  assert.equal(sim.game.playTurn,null);
  sim.frame(200);
  assert.equal(sim.game.getState().actor.x,race.spawn[0]);
});
test('a live frame stops at the Jungle finish before the board releases the old controls',t=>{
  for(const hz of [60,40,10]){
    const exits=[],arrivals=[];
    let frame,pressure;
    const game=createPlateGame(null,{maps:[race,next],requestFrame:f=>{frame=f;return 1;},
      cancelFrame(){},onExit:(id,result)=>exits.push({id,...result}),readBudgetPressure:()=>pressure,
      onChange(state){
        if(state.mapId!==next.id || arrivals.length)return;
        arrivals.push([state.tick,state.mapTick,state.actor.x]);
        game.clearInput();
      }});
    t.after(()=>game.destroy());
    startRace(game,race.id);
    approachTo(game,2992);
    game.press('right');
    for(let i=0;i<=hz && !exits.length;i++)frame(i*1000/hz);
    assert.deepEqual(exits,[{id:race.id,ticks:3018,bestTicks:3018,ranked:true,gateCount:3}]);
    assert.deepEqual(arrivals,[[3018,0,next.spawn[0]]],hz+' Hz');
    pressure={interval:500};frame(1000);pressure=null;
    const at=game.playTurn.nextAt;
    frame(at);frame(at+100);
    assert.equal(game.getState().actor.x,next.spawn[0]);
  }
});
test('a fresh Peaks launch sharing a finish download owns the input reset and single arrival',async t=>{
  const sim=driver(t,3014,{deferred:true,held:true});
  sim.frame(100);
  assert.equal(sim.game.getState().courseLoading,true);
  const visits=[];
  assert.ok(sim.game.enterMap(next.id,undefined,()=>visits.push(sim.game.mapId)));
  assert.deepEqual(visits,[]);
  await sim.resolve();
  assert.deepEqual(visits,[next.id]);
  sim.game.step(4);
  assert.equal(sim.game.getState().actor.x,next.spawn[0]);
  assert.equal(sim.exits.length,1);
  sim.game.press('right',false);sim.game.press('right');
  sim.game.step(6);
  assert.ok(sim.game.getState().actor.x>next.spawn[0]);
});
for (const delay of [false,true]) {
  const when=delay?'after a loading frame':'before the next frame';
  test('a rejected Peaks load '+when+' retires submitted motion and leaves fresh controls available',async t=>{
    for(const held of [false,true]){
      const sim=driver(t,3014,{deferred:true,held});
      sim.frame(100);
      const finish=sim.game.getState();
      assert.equal(finish.tick,3018);assert.ok(finish.courseLoading);
      if(delay)sim.frame(110);
      await sim.reject();
      sim.frame(125);sim.frame(150);
      const s=sim.game.getState();
      assert.equal(s.courseLoading,false);
      assert.equal(s.mapId,race.id);
      assert.equal(sim.game.playTurn,null);
      // A released gear coasts through the already admitted blend.
      assert.equal(s.actor.x,delay?3423.3125:3422.5625);
      assert.ok(s.actor.x>finish.actor.x);
      sim.game.press('right',false);sim.game.press('left');
      for(let ms=200;ms<=900;ms+=50)sim.frame(ms);
      assert.ok(sim.game.getState().actor.x<s.actor.x);
      assert.equal(sim.exits.length,1);assert.equal(s.race.bestTicks,3018);
    }
  });

  test('another plan after rejection '+when+' starts from current input',async t=>{
    for(const key of [null,'right','left']){
      const sim=driver(t,3014,{deferred:true});
      sim.frame(100);
      if(delay)sim.frame(110);
      await sim.reject();
      if(key)sim.game.press(key);
      sim.pressure(125);
      assert.ok(sim.game.submitTurn());
      const move=key==='right'?1:key==='left'?-1:0;
      assert.equal(sim.game.playTurn.script.x,move);
      assert.equal(sim.game.playTurn.script.firstMove.x,move);
      assert.equal(sim.exits.length,1);
    }
  });
}
test('a released Jungle finish retries after a fast rejection without a second manual turn',async t=>{
  let wall=10000;
  t.mock.method(Date,'now',()=>wall);
  const sim=driver(t,3014,{deferred:true}),{game}=sim;
  sim.frame(100);
  const exit=game.getState().actor.x;
  await sim.reject();
  for(let ms=125;ms<3100;ms+=25){
    wall=10000+ms-100;
    sim.frame(ms);
    assert.equal(game.getState().courseLoading,false);
  }
  assert.equal(game.getState().actor.x,3428.75);
  assert.ok(game.getState().actor.x>exit);
  assert.equal(game.getState().actor.vx,0);
  assert.equal(game.playTurn,null);
  wall=13000;sim.frame(3100);
  assert.ok(game.getState().courseLoading);
  await sim.resolve();
  const s=game.getState();
  assert.deepEqual([s.mapId,s.actor.x,s.mapTick],[next.id,next.spawn[0],0]);
  assert.deepEqual(sim.exits,[{id:race.id,ticks:3018,bestTicks:3018,gateCount:3,ranked:true}]);
});
