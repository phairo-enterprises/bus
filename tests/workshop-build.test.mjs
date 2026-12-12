import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createWorkshopBuilds} from '../plate/workshop-build.js';
import {buildWorkshopMeshes} from '../plate/workshop-geometry.js';
import {composeWorkshop,workshopKey} from '../plate/plate-workshop.js';
import {normalizeEditorDocument} from '../plate/editor-document.js';
import {expandWorkshopParts} from '../plate/workshop-parts.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {inspectGeometry} from '../plate/geometry-inspection.js';
const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

const mesh={vertices:[[0,0,0],[80,0,0],[0,0,80]],faces:[[0,1,2]]};
const detail={vertices:[...mesh.vertices,[40,0,40]],faces:[[0,1,3],[0,3,2]]};
const pose={x:0,y:0,z:0,turn:0};
function partsFor(id='local',count=128,asset='shape/mesh',color=0x1199aa){
  const part={asset,color,...pose,...(asset==='shape/mesh'?{mesh,detail}:{})};
  const doc=normalizeEditorDocument({schema:1,id,name:'Private',items:[{id:'a',name:'Piece',parts:[part]}],
    placements:Array.from({length:count},(_,i)=>({id:'p'+i,item:'a',x:-20000+i*3,y:100,z:5500,turn:i%4}))});
  assert.ok(doc);
  return expandWorkshopParts(doc);
}
function harness(options={}){
  const timers=[],installed=[],failures=[],canceled=[];
  let settled=0;
  const builds=createWorkshopBuilds({T,devices:[],now:()=>0,
    // Keep canceled tasks in the queue to simulate an already posted callback.
    defer:run=>(timers.push(run),run),unschedule:token=>canceled.push(token),
    install:(parts,serial)=>installed.push({parts,serial}),settled:()=>settled++,error:e=>failures.push(e),...options});
  function run(count=10000){
    let i=0;while(timers.length && i<count){timers.shift()();i++;}
    if(count===10000)assert.equal(timers.length,0);
    return i;
  }
  return {builds,timers,run,installed,failures,canceled,get settled(){return settled;}};
}
function display(layout){
  const stage=new T.Group(),resources=new Set();
  buildWorkshopMeshes(T,stage,r=>(resources.add(r),r),layout,[]);
  stage.updateMatrixWorld(true);
  return {stage,resources,dispose(){for(const r of resources)r.dispose();}};
}

test('last usable layout stays live until a complete revision installs, preserving the eye and body',t=>{
  let committed=[],serial=workshopKey('[]'),count=0;
  const game=createPlateGame(null,{composeWorldLayout:base=>composeWorkshop(base,committed,{},[],serial)});
  t.after(()=>game.destroy());
  const q=harness({install(parts,key){
    committed=parts;serial=key;count++;game.refreshWorldLayout();
  }});
  game.start({mode:'play'});game.turnAvatar(.21,-.12,0);
  const small=partsFor('prior',1,'shape/box');
  q.builds.replace(small);assert.equal(count,1);assert.equal(q.timers.length,0);
  const old=game.getState(),eye=game.eyeBasis();
  const stale=partsFor('next'),chosen=partsFor('next',128,'shape/mesh',0x336699);
  const json=JSON.stringify(chosen);
  q.builds.replace(stale);assert.equal(q.run(6),6);assert.ok(q.timers.length);
  assert.equal(game.getState().map,old.map);assert.equal(count,1);
  q.builds.replace(chosen);assert.ok(q.canceled.length);
  while(q.timers.length){
    assert.equal(game.getState().map,old.map);assert.deepEqual(game.getState().actor,old.actor);
    q.run(1);
  }
  assert.equal(count,2);assert.deepEqual(q.failures,[]);
  assert.equal(JSON.stringify(chosen),json);assert.equal(serial,workshopKey(json));
  const state=game.getState(),layout=state.map.worldLayout;
  assert.notEqual(state.map,old.map);assert.deepEqual(state.actor,old.actor);assert.deepEqual(game.eyeBasis(),eye);
  assert.equal(state.tick,old.tick);assert.equal(state.movement,old.movement);
  assert.equal(layout.workshopParts,committed);
  assert.equal(layout.space.roundSolids.filter(s=>s.workshop==='next').length,128);
  assert.equal(layout.space.plates.some(p=>p.workshop==='prior'),false);
  const view=display(layout);t.after(()=>view.dispose());
  assert.equal(view.stage.children.length,128);assert.equal(view.stage.children[0].material.color.getHex(),0x336699);
  q.builds.replace(JSON.parse(json));q.run();
  assert.equal(count,2);assert.equal(q.settled,3,'the title may change independently');
  assert.equal(game.getState().map,state.map);
});

test('three mounted views and a later rebuild share bytes, never draw state or disposal',()=>{
  const q=harness({views:()=>3});
  q.builds.replace(partsFor());assert.ok(q.run()>8);
  const [{parts,serial}]=q.installed;
  const layout=composeWorkshop(null,parts,{},[],serial),physical=JSON.stringify(layout.space.roundSolids);
  const views=Array.from({length:4},()=>display(layout));
  const [a,b,c,d]=views.map(v=>v.stage.children[0]);
  for(const object of [b,c,d]){
    assert.notEqual(object.geometry,a.geometry);assert.notEqual(object.material,a.material);
    assert.equal(object.geometry.attributes.position.array,a.geometry.attributes.position.array);
    assert.equal(object.workshopLod.detail.attributes.position.array,a.workshopLod.detail.attributes.position.array);
    assert.equal(object.workshopLod.base,object.geometry);assert.equal(object.workshopLod.material,object.material);
  }
  const check=inspectGeometry([{object:a,band:'near',useWorkshopDetail:true}]);
  assert.match(check.identity,/Plate local.*Placement p0.*Part 0/);assert.equal(check.variant,'painted detail');
  assert.equal(check.physical.triangles,1);assert.equal(check.display.triangles,2);
  a.geometry.setDrawRange(0,0);a.material.opacity=0;
  let disposed=0;b.geometry.addEventListener('dispose',()=>disposed++);
  views[0].dispose();assert.equal(disposed,0);assert.equal(b.geometry.drawRange.count,Infinity);assert.equal(b.material.opacity,1);
  assert.equal(JSON.stringify(layout.space.roundSolids),physical);
  for(const view of views.slice(1))view.dispose();assert.equal(disposed,1);
});

test('scheduled work obeys a step ceiling and clock deadline, even when a stale callback runs',()=>{
  const parts=partsFor();
  const q=harness();q.builds.replace(parts);
  q.run(1);assert.equal(q.installed.length,0);
  q.run(5);q.builds.cancel();q.run();
  assert.equal(q.installed.length,0);assert.equal(q.settled,0);
  let time=0;
  const slow=harness({now:()=>time+=5});
  slow.builds.replace(parts);slow.run(120);
  assert.equal(slow.installed.length,0);assert.ok(slow.timers.length);
  slow.builds.replace(partsFor('small',1));assert.equal(slow.installed.length,1);
  slow.run();assert.equal(slow.installed.length,1);assert.deepEqual(slow.failures,[]);
  slow.builds.replace([]);assert.deepEqual(slow.installed.at(-1),{parts:[],serial:workshopKey('[]')});
});

test('an interrupted build disposes private objects, reports its error and permits the next edit',()=>{
  let disposed=0,broken=true;
  class BufferGeometry extends T.BufferGeometry{
    dispose(){disposed++;super.dispose();}
    computeVertexNormals(){if(broken)throw Error('synthetic failure');super.computeVertexNormals();}
  }
  const q=harness({T:{...T,BufferGeometry}});
  q.builds.replace(partsFor());q.run();
  assert.ok(disposed);assert.equal(q.installed.length,0);assert.match(q.failures[0],/synthetic failure/);
  broken=false;q.builds.replace(partsFor());q.run();assert.equal(q.installed.length,1);
});

test('terrain prerequisites retain the previous templates and obsolete responses cannot install',async()=>{
  const available=new Set(['one']),loads=[],waiting=[];
  const q=harness({hasTerrain:id=>available.has(id),loadTerrain:ids=>{
    loads.push(ids);
    if(ids.every(id=>available.has(id)))return Promise.resolve(true);
    return new Promise((resolve,reject)=>waiting.push({resolve,reject}));
  }});
  const terrain=id=>[{...pose,asset:'terrain/'+id,plateId:id,placement:'t',serial:0}];
  q.builds.replace(terrain('one'));assert.equal(q.installed.length,1);
  q.builds.replace(terrain('two'));assert.deepEqual(loads.at(-1),['one','two']);
  q.builds.replace(terrain('three'));assert.deepEqual(loads.at(-1),['one','three']);
  available.add('two');waiting[0].resolve(true);await Promise.resolve();
  assert.equal(q.installed.length,1);
  waiting[1].reject(Error('offline'));await Promise.resolve();
  assert.deepEqual(loads.at(-1),['one']);assert.equal(q.failures.length,1);
  assert.equal(q.installed.length,1);
  q.builds.replace(terrain('four'));available.add('four');waiting[2].resolve(true);await Promise.resolve();
  assert.equal(q.installed.length,2);assert.equal(q.installed[1].parts[0].plateId,'four');
  assert.deepEqual(loads.at(-1),['four']);
  q.builds.replace([]);assert.deepEqual(loads.at(-1),[]);
});

test('local visits and current community attachments keep exact identity, bounds and grouping',()=>{
  const source=[...partsFor('one',64),...partsFor('two',64,'shape/column'),
    {...partsFor('remote',1,'shape/ramp')[0],plateId:'community/remote',community:{title:'Halo',ordinal:1,handle:'anon'}}];
  const q=harness();q.builds.replace(source);q.run();
  const [{parts,serial}]=q.installed;
  for(const x of [700,900]){
    const city={id:'halo',type:'city',name:'Halo',x,z:400,exampleId:'remote',exampleVisits:[{id:'workshop/one'}],
      driftTarget:{x:x+120,z:700}};
    const base={signature:'case',places:[city],drifts:new Map([['halo',{place:city}]]),
      space:{minX:0,minZ:0,width:0,maxZ:0,plates:[],solids:[]}};
    const before=composeWorkshop(base,structuredClone(source),{},[],serial);
    const current=composeWorkshop(base,parts,{},[],serial);
    assert.deepEqual(JSON.parse(JSON.stringify(current)),JSON.parse(JSON.stringify(before)));
    const view=display(current),reference=display(before);
    const summarize=stage=>stage.children.map(o=>[o.type,o.userData,o.position.toArray(),o.geometry?.attributes.position.count]);
    assert.deepEqual(summarize(view.stage),summarize(reference.stage));
    assert.ok(view.stage.children.some(o=>o.userData.citySource==='one'));
    assert.ok(view.stage.children.some(o=>o.userData.citySource==='community/remote'));
    assert.ok(view.stage.children.some(o=>o.userData.plateId==='two' && !o.userData.citySource));
    view.dispose();reference.dispose();
  }
});

test('only the requested placements may use a prepared plate, even with the same compact key',()=>{
  const q=harness();q.builds.replace(partsFor('local',128,'shape/sphere'));q.run();
  const [{parts,serial}]=q.installed;
  const whole=display(composeWorkshop(null,parts,{},[],serial));
  const single=display(composeWorkshop(null,[parts[0]],{},[],serial));
  const vertices=stage=>stage.children.reduce((n,o)=>n+o.geometry.attributes.position.count,0);
  assert.equal(vertices(whole.stage),128*vertices(single.stage));
  single.dispose();whole.dispose();
});

test('a replacement arriving while a staged terrain build is live keeps the shared new tile',async()=>{
  let epoch=0,available=new Set(['one']);
  const q=harness({hasTerrain:id=>available.has(id),loadTerrain:async ids=>{
    const generation=++epoch;
    await Promise.resolve();
    if(generation!==epoch)return false;
    available=new Set(ids);return true;
  }});
  const terrain=(id,count)=>Array.from({length:count},(_,i)=>({...pose,asset:'terrain/'+id,plateId:id,placement:'t'+i,serial:0}));
  q.builds.replace(terrain('one',1));
  q.builds.replace(terrain('two',128));
  await Promise.resolve();await Promise.resolve();
  assert.equal(available.has('two'),true);
  assert.ok(q.timers.length);
  q.builds.replace(terrain('two',129));
  await Promise.resolve();await Promise.resolve();
  assert.equal(available.has('one'),true);
  assert.equal(available.has('two'),true);
  q.run();
  assert.equal(q.installed.at(-1).parts.length,129);
});

test('failed installation leaves the prior identity active and the same edit retryable',()=>{
  let ready=false,calls=0;
  const q=harness({install(){calls++;if(!ready)throw Error('Failed install');}});
  q.builds.replace(partsFor());q.run();
  assert.match(q.failures[0],/Failed install/);
  assert.equal(q.settled,0);
  ready=true;q.builds.replace(partsFor());q.run();
  assert.equal(calls,2);assert.equal(q.settled,1);
});
