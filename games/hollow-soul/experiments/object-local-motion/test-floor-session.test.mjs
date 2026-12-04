import assert from 'node:assert/strict';
import test from 'node:test';
import {openHollowSoulCampaign,upgradeHollowSoulCampaign} from '../../campaign.mjs';
import {reservoirCampaignInputs} from '../../engine-game/campaign/reservoir-bindings.mjs';
import {createShelterCampaignSession} from './shelter-session.mjs';
import {advanceNativeSled,preflightNativeSled,assertNativeSled} from '../../engine-game/campaign/test-floor/native-sled.mjs';
import {vectorToBits} from './fp32-wire.mjs';
import {COMBAT_FIXTURE} from './combat-state.mjs';

test('the sled blocks its swept path before settling, and occupies its resting spot afterward',()=>{
  const rules=openHollowSoulCampaign().getAcceptedState().rules;
  rules.travel.avatar.objectId='campaign:test-gallery';
  const stand=(u,v)=>{ rules.bodies.avatar.positionBits=vectorToBits({u,v}); };
  const step={type:'NAVIGATION_UPDATE',payload:{heading:'north',move:true,attack:false,defend:false}};
  const move=()=>preflightNativeSled(rules,step,COMBAT_FIXTURE);
  stand(290,230.5);
  assert.throws(move,/APPROACH_BLOCKED/);
  stand(290,240);
  const sequence=()=>rules.testSled.records.length+2;
  const act=type=>{rules.testSled=advanceNativeSled(rules,{type,characterId:rules.bodies.avatar.id,
    actionId:'sled-'+sequence(),logicalTime:sequence()});};
  assert.throws(()=>act('STOP_SLED'),/ISOLATE_FIRST/);
  rules.campaign.records.push({interactionId:'ISOLATE_TEST_FLOOR',actionID:'feed',sequence:1});
  rules.campaign.tokens.push('TEST_FLOOR_ISOLATED');
  rules.campaign.mechanisms['test-floor-feed']='isolated';
  act('STOP_SLED');
  for(let i=0;i<9;i++)act('ADVANCE_SLED');
  assert.equal(rules.testSled.phase,'stopping');
  assert.equal(rules.testSled.positionHalfUnits,584);
  assert.throws(()=>act('VERIFY_SLED'));
  act('ADVANCE_SLED');act('VERIFY_SLED');
  assert.throws(()=>act('VERIFY_SLED'));
  assertNativeSled(JSON.parse(JSON.stringify(rules)));
  stand(290,230.5); assert.doesNotThrow(move);
  stand(292,232); assert.throws(move,/APPROACH_BLOCKED/);
});

test('shelter saves open in their original edition and upgrade without spending reserved action IDs',()=>{
  for (const startProfile of ['A','B']) {
    const original=createShelterCampaignSession({...reservoirCampaignInputs({startProfile}),matchId:'sled-'+startProfile});
    const nav={heading:'north',move:true,attack:false,defend:false};
    original.navigationUpdate(nav);original.navigationEnvelope(nav);
    const replay=original.exportReplay();
    assert.deepEqual(openHollowSoulCampaign({startProfile,replay}).exportReplay(),replay);
    const {session,receipt}=upgradeHollowSoulCampaign({startProfile,replay});
    assert.equal(receipt.sourceVersion,replay.schema);
    assert.equal(session.exportReplay().actionSerial,replay.actionSerial);
    assert.equal(session.getAcceptedState().rules.testSled.verified,false);
    assert.throws(()=>session.interact('STOP_SLED'));
    assert.deepEqual(original.exportReplay(),replay);
  }
});
