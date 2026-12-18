import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createCourtyardMap} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {practiceGround} from '../plate/rat-course/ground.js';
import {connectedGround} from '../plate/rat-course/atlas/ground.js';
import {startWalk} from '../plate/rat-course/atlas/walk.js';
import {directions,exchange,jungleCircuit,passage} from '../plate/rat-course/atlas/directions.js';
import {drawAtlas} from '../plate/rat-course/atlas/paint.js';
import {atlasFrame} from '../plate/rat-course/atlas/frame.js';
import {outwardRings} from '../plate/rat-course/atlas/atlas.js';
import {openAtlas} from '../plate/rat-course/atlas/session.js';
import {relief} from '../plate/rat-course/hologram.js';
import {mountRatTerrain} from '../plate/rat-course/terrain-mesh.js';
import {PLATE_SCALE as S} from '../plate/plate-movement.js';
import {controls,replay} from '../tools/rat-atlas-walk.mjs';
import {regions} from '../tools/rat-atlas-rings.mjs';
const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const hub=sharedJungleWorld(createCourtyardMap(null,true));
const local=practiceGround(hub),map=connectedGround(local);
const world=map.ratWorld,{atlas:{table,districts,stops},ctx}=world;
const outside={x:40,y:16,z:12};
const canvas=()=>new Proxy({},{get(o,k){
 if(k in o)return o[k];
 if(k==='canvas')return undefined;
 return (...a)=>{for(const q of a)if(typeof q==='number')assert(Number.isFinite(q),String(k));};
}});
test('one index contains the entire walk, one lineup and the six crossing faces from practice',()=>{
 assert.equal(connectedGround(local),map);assert.equal(connectedGround(map),map);
 assert.equal(map.id,hub.id);assert.equal(map.space.residentSupport.size,map.space.plates.length);
 assert.equal(world.geometry,local.ratWorld.geometry);
 assert.deepEqual(world.race,local.ratWorld.race);assert.deepEqual(world.chamber,local.ratWorld.chamber);
 assert.equal(world.lineup,local.ratWorld.lineup);assert.equal(world.lineup.seats.length,100);
 assert.notEqual(map.sharedJungle,local.sharedJungle);
 assert.equal(map.sharedJungle.raceRecordId,local.sharedJungle.raceRecordId);
 for(const p of local.ratWorld.pieces){
  const id=p.id.replace(/apron-crossing-link-(\d)/,(_,n)=>'everywhere-link-'+(51+ +n));
  const q=ctx.pieces.get(id);assert(q,id);
  assert.deepEqual({...q,id:p.id},p);
  assert.equal(map.space.residentSupport.get(id),q);
 }
 assert.equal(world.pieces.length,9920);
 assert.equal(world.courses.length,100);assert.equal(table[0].title,'Jungle Cliffside');
 assert.equal(table[0].area,'Safe Side Jungle');assert.equal(table[86].title,'End of Worlds');
 assert.equal(table.at(-1).title,'Chaos Spiral');
 assert.equal(map.worldFoundation,local.worldFoundation);assert.equal(hub.ratWorld,undefined);
});
test('every entry is grounded, uses its real support and can act without a ticket',()=>{
 for(const [i,t]of table.entries()){
  const walk=startWalk(map,i+1),r=walk.r;
  assert.equal(r.level,t.number);assert.equal(r.support,t.entry.support);assert.equal(r.body.grounded,true);
  assert.equal(r.body.x,t.entry.x*S);assert.equal(r.body.y,t.entry.y*S);assert.equal(r.body.z,t.entry.z*S);
  assert.equal(r.bank,undefined);assert.equal(r.place,undefined);
  for(let k=0;k<6;k++)walk.advance({forward:true,teleport:true});
  assert.equal(r.phase,'running');assert(!r.body.warpSequence);assert.equal(r.level,i+1);
 }
 const r=startWalk(map,25).r;
 assert.equal(r.physical,1);assert.equal(r.district,25);assert.equal(r.level,25);
 assert.equal(startWalk(map,87).r.physical,38);
 assert.throws(()=>startWalk(map,0));assert.throws(()=>startWalk(map,101));
});
test('99 actual approaches, 99 exits and all 99 road dividers use shared landings',()=>{
 assert.equal(stops.length,99);assert.equal(districts.length,99);
 assert.equal(new Set(stops.map(s=>s.n)).size,99);assert(!stops.some(s=>s.n===87));
 const spine=table[86].path;assert.equal(spine.length,283);assert.equal(spine[0],spine.at(-1));
 for(const q of stops){
  const {enter,exit,on,off}=exchange(world,q.n);
  assert.equal(enter.at(-1),table[q.n-1].entry);assert.equal(exit[0],table[q.n-1].terminal);
  for(const [a,b]of [[enter[0],spine[off]],[exit.at(-1),spine[on]]]){
   for(const k of ['x','y','z','support'])assert.equal(a[k],b[k],a.id);
  }
  assert.equal(spine[on].sharedWith,exit.at(-1).id);
  for(const [key,list] of [['enter',enter],['leave',exit]]){
   const [ids]=controls['rat-'+String(q.n).padStart(3,'0')+'/road-'+key];
   // The original survey did not distinguish the two green turn boards
   // and the foot of the bank. Retain every other transfer in the archive.
   const route=ids.slice();
   if(q.n===1&&key==='enter'){
    route.splice(route.indexOf('rat-001/pair-3'),0,'rat-001/bank-foot','rat-001/green-out');
    route.splice(route.indexOf('rat-001/board-3'),0,'rat-001/turn-4');
   }
   assert.deepEqual(list.map(p=>p.id),route);
  }
 }
 for(const d of districts){
  assert(Math.abs(Math.hypot(d.divider.dx,d.divider.dz)-1)<1e-6);
  for(const [n,m,dir]of [[d.a,d.b,1],[d.b,d.a,-1]]){
   const way=passage(world,n,m);
   assert.equal(way.path[0],table[n-1].terminal);
   assert.equal(way.path.at(-1),table[m-1].entry);assert.equal(way.direction,dir);
  }
 }
 assert.equal(directions(world,87,{reverse:true}).plan[1],spine.at(-2));
 assert.equal(jungleCircuit(world).length,239);
});
test('the four-ring review identifies closures and rejects equal plans, including rotated mirrors',()=>{
 const {rows,pairs,comparisons}=regions(world);
 assert.equal(rows.length,100);assert.equal(comparisons.filter(q=>q.kind==='87 street').length,99);
 assert.equal(pairs.filter(p=>p.residual<=.001).length,0);
 assert.equal(pairs.filter(p=>p.parent).length,0);
 for(const row of rows){
  const list=row.walk.rings.flat().map(k=>k.to);
  assert.equal(list.length,new Set(list).size);assert(!list.includes(row.n));
  assert(row.plan.length>0&&row.main.length);assert(row.sourceAndAdaptation&&row.open);
 }
 const root=outwardRings(world,1);
 assert.deepEqual(root.rings.map(row=>row.map(q=>q.to)),[[24,25,99,23],[3,100],[37,2],[5,14]]);
 assert.deepEqual(root.closures.map(q=>[q.from,q.to]),[[24,23],[25,99]]);
});
test('registered controls still land on the cave turn, outer valley, lower return and Jungle transfer',()=>{
 for(const id of ['rat-025/chambers','rat-020/around','rat-099/way-up','rat-001/road-enter']){
  const r=replay(map,id);assert.equal(r.reason,undefined,JSON.stringify(r));assert.equal(r.legs,r.landed);assert(r.maximum<=51);
 }
});
test('100 glass plans and 100 solid plans share their projection and have no conflicting labels',()=>{
 const c=canvas();
 for(const layer of ['glass','solid'])for(const t of table){
  const state={walk:true,model:world,selected:t.number,layer,outside,plan:t.path};
  const {tags,markers,dividers}=drawAtlas(c,world,state,912,666);
  const edges=relief(world,state);assert(edges.length,t.title);
  for(const face of edges)for(const [u,v,h]of face.pts){
   assert(u>0&&u<1&&v>0&&v<1&&h>0,t.title);
  }
  if(layer==='glass'){
   assert.equal(tags.filter(v=>v.id.startsWith('region-')).length,t.number===87?7:t.adjacent.length);
   assert.equal(dividers.length,t.number===87?99:2);
   if(t.number===87)assert.equal(new Set(markers).size,99);
  }
  for(const [i,q] of tags.entries()){
   assert(q.x-q.w/2>=0&&q.x+q.w/2<=912&&q.y-q.h/2>=0&&q.y+q.h/2<=491);
   for(const other of tags.slice(i+1))assert(Math.max(Math.abs(other.x-q.x)-(other.w+q.w)/2,
    Math.abs(other.y-q.y)-(other.h+q.h)/2)>=6,t.title);
  }
 }
});
test('cabinet taps and avatar bearing rotate in the same frame with no coordinate change on focus',()=>{
 const atlas=openAtlas(local);
 const pose=()=>atlas.view({layer:'glass',outside,id:'drive-rat-race',actor:null,pane:null});
 const g=canvas();const q=pose();
 atlas.draw(g,q,912,666,{});
 const {tags}=drawAtlas(g,world,q,912,666);
 for(const t of tags.filter(t=>t.id.startsWith('region-')))assert.equal(atlas.picked(t.x/912,(t.y+82)/666,'glass'),+t.id.slice(7));
 const a={x:52,y:6,z:16,lookX:0,lookZ:-1024};
 const p={x:a.x,y:a.y,z:a.z-200};
 const frame=()=>atlasFrame(world,{actor:a,layer:'inside',selected:1},560,262);
 assert(frame().trace(p)[1]<frame().trace(a)[1]);a.lookZ=1024;
 assert(frame().trace(p)[1]>frame().trace(a)[1]);
 const box=frame().trace(a);assert.equal(box[0],280);
});
test('the real mounted terrain is made of finite, bounded polygons for both camera paths',()=>{
 const scene=new T.Group(),owned=new Set();
 const {batches,faces}=mountRatTerrain(T,scene,x=>(owned.add(x),x),world);
 assert.equal(scene.children.length,batches);assert.equal(faces,world.pieces.length*12);
 let pointCount=0,faceCount=0,panelCount=0,windows=0;
 assert(batches<1000);assert(scene.children.some(q=>q.material.transparent));
 for(const mesh of scene.children){
  assert(mesh.isMesh&&!mesh.isPoints);assert(mesh.userData.ratSurface);
  const g=mesh.geometry;
  pointCount+=g.getAttribute('position').count;faceCount+=g.index.count/3;
  assert(g.index.array.every(i=>i<g.getAttribute('position').count));
  assert(Number.isFinite(g.boundingSphere.radius));assert(g.boundingSphere.radius>0);
  for(const k of ['color','position','normal'])assert(g.getAttribute(k).array.every(Number.isFinite));
  // Inspect every district batch, including the elevated and lower roads.
  // Near walls replace exactly the eight side triangles per contact plate.
  assert.equal(mesh.workshopLod.base,g);
  assert.deepEqual(mesh.previewRange(),[0,g.index.count/3]);
  assert.equal(mesh.workshopLod.detail.index.count,g.index.count);
  assert(mesh.children.length);
  for(const panel of mesh.children){
   assert.equal(panel.workshopLod.detail.index.count,0);
   const shape=panel.geometry;
   assert(shape.index.count>0);
   assert(shape.index.array.every(i=>i<shape.attributes.position.count));
   assert(shape.attributes.position.array.every(Number.isFinite));
   assert(shape.attributes.color.array.every(Number.isFinite));
   assert.equal(panel.material.map,null);
   panelCount+=shape.index.count/3;
   if(panel.material.transparent){
    assert.equal(panel.material.opacity,.4);
    assert.equal(panel.material.depthWrite,false);
    windows++;
   }
   assert.deepEqual(panel.previewRange(),[0,shape.index.count]);
  }
  mesh.userData.renderLodVariant='detail';
  assert.deepEqual(mesh.previewRange(),[0,g.index.count]);
  for(const panel of mesh.children)assert.deepEqual(panel.previewRange(),[0,0]);
  mesh.userData.renderLodVariant='base';
 }
 assert(panelCount>faceCount&&windows>0);
 assert.equal(pointCount,world.pieces.length*8);assert.equal(faceCount,faces);
 for(const obj of owned)obj.dispose?.();
});
