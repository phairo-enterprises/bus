import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceGravyGlobs,gravyGlobs,startGravyRun} from '../plate/gravy-run.js';
import {PLATE_SCALE} from '../plate/plate-movement.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {ZERO_MAPS} from '../plate/zero-maps.js';
import {beginRun,submitRun} from '../spacetimedb/src/glob-service.mjs';

test('a shield pulls Globs within its three-dimensional field one tick at a time',()=>{
  const original=[{id:'near',x:64,y:0},{id:'beyond',x:0,y:0,z:65}];
  assert.equal(advanceGravyGlobs(original,0,8,0,false),original);
  let globs=advanceGravyGlobs(original,0,8,0,true);
  assert.deepEqual(globs[0],{id:'near',x:61,y:0,z:0});
  assert.equal(globs[1],original[1]);
  assert.equal(advanceGravyGlobs(globs,0,8,1000,true),globs);
  for(let tick=0;tick<16;tick++)globs=advanceGravyGlobs(globs,0,8,0,true);
  assert.deepEqual(globs,[original[1]]);
  assert.equal(original[0].x,64);
});

const abilities={groundJump:false,groundDash:false,airJump:false,airDash:false};
function replay(revision,hasShield,level='cartown'){
  const session=crypto.randomUUID(),run=crypto.randomUUID();
  let row;
  const tx={sender:{toHexString:()=>'gravy'},timestamp:{microsSinceUnixEpoch:0n},db:{
    worldAdmission:{sessionKey:{find:()=>({serial:1n})}},
    worldSeat:{id:{find:()=>({body:JSON.stringify({lastSeen:1000})})}},
    globCompletion:{id:{find:()=>null}},
    globRun:{owner:{find:()=>row,update:value=>{row=value;}},insert:value=>{row=value;}}
  }};
  assert.equal(beginRun(tx,session,run,level).accepted,0);
  tx.timestamp.microsSinceUnixEpoch=1000000n;
  return {send(offset,mask,ticks,magnetShield=hasShield){
    return submitRun(tx,session,run,JSON.stringify({
      physicsRevision:revision,abilities,startTick:0,magnetShield,offset,runs:[[mask,1,ticks]]
    }));
  },state:()=>JSON.parse(row.state)};
}

test('a shield save and a chunked replay agree on the exact first Glob contact tick',()=>{
  const game=createPlateGame(null,{maps:ZERO_MAPS});
  game.start({mode:'play',mapId:'cartown',storyFile:{equipment:{gravy:{magnetShield:true}}}});
  const proof=replay(4,true);
  game.step(6);
  assert.equal(proof.send(0,0,6).found,0);
  assert.deepEqual(proof.state().remaining,game.getState().globRun.remaining);
  assert.equal(proof.send(6,0,6,false).code,'proof_conflict');
  game.step(5);
  assert.equal(proof.send(6,0,5).found,0);
  assert.equal(game.getState().globRun.found,0);
  game.step();
  assert.equal(proof.send(11,0,1).found,1);
  assert.equal(game.getState().globRun.found,1);
  const old=replay(3,undefined);
  assert.equal(old.send(0,0,12).found,0);
  assert.equal(old.send(12,0,1,true).code,'invalid_proof');
  assert.equal(replay(4,false).send(0,0,12).found,0);
});

test('each course records its earliest compatible revision and earlier tapes retain their original terrain',()=>{
  function recorded(level,shield){
    const map=ZERO_MAPS.find(m=>m.id===level);
    let proof;
    const run=startGravyRun(map,null,(_id,_level,p)=>{proof=p;},shield);
    run.sample({},abilities,0,1);
    for(const g of gravyGlobs(map))run.contact(g.x,g.y,0,shield);
    return proof;
  }
  assert.equal(recorded('song-of-ages',false).physicsRevision,3);
  assert.equal(recorded('song-of-ages',true).physicsRevision,4);
  assert.equal(recorded('cartown',false).physicsRevision,4);
  assert.equal(recorded('mark-bridge',false).physicsRevision,3);
  for(const [level,introduced] of [['laughing-meadows',5],['garden-grows',6],['hardland',7],['lacks-momentum',8],['alrend-pass',10]]){
    for(let revision=1;revision<introduced;revision++){
      const old=replay(revision,revision>=4?true:undefined,level);
      // Revision 1 recorded four input bits before depth controls existed.
      assert.equal(old.send(0,revision===1?0:128,20).accepted,20);
      assert.equal(old.state().actor.z,0);
    }
    for(const shield of [false,true]){
      assert.equal(recorded(level,shield).physicsRevision,introduced);
      const current=replay(introduced,shield,level);
      assert.equal(current.send(0,128,20).accepted,20);
      const game=createPlateGame(null,{maps:ZERO_MAPS});
      game.start({mode:'play',mapId:level,storyFile:{equipment:{gravy:{magnetShield:shield}}}});
      game.press('backward');game.step(20);
      assert.ok(game.getState().actor.z>0);
      assert.equal(current.state().actor.z,game.getState().actor.z*PLATE_SCALE);
    }
  }
});
