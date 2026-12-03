import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {ZERO_MAPS} from '../plate/zero-maps.js';

function walkTo(game, x, z, mapId = 'mark-bridge') {
  for (let ticks = 0; ticks < 1200; ticks++) {
    const state = game.getState(), actor = state.actor;
    assert.equal(state.mapId, mapId);
    assert.ok(actor.grounded, `Lost footing at ${actor.x}, ${actor.y}, ${actor.z}`);
    const dx = x - actor.x, dz = z - actor.z;
    game.press('right', dx > 3);
    game.press('left', dx < -3);
    game.press('backward', dz > 3);
    game.press('forward', dz < -3);
    if (Math.abs(dx) <= 3 && Math.abs(dz) <= 3) return actor;
    game.step();
  }
  assert.fail(`Could not walk to ${x}, ${z}`);
}

test('Mark Bridge crosses the raised pier on foot in both directions and retains both campaign links', () => {
  const game = createPlateGame(null, {maps: ZERO_MAPS, requestFrame: () => 0, cancelFrame: () => {}});
  game.start({mode: 'play', mapId: 'mark-bridge'});
  assert.ok(Object.values(game.getState().abilities).every(value => !value));
  const westDeck = walkTo(game, 105, 0);
  walkTo(game, 105, -112);
  walkTo(game, 778, -112);
  const crown = walkTo(game, 778, 0);
  assert.equal(westDeck.y - crown.y, 43);
  walkTo(game, 778, 112);
  const eastDeck = walkTo(game, 1585, 112);
  assert.equal(eastDeck.y, westDeck.y);

  game.press('forward');
  for (let ticks = 0; ticks < 180 && game.getState().mapId === 'mark-bridge'; ticks++) game.step();
  assert.equal(game.getState().mapId, 'lost-heartway');
  walkTo(game, 18, 0, 'lost-heartway');
  assert.ok(game.interact());
  assert.equal(game.getState().mapId, 'mark-bridge');

  const arrivalX = game.getState().actor.x;
  walkTo(game, arrivalX, 112);
  walkTo(game, 778, 112);
  walkTo(game, 778, -112);
  walkTo(game, 105, -112);
  walkTo(game, 105, 0);
  walkTo(game, 18, 0);
  assert.ok(game.interact());
  assert.equal(game.getState().mapId, 'alrend-pass');
});
