import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeLocalBody,encodeLocalBody} from '../../../experiments/object-local-motion/fp32-wire.mjs';
import {openHollowSoulCampaign,upgradeHollowSoulCampaign} from '../../../campaign.mjs';
import {createHandlingCampaignSession} from '../../../experiments/object-local-motion/handling-session.mjs';
import {neutralTransferInputs} from './preparation.mjs';
import {cycleOptions,cycleView,checkLoadedMovement,validateCycle} from './loaded-cycle.mjs';

function place(r,u,v) {
  r.bodies.avatar=encodeLocalBody({...decodeLocalBody(r.bodies.avatar),position:{u,v}});
}
test('an early stop leaves the receiver unpassed and the sled at its actual position',()=>{
  const r=openHollowSoulCampaign().getAcceptedState().rules;
  const actorID=r.bodies.avatar.id;
  r.travel.avatar.objectId='campaign:dry-exit';
  place(r,330,220);
  assert.deepEqual(cycleOptions(r),[]);
  r.transferPreparation={phase:'seated',ownerID:actorID,isolated:true,
    records:[{type:'SEAT_TRANSFER_COMPONENT',actorID,actionID:'seat',sequence:10}]};
  for(const [i,type] of ['START_TRANSFER_LOADED_CYCLE','ADVANCE_TRANSFER_LOADED_CYCLE','RESET_TRANSFER_LOADED_CYCLE'].entries()){
    assert.ok(cycleOptions(r).some(o=>o.type===type));
    const sequence=11+i, actionID='test-'+sequence;
    r.loadedCycle.push({type,actorID,sequence,actionID});
    validateCycle(r,{logicalTime:sequence,lastActionId:actionID});
  }
  assert.deepEqual(cycleOptions(r),[]);
  assert.equal(cycleView(r).passed,false);
  assert.equal(cycleView(r).positionHalfU,659);
  const state=structuredClone(r);
  place(r,329.5,215.5); place(state,329.5,214.5);
  assert.throws(()=>checkLoadedMovement(r,state,{type:'NAVIGATION_UPDATE',payload:{}}),/COLLISION/);
  place(state,329.5,216);
  checkLoadedMovement(r,state,{type:'NAVIGATION_UPDATE',payload:{}});
  r.loadedCycle[1].actorID='unplayed-counterpart';
  assert.throws(()=>validateCycle(r,{logicalTime:13,lastActionId:'test-13'}),/CAUSE/);
});
test('handling journals from both starts reopen and upgrade with the load test waiting',()=>{
  for(const startProfile of ['A','B']){
    const profile={startProfile}, game=createHandlingCampaignSession({...neutralTransferInputs(profile),matchId:'cycle-'+startProfile});
    game.navigationUpdate({heading:'north',move:true,attack:false,defend:false});
    const replay=game.exportReplay();
    assert.deepEqual(openHollowSoulCampaign({...profile,replay}).exportReplay(),replay);
    const upgraded=upgradeHollowSoulCampaign({...profile,replay});
    assert.equal(upgraded.session.getTransferLoadTest().phase,'waiting');
    assert.deepEqual(upgraded.session.getTransferCustody().records,[]);
    assert.deepEqual(game.exportReplay(),replay);
  }
});
