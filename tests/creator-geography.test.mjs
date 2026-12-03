import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {PLATE_MAPS} from '../plate/plate-maps.js';
import {creatorCourses,creatorLocation} from '../plate/creator-atlas.js';
import {plateToWorld} from '../plate/world-coordinates.js';
import {parseWorldPose} from '../spacetimedb/src/world/authority.mjs';

test('fresh courtyard spawn is the three-game entrance and every published course can be visited in the outer world',()=>{
  const game=createPlateGame(null),state=game.start({mode:'play'});
  const world=createWorldPlay(game,()=>null,()=>{});
  const entrance=world.nearby(state.actor);
  assert.equal(entrance.id,'creator-start');
  for(const axis of ['x','y','z'])assert.equal(state.actor[axis],entrance.arrival[axis]);
  const sources=PLATE_MAPS.filter(map=>['Subgame Zero','Rat Race'].includes(map.campaign));
  assert.equal(creatorCourses.size,sources.length);
  for(const source of sources){
    const place=creatorCourses.get('course-'+source.id);
    assert.ok(world.go(place),source.id);
    const {map,mapId,actor}=game.getState();
    assert.equal(mapId,'backup-strats');
    const surfaces=map.space.plates.filter(p=>p.region===place.id);
    assert.equal(surfaces.length,source.platforms.length+(source.slopes?.length??0)+(source.depthCourse?.plates.length??0));
    assert.ok(surfaces.some(p=>p.minX<=actor.x&&actor.x<=p.maxX&&p.minZ<=actor.z&&actor.z<=p.maxZ&&p.floor===actor.y),source.id);
    const w=plateToWorld(actor.x,actor.y,actor.z);
    assert.ok(parseWorldPose(Object.fromEntries(Object.entries(w).map(([key,value])=>[key,Math.round(value*1000)]))));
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
