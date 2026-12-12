import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import 'fake-indexeddb/auto';
import {BASIS_SCALE} from '../plate/plate-movement.js';
import {TERRAIN_CHUNKS} from '../plate/courtyard-catalog.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {createTraversalScene,sceneAnchor} from '../plate/traversal-scene.js';
import {decodePhoneSource} from '../plate/phone-traversal-commands.js';
import {storeTraversal,readRouteEntry} from '../plate/traversal-catalog.js';

async function retained(){
  const samples=Array.from({length:537},(_,i)=>({t:215+50*i,x:5000+25*i,z:-1450+15*i,mode:'walk'}));
  const source=new TextEncoder().encode(JSON.stringify({schema:'wf.phone.traversal.v1',segments:[{samples}]})).buffer;
  const current=()=>true;
  const {id}=await decodePhoneSource(source,undefined,{current,retain:(id,points)=>
    storeTraversal({kind:'phone',id,source,filename:'East approach.json',points,savedAt:1})});
  const row=await readRouteEntry('routes',id),saved=await readRouteEntry('sources',id);
  const {fit}=await decodePhoneSource(saved.source,id,{current});
  return {row,segment:fit.segments[0]};
}

function courtyard(t){
  const game=createPlateGame(null,{cameraBasis:()=>({rightX:BASIS_SCALE,rightZ:0}),
    readTerrainTile:id=>JSON.parse(readFileSync(new URL('..'+TERRAIN_CHUNKS[id].url,import.meta.url)))});
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  const world=createWorldPlay(game,()=>null,()=>{},globalThis,null,()=>null,{packages:()=>[]});
  const state=()=>world.view(game.getState());
  const replay=createTraversalScene(state,game.driving);
  return {game,world,state,replay};
}

test('retained placement remains valid when the starting tiles arrive during anchor entry',async t=>{
  const {row,segment}=await retained(),{game,state,replay}=courtyard(t);
  const before=state(),visit=replay.begin();
  assert.ok(await game.prepareCourt());
  assert.notEqual(state().map.worldLayout.signature,before.map.worldLayout.signature);
  replay.install(visit,row,segment,0,sceneAnchor('435 4 123 3'));
  assert.deepEqual(replay.sample(state()),{id:'local:traversal-replay',ghost:true,x:435,y:426,z:123});
  assert.equal(replay.inspect().errorMm,segment.maxError);
});

test('walking across the east approach tile boundary keeps the replay and leaves the main body independent',async t=>{
  const {row,segment}=await retained(),p=courtyard(t),control=courtyard(t);
  for(const {game} of [p,control]){
    assert.ok(await game.prepareCourt());
    assert.ok(game.placeActor({x:950,y:430,z:116},{arrival:true}));
    game.press('right');
  }
  const before=p.state(),visit=p.replay.begin();
  p.replay.install(visit,row,segment,0,sceneAnchor('950 0 116 1'));
  for(let i=0;i<56;i++){
    p.game.step();control.game.step();
    const state=p.state(),ghost=p.replay.sample(state);
    assert.ok(ghost?.ghost,'Lost replay at tick '+state.tick);
    assert.deepEqual(state.actor,control.state().actor);
    assert.equal(p.world.peerCount,0);
    assert.equal(p.world.live(),false);
    assert.equal(state.unlocked,control.state().unlocked);
    assert.equal(p.game.driving.manual,true);
  }
  const after=p.state(),ghost=p.replay.sample(after);
  assert.ok(after.actor.x>960 && ghost.x<950 && ghost.z>116);
  assert.equal(after.arrival,before.arrival);
  assert.notEqual(after.map.space.courtyardResidency.revision,before.map.space.courtyardResidency.revision);
  assert.equal(p.replay.inspect().revision,visit.revision);
  const saved=p.world.capture(),other=control.world.capture();
  assert.deepEqual(saved.session,other.session);
  assert.equal(saved.sharedPlate.nativeRecording.details.length,56);
  assert.deepEqual(saved.sharedPlate.nativeRecording,other.sharedPlate.nativeRecording);
});

test('a new courtyard base retires both pending and running replay even with identical tile names',async t=>{
  const {row,segment}=await retained(),{game,state,replay}=courtyard(t);
  assert.ok(await game.prepareCourt());
  const before=state(),visit=replay.begin(),anchor=sceneAnchor('465 5 120 2');
  replay.install(visit,row,segment,0,anchor);
  assert.ok(replay.sample(before));
  game.setCourtyardGravity(false);
  const changed=state();
  assert.equal(changed.map.worldLayout.signature,before.map.worldLayout.signature);
  assert.notEqual(changed.map.space.courtyardResidency.base,before.map.space.courtyardResidency.base);
  assert.equal(replay.sample(changed),null);
  assert.throws(()=>replay.install(visit,row,segment,0,anchor),/Scene changed/);
});
