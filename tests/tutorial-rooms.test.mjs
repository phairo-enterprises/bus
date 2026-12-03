import assert from 'node:assert/strict';
import test from 'node:test';
import {EngineLessons} from '../tutorial-catalog.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createTutorialMap, tutorialRoomAt} from '../plate/tutorial-rooms.js';

test('every lesson has a unique, grounded teaching location and existing linked destinations', () => {
  const map = createTutorialMap(EngineLessons);
  const locations = new Set(map.tutorial.rooms.map(room => room.id));
  assert.equal(locations.size, EngineLessons.lessons.length);
  const game = createPlateGame(null, {maps: [map]});
  try {
    game.start({mode: 'play'});
    game.enterMap(map.id);
    assert.ok(tutorialRoomAt(map, game.getState().actor), 'Arrival has an instructor');
    for (const room of map.tutorial.rooms) {
      game.placeActor({x: room.x, y: room.y, z: room.z}, {arrival: true});
      game.step();
      const actor = game.getState().actor;
      assert.equal(actor.grounded, true, room.id);
      assert.equal(tutorialRoomAt(map, actor)?.id, room.id);
      for (const related of room.related) assert.ok(locations.has(related), `${room.id} → ${related}`);
    }
  } finally {
    game.destroy();
  }
});

test('Gravy walks the west gallery ramps between all category decks', () => {
  const map = createTutorialMap(EngineLessons);
  const rows = map.tutorial.rows;
  const game = createPlateGame(null, {maps: [map], cameraBasis: () => ({rightX: -1024, rightZ: 0})});
  try {
    game.start({mode: 'play'});
    game.enterMap(map.id);
    const first = rows[0];
    game.placeActor({x: first.x, y: first.y, z: first.z}, {arrival: true});
    game.press('forward');
    for (const next of rows.slice(1)) {
      for (let ticks = 0; ticks < 1500 && game.getState().actor.z < next.z; ticks++) game.step();
      const actor = game.getState().actor;
      assert.ok(Math.abs(actor.z - next.z) < 6 && actor.grounded, next.title);
      assert.equal(actor.y, next.y, next.title);
    }
  } finally {
    game.destroy();
  }
});
