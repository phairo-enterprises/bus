import assert from 'node:assert/strict';
import test from 'node:test';
import {EngineLessons} from '../tutorial-catalog.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {recordTutorialMacro} from '../plate/tutorial-macro.js';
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

test('the direction check taught in the dash room matches native movement', () => {
  const room = createTutorialMap(EngineLessons).tutorial.rooms.find(r => r.id === 'move-dash');
  assert.ok(room?.station && room.related.includes('move-macros'));
  const lesson = EngineLessons.byId.get(room.id);
  assert.match(lesson.exercise, /Dash with no direction/);
  assert.match(lesson.exercise, /hold Right/);
  const distance = action => {
    const last = recordTutorialMacro([{action, ticks: 12}]).frames.at(-1);
    return Math.hypot(last.x, last.z);
  };
  assert.equal(distance('dash'), 0);
  assert.ok(distance('dash-right') > distance('right'));
});

test('distance-band room links the chosen view and snapshot exercises', () => {
  const map = createTutorialMap(EngineLessons);
  const room = map.tutorial.rooms.find(r => r.id === 'render-bands');
  assert.equal(room?.category, 'render');
  assert.ok(room.related.includes('render-camera'));
  assert.ok(room.related.includes('render-far'));
});

test('World, Exercise 21.1 and the keyboard instructor share one board and the actor walks home',async()=>{
  const {visitExercise21}=await import('./tutorial-visit.mjs');
  const run=await visitExercise21();
  assert.deepEqual(run.rows.map(r=>r.id),['move-brake','move-lip','play-input']);
  assert.deepEqual(run.keyboard.map(k=>k.returned),[1,2,3,4,5,6,7]);
  assert.equal(run.returnFloors.length,6);
  assert.deepEqual(run.start,run.restored);
});

test('001 → 019, 022 and 025 → cabinet, practice, contact, replay, traversal and the existing board → World',async()=>{
  const {visitExercise21}=await import('./tutorial-visit.mjs');
  const run=await visitExercise21({practice:true});
  assert.deepEqual(run.rows.map(r=>r.id),['move-properties','move-brake','move-lip','move-dash','move-jump','move-cast',
    'render-screens','play-rat','net-contact','net-replay','field-traversal','play-input']);
  assert.deepEqual(run.links.slice(2),[['022','019'],['022','025'],['025','022'],['089','063'],['063','067']]);
  assert.deepEqual(run.keyboard.map(k=>k.returned),[1,2,3,4,5,6,7]);
  assert.equal(run.returnFloors.length,6);
  assert.deepEqual(run.restored,run.start);
  assert.equal(run.idleTicks,600);
});
