import assert from 'node:assert/strict';
import test from 'node:test';
import {WORLD_ACTIVITY_MAPS} from '../plate/activities-world.js';
import {readProofReplay} from '../plate/demo-proof-course.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';

const route = [
  ['right', 'right', 'right'],
  ['forward', 'right', 'right', 'right'],
  ['backward', 'backward', 'right', 'right', 'right'],
  ['forward', 'right', 'right', 'right']
];

function actorPose(game) {
  const {x, y, z, lookX, lookZ} = game.getState().actor;
  return {x, y, z, lookX, lookZ};
}

test('Four-Gate accepts fresh input after a finish-line hold and returns the parked courtyard body', t => {
  const game = createPlateGame(null, {maps: WORLD_ACTIVITY_MAPS});
  t.after(() => game.destroy());
  game.start({mode: 'play'});
  const world = createWorldPlay(game, () => null, () => {});
  const courtyard = game.getState().mapId;
  const start = actorPose(game);
  game.placeActor({...start, x: start.x + 3, lookX: 0, lookZ: -1024});
  const parked = actorPose(game);
  assert.notDeepEqual(parked, start);

  function advance(ticks) {
    game.step(ticks);
    world.tick(game.getState().tick * 1000 / 120);
  }
  assert.ok(world.action('enterCourse'));
  for (const [index, leg] of route.entries()) {
    for (const [step, key] of leg.entries()) {
      world.input(key, true);
      advance(3);
      const crossingFinish = index === route.length - 1 && step === leg.length - 1;
      if (!crossingFinish) world.input(key, false);
    }
    assert.equal(world.frame.app.gate, index + 1);
  }
  assert.equal(world.frame.app.won, true);
  assert.ok(readProofReplay(world.frame.replay));
  const retry = world.actions.find(([label]) => label === 'Race again');
  assert.ok(retry);
  world.action(retry[1]);

  // The final arrow comes up after the new run has begun.
  const restart = actorPose(game);
  world.input('right', false);
  advance(60);
  assert.deepEqual(actorPose(game), restart);
  assert.equal(world.frame.app.gate, 0);
  for (let i = 0; i < 3; i++) {
    world.input('right', true);
    advance(3);
    world.input('right', false);
  }
  assert.equal(world.frame.app.gate, 1);

  const leave = world.actions.find(([label]) => label === 'Return to outer body');
  assert.ok(leave);
  world.action(leave[1]);
  assert.equal(game.getState().mapId, courtyard);
  assert.deepEqual(actorPose(game), parked);
});
