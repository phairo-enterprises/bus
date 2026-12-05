import assert from 'node:assert/strict';
import test from 'node:test';
import {openHollowSoulCampaign,upgradeHollowSoulCampaign} from '../../../campaign.mjs';
import {firsthandCampaignInputs} from '../firsthand-bindings.mjs';
import {createInletCampaignSession} from '../../../experiments/object-local-motion/inlet-session.mjs';
import {vectorToBits} from '../../../experiments/object-local-motion/fp32-wire.mjs';
import {advanceTransferPreparation,assertTransferPreparation} from './preparation.mjs';

test('receiver isolation needs the inspecting actor and all three earlier feed operations',()=>{
 const r=openHollowSoulCampaign().getAcceptedState().rules;
 r.travel.avatar.objectId='campaign:dry-exit';
 r.bodies.avatar.positionBits=vectorToBits({u:330,v:220});
 const act=(type,time)=>advanceTransferPreparation(r,{type,characterId:r.bodies.avatar.id,logicalTime:time,actionId:'step-'+time});
 r.transferPreparation=act('INSPECT_TRANSFER_RECEIVER',1);
 const feeds=[
   ['ISOLATE_TEST_FLOOR','TEST_FLOOR_ISOLATED','test-floor-feed'],
   ['SECURE_SHELTER_RETURN','SHELTER_FEED_ISOLATED','shelter-feed'],
   ['ISOLATE_PUBLIC_FEED','PUBLIC_FEED_ISOLATED','public-feed']
 ];
 for(const [index,[interactionId,token,mechanism]] of feeds.entries()){
   assert.throws(()=>act('ISOLATE_TRANSFER_RECEIVER',5),/PREREQUISITE/);
   r.campaign.records.push({interactionId,sequence:index+2});
   r.campaign.tokens.push(token);
   r.campaign.mechanisms[mechanism]='isolated';
 }
 assert.throws(()=>act('ISOLATE_TRANSFER_RECEIVER',4),/PREREQUISITE/);
 r.bodies.avatar.id='unplayed-counterpart';
 assert.throws(()=>act('ISOLATE_TRANSFER_RECEIVER',5),/PREREQUISITE/);
 r.bodies.avatar.id='recovery-avatar';
 r.transferPreparation=act('ISOLATE_TRANSFER_RECEIVER',5);
 assertTransferPreparation(r);
 assert.equal(r.transferPreparation.ownerID,null);
});

test('inlet-edition slots for both starts reopen and upgrade without earning preparation',()=>{
 for(const startProfile of ['A','B']){
   const profile={startProfile};
   const old=createInletCampaignSession({...firsthandCampaignInputs(profile),matchId:'dry-exit-'+startProfile});
   old.navigationUpdate({heading:'north',move:true,attack:false,defend:false});
   const replay=old.exportReplay();
   assert.deepEqual(openHollowSoulCampaign({...profile,replay}).exportReplay(),replay);
   const {session,receipt}=upgradeHollowSoulCampaign({...profile,replay});
   assert.equal(receipt.sourceReplayHash,replay.replayHash);
   assert.deepEqual(session.getAcceptedState().rules.publicInlet,old.getAcceptedState().rules.publicInlet);
   assert.deepEqual(session.getAcceptedState().rules.transferPreparation.records,[]);
   assert.deepEqual(old.exportReplay(),replay);
 }
});
