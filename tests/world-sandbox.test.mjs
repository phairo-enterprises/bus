import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldSandbox} from '../plate/world-sandbox.js';
import {platesAtFixed} from '../plate/tectonic-plates.js';

function device(){
  const data=new Map([['max.sandbox.v1.seed','318']]);
  return {localStorage:{getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)}};
}

test('local slots yield to covered peers; observations and paid discoveries survive reopening',async()=>{
  const browser=device(),s=createWorldSandbox(browser),p=s.population;
  const game=createPlateGame(null,{mobilePlates:s.mobile});
  const {map,actor}=game.start({mode:'play'});
  const near=p.view(map,actor);
  assert.equal(near.length,8);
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
