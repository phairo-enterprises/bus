import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createWorldPlay} from '../plate/world-play.js';
import {DEV_SPIRAL_LEVELS} from '../plate/dev-spiral-path.js';
import {createLocalPlates} from '../plate/local-link-plates.js';
import {WORLD_PLACES,worldSpace} from '../plate/world-landmarks.js?v=void-20261202-1';

function open(t){
  const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  const world=createWorldPlay(game,()=>null,()=>{});
  return {game,world,actor:()=>game.getState().actor};
}

test('each active excerpt joins its registered Spiral bend in both walking directions',async t=>{
  const {game,actor,world}=open(t);
  const map=game.courtyardMap,source=structuredClone(worldSpace.plates.filter(p=>p.museumId||p.dockId));
  const reached=new Set();
  for(const row of world.places.filter(p=>p.exampleId)){
    for(const id of new Set([row.exampleDestination,...row.exampleVisits.map(p=>p.id)])){
      const place=world.places.find(p=>p.id===id && p.museumGame);
      if(!place)continue;
      assert.ok(await world.playCityExample(row.exampleId,id));
      reached.add(id);
      assert.equal(actor().grounded,true);
      assert.deepEqual([actor().x,actor().y,actor().z],[place.x,place.y,place.z]);
      const joint=DEV_SPIRAL_LEVELS.find(p=>p.start.z===place.z&&p.start.y===place.y&&Math.abs(p.start.x-place.x)<400);
      assert.ok(joint);
      for(const target of [joint.start.x,place.x]){
        const sign=Math.sign(target-actor().x),key=sign===1?'right':'left';
        game.press(key,true);
        for(let step=0;(target-actor().x)*sign>0;step++){
          assert.ok(step<450,'reachable joint '+id);
          game.step();
          assert.ok(actor().grounded);
          assert.equal(actor().y,joint.start.y);
          assert.equal(actor().z,joint.start.z);
        }
        game.press(key,false);
      }
    }
  }
  assert.equal(reached.size,4);
  assert.equal(game.getState().map,map);
  assert.deepEqual(worldSpace.plates.filter(p=>p.museumId||p.dockId),source);
  for(const p of source){
    const registered=map.space.plates.filter(s=>s.id===p.id);
    assert.equal(registered.length,1);
    assert.ok(map.jungleGround.exterior.plates.includes(registered[0]));
    assert.notEqual(registered[0].minX,p.minX);
  }
});

test('first push starts at the assigned slip, then saved travel and explicit old coordinates win',async t=>{
  const {game,actor,world}=open(t);
  const p=world.places.find(p=>p.museumGame);
  assert.ok(await world.go(p));
  assert.equal(world.moveMuseumPlate(p.id,'push',1,0),p.id);
  game.step(12);
  const save=world.capture();
  assert.equal(save.app.museumRoutes[p.id].x,p.x);
  assert.equal(actor().x,p.x+12);
  assert.ok(world.restore(save));
  game.step(20);
  const moved=world.places.find(q=>q.id===p.id);
  assert.equal(moved.x,p.x+29);
  assert.equal(actor().grounded,true);
  // Outer coordinates round to the nearest wire millimetre on scene load.
  assert.ok(Math.abs(actor().x-moved.x)<=.015);
  const {x,z}=WORLD_PLACES.find(q=>q.id===p.id);
  const prior=createLocalPlates({museumRoutes:{[p.id]:{x,z,tick:0,target:{x,z}}}});
  game.setWorldLayout(prior.layout);
  assert.equal(world.places.find(q=>q.id===p.id).x,x);
  assert.ok(game.courtyardMap.space.plates.some(s=>s.id===p.id&&s.minX<x&&s.maxX>x));
});

test('authored cities, extra examples and a local link retain separate supported bodies',t=>{
  const {game,actor,world}=open(t);
  const link=world.addPlace('Local example','https://example.org/');
  for(const id of [...world.places.filter(p=>p.exampleId).map(p=>p.id),link]){
    assert.ok(world.enterPlate(id),id);
    game.step();
    assert.ok(actor().grounded);
    const pose=actor(),save=world.capture();
    assert.equal(save.app.platePresences.activeId,id);
    assert.ok(world.restore(save));
    assert.deepEqual([actor().x,actor().y,actor().z],[pose.x,pose.y,pose.z]);
    assert.ok(world.leavePlate());
  }
});
