import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {activityPose, WORLD_ACTIVITY_MAPS} from '../plate/activities-world.js';
import {parseSceneSnapshot} from '../world/scene-snapshots.js';
import {readClassicRecorder} from '../world/classic-recorder.js';
import {worldSpace} from '../plate/world-landmarks.js';

function localScene(cameraBasis=()=>null,options={}) {
  const game = createPlateGame(null, {maps:WORLD_ACTIVITY_MAPS,cameraBasis,...options});
  game.start({mode:'play'});
  const world = createWorldPlay(game, cameraBasis, () => {});
  function advance(ticks) {
    game.step(ticks);
    world.tick(game.getState().tick * 1000 / 120);
  }
  return {game, world, advance};
}

test('a snapshot at a retired wing arrival only moves a proven unsupported visit',()=>{
  // Captured by the old courtyard's World destinations menu, in wire millimetres.
  for(const [id,pose,cut] of [
    ['course-doomland',{x:27586,y:0,z:661379},'course-safeside-jungle'],
    ['rat-wing',{x:13793,y:0,z:695724},'course-rat-001']
  ]){
    const scene=localScene(),old=scene.world.capture();
    old.session.actor={...pose,tick:old.session.tick};
    old.app.journal=[{kind:'visit plate',tick:old.session.tick,data:{id}}];
    assert.ok(scene.world.restore(old));
    assert.equal(scene.game.getState().actor.grounded,true);
    assert.equal(scene.world.capture().app.journal.at(-1).data.id,cut);
    assert.deepEqual(old.app.journal.map(j=>j.data.id),[id]);
    for(const changed of [
      {...old,session:{...old.session,actor:{...pose,y:-1}}},
      {...old,session:{...old.session,actor:{...pose,grounded:false,inVoid:true}}},
      {...old,session:{...old.session,tick:old.session.tick+10}},
      {...old,app:{...old.app,journal:[]}}
    ]){
      assert.ok(scene.world.restore(changed));
      assert.equal(scene.world.capture().session.actor.z,pose.z);
    }
    scene.game.destroy();
  }
  const coLocated={id:'floating-community-deck',minX:1350,maxX:1450,minZ:19450,maxZ:19550,floor:430};
  const scene=localScene(()=>null,{composeWorldLayout:layout=>{
    const space=layout?.space??worldSpace;
    return {...layout,space:{...space,plates:[...space.plates,coLocated]}};
  }});
  const old=scene.world.capture();
  old.session.actor={x:27586,y:0,z:661379,tick:old.session.tick};
  old.app.journal=[{kind:'visit plate',tick:old.session.tick,data:{id:'course-doomland'}}];
  assert.ok(scene.world.restore(old));
  assert.equal(scene.game.getState().actor.grounded,true);
  assert.equal(scene.world.capture().session.actor.z,661379);
  scene.game.destroy();
});

test('the original recorder and its saved claim window survive shared-plate play', () => {
  // Written and audited by the original WFCore at 9f8557f. The fixture is
  // player data so the test does not need to ship or execute the retired UI.
  const json=readFileSync(new URL('./fixtures/classic-claim-scene.json',import.meta.url),'utf8');
  const input=parseSceneSnapshot(json), reader=readClassicRecorder(input);
  assert.deepEqual(reader.audit(),{steps:34,exact:1,reconstructed:1});
  for (const [tick,mode,x,y,vy,steps] of [
    [0,'checkpoint',0,0,0,0],[16,'reconstructed',120,147,72,4],[121,'exact',600,966,-6,30],
    [130,'exact',540,945,-12,32],[136,'checkpoint',480,912,-18,34]
  ]) {
    assert.deepEqual(reader.inspect(tick),{mode,actor:{x,y,z:0,vy,steps,tick}});
  }
  const claims=reader.compareSavedClaims();
  assert.equal(claims.winner,'proxy-a');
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

test('a courtyard save resumes facing the landmark the sphere was looking at', () => {
  for (const [rightX,rightZ] of [[1024,0],[0,1024],[-1024,0],[0,-1024]]) {
    const source=localScene(()=>({rightX,rightZ}));
    source.advance(12);
    const saved=source.world.capture(), restored=localScene();
    assert.ok(restored.world.restore(saved));
    const a=source.game.getState().actor,b=restored.game.getState().actor;
    assert.equal(b.lookX||0,a.lookX||0);
    assert.equal(b.lookZ||0,a.lookZ||0);
    source.game.destroy();restored.game.destroy();
  }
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
  assert.equal(saved.sharedPlate.recorderRoom,'rat');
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

test('proposals on a local claim branch survive reimport and respect the owner deadline', () => {
  const bytes=readFileSync(new URL('./fixtures/classic-claim-scene.json',import.meta.url),'utf8');
  const scene=parseSceneSnapshot(bytes), recorder=readClassicRecorder(scene);
  const previous=structuredClone(scene.session.claims);
  const round=recorder.beginClaims();
  assert.equal(round.id,'window-2');
  recorder.proposeClaim('proxy-a','witness');
  recorder.proposeClaim('self','contradiction');
  assert.equal(recorder.compareSavedClaims().matched,1);
  assert.equal(recorder.compareSavedClaims().winner,'proxy-a');
  recorder.proposeClaim('self','witness');
  assert.equal(recorder.compareSavedClaims().winner,'self');
  recorder.beginClaims();
  recorder.proposeClaim('proxy-b','witness');
  recorder.closeClaims();
  recorder.proposeClaim('self','witness');
  const saved=readClassicRecorder(parseSceneSnapshot(JSON.stringify(scene))).compareSavedClaims();
  assert.equal(saved.winner,'proxy-b');
  assert.equal(saved.matched,2);
  assert.equal(saved.basis,'earliest compatible confirmation');
  assert.deepEqual(scene.session.claims.slice(0,previous.length),previous);
  assert.equal(readClassicRecorder(parseSceneSnapshot(bytes)).compareSavedClaims().total,2);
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
