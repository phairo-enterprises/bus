import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory} from 'fake-indexeddb';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createWorldPlay} from '../plate/world-play.js';
import {createWorldSandbox} from '../plate/world-sandbox.js';
import {captureCityExample,createCityArchive} from '../plate/city-example-archive.js';

// Legacy examples are archive inputs even when the new visible terrain omits
// museum slabs. Keep the same projection contract on both source revisions.
function foundation(hub){
  const world=sharedJungleWorld(hub);
  if(world.worldFoundation)return world;
  const exterior={...hub.space,plates:hub.space.plates.filter(p=>p.workshop)};
  return {...world,worldFoundation:true,entryPlate:{minX:-1,maxX:1,minZ:-1,maxZ:1},
    jungleGround:{...world.jungleGround,exterior},
    worldLayout:{...hub.worldLayout,space:exterior},space:{...world.space,plates:world.sharedJungle.space.plates}};
}
function open(t){
  const browser={indexedDB:new IDBFactory(),clearTimeout,setTimeout,performance};
  const game=createPlateGame(null,{sharedJungleGround:foundation}),messages=[];
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  const world=createWorldPlay(game,()=>null,m=>messages.push(m),browser);
  return {browser,game,world,messages};
}
test('rotation archives the original examples even after removing the visible museum streets',async t=>{
  const {browser,game,world,messages}=open(t);
  const originals=world.plateScope.places.filter(p=>p.exampleDestination);
  const records=originals.map(p=>captureCityExample(p,world.plateScope.layout));
  assert.ok(records.length>=2);
  const before=game.getState().actor;
  const writes=[],remember=world.cityArchive.remember;
  world.cityArchive.remember=(...args)=>{
    const write=remember(...args);writes.push(write);return write;
  };
  assert.ok(world.setCityExamples([{id:'rotation',title:'Changed roster',destination:'museum-halo'}],world.plateScope));
  assert.equal(writes.length,records.length);
  await Promise.all(writes);
  const fresh=createCityArchive(browser);
  for(const record of records)assert.deepEqual(await fresh.get(record.sha256),record);
  assert.ok(!messages.some(s=>s.includes('could not be archived')));
  assert.deepEqual(game.getState().actor,before);
  const registered=game.courtyardMap.jungleGround.exterior.plates.filter(p=>p.museumId);
  const native=game.courtyardMap.space.plates.filter(p=>p.museumId);
  assert.ok(registered.length>0);
  assert.equal(native.length,registered.length);
  assert.equal(new Set(native.map(p=>p.id)).size,native.length);
  for(const p of native)assert.ok(registered.includes(p));
});
test('an explicitly recalled archive mounts a single supported deck and retires only the recalled geometry',t=>{
  const {world,game}=open(t),place=world.plateScope.places.find(p=>p.exampleDestination);
  const record=captureCityExample(place,world.plateScope.layout);
  const prior=game.courtyardMap, visit=record.payload.visits.find(v=>v.available);
  assert.ok(world.restoreCityExample(record,visit.id));
  const state=game.getState(),prefix='recalled/'+record.sha256+'/';
  const recalled=s=>s.plates.filter(p=>p.id.startsWith(prefix));
  assert.equal(state.map.sharedJungle,prior.sharedJungle);
  assert.ok(state.actor.x>prior.space.width);
  assert.equal(state.actor.grounded,true);
  assert.equal(recalled(state.map.space).length,visit.slabs.length+1);
  assert.deepEqual(recalled(state.map.jungleGround.exterior),recalled(state.map.space));
  assert.equal(state.map.space.plates[0].id,prior.space.plates[0].id);
  assert.ok(world.restoreCityExample(record,visit.id));
  assert.equal(recalled(game.courtyardMap.space).length,visit.slabs.length+1);
  assert.equal(game.getState().actor.x,state.actor.x);
  game.setArchiveVisit(null);
  assert.equal(recalled(game.courtyardMap.space).length,0);
  assert.equal(game.courtyardMap.sharedJungle,prior.sharedJungle);
});
test('a saved household retains visible bodies even without eligible legacy dining routes',t=>{
  const {game}=open(t),sandbox=createWorldSandbox({}),pop=sandbox.population;
  t.after(()=>sandbox.housing.destroy());
  const {map,actor}=game.getState(),empty={...map,space:{...map.space,populationSites:[]}};
  const resident={id:'sandbox-B0001',ordinal:0,x:actor.x,y:actor.y,z:actor.z+80};
  const sight={...actor,lookX:0,lookY:0,lookZ:1,fov:76};
  pop.setResidents([resident]);
  assert.deepEqual(pop.view(empty,actor).map(p=>p.id),[resident.id]);
  assert.deepEqual(pop.scoped(sight).map(p=>p.id),[resident.id]);
  pop.view(empty,{...actor,z:actor.z-4096});
  assert.deepEqual(pop.distant({...actor,z:actor.z-4096}).map(p=>p.id),[resident.id]);
  assert.equal(pop.residentDining('bot',0),null);
  pop.elapsed(1210);
  pop.setResidents([]);
  assert.deepEqual(pop.view(empty,actor),[]);
  assert.deepEqual(pop.scoped(sight),[]);
  assert.deepEqual(pop.distant(actor),[]);
});

test('a stored household edge is present before millimetre recovery on a fresh World instance',t=>{
  // At the original house rim, encoding 616 ticks rounds east of the
  // support. The old floor stops at 600 and cannot catch the sphere.
  const create=()=>{
    const sandbox=createWorldSandbox({});
    const household={id:'home-local-player',minX:540,maxX:616,minZ:110,maxZ:180,floor:430,thickness:2,hp:1};
    sandbox.housing.attach=map=>Object.defineProperty(map.space,'housingPlates',{value:[household],configurable:true});
    const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld,stepSandbox:sandbox.step});
    game.start({mode:'play'});
    const world=createWorldPlay(game,()=>null,()=>{},globalThis,sandbox);
    t.after(()=>{sandbox.housing.destroy();game.destroy();});
    return {world,game,sandbox};
  };
  const a=create(),b=create();
  a.sandbox.housing.attach(a.game.courtyardMap);
  assert.ok(a.game.placeActor({x:616,y:430,z:143},{arrival:true}));
  assert.equal(a.game.getState().actor.grounded,true);
  const saved=a.world.capture({portable:false,asText:false});
  assert.ok(b.world.restore(saved));
  const after=b.game.getState().actor;
  assert.equal(after.x,616);
  assert.equal(after.grounded,true);
  b.game.step(20);
  assert.equal(b.game.getState().actor.y,430);
  assert.equal(b.game.getState().actor.grounded,true);
});
