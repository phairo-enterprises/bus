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
function replay(revision,hasShield,level='cartown',startingAbilities=abilities){
  const session=crypto.randomUUID(),run=crypto.randomUUID();
  let row,trial;
  const tx={sender:{toHexString:()=>'gravy'},timestamp:{microsSinceUnixEpoch:0n},db:{
    worldAdmission:{sessionKey:{find:()=>({serial:1n})}},
    worldSeat:{id:{find:()=>({body:JSON.stringify({lastSeen:Number(tx.timestamp.microsSinceUnixEpoch/1000n)})})}},
    globCompletion:{id:{find:()=>null},insert:value=>value},
    globTrialEvidence:{completionId:{find:id=>trial?.completionId===id?trial:null},insert:value=>(trial=value)},
    globPlayer:{owner:{find:()=>null},insert:()=>{}},
    globRun:{owner:{find:()=>row,update:value=>{row=value;},delete:()=>{row=null;}},insert:value=>{row=value;}}
  }};
  assert.equal(beginRun(tx,session,run,level).accepted,0);
  return {send(offset,mask,ticks,magnetShield=hasShield){
    tx.timestamp.microsSinceUnixEpoch=BigInt(Math.ceil((offset+ticks)*1000/120))*1000n;
    return submitRun(tx,session,run,JSON.stringify({
      physicsRevision:revision,abilities:startingAbilities,startTick:0,magnetShield,offset,runs:[[mask,1,ticks]]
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

test('the authority replays clutch holds and releases independently of the Magnet Shield',()=>{
  const game=createPlateGame(null,{maps:ZERO_MAPS});
  game.start({mode:'play',mapId:'cartown'});
  const proof=replay(13,false);
  const old=replay(12,false);
  assert.equal(old.send(0,256,1).code,'invalid_proof');
  assert.equal(proof.send(0,512,1).code,'invalid_proof');
  let offset=0;
  for(const [mask,count] of [[2,60],[256,15],[256,11],[0,20]]){
    game.press('right',Boolean(mask&2));
    game.press('clutch',Boolean(mask&256));
    game.step(count);
    assert.equal(proof.send(offset,mask,count).accepted,offset+count);
    const {actor}=game.getState(),authority=proof.state().actor;
    assert.equal(authority.x,actor.x*PLATE_SCALE);
    assert.equal(authority.y,actor.y*PLATE_SCALE);
    assert.equal(authority.z,actor.z*PLATE_SCALE);
    assert.equal(authority.clutchActive,Boolean(mask&256));
    offset+=count;
  }
  game.destroy();
});

test('the recorder keeps both edges of a clutch hold in the movement proof',()=>{
  const map=ZERO_MAPS.find(m=>m.id==='cartown');
  let proof;
  const run=startGravyRun(map,null,(_id,_level,p)=>{proof=p;});
  for(const [index,clutch] of [false,true,true,false].entries()){
    run.sample({clutch},abilities,index,index+1);
  }
  for(const g of gravyGlobs(map))run.contact(g.x,g.y);
  assert.equal(proof.physicsRevision,13);
  assert.equal(proof.magnetShield,false);
  assert.deepEqual(proof.runs,[[0,1,1],[256,1,2],[0,1,1]]);
});

test('the Mark Bridge authority accepts the old centerline and the new gangways',()=>{
  function confirm(revision,skills,runs){
    const proof=replay(revision,revision>=4?false:undefined,'mark-bridge',skills);
    let offset=0,receipt;
    for(const [mask,delta,ticks] of runs){
      assert.equal(delta,1);
      receipt=proof.send(offset,mask,ticks);
      offset+=ticks;
      assert.ok(receipt.complete || receipt.accepted===offset,JSON.stringify(receipt));
    }
    assert.equal(receipt.proof,'server_replayed');
    assert.equal(receipt.found,8);
    assert.equal(Number(receipt.steps),offset);
  }
  // Original revision-3 capture. Right stays held over seven one-tick jumps.
  const centerline=[];
  for(const ticks of [280,159,81,81,99,79,82]){
    centerline.push([2,1,ticks],[6,1,1]);
  }
  centerline.push([2,1,66]);
  confirm(3,{...abilities,groundJump:true},centerline);

  let recorded;
  const game=createPlateGame(null,{maps:ZERO_MAPS,onGlobSet:(_id,_map,proof)=>{recorded=proof;}});
  game.start({mode:'play',mapId:'mark-bridge'});
  function walk(x,z){
    for(let ticks=0;ticks<1200;ticks++){
      if(recorded)return;
      const {actor,mapId}=game.getState();
      assert.equal(mapId,'mark-bridge');
      assert.ok(actor.grounded);
      const dx=x-actor.x,dz=z-actor.z;
      if(Math.abs(dx)<=3 && Math.abs(dz)<=3)return;
      game.press('left',dx < -3);game.press('right',dx > 3);
      game.press('forward',dz < -3);game.press('backward',dz > 3);
      game.step();
    }
    assert.fail('Could not reach pier waypoint '+[x,z]);
  }
  const piers=[105,356,580,778,981,1189,1371,1557];
  walk(piers[0],0);
  for(let i=1;i<piers.length;i++){
    const gangway=i<=3?-112:112;
    walk(piers[i-1],gangway);
    walk(piers[i],gangway);
    walk(piers[i],Math.sign(gangway)*15);
  }
  assert.equal(recorded.physicsRevision,11);
  assert.deepEqual(recorded.abilities,abilities);
  confirm(recorded.physicsRevision,recorded.abilities,recorded.runs);
  game.destroy();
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
  assert.equal(recorded('holden-over',false).physicsRevision,3);
  for(const [level,introduced] of [['laughing-meadows',5],['garden-grows',6],['hardland',7],['lacks-momentum',8],['alrend-pass',10],['mark-bridge',11],['lost-heartway',12]]){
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
