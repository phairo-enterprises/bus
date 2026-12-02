import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {activityPose, WORLD_ACTIVITY_MAPS} from '../plate/activities-world.js';
import {parseSceneSnapshot} from '../world/scene-snapshots.js';

function localScene() {
  const game = createPlateGame(null, {maps:WORLD_ACTIVITY_MAPS});
  game.start({mode:'play'});
  const world = createWorldPlay(game, () => null, () => {});
  function advance(ticks) {
    game.step(ticks);
    world.tick(game.getState().tick * 1000 / 120);
  }
  return {game, world, advance};
}

test('continue a classic Rat Race file, save gate two, then reopen it and finish', () => {
  const scene = localScene();
  const original = {format:'wf-local-scene-1', networkEvidence:{id:'original'}, camera:{yawUnits:256},
    app:{room:'rat', gate:1, racing:true, elapsed:500, outer:{x:500,y:0,z:200,via:'gate'},
      linkPlates:[{id:'city'}], housing:{residents:['Course steward'],uses:2,history:[{tick:4,action:'visit'}]}},
    session:{format:'worlds-fastest-session-v1', tick:60, actor:{x:-2000,y:0,z:4000},
      receipts:[{tick:4}],checkpoints:[{tick:0}],claims:[{order:1}],rawInputs:[]}};
  const bytes = JSON.stringify(original);
  assert.ok(scene.world.restore(parseSceneSnapshot(bytes)));
  scene.game.placeActor(activityPose('rat',{x:2000,y:0,z:8000}));
  scene.advance(12);
  const saved = parseSceneSnapshot(JSON.stringify(scene.world.capture()));
  assert.equal(saved.app.gate,2);
  assert.equal(saved.session.tick,72);
  assert.equal(saved.sharedPlate.recorderThroughTick,60);
  assert.equal(saved.session.actor.z,8000);
  assert.equal(saved.camera.yawUnits,256);
  assert.deepEqual(saved.app.outer,original.app.outer);
  assert.deepEqual(saved.app.linkPlates,original.app.linkPlates);
  assert.deepEqual(saved.app.housing.history,original.app.housing.history);
  assert.deepEqual(saved.session.claims,original.session.claims);
  assert.deepEqual(saved.session.receipts,original.session.receipts);
  assert.deepEqual(saved.networkEvidence,original.networkEvidence);
  assert.equal(JSON.stringify(original),bytes);
  const reopened = localScene();
  assert.ok(reopened.world.restore(saved));
  assert.equal(reopened.world.frame.app.gate,2);
  reopened.game.placeActor(activityPose('rat',{x:0,y:0,z:12000}));
  reopened.advance(6);
  assert.equal(reopened.world.capture().app.won,true);
  assert.equal(reopened.world.capture().sharedPlate.recorderThroughTick,60);
  scene.game.destroy();
  reopened.game.destroy();
});

test('fresh Turn Cloud save preserves the pending action and its remaining ticks', () => {
  const source = localScene();
  source.world.action('enterCloud');
  source.world.action('cloud:Grab');
  source.advance(180);
  const cloud = parseSceneSnapshot(JSON.stringify(source.world.capture()));
  assert.equal(cloud.app.pendingTurn,'Grab');
  assert.equal(cloud.session.tick,180);
  const restored = localScene();
  assert.ok(restored.world.restore(cloud));
  restored.advance(59);
  assert.equal(restored.world.frame.app.turn,0);
  restored.advance(1);
  assert.equal(restored.world.frame.app.turn,1);
  assert.equal(restored.world.capture().app.pendingTurn,'');
  restored.world.action('leaveRoom');
  assert.equal(restored.world.capture().app.room,'world');
  source.game.destroy();
  restored.game.destroy();
});
