import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {activityPose, WORLD_ACTIVITY_MAPS} from '../plate/activities-world.js';
import {parseSceneSnapshot} from '../world/scene-snapshots.js';
import {readClassicRecorder} from '../world/classic-recorder.js';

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

test('the original recorder and its saved claim window survive shared-plate play', () => {
  // Generate the file with the archived writer, independently of the new reader.
  const classic=readFileSync(new URL('../world/classic.html',import.meta.url),'utf8');
  const start=classic.indexOf('(function (global)',classic.indexOf("/* World's Fastest local protocol preview"));
  const context={};
  runInNewContext(classic.slice(start,classic.indexOf('</script>',start)),context);
  const original=new context.WFCore.Session();
  original.start();
  original.setRetention(0.25);
  for (let i=0;i<136;i++) original.frame(1000/120,{x:i<100?1:-1,z:0,jump:i===8});
  original.beginClaims();
  original.proposeClaim('proxy-a');
  original.proposeClaim('self','contradiction');
  const json=JSON.stringify({format:'wf-local-scene-1',app:{room:'world'},session:original.snapshot()});
  const input=parseSceneSnapshot(json), reader=readClassicRecorder(input);
  const expected=original.audit();
  assert.ok(expected.exactSegments && expected.rationalizedSegments);
  assert.deepEqual(reader.audit(),{steps:expected.steps,exact:expected.exactSegments,reconstructed:expected.rationalizedSegments});
  for (const tick of [0,16,121,130,136]) {
    const sample=original.inspectTick(tick), actual=reader.inspect(tick);
    assert.deepEqual(actual.actor,JSON.parse(JSON.stringify(sample.actor)));
    assert.equal(actual.mode,sample.mode==='rationalized'?'reconstructed':sample.mode);
  }
  const claims=reader.compareSavedClaims();
  assert.equal(claims.winner,original.resolveClaims().winner);
  assert.equal(claims.matched,1);
  assert.equal(claims.total,2);

  const scene=localScene();
  assert.ok(scene.world.restore(input));
  scene.advance(12);
  const saved=parseSceneSnapshot(JSON.stringify(scene.world.capture()));
  assert.equal(saved.session.tick,148);
  const reopened=readClassicRecorder(saved);
  assert.equal(reopened.lastTick,136);
  assert.deepEqual(reopened.inspect(136),reader.inspect(136));
  assert.deepEqual(reopened.audit(),reader.audit());
  assert.throws(()=>reopened.inspect(148));
  delete saved.sharedPlate.recorderEnd; // A continuation saved before terminal-state preservation.
  const partial=readClassicRecorder(saved);
  assert.equal(partial.lastTick,120);
  assert.throws(()=>partial.inspect(136));
  scene.game.destroy();
});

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
