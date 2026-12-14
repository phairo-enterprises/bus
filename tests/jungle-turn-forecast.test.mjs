import {startRace} from './start-race.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {PLATE_MAPS} from '../plate/plate-maps.js';
import {createTurnRendering} from '../plate/turn-rendering.js';

const race=PLATE_MAPS.find(m=>m.id==='rat-001');
function preview(t,{tree=false,prepare=()=>{},select=()=>{},choice='continue',ability='input'}={}){
  let frame,pressure;
  const game=createPlateGame(null,{maps:[race],monkeyUnlocked:tree,
    requestFrame:f=>{frame=f;return 1;},cancelFrame(){},readBudgetPressure:()=>pressure});
  t.after(()=>game.destroy());
  startRace(game,race.id);
  function move(key,n){game.press(key);game.step(n);game.press(key,false);}
  if(tree){
    move('right',195);game.step(30);move('forward',162);game.step(30);assert.ok(game.interact());
    move('forward',261);game.step(45);
  }
  prepare(game,move);
  pressure={interval:500,waiting:true};frame(0);
  game.configureTurn({size:500,automatic:false,choice,ability});
  select(game);
  const before=game.getState(),poses=[];
  for(const p of game.turnPredictions())if(p?.choice===choice){
    poses.push([p.x,p.y,p.z]);
    if(p.seconds===.5)break;
  }
  assert.deepEqual(game.getState(),before,'forecast changed live runner');
  assert.equal(poses.length,4);
  assert.ok(game.submitTurn());
  const start=game.playTurn.nextAt;
  pressure=null;frame(start);
  const actual=[];
  for(let i=1;i<=20;i++){
    frame(start+i*25);
    if(i%5===0){
      const {x,y,z}=game.getState().actor;
      actual.push([x,y,z]);
    }
  }
  assert.equal(game.getState().tick,before.tick+60);
  assert.deepEqual(poses,actual);
  return game.getState();
}

test('a planned Jungle jump predicts the same four poses as Gravy Guy without story upgrades',t=>{
  const result=preview(t,{ability:'jump'});
  assert.equal(result.actor.y,392.125);
  preview(t,{select(g){g.press('right');g.press('jump');}});
});
test('a directional Jungle dash forecasts the existing earned stride and respects an unavailable Dash',t=>{
  for(const earned of [true,false]){
    const result=preview(t,{prepare:g=>g.setHasDash(earned),select(g){g.press('right');g.press('dash');}});
    assert.equal(result.actor.x,earned?1953.07958984375:1857.4375);
  }
});
test('a depth-course stick follows the same directional cutoff during preview and playback',t=>{
  for(const [x,z] of [[.5,0],[.5,.1],[.5,-.3],[-.2,-.8]]){
    preview(t,{select:g=>g.setAnalog(x,z),choice:x<0?'reverse':'continue'});
  }
});
test('an equipped tree climb forecasts a held Jump without consuming the live climb',t=>{
  const result=preview(t,{tree:true,select:g=>g.press('jump')});
  assert.equal(result.actor.y,424);
  assert.equal(result.monkey.boosted,false);
});
for(const wait of [0,545]){
  test('a Jungle burst with '+wait+' idle ticks forecasts the remaining boost independently for each choice',t=>{
    const end=preview(t,{tree:true,prepare(game,move){
      move('jump',40);move('backward',35);game.step(wait);
      assert.ok(game.getState().monkey.boosted);
    },select:g=>g.press('right')});
    assert.equal(end.monkey.boosted,wait===0);
  });
}
test('clearing the board during a planning hold discards the partially displayed Jungle path',t=>{
  let frame;
  const queue=new Map(),seen=[];
  let job=0;
  t.mock.method(performance,'now',()=>0);
  const ownerDocument={hidden:false,createElement:()=>({style:{},setAttribute(){}}),defaultView:{
    requestIdleCallback(f){queue.set(++job,f);return job;},cancelIdleCallback(id){queue.delete(id);}
  }};
  const renderer={frameSource:()=>({style:{},ownerDocument}),cameraInputRevision:0,
    viewAngles:()=>['follow',0,0],warmView:()=>true};
  const turns=createTurnRendering(renderer,p=>{if(p.choice==='continue')seen.push(p);});
  const game=createPlateGame(null,{maps:[race],requestFrame:f=>{frame=f;return 1;},
    cancelFrame(){},readBudgetPressure:()=>({interval:500})});
  t.after(()=>{turns.reset();game.destroy();});
  startRace(game,race.id);
  frame(0);game.press('right');
  function paint(at){
    turns.prepare(game.getState(),at,game);
    const [id,run]=queue.entries().next().value;
    queue.delete(id);run({timeRemaining:()=>4});
  }
  paint(0);
  assert.ok(seen[0].x>race.spawn[0]);
  game.clearInput();
  for(let i=1;i<=18&&!seen.some(p=>p.seconds===.5);i++)paint(i*16);
  const projected=seen.find(p=>p.seconds===.5);
  assert.ok(projected);
  const start=game.playTurn.nextAt;
  frame(start);for(let i=1;i<=5;i++)frame(start+100*i);
  assert.equal(game.getState().actor.x,race.spawn[0]);
  assert.equal(projected.x,game.getState().actor.x);
});
test('a paused forecast yields no further positions for a replaced Jungle command',t=>{
  for(const cancel of [
    g=>g.press('right',false),g=>g.press('jump'),g=>g.setHasDash(true),g=>g.clearInput(),
    g=>g.enterMap(race.id),g=>g.setPaused(true),g=>startRace(g,race.id)
  ]){
    const game=createPlateGame(null,{maps:[race]});
    t.after(()=>game.destroy());
    startRace(game,race.id);
    game.press('right');game.step(4);
    const forecast=game.turnPredictions();
    assert.deepEqual(forecast.next(),{value:null,done:false});
    cancel(game);
    assert.equal(forecast.next().done,true);
  }
});
function localRaceTurn(t){
  let frame,now=0;
  const game=createPlateGame(null,{maps:[race],requestFrame:f=>{frame=f;return 1;},cancelFrame(){}});
  t.after(()=>game.destroy());
  const start=()=>startRace(game,race.id);
  const paint=ms=>frame(now+=ms);
  function plan(){
    paint(20);
    for(let i=0;i<2;i++){
      game.notePaint(now,55,60,true,true,race.id);
      paint(60);
    }
    assert.equal(game.playTurn.phase,'planning');
    assert.equal(game.playTurn.recovery.local,true);
  }
  start();
  return {game,paint,plan,start};
}

test('a fresh Jungle run cannot automatically play the previous unsubmitted turn',t=>{
  for(const exit of ['return','restart','start']){
    const {game,paint,plan,start}=localRaceTurn(t);
    const original=game.turnDraft;
    plan();
    game.configureTurn({choice:'stop',ability:'jump'});
    game.configureTurn({reaction:'reverse',landing:'stop'});
    if(exit==='start')start();
    else{
      if(exit==='return')assert.ok(game.enterMap('backup-strats'));
      assert.ok(game.enterMap(race.id));
    }
    plan();
    game.press('right');
    game.finishPreparation(game.playTurn.round);
    paint(16);paint(8.334);
    const s=game.getState();
    assert.equal(game.playTurn.phase,'playback');
    assert.deepEqual([s.actor.x,s.actor.y],[race.spawn[0],race.spawn[1]],exit);
    paint(50);
    assert.ok(game.getState().actor.x>race.spawn[0],exit);
    assert.deepEqual(game.turnDraft,original);
  }
});

test('leaving a local draft preserves earlier submitted choices and turn settings',t=>{
  const {game,plan}=localRaceTurn(t);
  plan();
  game.configureTurn({choice:'reverse',ability:'none',landing:'stop'});
  assert.ok(game.submitTurn());
  const submitted=game.turnDraft;
  assert.ok(game.enterMap(race.id));
  assert.deepEqual(game.turnDraft,submitted);
  plan();
  game.configureTurn({choice:'stop',ability:'jump',reaction:'stop',landing:'reverse',size:1000,automatic:false});
  const edited=game.turnDraft;
  assert.equal(game.enterMap('absent'),false);
  assert.deepEqual(game.turnDraft,edited);
  assert.ok(game.enterMap('backup-strats'));
  assert.deepEqual(game.turnDraft,{...submitted,size:1000,automatic:false});
});
test('an automatically submitted race move survives the next launch',t=>{
  const {game,paint,plan,start}=localRaceTurn(t);
  plan();
  game.configureTurn({choice:'reverse',ability:'jump',reaction:'stop'});
  const accepted=game.turnDraft;
  game.finishPreparation(game.playTurn.round);
  paint(16);
  assert.equal(game.playTurn.phase,'playback');
  start();
  assert.deepEqual(game.turnDraft,accepted);
  plan();
  game.configureTurn({choice:'stop'});
  game.setPaused(true);game.setPaused(false);
  assert.ok(game.enterMap('backup-strats'));
  assert.deepEqual(game.turnDraft,accepted);
});
