import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {openRatProgress} from '../plate/rat-course/atlas/progress-geometry.js';
const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const data=JSON.parse(readFileSync(new URL('../plate/rat-course/atlas/progress.json',import.meta.url)));
const ext=b=>[b.min.x,-b.max.y,b.min.z,b.max.x,-b.min.y,b.max.z];
const point=v=>[v.x,-v.y,v.z];
// 331 fitted solids and 23 home panels. The exterior house stays with
// the World. Count the caps, two-layer posts and numbered rims separately.
const startFaces=(331+23)*12+430+100*(68+12)+4048;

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
  assert.equal(triangles(main),main.counts.terrainFaces+startFaces);
  // The miniature also loses the fourteen unsupported basin caps.
  assert.equal(triangles(candidate),main.counts.terrainFaces+startFaces+29074);
  assert.deepEqual(candidate.focus(11),main.focus(11));
  assert.equal(candidate.focus(87).path.length,283);
 }finally{main.dispose();candidate.dispose();}
});

test('the placement pane reads alternative numbers and preserves unplaced park status',async()=>{
 const {chartSurface}=await import('../plate/rat-course/atlas/placement-glass.js');
 const {progressGround}=await import('../plate/rat-course/atlas/progress-geometry.js');
 const map=progressGround('test'),chart=chartSurface(data,map.ratWorld);
 const text=[],dashes=[],rows=[];
 const c=new Proxy({fillText:(label,x,y)=>{text.push(String(label));if(x===631)rows.push(y);},setLineDash:p=>dashes.push(p.join()),
  measureText:s=>({width:s.length*9})},{get:(o,k)=>k in o?o[k]:()=>{}});
 const slot=data.slots[86];
 assert.notEqual(slot.level,87);
 chart.paint(c,{selected:slot.level},912,666);
 assert(text.includes(slot.label));
 assert(text.includes(slot.candidates.join('  ')));
 assert(text.includes('15 confirmed'));assert(text.includes('85 tentative'));
 assert(dashes.includes('')&&dashes.includes('2,4'));
 for(const item of data.slots){
  text.length=rows.length=0;
  chart.paint(c,{selected:item.level},912,666);
  assert(text.includes(item.label)&&text.includes('Proposed only'));
  assert(text.join(' ').includes(data.park.conflicts[1]));
  assert(rows.length>8&&rows.at(-1)<565);
  assert(rows.every((y,i)=>!i||y-rows[i-1]>=25));
 }
 assert.equal(data.park.status,'considered');assert(!data.park.placed);
 assert(!data.slots.some(r=>/https?:|@|\.patch|worker|token|calendar|schedule/i.test(r.reason)));
 assert.equal(map.devices.length,0);assert(!map.worldLayout.places.length);
});

test('the optional park study shows the actual terrace and spiral only once without changing the connected walk',async()=>{
 const raw=readFileSync(new URL('../plate/rat-course/atlas/progress-park.json',import.meta.url));
 const {createHash}=await import('node:crypto');
 const {courseWorld}=await import('../tools/rat-level-one-drive.mjs');
 const park=JSON.parse(raw),p=data.park.approach;
 assert.equal(p.sha256,createHash('sha256').update(raw).digest('hex'));
 assert.equal(park.revision,data.revision);assert.equal(park.placed,false);
 assert.equal(park.plates.length,p.plates);assert.deepEqual(p.route,park.route);
 assert.deepEqual(park.route[0],data.park.fromGallery);
 const {approachSurface}=await import('../plate/rat-course/atlas/placement-glass.js');
 const graphics=await import('../plate/rat-course/atlas/progress-geometry.js');
 const study=graphics.progressGround('arrival-park',null,park),live=graphics.progressGround('arrival-main');
 for(const p of park.plates){
  assert.equal(study.space.residentSupport.get(p.id),p);
  assert.equal(live.space.residentSupport.has(p.id),false);
 }
 const words=[],dashes=[];
 const c=new Proxy({fillText:s=>words.push(String(s)),setLineDash:s=>dashes.push(s.join()),
  measureText:s=>({width:s.length*9})},{get:(o,k)=>k in o?o[k]:()=>{}});
 approachSurface(data,park,study.ratWorld).paint(c,{},912,666);
 assert(words.includes('Exterior proposal')&&words.includes('Site undecided')&&dashes.includes('9,8'));
 const map=courseWorld(),m=map.ratWorld,base=m.pieces.filter(p=>!p.id.startsWith('rat-001-park-'));
 const before=[m.pieces.length,map.space.plates.length,map.space.residentSupport.size,m.ctx.sites.size];
 const v=await openRatProgress(T,{park});
 try{
  assert.equal(v.counts.plates,base.length+17);
  assert.equal(v.counts.spiralBoards,501);
  assert.equal(v.root.children.reduce((n,{geometry:g})=>n+(g.index?.count??g.attributes.position.count)/3,0),base.length*12+startFaces+4216);
  assert.equal(v.counts.terrainFaces,(base.length+17)*12);
  assert.equal(v.counts.spiralBoards,v.root.children.filter(m=>m.userData.spiralBoard).length);
  assert(v.root.children.some(m=>m.userData.plateId==='spiral-board-73'));
  assert.equal(v.approach.status,'candidate');
  assert.deepEqual(point(v.approach.terrace),park.trace.at(-1).slice(1));
  assert.equal(park.trace.at(-1)[0],p.walk.there);
  assert(v.approach.path[0].distanceTo(v.focus(1).entry)<.001);
  assert(v.approach.terrace.distanceTo(new T.Vector3(-4700,-312,-11693))<1);
  await assert.rejects(openRatProgress(T,{park:{...park,placed:true}}),/Mismatched/);
 }finally{v.dispose();}
 assert.deepEqual([m.pieces.length,map.space.plates.length,map.space.residentSupport.size,m.ctx.sites.size],before);
});
