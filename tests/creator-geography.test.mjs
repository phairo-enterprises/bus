import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {PLATE_MAPS} from '../plate/plate-maps.js';
import {creatorCourses,creatorLocation} from '../plate/creator-atlas.js';
import {districtServiceAt} from '../plate/district-service.js';
import {plateToWorld} from '../plate/world-coordinates.js';
import {parseWorldPose} from '../spacetimedb/src/world/authority.mjs';
import {buildWorldLandmarks,createWorldLayout,WORLD_PLACES} from '../plate/world-landmarks.js';

test('the shared spawn remains a walkable destination without a rendered or pickable sign', t=>{
  const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
  const ctx={fillRect(){},fillText(){},measureText:()=>({width:40})};
  const previous=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document;});
  const layout=createWorldLayout(WORLD_PLACES);
  const spawn=layout.places.find(place=>place.id==='creator-start');
  assert.equal(spawn.name,'Courtyard');
  const footing=layout.space.plates.find(plate=>plate.id===spawn.id);
  assert.ok(footing.minX<=spawn.arrival.x && footing.maxX>=spawn.arrival.x &&
    footing.minZ<=spawn.arrival.z && footing.maxZ>=spawn.arrival.z && footing.floor===spawn.arrival.y);
  // Both renderers and the holographic field consume the same world stage.
  const stage=new T.Group();
  buildWorldLandmarks(T,stage,r=>r,{places:layout.places.filter(place=>[spawn.id,'rat'].includes(place.id)),space:{plates:[footing]}});
  const targets=[];
  stage.traverse(node=>{if(node.userData.landmarkId)targets.push(node);});
  assert.ok(!targets.some(node=>node.userData.landmarkId===spawn.id));
  assert.ok(targets.find(node=>node.userData.landmarkId==='rat')?.children.some(child=>child.isSprite));
  assert.ok(stage.children.some(node=>node.userData.plateId===spawn.id));
});

test('the courtyard offers three bounded game excerpts and keeps the full courses inside their cabinets',()=>{
  const game=createPlateGame(null,{maps:PLATE_MAPS}),state=game.start({mode:'play'});
  const world=createWorldPlay(game,()=>null,()=>{});
  const entrance=world.nearby(state.actor);
  assert.equal(entrance.id,'creator-start');
  for(const axis of ['x','y','z'])assert.equal(state.actor[axis],entrance.arrival[axis]);
  const regions=new Set(state.map.space.plates.filter(p=>p.region?.startsWith('course-')).map(p=>p.region));
  assert.deepEqual(regions,new Set(['course-safeside-jungle','course-rat-001','course-revive:solo']));
  assert.deepEqual(regions,new Set(creatorCourses.keys()));
  for(const retired of ['zero-wing','rat-wing','book-six','book-23','course-rat-025','course-doomland'])
    assert.equal(world.go({id:retired}),false,retired);
  for(const place of creatorCourses.values()){
    assert.ok(world.go(place),place.id);
    const {map,mapId,actor}=game.getState();
    assert.equal(mapId,'backup-strats');
    const surfaces=map.space.plates.filter(p=>p.region===place.id);
    assert.ok(surfaces.length>=3);
    assert.ok(Math.max(...surfaces.map(p=>p.maxX))-Math.min(...surfaces.map(p=>p.minX))<=620);
    assert.ok(surfaces.some(p=>p.minX<=actor.x&&actor.x<=p.maxX&&p.minZ<=actor.z&&actor.z<=p.maxZ&&p.floor===actor.y),place.id);
    const approach=map.space.plates.filter(p=>p.region==='creator-walk' && p.minZ<=actor.z && p.maxZ>=actor.z);
    assert.ok(approach.some(p=>p.maxX===surfaces[0].minX && p.floor===surfaces[0].floor),'walkway meets first landing without overlap');
    assert.equal(districtServiceAt(game.getState(),true).id,place.id);
    const w=plateToWorld(actor.x,actor.y,actor.z);
    assert.ok(parseWorldPose(Object.fromEntries(Object.entries(w).map(([key,value])=>[key,Math.round(value*1000)]))));
    if(place.mapId==='revive:solo')continue;
    assert.ok(game.enterMap(place.mapId));
    const inside=game.getState();
    assert.equal(inside.map.campaign,place.campaign);
    assert.equal(inside.map.worldLayout,undefined);
    assert.equal(districtServiceAt(inside,true),null);
    assert.ok(game.enterMap('backup-strats'));
    for(const axis of ['x','y','z'])assert.equal(game.getState().actor[axis],actor[axis]);
  }
  assert.ok(world.go({id:'creator-hollow'}));
  const here=game.getState();
  assert.match(creatorLocation(here.map,{...here.actor,x:-3980,z:5400}),/Kilnreach/);
  for(const key of ['crosswell','tinwater']){
    const id='district-'+key;
    assert.ok(world.go({id}));
    assert.ok(world.interact(world.nearby(game.getState().actor)));
    const dock=game.getState(),ret=world.nearby(dock.actor);
    assert.equal(ret.id,'native-dock-'+key);
    assert.match(creatorLocation(dock.map,dock.actor),new RegExp(key,'i'));
    assert.ok(world.interact(ret));
    assert.equal(world.nearby(game.getState().actor).id,id);
  }
  game.destroy();
});
