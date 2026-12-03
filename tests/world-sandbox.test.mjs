import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldSandbox} from '../plate/world-sandbox.js';
import {courtyardCadence} from '../plate/courtyard-cadence.js';
import {platesAtFixed} from '../plate/tectonic-plates.js';

function device(){
  const data=new Map([['max.sandbox.v1.seed','318']]);
  return {localStorage:{getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)}};
}

test('standing at the public spawn keeps nearby residents visible as they pass each other',()=>{
  const sandbox=createWorldSandbox(device());
  const game=createPlateGame(null,{stepSandbox:sandbox.step}),{map,actor}=game.start({mode:'play'});
  let previous=new Set(),rapidReturns=0,arrivals=0,lastArrival=-Infinity;
  const lastSeen=new Map();
  try{
    sandbox.housing.attach(map);
    for(let t=0;t<=1200;t+=4){
      if(t)game.step(4);
      sandbox.population.setResidents(sandbox.housing.view().residents);
      const visible=new Set(sandbox.population.view(map,actor).map(p=>p.id));
      assert.ok(visible.size<=4);
      for(const id of visible){
        if(t && !previous.has(id)){
          arrivals++;
          assert.ok(t-lastArrival>=240,'arrivals should be spaced at the stationary spawn');
          lastArrival=t;
          if(t-lastSeen.get(id)<120)rapidReturns++;
        }
        lastSeen.set(id,t);
      }
      previous=visible;
    }
    assert.ok(arrivals>0 && arrivals<=5,'residents can leave and arrive individually');
    assert.equal(rapidReturns,0);
  }finally{sandbox.housing.destroy();game.destroy();}
});

test('stationary courtyard coasts while local inhabitants walk and refreshes immediately for a moving shared peer',()=>{
  const sandbox=createWorldSandbox(device());
  const game=createPlateGame(null,{mobilePlates:sandbox.mobile});
  const state=game.start({mode:'play'});
  const interval=courtyardCadence();
  const shared={...state.actor,id:'visitor',kind:'player'};
  function scene(peer){
    const locals=sandbox.population.view(state.map,state.actor,[peer]);
    return {...state,peers:[peer,...locals]};
  }
  const before=scene(shared);
  assert.equal(interval(0,before,[0,0],[]),0);
  game.step(60);
  const after=scene(shared);
  assert.ok(after.peers.length>1);
  assert.notDeepEqual(after.peers.slice(1),before.peers.slice(1));
  assert.ok(interval(500,after,[0,0],[])>0);
  assert.equal(interval(501,scene({...shared,x:shared.x+1}),[0,0],[]),0);
  game.destroy();
});

test('local slots yield to covered peers; observations and paid discoveries survive reopening',async()=>{
  const browser=device(),s=createWorldSandbox(browser),p=s.population;
  const game=createPlateGame(null,{mobilePlates:s.mobile});
  const {map,actor}=game.start({mode:'play'});
  const near=p.view(map,actor);
  assert.equal(near.length,4);
  assert.ok(near.every(e=>e.approximate && Math.hypot(e.x-actor.x,e.y-actor.y,e.z-actor.z)>=100));
  assert.equal(p.counts().localPeople,99);assert.equal(p.counts().localBots,1000);
  const bot=near.find(e=>e.bot).ordinal;
  await p.transact(bot,0,true);
  const b=p.briefing(bot);
  const owner=(Number(b.clue.match(/register (\d+)/)[1])-1)*10+Number(b.trace.match(/signature (\d+)/)[1])-1;
  await p.transact(bot,owner,false);await p.transact(bot,owner,false);
  assert.equal(p.economy().revealed,1);
  assert.equal(p.economy().locked,10);assert.equal(p.economy().credits,10);
  const real=Array.from({length:8},(_,i)=>({...actor,id:'server-'+i,kind:'player'}));
  assert.deepEqual(p.view(map,actor,real),[]);
  assert.equal(1+p.counts().localPeople+p.counts().networkPeople,100);
  assert.equal(p.counts().localPeople,91);
  p.view(map,actor,[{...actor,id:'server-bot',kind:'bot'}]);assert.equal(p.counts().localBots,999);
  game.step(1200);p.checkpoint();await Promise.resolve();
  const loaded=createWorldSandbox(browser).population;
  assert.equal(loaded.economy().receipts.length,2);
  assert.equal(loaded.economy().tasks,1);
  assert.equal(loaded.economy().survey.price,1);
  assert.equal(loaded.counts().clock,1200);
});

test('the fast mobile slab carries its rider; equal-mass duels and heavier impacts change actual bodies',()=>{
  const browser=device(),s=createWorldSandbox(browser),game=createPlateGame(null,{mobilePlates:s.mobile});
  const {map}=game.start({mode:'play'});s.mobile.attach(map);
  const p=s.mobile.bodies[0];game.placeActor({x:p.x,y:p.floor,z:p.z});
  const before=p.x;game.step();
  assert.equal(game.getState().actor.x,p.x);
  assert.ok(Math.abs(p.x-before)>2.25);
  assert.ok([...platesAtFixed(map,p.x,p.z,1)].some(s=>s.id===p.id));
  game.step(299);const stats=s.mobile.counts();
  assert.ok(stats.duels>0 && stats.impacts>0);
  assert.equal(s.mobile.bodies.find(p=>p.id==='tug').hp,100);
  assert.equal(s.mobile.bodies.find(p=>p.id==='skiff-3').hp,0);
  assert.equal(map.space.plates[0].minX,-24);
  s.mobile.checkpoint();
  const again=createWorldSandbox(browser);again.mobile.attach(map);
  assert.deepEqual(again.mobile.counts(),stats);
  assert.equal(again.mobile.bodies.find(p=>p.id==='skiff-3').hp,0);
});
