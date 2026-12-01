import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {WORLD_ACTIVITY_MAPS} from '../plate/activities-world.js';

function run(releaseFirst) {
  const game=createPlateGame(null,{maps:WORLD_ACTIVITY_MAPS});
  game.start({mode:'play'});
  const world=createWorldPlay(game,()=>null,()=>{});
  world.action('enterCourse');
  world.input('right',true);world.analog(1,0);
  game.step(6);world.tick(50);
  const before=game.getState().actor.x;
  if(releaseFirst==='stick')world.analog(0,0);else world.input('right',false);
  game.step(30);world.tick(300);
  assert.ok(game.getState().actor.x>before,'remaining input continues the held course step');
  world.clear();
  const stopped=game.getState().actor.x;
  game.step(60);world.tick(800);
  assert.equal(game.getState().actor.x,stopped,'clear discards the other input and its repeats');
  world.action('leaveRoom');
  world.action('enterCourse');
  const restarted=game.getState().actor.x;
  game.step(60);world.tick(1300);
  assert.equal(game.getState().actor.x,restarted,'no held direction carries into another course visit');
  game.destroy();
}

test('course stick and keys retain independent holds in Both mode',()=>{
  run('stick');run('key');
});
