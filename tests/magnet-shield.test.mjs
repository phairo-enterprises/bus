import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceGravyGlobs} from '../plate/gravy-run.js';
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
function replay(revision,hasShield){
  const session=crypto.randomUUID(),run=crypto.randomUUID();
  let row;
  const tx={sender:{toHexString:()=>'gravy'},timestamp:{microsSinceUnixEpoch:0n},db:{
    worldAdmission:{sessionKey:{find:()=>({serial:1n})}},
    worldSeat:{id:{find:()=>({body:JSON.stringify({lastSeen:1000})})}},
    globCompletion:{id:{find:()=>null}},
    globRun:{owner:{find:()=>row,update:value=>{row=value;}},insert:value=>{row=value;}}
  }};
  assert.equal(beginRun(tx,session,run,'cartown').accepted,0);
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
