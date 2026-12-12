import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createLocalPlates} from '../plate/local-link-plates.js';
import {authoredCityExamples} from '../plate/gauge-city-roster.js';
import {composeWorkshop,createPieceLibrary,createWorkshop,workshopKey} from '../plate/plate-workshop.js';
import {createCourtyardMap,PLATE_DEVICES} from '../plate/plate-runtime.js';
import {createCourtyardStream} from '../plate/courtyard-stream.js';
import {TERRAIN_CHUNKS} from '../plate/courtyard-catalog.js';
import {rehearsalDraft,rehearsalRun,rehearsalPoint,rehearsalLayout,rehearsalSeed,RehearsalLayoutUnavailable} from '../plate/rehearsal-actor.js';
import {createRehearsals} from '../plate/rehearsal-store.js';

const pose=(x,y,z)=>({x,y,z,facing:1,lookX:1024,lookZ:0});
function draft(map,actor=pose(390,430,116),target=462){
  const row=rehearsalDraft({map,actor,abilities:{}},'runner');
  row.name='Local route';row.route=[rehearsalPoint(map,target,actor.z)];
  return row;
}
function movingDock(id='dark-souls',extra=[]){
  const cities=createLocalPlates(),rows=authoredCityExamples(),library=createPieceLibrary(PLATE_DEVICES,null);
  cities.setExamples(rows);
  function workspace(){
    let data;
    return createWorkshop({library,storage:{getItem:()=>data??null,setItem:(_,v)=>{data=v;}}});
  }
  const source=workspace(),local=workspace();
  source.newPlate('Dock',id);
  source.place({name:'Deck and canopy',parts:[
    {asset:'shape/box',size:[144,15,98],x:0,y:0,z:0,turn:0},
    {asset:'shape/sphere',size:[56,52,44],x:72,y:105,z:47,turn:0},...extra
  ]},{x:0,y:0,z:0,turn:0});
  function project(document=source.document,revision=1){
    local.replaceRemote({plates:[{id:document.id,revision,owned:false,
      community:{document,title:rows.find(r=>r.id===id).title,ordinal:1,handle:'author'}}]});
    const parts=local.projected();
    cities.setCommunityParts(parts);
    return createCourtyardMap(composeWorkshop(cities.layout,parts,library,PLATE_DEVICES,workshopKey(JSON.stringify(parts))),true);
  }
  const city=()=>cities.places.find(p=>p.exampleId===source.document.id);
  function grow(){
    assert.ok(cities.recordNewsArrival({compilationId:city().exampleId,plateId:city().id,
      readerId:'local-reader',readTick:120,arrivalTick:121}));
    return project();
  }
  return {project,city,cities,rows,grow,source};
}
const sphere=map=>map.space.roundSolids.find(s=>s.workshop==='community/dark-souls');

test('news growth carries workshop contacts without retiring a fixed rehearsal',()=>{
  const dock=movingDock(),before=dock.project(),initial=dock.city().cityTectonics.halfWidth;
  const row={...draft(before),revision:1},run=rehearsalRun(row,before);
  run.step(before);
  const checkpoint=run.checkpoint(),after=dock.grow(),delta=dock.city().cityTectonics.halfWidth-initial;
  assert.ok(delta>0);
  assert.equal(sphere(after).x-sphere(before).x,delta);
  const resumed=rehearsalRun(row,after,checkpoint);
  assert.deepEqual(resumed.pose(),run.pose());
  const prior=sphere(after).x;
  dock.cities.advance(500);
  assert.notEqual(sphere(after).x,prior);
  resumed.validate(after);
  assert.ok(resumed.step(after));
});

test('a changed workshop contact or selected berth still retires the saved checkpoint',()=>{
  const dock=movingDock(),before=dock.project(),row={...draft(before),revision:1};
  const run=rehearsalRun(row,before);run.step(before);
  const checkpoint=run.checkpoint(),edited=structuredClone(dock.source.document);
  edited.items[0].parts[1].size[0]+=2;
  const wider=dock.project(edited,2);
  assert.equal(sphere(wider).halfWidth,sphere(before).halfWidth+1);
  assert.throws(()=>rehearsalRun(row,wider,checkpoint),RehearsalLayoutUnavailable);
  const original=dock.project(dock.source.document,3);
  assert.deepEqual(rehearsalRun(row,original,checkpoint).pose(),run.pose());
  const [a,b,...rest]=dock.rows,old=dock.city().id;
  dock.cities.setExamples([b,a,...rest]);
  const other=dock.project(dock.source.document,3);
  assert.notEqual(dock.city().id,old);
  assert.throws(()=>rehearsalRun(row,other,checkpoint),RehearsalLayoutUnavailable);
});

test('a moving sphere admits the clear support below it, but rejects a low canopy',()=>{
  const dock=movingDock();dock.project();
  const map=dock.grow(),s=sphere(map),x=s.x;
  dock.cities.advance(500);
  assert.notEqual(s.x,x);
  const ground=map.space.plates.find(p=>p.workshop===s.workshop);
  assert.doesNotThrow(()=>rehearsalSeed(map,pose(s.x,ground.floor,s.z)));
  assert.doesNotThrow(()=>rehearsalSeed(map,pose(s.x,s.top,s.z)));
  const edited=structuredClone(dock.source.document);
  edited.items[0].parts[1].y=15;
  const lowered=dock.project(edited,2),low=sphere(lowered);
  assert.throws(()=>rehearsalSeed(lowered,pose(low.x,ground.floor,low.z)),/clear start/);
});

test('a west-facing attached cabinet and triangle keep their local footprint across growth',()=>{
  const dock=movingDock('halo',[
    {asset:'cabinet/backup-strats-card/body',x:96,y:0,z:40,turn:1},
    {asset:'shape/mesh',x:32,y:48,z:20,turn:0,
      mesh:{vertices:[[0,0,0],[64,0,0],[12,16,56]],faces:[[0,1,2]]}}
  ]);
  const before=dock.project(),row={...draft(before),revision:1};
  const run=rehearsalRun(row,before);run.step(before);
  const saved=run.checkpoint(),after=dock.grow();
  const face=m=>m.space.roundSolids.find(s=>s.shape==='triangle'&&s.workshop==='community/halo');
  const cabinet=m=>m.space.solids.find(s=>s.workshop==='community/halo');
  assert.ok(cabinet(after).x<cabinet(before).x);
  assert.equal(face(after).vertices[0][0]-face(before).vertices[0][0],cabinet(after).x-cabinet(before).x);
  assert.deepEqual(rehearsalRun(row,after,saved).pose(),run.pose());
  const edited=structuredClone(dock.source.document);
  edited.items[0].parts[3].mesh.vertices[2][0]+=1;
  const altered=dock.project(edited,2);
  assert.equal(face(after).halfWidth,face(altered).halfWidth);
  assert.notDeepEqual(face(after).vertices,face(altered).vertices);
  assert.throws(()=>rehearsalRun(row,altered,saved),RehearsalLayoutUnavailable);
});

test('an earlier exact dock digest still opens, without admitting a changed source',()=>{
  const dock=movingDock();dock.project();
  const map=dock.grow(),row={...draft(map),revision:1,layout:rehearsalLayout(map,true)};
  assert.notEqual(row.layout,rehearsalLayout(map));
  const run=rehearsalRun(row,map);run.step(map);
  const held=run.checkpoint(),resumed=rehearsalRun(row,map,held);
  assert.deepEqual(resumed.pose(),run.pose());
  const edited=structuredClone(dock.source.document);
  edited.items[0].parts[0].size[1]++;
  const revised=dock.project(edited,2);
  assert.throws(()=>rehearsalRun(row,revised,held),RehearsalLayoutUnavailable);
  assert.throws(()=>resumed.validate(revised),/geometry changed/);
});

function terrain(){
  const cities=createLocalPlates(),reads=[];
  cities.setExamples(authoredCityExamples());
  const stream=createCourtyardStream(()=>{},id=>{
    reads.push(id);
    return JSON.parse(readFileSync(new URL('..'+TERRAIN_CHUNKS[id].url,import.meta.url),'utf8'));
  });
  async function area(x,z){
    if(!stream.around(x,z,960)){
      await new Promise(resolve=>setImmediate(resolve));
      assert.ok(stream.around(x,z,960));
    }
    return createCourtyardMap(stream.layout(cities.layout),true);
  }
  return {area,reads};
}

test('an unstepped Eastern Shelf checkpoint survives owner eviction and readmission',async()=>{
  const {area,reads}=terrain(),data=new Map(),messages=[],key='max.rehearsal.body.v1';
  const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  let map=await area(13012,-1024),local=true,writer=true;
  const store=createRehearsals({storage,map:()=>map,available:()=>local,canWrite:()=>writer,report:m=>messages.push(m)});
  const row=store.save(draft(map,pose(13012,604,-1024),13232));
  store.start(row);
  const raw=data.get(key);
  assert.equal(JSON.parse(raw).checkpoint.ticks,0);
  map=await area(390,116);
  assert.ok(!map.space.installedTerrainOwners.has('3,-1'));
  const count=reads.length;
  store.reload();store.step(map);
  assert.equal(data.get(key),raw);
  assert.equal(reads.length,count);
  local=false;map=await area(13012,-1024);
  assert.ok(map.space.installedTerrainOwners.has('3,-1'));
  store.step(map);assert.equal(store.status().actor,undefined);
  local=true;writer=false;store.step(map);assert.equal(store.status().actor,undefined);
  writer=true;store.step(map);
  const reference=rehearsalRun(row,map);reference.step(map);
  assert.deepEqual(store.status().actor,reference.pose());
  assert.equal(store.status().ticks,1);
  assert.equal(data.get(key),raw);
  assert.deepEqual(messages,[]);
});

test('crossing the exact movement apron waits for the new owner without spending a tick',async()=>{
  const {area,reads}=terrain(),edge=await area(13248,-1024);
  const row={...draft(edge,pose(13248,604,-1024),13040),revision:1};
  const run=rehearsalRun(row,edge),count=reads.length;
  assert.ok(run.step(edge));
  for(let i=0;i<15&&!run.waiting;i++)run.step(edge);
  assert.ok(run.pose().x<13248&&run.waiting);
  const held=run.checkpoint();
  assert.equal(run.step(edge),false);
  assert.deepEqual(run.checkpoint(),held);
  assert.equal(reads.length,count);
  const admitted=await area(13247,-1024);
  assert.ok(admitted.space.installedTerrainOwners.size>edge.space.installedTerrainOwners.size);
  const reference=rehearsalRun(row,admitted);
  for(let n=0;n<=held.ticks;n++)assert.ok(reference.step(admitted));
  assert.ok(run.step(admitted));
  assert.deepEqual(run.checkpoint(),reference.checkpoint());
});
