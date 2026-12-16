import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {openRatProgress} from '../plate/rat-course/atlas/progress-geometry.js';
const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const data=JSON.parse(readFileSync(new URL('../plate/rat-course/atlas/progress.json',import.meta.url)));
const ext=b=>[b.min.x,-b.max.y,b.min.z,b.max.x,-b.min.y,b.max.z];
const point=v=>[v.x,-v.y,v.z];

test('abandoning the progress view before entry skips the terrain mount',async()=>{
 const controller=new AbortController();
 const view=openRatProgress(null,{signal:controller.signal});
 controller.abort();
 assert.equal(await view,null);
 assert.equal(await openRatProgress(null,{signal:controller.signal}),null);
});

test('arrival addresses and extents agree with all 100 actual courses in the isolated cabinet',async()=>{
 const v=await openRatProgress(T);
 try{
  assert.equal(data.slots.length,100);
  assert.equal(new Set(data.slots.map(d=>d.level)).size,100);
  assert.deepEqual(ext(v.bounds),data.bounds);
  assert.equal(data.counts.confirmed,15);
  assert.equal(data.counts.candidate,85);
  assert.equal(data.counts.throughContacts,v.counts.throughContacts);
  assert.equal(data.counts.levels,v.counts.courses);
  assert.equal(v.counts.terrainFaces,12*v.counts.plates);
  assert.equal(v.counts.miniatures,0);
  assert.equal(data.park.placed,false);
  assert.equal(data.park.conflicts.length,2);
  let solid=0;
  for(const [i,d]of data.slots.entries()){
   const q=v.focus(d.level);
   assert.equal(i+1,d.slot);
   assert.deepEqual(ext(q.bounds),d.extent);
   assert.deepEqual(point(q.entry),d.entry);
   assert(q.path[0].equals(q.entry)&&q.path.at(-1).equals(q.exit));
   assert(q.bounds.containsPoint(q.entry));
   assert.equal(d.status,d.candidates.length===1?'confirmed':'candidate');
   assert(d.candidates.includes(d.level)&&d.label&&d.reason&&d.reason.length<110);
   if(d.status==='confirmed')solid++;
  }
  assert.equal(data.counts.confirmed,solid);
  assert.equal(v.focus(87).adjacent.length,99);
  for(const n of [0,1.5,'1',101])assert.equal(v.focus(n),null);
  const meshes=v.root.children;
  assert(meshes.every(m=>m.isMesh));
  for(const k of ['startingPosts','startingEnds','surveySurface','surveyWalkGlass','ratSurface'])
   assert(meshes.some(m=>m.userData[k]),k);
 }finally{v.dispose();}
});

test('a view has independent transforms, route values and lifetime even on nested Back',async()=>{
 const ctrl=new AbortController();
 const a=await openRatProgress(T,{signal:ctrl.signal}),b=await openRatProgress(T);
 try{
  const scene=new T.Scene();
  scene.add(a.root,b.root);
  a.root.scale.setScalar(.125);
  a.focus(1).path[0].set(1,2,3);
  assert(a.focus(1).path[0].equals(b.focus(1).entry));
  assert.equal(b.root.scale.x,1);
  const resources=r=>new Set(r.children.flatMap(m=>[m.geometry,m.material]));
  const left=resources(a.root),right=resources(b.root);
  let gone=0;
  for(const item of left){
   assert(!right.has(item));
   item.addEventListener('dispose',()=>gone++);
  }
  ctrl.abort();a.dispose();
  assert.equal(gone,left.size);
  assert.equal(a.root.children.length,0);
  assert.equal(a.focus(1),null);
  assert.deepEqual(scene.children,[b.root]);
  assert(b.root.children.length>0);
 }finally{a.dispose();b.dispose();}
});

test('the gallery is visible only on the reviewed proposal at the matched Old Hall landing',async()=>{
 const {mountCourseHall}=await import('../plate/rat-course/atlas/miniatures.js');
 const candidate=await openRatProgress(T,{mountHall:mountCourseHall}),main=await openRatProgress(T);
 const triangles=view=>view.root.children.reduce((total,{geometry})=>
  total+(geometry.index?.count??geometry.attributes.position.count)/3,0);
 try{
  assert.equal(main.counts.miniatures,0);
  assert.equal(candidate.counts.miniatures,data.counts.practicePads);
  assert.equal(candidate.counts.plates,main.counts.plates);
  assert.equal(triangles(main),180854);
  assert.equal(triangles(candidate),209924);
  assert.deepEqual(candidate.focus(11),main.focus(11));
  assert.equal(candidate.focus(87).path.length,283);
 }finally{main.dispose();candidate.dispose();}
});

test('the placement pane reads alternative numbers and preserves unplaced park status',async()=>{
 const {chartSurface}=await import('../plate/rat-course/atlas/placement-glass.js');
 const {progressGround}=await import('../plate/rat-course/atlas/progress-geometry.js');
 const map=progressGround('test'),chart=chartSurface(data,map.ratWorld);
 const text=[],dashes=[];
 const c=new Proxy({fillText:label=>text.push(String(label)),setLineDash:p=>dashes.push(p.join()),
  measureText:s=>({width:s.length*9})},{get:(o,k)=>k in o?o[k]:()=>{}});
 const slot=data.slots[86];
 assert.notEqual(slot.level,87);
 chart.paint(c,{selected:slot.level},912,666);
 assert(text.includes(slot.label));
 assert(text.includes(slot.candidates.join('  ')));
 assert(text.includes('15 confirmed'));assert(text.includes('85 tentative'));
 assert(dashes.includes('')&&dashes.includes('2,4'));
 assert.equal(data.park.status,'considered');assert(!data.park.placed);
 assert(!data.slots.some(r=>/https?:|@|\.patch|worker|token|calendar|schedule/i.test(r.reason)));
 assert.equal(map.devices.length,0);assert(!map.worldLayout.places.length);
});
