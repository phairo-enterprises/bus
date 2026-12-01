import assert from 'node:assert/strict';
import test from 'node:test';
import {createReviveScene} from '../plate/revive-scene.js';

test('Revive projects the fixed arena, spheres and live markers into one MAX scene', () => {
  const scene = createReviveScene();
  const start = scene.start('Cabinet player');
  const {map} = start.plate;
  const time = step => step * 1000 / 30;
  assert.deepEqual([map.room.width, map.room.depth], [640, 400]);
  assert.equal(start.plate.actor.name, 'Cabinet player');
  assert.deepEqual([start.plate.actor.x, start.plate.actor.z], [320, 220]);
  assert.deepEqual(start.plate.peers.map(({id,kind}) => [id,kind]), [
    ['revive:2', 'bot'], ['revive:3', 'bot']
  ]);

  scene.advance(0);
  for (let step = 1; step <= 24; step++) scene.advance(time(step));
  const landed = scene.getState();
  assert.equal(landed.plate.map, map);
  assert.equal(landed.plate.tick, 96);
  assert.deepEqual([landed.plate.actor.x, landed.plate.actor.z], [130, 100]);
  assert.equal(scene.advance(time(24.5), {x:1}), landed);
  for (let step = 25; step <= 28; step++) scene.advance(time(step), {x:1});
  const equipped = scene.getState();
  assert.equal(equipped.plate.actor.x, 146);
  assert.equal(equipped.plate.markers.some(marker => marker.id === 'loot:1'), false);

  assert.equal(scene.pulse('fire'), true);
  assert.equal(scene.advance(time(28.5)), equipped);
  const fired = scene.advance(time(29), {dx:1});
  assert.equal(fired.plate.markers.filter(marker => marker.kind === 'shot').length, 1);
  for (let step = 30; step <= 45; step++) scene.advance(time(step));
  assert.match(scene.getState().status, /1 ammo$/);
  assert.equal(scene.getState().plate.markers.filter(marker => marker.kind === 'shot').length, 1);

  const beforePause = scene.getState();
  scene.pulse('fire');
  scene.pause();
  assert.equal(scene.advance(time(900)), beforePause);
  assert.match(scene.advance(time(901)).status, /1 ammo$/);
  const restarted = scene.restart();
  assert.equal(restarted.plate.map, map);
  assert.equal(restarted.plate.actor.name, 'Cabinet player');
  assert.equal(restarted.plate.tick, 0);
  assert.equal(scene.stop().plate, null);
  assert.equal(scene.pulse('grab'), false);
});
