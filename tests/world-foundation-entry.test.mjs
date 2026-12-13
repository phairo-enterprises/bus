import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createPlateGame,PLATE_DEVICES} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {TERRAIN_CHUNKS,TERRAIN_CELL_SIZE} from '../plate/courtyard-catalog.js';
import {createWorldPlay} from '../plate/world-play.js';
import {stationApproach} from '../plate/arcade-district.js';

const device=PLATE_DEVICES.find(d=>d.id==='subgame-2');
const moved=(x,y,z)=>({...device,x,y,z});
function registration(hub,wide=false){
  const world=sharedJungleWorld(hub),course=world.sharedJungle;
  const [x,y]=course.spawn,z=course.space.spawnZ,extent=wide?2*TERRAIN_CELL_SIZE:1;
  return {...world,worldFoundation:true,spawn:[x,y],space:{...world.space,spawnZ:z},
    devices:[moved(x+120,y,z+60)],entryPlate:{id:'entry',minX:x-extent,maxX:x+extent,minZ:z-extent,maxZ:z+extent}};
}
for(const wide of [false,true])test('terrain admission starts on the registered stage · '+(wide?'multi-cell':'single support'),async t=>{
  const reads=[];
  const game=createPlateGame(null,{sharedJungleGround:hub=>registration(hub,wide),readTerrainTile:async id=>{
    reads.push(id);
    return JSON.parse(await readFile(new URL('..'+TERRAIN_CHUNKS[id].url,import.meta.url)));
  }});
  t.after(()=>game.destroy());
  assert.equal(await game.prepareCourt(),true);
  const {spawn:[x,y],space:{spawnZ:z}}=game.courtyardMap;
  const state=game.start({mode:'play'});
  assert.deepEqual([state.actor.x,state.actor.y,state.actor.z],[x,y,z]);
  assert.deepEqual(reads,[]);
  assert.equal(state.map.space.terrainPreview,undefined);
  assert.equal(state.map.space.installedTerrainOwners,undefined);
  assert.equal(state.map.space.courtyardResidency,undefined);
  game.warmTerrain({x:390,y:430,z:116});
  const before=reads.length;
  assert.equal(before,0);
  assert.ok(game.selectDevice(device.id,false));
  game.step();
  const live=game.getState();
  assert.equal(reads.length,before);
  assert.equal(live.tick,1);
  assert.equal(live.actor.grounded,true);
  assert.equal(live.actor.x,x);
  assert.equal(live.actor.z,z);
  assert.equal(live.mapId,'backup-strats');
  assert.equal(live.selectedDevice,live.map.devices[0]);
});

test('a foundation cabinet uses its registered approach and follows the active layout',t=>{
  let offset=0,opened;
  const game=createPlateGame(null,{sharedJungleGround:hub=>{
    const home=registration(hub);
    home.devices[0].x+=offset;
    return home;
  },onDevice:d=>{opened=d;}});
  t.after(()=>game.destroy());
  const start=game.start({mode:'play',deviceId:'retired-cabinet'});
  assert.deepEqual([start.actor.x,start.actor.z],[start.map.spawn[0],start.map.space.spawnZ]);
  assert.equal(game.selectDevice('subgame-3'),false);
  for(const dx of [0,234]){
    offset=dx;game.setWorldLayout(null,true);
    const active=game.courtyardMap.devices[0],approach=stationApproach(active);
    assert.notEqual(active.x,device.x);
    assert.equal(game.getState().selectedDevice,active);
    assert.ok(game.selectDevice(device.id));
    const live=game.getState();
    assert.equal(live.devices,game.courtyardMap.devices);
    assert.equal(live.nearDeviceId,device.id);
    assert.deepEqual([live.actor.x,live.actor.y,live.actor.z],[approach.x,active.y,approach.z]);
    assert.ok(game.interact());
    assert.equal(opened,active);
  }
});

test('World destinations and nearby actions resolve registered positions by ID',t=>{
  const place={id:'rat',name:'Rat Race',type:'district',x:6500,y:430,z:4032};
  place.arrival={x:place.x,y:place.y,z:place.z};
  const game=createPlateGame(null,{sharedJungleGround:hub=>{
    const current=registration(hub);
    return {...current,worldLayout:{...current.worldLayout,places:[place]}};
  }});
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  const world=createWorldPlay(game,()=>null,()=>{});
  assert.deepEqual(world.places,[place]);
  assert.equal(world.go({id:'missing'}),false);
  assert.ok(world.go({id:'rat',arrival:{x:10,y:430,z:20}}));
  const {x,y,z}=game.getState().actor;
  assert.deepEqual({x,y,z},place.arrival);
  assert.equal(world.nearby({x,y,z}),place);
});
