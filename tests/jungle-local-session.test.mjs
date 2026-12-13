import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createWorldPlay} from '../plate/world-play.js';
import {plateToWorld} from '../plate/world-coordinates.js';

function scene(t){
  const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
  const world=createWorldPlay(game,()=>null,()=>{});
  game.start({mode:'play'});
  t.after(()=>game.destroy());
  return {game,world};
}
function mm({x,y,z}){
  const p=plateToWorld(x,y,z);
  return [p.x,p.y,p.z].map(n=>Math.round(n*1000));
}
test('local Watch Rat Race samples the actual registered racer and active gates',t=>{
  const {game,world}=scene(t);
  assert.equal(world.localRaceSample(),null);
  assert.ok(world.action('enterRace'));
  const course=game.courtyardMap.sharedJungle;
  const first=world.localRaceSample(),initial=game.getState(),player=first.racers[0];
  assert.equal(first.registered,true);
  assert.equal(first.racers.length,1);
  assert.equal(player.id,'device-player');
  assert.deepEqual([player.x,player.y,player.z],mm(initial.actor));
  assert.deepEqual(first.landmarks.gates.map(({x,y,z})=>[x,y,z]),course.checkpoints.map(mm));
  assert.ok(game.setRaceExteriorVisible(false));
  game.press('left');game.step(30);game.press('left',false);
  const current=game.getState();
  const next=world.localRaceSample(),row=next.racers[0];
  assert.notEqual(row.x,player.x);
  assert.equal(row.sampledTick,current.tick);
  assert.deepEqual([row.x,row.y,row.z],mm(current.actor));
  assert.deepEqual(next.landmarks,first.landmarks);
  assert.deepEqual(game.getState().actor,current.actor);
  assert.ok(world.action('leaveRoom'));
  assert.equal(world.localRaceSample(),null);
});
