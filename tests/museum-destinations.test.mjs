import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {BASIS_SCALE} from '../plate/plate-movement.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {creatorLocation} from '../plate/creator-atlas.js';
import {plateContains} from '../plate/tectonic-plates.js';
import {createLocalPlates} from '../plate/local-link-plates.js';
import {syncCityGeometry} from '../plate/community-drift.js';
import {buildWorldLandmarks} from '../plate/world-landmarks.js';
import {hollowSoulSupercuts} from '../plate/hollow-soul-supercuts.js';
import {createHollowWalk,hollowWalkExits} from '../plate/hollow-soul-walk.js';
const THREE=createRequire(import.meta.url)('../vendor/three-r128.min.js');

function canvasDocument(t){
  const context={fillRect(){},fillText(){},measureText:()=>({width:40})};
  const original=Object.getOwnPropertyDescriptor(globalThis,'document');
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}});
  t.after(()=>{if(original)Object.defineProperty(globalThis,'document',original);else delete globalThis.document;});
}

test('museum destinations arrive in the playable World and both original docks connect on foot',()=>{
  const game=createPlateGame(null,{cameraBasis:()=>({rightX:BASIS_SCALE,rightZ:0})});
  const world=createWorldPlay(game,()=>null,()=>{});
  game.start({mode:'play'});
  try{
    assert(world.go({id:'dark-souls'}));
    assert(world.interact(world.nearby(game.getState().actor)));
    assert.equal(world.nearby(game.getState().actor).id,'museum-dark-souls');
    for(const [id,room,neighbor,lastX] of [
      ['museum-dark-souls','Shrine court','hollow-soul-crosswell-a3',-140],
      ['museum-halo','Landing beach','halo',154]
    ]){
      assert(world.go({id}));
      const {actor,mapId,map}=game.getState();
      assert.equal(mapId,'backup-strats');
      assert.equal(creatorLocation(map,actor),room);
      const dock=map.space.plates.find(p=>p.id===neighbor);
      game.press('right');
      for(let tick=0;tick<1600&&game.getState().actor.x<lastX;tick++){
        game.step();
        const runner=game.getState().actor;
        assert(runner.grounded&&!runner.inVoid,id);
      }
      game.press('right',false);
      const runner=game.getState().actor;
      assert(plateContains(dock,runner.x,runner.z),neighbor);
    }
  } finally {game.destroy();}
});

test('museum movement carries elevated terrain, riders and rendered broadcast geometry',t=>{
  const game=createPlateGame(null);
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  const plates=createLocalPlates(),id='museum-halo';
  const entrance=plates.places.find(place=>place.id===id);
  plates.pushMuseum(id,1,0,entrance,0);
  const layout=plates.layout;
  game.setWorldLayout(layout);
  const part=layout.space.plates.find(p=>p.id===id+'-saddle');
  const start={x:(part.minX+part.maxX)/2,y:part.floor,z:(part.minZ+part.maxZ)/2};
  assert(game.placeActor(start,{arrival:true}));
  assert(game.getState().actor.grounded);

  // BroadcastChannel makes plain copies of the layout and keeps the stage
  // between samples. Run its renderer using just the exhibit in this test.
  const broadcast=structuredClone(layout);
  const exhibit=broadcast.places.find(p=>p.id===id);
  const slabs=broadcast.space.plates.filter(p=>p.museumId===id);
  canvasDocument(t);
  const stage=new THREE.Group(),update=buildWorldLandmarks(THREE,stage,r=>r,
    {...broadcast,places:[exhibit],space:{...broadcast.space,plates:slabs}});
  const mesh=stage.children.find(o=>o.userData.plateId===part.id);
  const initialX=mesh.position.x,slab=slabs.find(p=>p.id===part.id),left=slab.minX;
  for(const tick of [11,29]){
    game.advanceCityDrift(plates,tick,false);
    syncCityGeometry(broadcast,structuredClone(layout));update();
    assert.equal(mesh.position.x,initialX+tick);
    assert.equal(slab.minX,left+tick);
    const {actor}=game.getState();
    assert.deepEqual([actor.x,actor.y,actor.z],[start.x+tick,start.y,start.z]);
    assert(actor.grounded);
  }
});

test('moving a Hollow Soul cut carries five connected rooms, their furnishings and the two-way doorway',t=>{
  const game=createPlateGame(null);
  t.after(()=>game.destroy());
  const world=createWorldPlay(game,()=>null,()=>{});
  game.start({mode:'play'});
  const id='native-dock-crosswell',cutId='hollow-soul-crosswell';
  const district='district-crosswell',useNear=()=>world.interact(world.nearby(game.getState().actor));
  const currentCut=()=>game.getState().map.space.plates.filter(p=>p.supercutId===cutId);
  const cabinet=()=>[createHollowWalk('starter:A0'),...hollowWalkExits('starter:A0')];
  const nativeState=structuredClone(cabinet());
  assert(world.go({id:district}));assert(useNear());
  const x=game.getState().actor.x;
  world.moveMuseumPlate(id,'push',1,0);
  const layout=game.getState().map.worldLayout;
  const stage=new THREE.Group();
  canvasDocument(t);
  const update=buildWorldLandmarks(THREE,stage,r=>r,{...layout,places:layout.places.filter(p=>p.id===id),
    space:{...layout.space,plates:currentCut()}});
  const visual=stage.children.filter(o=>o.userData.driftingCity);
  const before=visual.map(o=>o.position.x);
  assert(visual.some(o=>o.isSprite));
  assert(visual.some(o=>o.name==='Courtyard / Workshop'));
  assert(visual.some(o=>!o.isSprite&&!o.name&&!o.userData.staticGround));
  game.step(29);update();

  assert.equal(game.getState().actor.x,x+29);
  for(const [i,mesh] of visual.entries())assert(Math.abs(mesh.position.x-before[i]-29)<1e-8,mesh.userData.plateId);
  assert.equal(currentCut().length,5);
  for(const part of currentCut()){
    const original=hollowSoulSupercuts.find(p=>p.id===part.id);
    assert.equal(part.sourceRoom,original.sourceRoom);
    assert.deepEqual(part.corners,original.corners.map(([a,b])=>[a+29,b]));
    assert.deepEqual(part.markers,original.markers.map(m=>({...m,point:[m.point[0]+29,m.point[1]]})));
    assert.deepEqual(part.fixtures,original.fixtures.map(f=>({...f,x:f.x+29})));
  }
  assert(useNear());assert.equal(world.nearby(game.getState().actor).id,district);
  assert(useNear());assert.equal(game.getState().actor.x,x+29);
  assert.equal(world.nearby(game.getState().actor).id,id);
  assert.deepEqual(cabinet(),nativeState);
});
