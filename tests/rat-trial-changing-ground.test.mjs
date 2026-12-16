import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {makeWorld,S} from './rat-trial-fixture.mjs';
import {mountRatTerrain,quadrilateral} from '../plate/rat-course/terrain-mesh.js';
import {activeFaces} from '../plate/rat-course/projection.js';
import {platesAtFixed} from '../plate/tectonic-plates.js';
import {createHeat} from '../plate/rat-course/challenges/race.js';
const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const {map}=makeWorld();
const face=(h,key)=>Array.from(activeFaces(map.ratWorld.courses[h.level-1],h.map.ratWorld.movement)).find(v=>v.p.id===key);
function review(n,id='inspection'){
 const h=createHeat(map,{level:n,id,host:'test',practiceOnly:true});
 const r=h.enroll({number:1,owner:'Case'});assert(h.begin());
 const stage=new T.Group(),resources=[];
 mountRatTerrain(T,stage,m=>{resources.push(m);return m;},h.map.ratWorld);
 const mesh=key=>stage.children.find(x=>x.userData.surface===key);
 const at=key=>h.map.ratWorld.movement.index.get(key);
 const solid=key=>{
  const p=at(key).plate;
  return [...platesAtFixed(h.map,(p.minX+p.maxX)*S/2,(p.minZ+p.maxZ)*S/2,S)].some(v=>v.id===key);
 };
 const advance=t=>{while(h.clock<t)h.advance();stage.userData.ratFrame();};
 return {h,r,stage,mesh,at,solid,advance,close(){for(const m of resources)m.dispose();}};
}
test('floe positions and visibility agree across the map, collision and native mesh',()=>{
 const key='rat-013-ice-2',a=review(13),other=createHeat(map,{level:13,id:'elsewhere',host:'other'});
 const old=structuredClone(map.space.residentSupport.get(key));
 const until=a.h.objectives.scene.named.get(key).next;
 a.advance(240);
 const moving=a.at(key),object=a.mesh(key);
 assert(moving.x||moving.y||moving.z);assert(a.solid(key));assert(object.visible);
 assert.deepEqual(object.matrixWorld.elements.slice(12,15),[moving.x,-moving.y,moving.z]);
 assert.deepEqual(face(a.h,key).corners,quadrilateral(moving.plate));
 a.advance(until);assert(!a.solid(key));assert(!object.visible);assert(!face(a.h,key));
 assert.equal(other.map.ratWorld.movement.index.get(key).plate.hp,1);
 assert.deepEqual(map.space.residentSupport.get(key),old);
 a.advance(until+300);assert(a.solid(key));assert(object.visible);
 assert.deepEqual(face(a.h,key).corners,quadrilateral(moving.plate));
 assert.deepEqual(map.space.residentSupport.get(key),old);a.close();
});
test('the visible grave mask stays off the walkable overlay and the blocked window stays solid',()=>{
 const p=review(15),grave='rat-015-masked-grave',door='rat-015-clock-shutter';
 assert(p.mesh(grave).visible);assert(!face(p.h,grave));assert(!p.solid(grave));
 assert(p.mesh(door).visible);assert(p.solid(door));assert(face(p.h,door));
 assert(!map.space.residentSupport.has(grave));
 for(let i=1;i<=12;i++)p.h.advance(new Map([['Case',{hand:i}]]));
 assert(!p.h.objectives.scene.opened);assert.equal(p.r.goal.dial.attempts,0);
 assert.equal(p.h.journal.filter(e=>e.kind==='remote-hour').length,12);p.close();
});
test('the clerk opens a passage only from a room, without race membership',()=>{
 const p=review(9),high='rat-009-training-panel',low='rat-009-crypt-panel';
 const clerk=p.h.objectives.scene.visitor;
 assert.equal(p.h.players.size,1);assert(!p.h.players.has(clerk.owner));
 assert(p.solid(high)&&!p.solid(low));
 p.advance(1600);assert(p.solid(high)&&p.solid(low));
 p.advance(2060);assert(!p.solid(high)&&p.solid(low));assert(!p.mesh(high).visible);
 assert(!face(p.h,high));assert(p.mesh(low).visible);assert(face(p.h,low));
 assert.equal(p.h.order.length,0);assert.equal(p.h.taken.size,0);p.close();
 const closed=createHeat(map,{level:9,id:'restricted-event',host:'test',activity:{assembly:true}});
 assert(!closed.enroll({number:1,owner:'Case'}));assert(!closed.begin());
});
test('five cave windows reflect the other heats without adding floors, actors or prizes to this one',()=>{
 const p=review(25),{rooms}=p.h.objectives.scene;
 assert.deepEqual(rooms.map(room=>room.level),[9,13,35,60,93]);
 function check(row,visible){
  const key=row.plate.id;
  assert.equal(row.mask,true);assert.equal(row.visible,visible);
  assert.equal(p.mesh(key).visible,visible);
  assert.equal(p.solid(key),false);assert.equal(face(p.h,key),undefined);
  assert.deepEqual(p.mesh(key).matrixWorld.elements.slice(12,15).map(q=>q||0),[row.x,-row.y,row.z].map(q=>q||0));
 }
 for(const t of [4,680,2060]){
  p.advance(t);
  for(const room of rooms){
   if(room.generation===1)assert.equal(room.field.clock,t);
   else assert(room.field.clock>0&&room.field.clock<t);
   const {guest,frame,mark,route,other,active}=room.glass;
   const running=room.driver.phase==='running';
   check(guest,running);check(frame,running);
   check(mark,room.open());check(route,room.open());check(other,!room.open());
   assert.equal(guest.x,frame.x);assert.equal(guest.y,frame.y);
   for(const [source,tile] of active){
    const shift=room.field.map.ratWorld.movement.index?.get(source.id);
    check(tile,shift?.visible??true);
   }
   assert(!p.h.players.has(room.driver.owner));
  }
 }
 assert(rooms.some(room=>room.generation>1));
 assert.equal(p.h.players.size,1);assert.equal(p.r.goal.zones.size,0);
 assert.equal(p.h.order.length,0);assert.equal(p.h.taken.size,0);p.close();
});
test('staying on the first survival floe fractures it on the same tick as the visible break',()=>{
 const p=review(91),key='rat-091-watch-0';
 p.advance(651);
 assert.equal(p.r.support,key);assert(p.r.body.grounded&&p.solid(key)&&p.mesh(key).visible);
 assert.ok(face(p.h,key));
 p.advance(652);
 assert(!p.r.body.grounded);assert(!p.solid(key));assert(!p.mesh(key).visible);assert(!face(p.h,key));
 assert.deepEqual(p.h.objectives.scene.trace[0],{t:652,key:'watch-0',why:'fracture',racer:'Case'});
 p.advance(1272);
 assert(p.solid(key)&&p.mesh(key).visible&&face(p.h,key));assert.equal(p.r.phase,'void');
 assert.equal(p.h.order.length,0);p.close();
});
