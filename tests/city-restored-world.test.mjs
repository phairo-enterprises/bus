import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {captureCityExample} from '../plate/city-example-archive.js';
import {authoredCityExamples} from '../plate/gauge-city-roster.js';

test('displaced examples retain traversable geometry and stable entrance addresses',t=>{
  const game=createPlateGame(null);
  game.start({mode:'play'});t.after(()=>game.destroy());
  const world=createWorldPlay(game,()=>null,()=>{});
  const authored=authoredCityExamples();
  const parish=world.places.find(p=>p.exampleId==='dark-souls');
  const archive=captureCityExample(parish,game.getState().map);
  const visit=archive.payload.visits.find(v=>v.id==='museum-dark-souls');
  const original=world.places.find(p=>p.id===visit.id);
  assert.ok(visit.slabs.length>5);

  assert.equal(world.setCityExamples(authored.filter(p=>p.id!=='dark-souls'),world.plateScope),true);
  assert.equal(world.go({id:parish.exampleRouteId}),false);
  assert.equal(world.restoreCityExample(archive,visit.id),true);
  const map=game.getState().map,actor=game.getState().actor;
  assert.ok(actor.x>original.x);
  assert.equal(actor.z,0);
  for(const slab of visit.slabs){
    const restored=map.space.plates.find(p=>p.id==='recalled/'+archive.sha256+'/'+encodeURIComponent(visit.id)+'/'+slab.id);
    assert.ok(restored);
    assert.equal(restored.floor,slab.floor);
    assert.equal(restored.minX-actor.x,slab.minX);
    assert.equal(restored.maxZ,slab.maxZ);
  }
  assert.equal(world.go({id:'spiral'}),true);
  assert.equal(game.getState().map.space.plates.some(p=>p.id.startsWith('recalled/')),false);
  assert.equal(world.setCityExamples(authored,world.plateScope),true);
  assert.equal(world.go({id:parish.exampleRouteId}),true);
});
