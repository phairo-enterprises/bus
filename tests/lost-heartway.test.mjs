import assert from 'node:assert/strict';
import test from 'node:test';
import {PLATE_HZ} from '../plate/plate-movement.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {ZERO_MAPS} from '../plate/zero-maps.js';
import {beginRun, submitRun} from '../spacetimedb/src/glob-service.mjs';

const level = 'lost-heartway';
const noMoves = {groundJump: false, groundDash: false, airJump: false, airDash: false};
const lowerHall = [[114, 0], [114, 110], [464, 110], [464, 192], [1140, 192], [1140, 110], [1510, 110]];

function walk(game, points, expectedMap = level) {
  for (const [x, z] of points) {
    for (let ticks = 0; ; ticks++) {
      const {actor, mapId} = game.getState();
      assert.equal(mapId, expectedMap);
      assert.ok(actor.grounded, `Lost footing at ${actor.x}, ${actor.y}, ${actor.z} walking to ${x}, ${z}`);
      const dx = x - actor.x, dz = z - actor.z;
      game.press('left', dx < -3);
      game.press('right', dx > 3);
      game.press('forward', dz < -3);
      game.press('backward', dz > 3);
      if (Math.abs(dx) <= 3 && Math.abs(dz) <= 3) break;
      assert.ok(ticks < 1400, `Could not reach ${x}, ${z}`);
      game.step();
    }
  }
}

function replay(proof) {
  const owner = 'gravy', session = crypto.randomUUID(), nonce = crypto.randomUUID();
  function table(key) {
    const rows = new Map();
    const put = row => { rows.set(row[key], row); return row; };
    return {insert: put, [key]: {find: id => rows.get(id), update: put, delete: id => rows.delete(id)}};
  }
  const tx = {sender: {toHexString: () => owner}, timestamp: {microsSinceUnixEpoch: 0n}, db: {
    worldAdmission: {sessionKey: {find: () => ({serial: 1n})}},
    worldSeat: {id: {find: () => ({body: JSON.stringify({lastSeen: Number(tx.timestamp.microsSinceUnixEpoch / 1000n)})})}},
    globPlayer: table('owner'), globCompletion: table('id'), globRun: table('owner'), globJumpUnlock: table('owner'),
    globTrialEvidence: table('completionId'),
  }};
  tx.db.globPlayer.insert({owner, abilities: proof.abilities.groundJump ? 1 : 0, sets: 0n, latest: ''});
  assert.equal(beginRun(tx, session, nonce, level).accepted, 0);
  let offset = 0, elapsed = 0, receipt;
  for (const run of proof.runs) {
    elapsed += run[1] * run[2];
    tx.timestamp.microsSinceUnixEpoch = BigInt(Math.ceil(elapsed * 1000 / PLATE_HZ)) * 1000n;
    receipt = submitRun(tx, session, nonce, JSON.stringify({...proof, runs: [run], offset}));
    offset += run[2];
    assert.ok(receipt.complete || receipt.accepted === offset, JSON.stringify(receipt));
  }
  assert.equal(receipt.proof, 'server_replayed');
  assert.equal(receipt.levelId, level);
  assert.equal(receipt.found, 8);
  assert.equal(receipt.total, 8);
  assert.equal(Number(receipt.steps), offset);
  assert.equal(receipt.startingAbilitiesCorroborated, true);
  assert.equal(tx.db.globJumpUnlock.owner.find(owner)?.pickups, 2);
  return offset;
}

test('Lost Heartway replays the original eight-Glob centerline on revision 3', () => {
  // Recorded before the gallery was added. Right is held throughout; Jump is pressed for one tick per gap.
  const runs = [];
  for (const ticks of [249, 113, 98, 87, 89, 77, 79]) runs.push([2, 1, ticks], [6, 1, 1]);
  runs.push([2, 1, 98]);
  assert.equal(replay({physicsRevision: 3, abilities: {...noMoves, groundJump: true}, startTick: 0, runs}), 897);
});

test('the lower hall joins both campaign neighbors on foot and the unit stays gated without the gun', () => {
  const game = createPlateGame(null, {maps: ZERO_MAPS});
  game.start({mode: 'play', mapId: level});
  const state = () => game.getState();
  assert.deepEqual(state().abilities, noMoves);
  walk(game, lowerHall);
  game.press('forward');
  for (let ticks = 0; state().mapId === level && ticks < 320; ticks++) game.step();
  assert.equal(state().mapId, 'holden-over');
  walk(game, [[18, 0]], 'holden-over');
  assert.ok(game.interact());
  assert.equal(state().mapId, level);
  const arrival = state().actor.x;
  walk(game, [[arrival, 110], [1140, 110], [933, 110], [933, 0]]);
  assert.equal(state().equipment.gun, false);
  assert.equal(state().equipment.units, 0);
  assert.equal(state().equipment.item, null);
  walk(game, [[933, 110], [1140, 110], [1140, 192], [464, 192], [464, 110], [114, 110], [114, 0], [18, 0]]);
  assert.ok(game.interact());
  assert.equal(state().mapId, 'mark-bridge');
  game.destroy();
});

test('walking the new halls collects the original eight Globs, the third extra jump, and the available gun unit', () => {
  let proof;
  const game = createPlateGame(null, {maps: ZERO_MAPS, onGlobSet: (_id, _level, tape) => { proof = tape; }});
  game.start({mode: 'play', mapId: level, storyFile: {equipment: {gravy: {gun: true}}}});
  const state = () => game.getState();
  assert.deepEqual(state().abilities, noMoves);
  assert.deepEqual(state().globRun.remaining.map(glob => [glob.x, glob.y]),
    [[105,417],[310,417],[502,460],[699,460],[901,417],[1077,417],[1257,460],[1484,460]]);
  walk(game, [[105, 0], [114, 0], [114, 110], [310, 110], [310, 0], [310, 110], [464, 110],
    [502, 110], [502, 0], [502, 110], [464, 110], [464, 192], [699, 192], [699, 0], [699, 192], [464, 192], [464, 110]]);
  assert.equal(state().globRun.found, 4);
  walk(game, [[874, 110]]);
  assert.equal(state().pickup.tier, 3);
  assert.equal(state().equipment.units, 0);
  walk(game, [[874, 0]]);
  assert.equal(state().abilities.extraJumps, 2);
  assert.equal(state().pickup, null);
  assert.equal(state().equipment.item.x, 933);
  walk(game, [[901, 0], [933, 0]]);
  assert.equal(state().equipment.units, 1);
  assert.equal(state().equipment.item, null);
  walk(game, [[933, 50], [1077, 50], [1077, 0], [1077, 50], [933, 50], [933, 110], [1140, 110],
    [1257, 110], [1257, 0], [1257, 110], [1484, 110], [1484, 0]]);
  assert.equal(state().equipment.units, 1);
  assert.equal(state().equipment.ammo, 3);
  assert.equal(state().globRun.found, 8);
  assert.equal(proof.physicsRevision, 12);
  assert.deepEqual(proof.abilities, noMoves);
  replay(proof);
  game.destroy();
});
