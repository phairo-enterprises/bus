import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {createWorldPlay} from '../plate/world-play.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createPieceLibrary,createWorkshop,composeWorkshop,workshopKey} from '../plate/plate-workshop.js';
import {buildWorkshopMeshes} from '../plate/workshop-geometry.js';
import {parseSceneSnapshot} from '../world/scene-snapshots.js';
import {savedCourtyardLayout} from '../plate/saved-scene-presentation.js';
import {prepareSceneDependencies,resolveSceneDependencies} from '../plate/scene-dependencies.js';
import {createMinimapPins} from '../plate/minimap-pins.js';
import {sceneCatalog} from '../world/scene-catalog.js';
import {IDBFactory} from 'fake-indexeddb';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
function play(t,authored=false){
  const storage=new Map(),messages=[],pins=createMinimapPins();
  const library=createPieceLibrary([],null);
  const workshop=createWorkshop({storage:{getItem:key=>storage.get(key),setItem:(k,v)=>storage.set(k,v)},library});
  if(authored){
    workshop.newPlate('South balcony','south');
    const mesh={vertices:[[0,0,0],[80,0,0],[0,0,80]],faces:[[0,1,2]]};
    const id=workshop.placeMesh('Landing',mesh,{x:180,y:12,z:570,turn:1},0x123456);
    workshop.attachDetail([id],{vertices:[...mesh.vertices,[40,0,40]],faces:[[0,1,3],[0,3,2]]});
    workshop.recolor([id],0x552211);
    pins.create('backup-strats',{name:'Balcony',type:'directional',position:{x:165,y:12,z:565},yaw:.5});
    pins.setAngle('backup-strats',1.35);
  }
  const game=createPlateGame(null,{composeWorldLayout:base=>{
    const parts=workshop.projected();
    return composeWorkshop(base,parts,library,[],workshopKey(JSON.stringify(parts)));
  }});
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  const world=createWorldPlay(game,()=>null,message=>messages.push(message),globalThis,null,()=>null,
    {packages:()=>workshop.projectedPackages(),pins});
  world.setCommunityParts(workshop.projected());
  return {game,world,messages,workshop,pins,storage};
}
function verifyMesh(layout){
  const stage=new T.Group(),resources=[];
  buildWorkshopMeshes(T,stage,r=>(resources.push(r),r),layout,[]);
  const mesh=stage.children.find(m=>m.userData.plateId==='south');
  assert.equal(mesh.position.x,180);
  assert.equal(mesh.material.color.getHex(),0x552211);
  assert.equal(mesh.geometry.index.count,3);
  assert.equal(mesh.workshopLod.detail.index.count,6);
  for(const resource of resources)resource.dispose();
}
test('exported courtyard resumes and replays the authored detail mesh without modifying the other workshop',async t=>{
  const source=play(t,true);
  source.game.setMovement('spring');source.game.setCourtyardGravity(false);
  source.game.press('forward');source.game.step(20);
  const scene=source.world.capture({includePins:true});
  const text=JSON.stringify(scene);
  const catalog=sceneCatalog({storage:{getItem:()=>null},factory:new IDBFactory(),validate:parseSceneSnapshot});
  await catalog.save({name:'Balcony',text});
  const reopened=(await catalog.open()).branch;
  await prepareSceneDependencies(reopened);
  assert.deepEqual(reopened.dependencies.pins,source.pins.exportSet('backup-strats'));
  const target=play(t);
  assert.ok(target.world.restore(reopened),target.messages.at(-1));
  assert.equal(target.game.getState().movement,'spring');
  assert.equal(target.game.getState().map.space.gravityFluid,null);
  assert.equal(target.storage.size,0);
  assert.deepEqual(target.pins.forMap('backup-strats'),[]);
  verifyMesh(target.game.getState().map.worldLayout);
  verifyMesh(savedCourtyardLayout(reopened));
  target.world.setCommunityParts([]);
  target.game.refreshWorldLayout();
  verifyMesh(target.game.getState().map.worldLayout);
  assert.deepEqual(target.world.capture().dependencies.plates,scene.dependencies.plates);
  target.world.useDeviceWorkshop();
  assert.equal(target.game.getState().map.worldLayout?.workshopParts,undefined);
  assert.deepEqual(target.world.capture().dependencies.plates,[]);
  assert.equal(JSON.stringify(scene),text);
});
test('invalid dependencies name the missing item before replacing any live body, map or history',t=>{
  const scene=play(t,true).world.capture();
  const {world,game,messages}=play(t);
  game.press('left');game.step(11);
  const before=world.capture(),map=game.getState().map;
  for(const [edit,reason] of [
    [s=>delete s.dependencies,/dependency manifest/],
    [s=>s.dependencies.environment.revision='obsolete',/backup-strats.*obsolete/],
    [s=>s.dependencies.plates.pop(),/Missing workshop plate south/],
    [s=>s.dependencies.plates[0].packet.document.placements[0].x++,/Changed workshop plate south/],
    [s=>s.dependencies.movement.id='unknown',/movement component unknown/],
    [s=>s.app.cityTick++,/layout for backup-strats/]
  ]){
    const invalid=structuredClone(scene);
    edit(invalid);
    assert.throws(()=>resolveSceneDependencies(invalid),reason);
    assert.throws(()=>savedCourtyardLayout(invalid),reason);
    assert.equal(world.restore(invalid),false);
    assert.match(messages.at(-1),reason);
    assert.equal(game.getState().map,map);
    assert.deepEqual(world.capture(),before);
  }
});
test('a recalled excerpt cannot masquerade as the current courtyard or survive a successful resume',t=>{
  const {world,game}=play(t);
  const earlier=world.capture();
  game.setArchiveVisit({id:'past',label:'Prior',arrival:{x:0,y:430,z:0},slabs:[],parts:[],solids:[],roundSolids:[]},'a'.repeat(64));
  assert.throws(()=>world.capture(),/recalled.*past/);
  assert.ok(world.restore(earlier));
  assert.equal(game.archiveDependency,undefined);
  assert.ok(!game.getState().map.space.plates.some(p=>p.id?.startsWith('recalled/')));
});

import {inspectSceneDependencies,stageSceneDependency} from '../plate/scene-dependency-inspection.js';
import {sceneDigest} from '../plate/scene-dependencies.js';
import {createWorldSandbox} from '../plate/world-sandbox.js';

test('a divergent pin must be identified by ID without legitimizing the damage during another replacement',t=>{
  const {world,pins}=play(t,true),scene=world.capture({includePins:true});
  const pinned=pins.exportSet('backup-strats'),id=pinned.pins[0].id;
  for(const [edit,match] of [
    [m=>m.pins.pins[0].position.y++,id],
    [m=>m.pins.pins=[],id],
    [m=>m.pins.angle+=.1,'angle'],
    [m=>delete m.pins,'pin']
  ]){
    const broken=structuredClone(scene);
    edit(broken.dependencies);
    const before=JSON.stringify(broken);
    const rows=inspectSceneDependencies(broken);
    assert.ok(rows.some(r=>r.error && (r.error+' '+r.id).toLowerCase().includes(match.toLowerCase())));
    assert.throws(()=>resolveSceneDependencies(broken),/pin/i);
    assert.throws(()=>stageSceneDependency(broken,{kind:'component'},'spring'),/pin/i);
    const repaired=stageSceneDependency(broken,{kind:'pins'},pinned);
    assert.deepEqual(resolveSceneDependencies(repaired).pins,pinned);
    assert.equal(JSON.stringify(broken),before);
  }
});

test('an unverified change to the manifest cannot become valid by selecting a different map or component',t=>{
  const scene=play(t,true).world.capture({includePins:true});
  scene.dependencies.gravity=!scene.dependencies.gravity;
  assert.throws(()=>stageSceneDependency(scene,{kind:'map'}),/digest|unverified/i);
  assert.throws(()=>stageSceneDependency(scene,{kind:'component'},'spring'),/digest|unverified/i);
});

test('a replacement updates only working sources, even with an obsolete historical map',t=>{
  const {world,game}=play(t,true);
  game.press('forward');game.step(18);
  const scene=world.capture({includePins:true}),m=scene.dependencies;
  m.environment.revision='historic-court';
  scene.sharedPlate.nativeRecording.exact.identity.environment.revision='historic-court';
  const before=JSON.stringify(scene);
  const next=stageSceneDependency(scene,{kind:'map'});
  assert.ok(resolveSceneDependencies(next));
  assert.deepEqual(next.sharedPlate,scene.sharedPlate);
  assert.ok(inspectSceneDependencies(next).some(r=>r.kind==='historical' && r.revision==='historic-court' && r.error));
  assert.equal(JSON.stringify(scene),before);
  assert.throws(()=>stageSceneDependency(scene,{kind:'historical'}),/cannot be replaced/);
});

test('inspection walks all referenced moving windows and detects damaged or ambiguous geometry without a replay',t=>{
  const storage=new Map([['max.sandbox.v1.seed','318']]);
  const browser={setTimeout,clearTimeout,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}};
  const sandbox=createWorldSandbox(browser);
  const game=createPlateGame(null,{stepSandbox:sandbox.step});
  t.after(()=>{game.destroy();sandbox.housing.destroy();});
  game.start({mode:'play'});
  const world=createWorldPlay(game,()=>null,()=>{},browser,sandbox,()=>null,{packages:()=>[]});
  game.press('forward');game.step(34);
  const scene=world.capture();
  const exact=scene.sharedPlate.nativeRecording.exact;
  assert.ok(exact.layouts.length && exact.steps.length===34);
  const digest=exact.layouts[0].digest,first=exact.steps[0].collision;
  const clean=inspectSceneDependencies(scene);
  assert.deepEqual(clean.filter(r=>r.error),[]);
  assert.ok(clean.some(r=>r.kind==='collision-layout'&&r.revision===digest));
  assert.ok(clean.some(r=>r.kind==='collision'&&r.revision===first&&r.tick===1));
  for(const [edit,match,ref] of [
    [e=>e.layouts.shift(),/missing.*layout/i,digest],
    [e=>e.layouts[0].data.space.floor++,/changed.*layout/i,digest],
    [e=>e.layouts.push(structuredClone(e.layouts[0])),/ambiguous.*layout/i,digest],
    [e=>e.collisions.push(structuredClone(e.collisions.find(c=>c.digest===first))),/ambiguous.*collision/i,first],
    [e=>{const c=e.collisions.find(c=>c.digest===first);c.data.positions.pop();c.digest=sceneDigest(c.data);e.steps[0].collision=c.digest;},/invalid native slab positions/i,null]
  ]){
    const copy=structuredClone(scene);edit(copy.sharedPlate.nativeRecording.exact);
    const before=JSON.stringify(copy),rows=inspectSceneDependencies(copy);
    assert.ok(rows.some(r=>match.test(r.error)&&(!ref||r.revision===ref)),String(match));
    assert.equal(JSON.stringify(copy),before);
  }
});
