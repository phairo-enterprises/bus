import assert from 'node:assert/strict';
import test from 'node:test';
import {createMotionReplay} from '../plate/session-motion-replay.js';
import {GRAVY_GEAR_SCRIPT} from '../plate/gear-program.mjs';
import {createWorldSeat,parseWorldCommand,applyWorldCommand,worldFrame,WORLD_HZ} from '../spacetimedb/src/world/authority.mjs';

// Exercise the real free-roam seat. No admission pose means the owner steps it.
// An omitted input retries the same sequence. Serialize each frame like the wire.
const component = {name:'Gravy',speed:42,script:GRAVY_GEAR_SCRIPT};
function seat() {
  const s=createWorldSeat('a','Alder',0);
  let packet;
  return (tick,change)=>{
    if (change) packet=parseWorldCommand({seq:s.lastSeq+1,x:0,z:0,jump:false,...change});
    const ms=Math.ceil(1000*tick/WORLD_HZ);
    assert.ok(packet && applyWorldCommand(s,packet,ms));
    const frame=JSON.parse(JSON.stringify(worldFrame(s,[s],ms)));
    assert.equal(frame.tick,tick);
    return [frame,packet];
  };
}
function equipped() {
  const send=seat();
  send(0,{action:'equipComponent',component});
  return send;
}
function audit(...records) {
  const replay=createMotionReplay();
  for(const record of records) replay.observe(...record);
  const result=replay.audit();
  assert.deepEqual(replay.audit(),result);
  return result;
}

test('008 · steady +X gains speed on slot 8 before any release',()=>{
  const send=equipped(), start=send(0,{x:1}), first=send(4), second=send(8);
  assert.deepEqual([start,first,second].map(([f])=>f.actor.x),[0,42,86]);
  assert.deepEqual([first,second].map(([f])=>f.actor.drive.speed),[42,44]);
  assert.deepEqual(audit(start,first,second),{status:'verified',steps:2,checkpoints:2,tick:null});
  assert.deepEqual(audit(start,second),{status:'verified',steps:2,checkpoints:1,tick:null});
  // The old reader accepted 84. This deliberately wrong comparison must fail.
  const wrong=structuredClone(second);
  wrong[0].actor.x=84;
  assert.deepEqual(audit(start,first,wrong),{status:'mismatch',steps:2,checkpoints:1,tick:8});
  const wrongDrive=structuredClone(first);
  wrongDrive[0].actor.drive.speed--;
  assert.equal(audit(start,wrongDrive).status,'mismatch');
});

test('008 · begin between slots with a running drive and consume a release only once',()=>{
  const send=equipped();
  send(0,{x:1});
  const seed=send(9), edge=send(11,{x:1,released:true}), resume=send(12), after=send(16);
  assert.equal(edge[0].motionReceipt.released,true);
  assert.deepEqual([seed,edge,resume,after].map(([f])=>f.actor.x),[86,86,130,176]);
  assert.equal(audit(seed,edge,resume,after).status,'verified');
  assert.equal(audit(edge,after).status,'verified');
  const released=send(20,{}), neutral=send(24), again=send(29,{x:1}), running=send(32);
  assert.deepEqual(neutral[0].actor.drive,{speed:48,lastDriveTick:23,driving:false});
  assert.equal(running[0].actor.x-neutral[0].actor.x,48);
  assert.equal(audit(after,released,neutral,again,running).status,'verified');
  assert.equal(audit(neutral,again,running).status,'verified');
});

test('008 · equipment boundaries isolate the old audit and incomplete input clears it',()=>{
  const send=seat(), replay=createMotionReplay();
  const put=(tick,next)=>{const r=send(tick,next);replay.observe(...r);return r[0]};
  put(0,{x:1});put(4,{x:1,action:'gear:2'});put(8);
  assert.deepEqual(replay.audit(),{status:'verified',steps:2,checkpoints:2,tick:null});
  put(9,{action:'equipComponent',component});
  assert.equal(replay.audit().status,'empty');
  put(10,{x:1,z:-1,jump:true});put(16,{x:1,z:-1,action:'gravity:5'});put(20);
  assert.equal(replay.audit().status,'verified');
  const bad=send(24);
  delete bad[0].actor.drive.lastDriveTick;
  replay.observe(...bad);
  assert.deepEqual(replay.audit(),{status:'unavailable',steps:0,checkpoints:0,tick:null});
  put(28);
  assert.equal(replay.audit().status,'empty');
  put(32);
  assert.equal(replay.audit().status,'verified');
  put(33,{action:'equipComponent',component:null});
  assert.equal(replay.audit().status,'empty');
  put(35,{x:-1});put(84);
  assert.equal(replay.audit().status,'verified');
});
