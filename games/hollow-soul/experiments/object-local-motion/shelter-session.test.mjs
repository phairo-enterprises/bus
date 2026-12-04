import assert from 'node:assert/strict';
import test from 'node:test';
import {openHollowSoulCampaign,upgradeHollowSoulCampaign} from '../../campaign.mjs';
import {reservoirCampaignInputs} from '../../engine-game/campaign/reservoir-bindings.mjs';
import {createReservoirCampaignSession} from './reservoir-session.mjs';
import {advanceNativeBrace,nativeBraceOptions,NATIVE_BRACE} from '../../engine-game/campaign/shelter-brace/native-state.mjs';
import {vectorToBits} from './fp32-wire.mjs';

test('old reservoir slots retain their original authority and upgrade to a separate brace slot', () => {
  for (const startProfile of ['A','B']) {
    const source = createReservoirCampaignSession({...reservoirCampaignInputs({startProfile}),matchId:'brace-'+startProfile});
    const nav = {heading:'north',move:true,attack:false,defend:false};
    source.navigationUpdate(nav);
    source.navigationEnvelope(nav);
    const replay = source.exportReplay();
    assert.deepEqual(openHollowSoulCampaign({startProfile,replay}).exportReplay(),replay);
    const {session,receipt} = upgradeHollowSoulCampaign({startProfile,replay});
    assert.equal(receipt.sourceVersion,replay.schema);
    assert.equal(session.getAcceptedState().rules.shelterBrace.phase,'rack');
    assert.equal(receipt.targetVersion,session.exportReplay().schema);
    assert.equal(session.exportReplay().actionSerial,replay.actionSerial);
    assert.throws(()=>session.interact('TAKE_SHELTER_BRACE'));
    assert.deepEqual(source.exportReplay(),replay);
    assert.deepEqual(openHollowSoulCampaign({startProfile,replay:session.exportReplay()}).exportReplay(),session.exportReplay());
  }
});

test('the native rack and pin act only at their own positions and keep custody with the actor', () => {
  const rules=openHollowSoulCampaign().getAcceptedState().rules;
  rules.travel.avatar.objectId=NATIVE_BRACE.objectId;
  const stand=point=>{rules.bodies.avatar.positionBits=vectorToBits(point);};
  function action(type,sequence) {
    return {type,logicalTime:sequence,actionId:'brace-'+sequence,characterId:rules.bodies.avatar.id};
  }
  stand(NATIVE_BRACE.control);
  assert.deepEqual(nativeBraceOptions(rules),[]);
  stand(NATIVE_BRACE.rack);
  rules.shelterBrace=advanceNativeBrace(rules,action('TAKE_SHELTER_BRACE',1));
  assert.equal(rules.shelterBrace.holder,rules.bodies.avatar.id);
  assert.throws(()=>advanceNativeBrace(rules,action('PIN_SHELTER_BRACE',2)));
  stand(NATIVE_BRACE.control);
  assert.throws(()=>advanceNativeBrace(rules,{...action('PIN_SHELTER_BRACE',2),characterId:'unplayed-counterpart'}));
  rules.shelterBrace=advanceNativeBrace(rules,action('PIN_SHELTER_BRACE',2));
  assert.equal(rules.shelterBrace.securedBy,rules.bodies.avatar.id);
  assert.equal(rules.shelterBrace.holder,null);
  assert.deepEqual(nativeBraceOptions(rules),[]);
});
