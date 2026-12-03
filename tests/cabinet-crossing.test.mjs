import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {cabinetExhibit,exhibitGate,mountCabinetExhibit,setExhibitDestination} from '../plate/cabinet-exhibit.js';
import {createPlateGame,PLATE_DEVICES} from '../plate/plate-runtime.js';
import {BASIS_SCALE} from '../plate/plate-movement.js';
import {createHollowSoulScene} from '../plate/hollow-soul-scene.js';
import {RAT_MAPS} from '../plate/rat-maps.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

test('the Rat Race entrance is rendered and walkable at the far end before the course begins',async()=>{
  const course=RAT_MAPS[0];
  const game=createPlateGame(null,{maps:[course],cameraBasis:()=>({rightX:BASIS_SCALE,rightZ:0})});
  game.start({mode:'play'});
  game.selectDevice('subgame-2');
  const departure=game.getState(),device=PLATE_DEVICES.find(d=>d.id==='subgame-2');
  const zone=cabinetExhibit(departure,device,1);
  assert.equal(game.enterExhibit(zone),true);
  setExhibitDestination(zone,{map:await game.prepareMap(course.id)});
  const exhibit=zone.cabinetExhibit;
  assert.deepEqual(exhibit.arrival.start,{x:course.spawn[0],y:course.spawn[1],z:0});
  assert.equal(exhibitGate(zone,game.getState().actor),null);
  const count=zone.space.plates.length;
  setExhibitDestination(zone,{map:course});
  assert.equal(zone.space.plates.length,count);
  const group=new T.Group(),resources=new Set(),own=r=>{resources.add(r);return r;};
  mountCabinetExhibit(T,group,own,own(new T.BoxGeometry(1,1,1)),zone);
  const {bounds}=exhibit.arrival;
  const arrivalMeshes=group.children.filter(m=>{
    const b=new T.Box3().setFromObject(m);
    return b.min.z>=bounds.minZ-.01 && b.max.z<=bounds.maxZ+.01 &&
      b.min.x>=bounds.minX-.01 && b.max.x<=bounds.maxX+.01 && b.max.z-b.min.z>20;
  });
  assert.ok(arrivalMeshes.length>0);
  function walk(key,reached){
    game.press(key);
    for(let i=0;i<2800 && !reached(game.getState().actor);i++)game.step(1);
    game.press(key,false);
    assert.ok(reached(game.getState().actor),key);
  }
  // Leave the captured courtyard, walk beside the terraces, then cross the arch.
  walk('left',a=>a.x<=exhibit.x-65);
  walk('backward',a=>a.z>=exhibit.z+795);
  walk('right',a=>a.x>=exhibit.x-3);
  assert.equal(exhibitGate(zone,game.getState().actor),null);
  walk('backward',a=>exhibitGate(zone,a)==='enter');
  const state=game.getState();
  assert.equal(exhibitGate(zone,state.actor),'enter');
  assert.equal(state.map.id,zone.id);
  game.enterMap(course.id);
  const arrived=game.getState();
  assert.deepEqual([arrived.actor.x,arrived.actor.y,arrived.actor.z],[course.spawn[0],course.spawn[1],0]);
  assert.equal(arrived.map.cabinetExhibit,undefined);
  game.enterMap(departure.map.id);
  assert.deepEqual([game.getState().actor.x,game.getState().actor.z],[departure.actor.x,departure.actor.z]);
  resources.forEach(r=>r.dispose());
});

test('the Hollow Soul side and entered campaign use the same acknowledged save without a second open',async()=>{
  let opens=0;
  const room={revision:12,room:'starter:K0',avatar:{x:233,y:125},
    bounds:{minX:220,maxX:245,minY:110,maxY:145},landmarks:[],offers:[]};
  const scene=createHollowSoulScene({loadClient:async()=>({open:async()=>{opens++;return room;}})});
  const prepared=await scene.prepareEntrance();
  assert.equal(scene.getState().visible,false);
  assert.equal(prepared.plate.map.id,'hollow-soul:starter:K0');
  await scene.open(prepared);
  assert.equal(opens,1);
  assert.deepEqual(scene.getState().plate,prepared.plate);
});
