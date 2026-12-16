import test from 'node:test';
import assert from 'node:assert/strict';
import {MUSEUM_PLATES,MUSEUM_TELEPORT_FEE} from '../plate/museum-anchors.js';
import {plateToWorld} from '../plate/world-coordinates.js';
import {createLocalPlates,createSharedPlates} from '../plate/local-link-plates.js';
import {createWorldPlay} from '../plate/world-play.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {applyPlateEdit,parsePlateEdit,plateCatalog} from '../spacetimedb/src/plate-catalog.mjs';

const altar=MUSEUM_PLATES[0];
function rows(key='id'){
  const values=new Map(),write=row=>values.set(row[key],row);
  return {iter:()=>values.values(),insert:write,[key]:{find:id=>values.get(id),update:write}};
}
const place=(layout,id)=>layout.places.find(p=>p.id===id);

test('the in-world push uses the nearest entrance and facing axis while Hollow Soul Use still returns',t=>{
  const game=createPlateGame(null),world=createWorldPlay(game,()=>null,()=>{});
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  assert.equal(world.nearbyMuseum(game.getState()),null);
  assert.throws(()=>world.pushFacingMuseum(),/entrance/);
  world.go({id:'native-dock-crosswell'});
  const entrance=world.nearbyMuseum(game.getState());
  const {x,z}=entrance;
  for(const [fx,fz,dx,dz] of [[750,-274,29,0],[200,-900,0,-29]]){
    const start=game.getState().actor;
    game.faceActor(fx,fz);
    world.pushFacingMuseum();
    game.step(29);
    const end=game.getState().actor;
    assert.deepEqual([end.x,end.z],[start.x+dx,start.z+dz]);
  }
  assert.deepEqual([game.getState().actor.x,game.getState().actor.z],[x+29,z-29]);
  assert(world.interact(world.nearby(game.getState().actor)));
  assert.equal(world.nearby(game.getState().actor).id,'district-crosswell');
  assert.equal(world.nearbyMuseum(game.getState()),null);
});

test('a push carries the entrance, rider and collision geometry on successive ticks and survives a saved scene',()=>{
  const game=createPlateGame(null);game.start({mode:'play'});
  const world=createWorldPlay(game,()=>null,()=>{});
  assert.throws(()=>world.moveMuseumPlate(altar.id,'push',1,0),/entrance/);
  world.go(place(world,altar.id));
  game.step(2);
  world.moveMuseumPlate(altar.id,'push',1,0);
  const start=game.getState().actor.x;
  game.step(9);
  assert.equal(place(world,altar.id).x,altar.x+9);
  assert.equal(game.getState().actor.x,start+9);
  const snap=world.capture();
  assert.equal(createLocalPlates(snap.app).places.find(p=>p.id===altar.id).x,altar.x+9);
  const piece=game.getState().map.space.plates.find(p=>p.cityId===altar.id&&p.museumId);
  assert.ok(piece);
  const oldEdge=piece.minX;
  game.step(24);
  assert.equal(place(world,altar.id).x,altar.x+29);
  assert.equal(piece.minX,oldEdge+20);
  assert.throws(()=>world.moveMuseumPlate(altar.id,'teleport',100,200),/shared session/);
});

test('a shared push is free, a teleport spends once and a late client sees the committed target',()=>{
  const db={worldCatalog:rows(),worldLink:rows('ordinal'),worldCityDrift:rows(),museumPlacement:rows(),
    globPlayer:rows('owner'),currencyReceipt:rows()};
  const pose=plateToWorld(altar.x,430,altar.z);
  const seat={actor:{x:Math.round(pose.x*1000),y:0,z:Math.round(pose.z*1000)}};
  const run=(edit,now)=>applyPlateEdit(db,seat,parsePlateEdit(JSON.stringify(edit)),now,'visitor');
  const push={seq:1,op:'museumPush',id:altar.id,x:-1,z:0};
  const tele={seq:2,op:'museumTeleport',id:altar.id,x:530,z:220};
  const started=run(push,100);
  const midway=createSharedPlates(plateCatalog(db,undefined,200));
  assert.equal(place(midway,altar.id).x,altar.x-12);
  assert.equal(started.catalog.version,1);
  assert.equal(db.currencyReceipt.iter().next().done,true);
  assert.equal(run(tele,200).code,'insufficient_balance');
  assert.equal(plateCatalog(db,undefined,200).version,1);
  db.globPlayer.insert({owner:'visitor',balance:2n,mined:10n});
  const committed=run(tele,210);
  assert.equal(place(createSharedPlates(committed.catalog),altar.id).x,530);
  const retry=run(tele,250);
  assert.equal(retry.catalog.version,2);
  assert.equal(db.globPlayer.owner.find('visitor').balance,2n-BigInt(MUSEUM_TELEPORT_FEE));
  assert.equal(db.globPlayer.owner.find('visitor').mined,10n);
  const normalVote=run({seq:3,op:'vote',id:'gears'},250);
  assert.equal(place(createSharedPlates(normalVote.catalog),altar.id).z,220);
  assert.equal(run({...push,seq:4},300).code,'museum_move');
});

test('moving either outdoor Hollow Soul supercut keeps the other cut and native source intact',()=>{
  for(const selected of MUSEUM_PLATES.filter(p=>p.cutId)){
    const game=createPlateGame(null);game.start({mode:'play'});
    const world=createWorldPlay(game,()=>null,()=>{});
    assert.equal(world.go(place(world,selected.id)),true);
    game.step(2);
    const before=game.getState().map.space.plates.filter(p=>p.supercutId===selected.cutId);
    assert.equal(before.length,5);
    const expected=before.map(p=>[p.id,p.minX,p.maxZ,p.fixtures[0]?.x,p.markers[0]?.point[0]]);
    world.moveMuseumPlate(selected.id,'push',1,0);
    game.step(30);
    const moved=game.getState().map.space.plates;
    assert.equal(place(world,selected.id).x,selected.x+29);
    for(const [id,x,z,fixture,marker] of expected){
      const piece=moved.find(p=>p.id===id);
      assert.equal(piece.minX,x+29);
      assert.equal(piece.maxZ,z);
      if(fixture!==undefined)assert.equal(piece.fixtures[0].x,fixture+29);
      if(marker!==undefined)assert.equal(piece.markers[0].point[0],marker+29);
    }
    const other=MUSEUM_PLATES.find(p=>p.cutId&&p!==selected);
    assert.equal(place(world,other.id).x,other.x);
    const original=createLocalPlates();
    assert.equal(place(original,selected.id).x,selected.x);
    game.destroy();
  }
});

test('a normal restart remembers the local exhibit destination and rejects a damaged checkpoint per plate',()=>{
  const values=new Map(),browser={clearTimeout,setTimeout,localStorage:{getItem:key=>values.get(key),setItem:(key,v)=>values.set(key,v)}};
  function session(){
    const game=createPlateGame(null);
    const world=createWorldPlay(game,()=>null,()=>{},browser);
    game.start({mode:'play'});
    return {game,world};
  }
  const first=session();
  first.world.go(place(first.world,altar.id));
  first.game.step(2);
  first.world.moveMuseumPlate(altar.id,'push',0,-1);
  first.game.step(30);
  first.game.destroy();
  values.set('max.museum.position.v1/museum-halo','invalid data');
  const second=session();
  assert.equal(place(second.world,altar.id).z,altar.z-29);
  assert.equal(second.game.getState().map.worldLayout.places.find(p=>p.id===altar.id).z,altar.z-29);
  assert.equal(place(second.world,'museum-halo').z,MUSEUM_PLATES[1].z);
  assert.equal(place(createSharedPlates({version:0,linkPlates:[],support:{halo:3,gears:2}}),altar.id).z,altar.z);
  second.game.destroy();
});
