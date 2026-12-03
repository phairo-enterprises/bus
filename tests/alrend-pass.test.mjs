import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {ZERO_MAPS} from '../plate/zero-maps.js';

const ridgeTrail = [
  [127, 0], [127, -86], [322, -86], [322, -178], [529, -178],
  [529, -105], [714, -105], [714, 0], [714, 101], [914, 101],
  [1137, 101], [1137, 180], [1340, 180], [1340, 120], [1528, 120],
];

function startPass(groundJump = false) {
  const game = createPlateGame(null, {maps: ZERO_MAPS, requestFrame: () => 0, cancelFrame: () => {}});
  game.start({mode: 'play', mapId: 'alrend-pass', storyFile: {abilities: {groundJump}}});
  return game;
}

function walk(game, mapId, waypoints) {
  for (const [x, z] of waypoints) {
    for (let steps = 0; ; steps++) {
      const state = game.getState();
      const actor = state.actor;
      assert.equal(state.mapId, mapId);
      assert.ok(actor.grounded, `Lost footing at ${actor.x}, ${actor.y}, ${actor.z}`);
      const dx = x - actor.x, dz = z - actor.z;
      game.press('left', dx < -3);
      game.press('right', dx > 3);
      game.press('forward', dz < -3);
      game.press('backward', dz > 3);
      if (Math.abs(dx) <= 3 && Math.abs(dz) <= 3) break;
      assert.ok(steps < 900, `Could not walk to ${x}, ${z}`);
      game.step();
    }
  }
}

test('Gravy can walk Alrend Pass to Mark Bridge and back to Lacks Momentum without movement upgrades', () => {
  const game = startPass();
  assert.ok(Object.values(game.getState().abilities).every(value => !value));
  walk(game, 'alrend-pass', ridgeTrail);
  game.press('forward');
  for (let steps = 0; steps < 160 && game.getState().mapId === 'alrend-pass'; steps++) game.step();
  assert.equal(game.getState().mapId, 'mark-bridge');

  walk(game, 'mark-bridge', [[18, 0]]);
  assert.ok(game.interact());
  assert.equal(game.getState().mapId, 'alrend-pass');
  // The return puts Gravy just west of the exit trigger. Leave the centerline
  // here before walking east onto the trail, or the gate leads back to Mark Bridge.
  const arrival = game.getState().actor.x;
  walk(game, 'alrend-pass', [[arrival, 120], ...ridgeTrail.toReversed(), [18, 0]]);
  assert.ok(game.interact());
  assert.equal(game.getState().mapId, 'lacks-momentum');
});

test('the ground jump clears the north notch and rejoins the descent at crest height', () => {
  const game = startPass(true);
  walk(game, 'alrend-pass', [...ridgeTrail.slice(0, 7), [807, -105]]);
  const launch = game.getState().actor;
  game.press('right');
  game.press('jump');
  game.step();
  game.press('jump', false);
  assert.ok(!game.getState().actor.grounded);
  for (let steps = 0; steps < 260 && !game.getState().actor.grounded; steps++) {
    const {x, vx} = game.getState().actor;
    const aim = 914 - x - vx * 9;
    game.press('right', aim > 1);
    game.press('left', aim < -1);
    game.step();
  }
  const landing = game.getState().actor;
  assert.ok(landing.grounded && landing.x >= 860 && landing.x <= 939);
  assert.equal(landing.y, launch.y);
  walk(game, 'alrend-pass', [[914, -105], [914, 101], [995, 101]]);
  assert.ok(game.getState().actor.y > launch.y);
});
