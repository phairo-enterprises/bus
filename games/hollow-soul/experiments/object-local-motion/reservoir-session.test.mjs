import test from 'node:test';
import assert from 'node:assert/strict';
import { openHollowSoulCampaign, upgradeHollowSoulCampaign } from '../../campaign.mjs';
import { createIntegratedCampaignSession } from './campaign-session.mjs';
import { integratedCampaignInputs } from '../../engine-game/campaign/integrated-bindings.mjs';

const nav = {heading:'north',move:true,attack:false,defend:false};

test('both intended starts open the versioned campaign and replay their movement', () => {
  for (const startProfile of ['A','B']) {
    const profile = {startProfile};
    const game = openHollowSoulCampaign({...profile,matchId:'reservoir-start-'+startProfile});
    for (let i=0;i<4;i++) game.navigationUpdate(nav);
    const replay = game.exportReplay();
    assert.equal(replay.schema, 'reconstructed-reservoir-campaign-replay.v1');
    assert.deepEqual(openHollowSoulCampaign({...profile,replay}).exportReplay(), replay);
    assert.equal(game.getAcceptedState().rules.sampleFixture.records.length,0);
    assert.equal(game.sampleFixtureNeedsUpdate(),false);
  }
});

test('legacy journal opens byte-for-byte and an explicit upgrade preserves causes and reserved serial', () => {
  const source = createIntegratedCampaignSession({...integratedCampaignInputs(),matchId:'reservoir-upgrade'});
  source.navigationUpdate(nav,{actionId:'custom:first'});
  source.navigationEnvelope(nav); // Reserved, unsubmitted ID must survive upgrade.
  source.navigationEnvelope(nav);
  const replay = source.exportReplay();
  assert.deepEqual(openHollowSoulCampaign({replay}).exportReplay(),replay);
  const {session,receipt} = upgradeHollowSoulCampaign({replay});
  assert.equal(session.exportReplay().actionSerial,replay.actionSerial);
  assert.equal(session.exportReplay().actions[0].action.actionId,'custom:first');
  assert.equal(receipt.sourceReplayHash,replay.replayHash);
  assert.equal(receipt.acceptedActions,1);
  const next=session.navigationEnvelope(nav);
  assert.equal(next.actionId,'reservoir-upgrade:long-route:4');
  session.submit(next);
  const saved=session.exportReplay();
  assert.deepEqual(openHollowSoulCampaign({replay:saved}).exportReplay(),saved);
  assert.deepEqual(source.exportReplay(),replay);
});

test('upgrade rejects a changed source journal and the wrong starting profile', () => {
  const source = createIntegratedCampaignSession({...integratedCampaignInputs(),matchId:'reservoir-bad-upgrade'});
  source.navigationUpdate(nav);
  const original=source.exportReplay(),bad=structuredClone(original);
  bad.actions[0].action.payload.move=false;
  assert.throws(()=>upgradeHollowSoulCampaign({replay:bad}));
  assert.throws(()=>upgradeHollowSoulCampaign({replay:original,startProfile:'B'}));
  assert.deepEqual(source.exportReplay(),original);
});

test('sample commands cannot run from a starting room or skip through campaign progression', () => {
  const game=openHollowSoulCampaign({matchId:'reservoir-early-reject'});
  const before=game.getAcceptedState();
  for (const type of ['ISOLATE_SAMPLE_LOOP','PICKUP_SAMPLE_CARTRIDGE','OPEN_SAMPLE_VALVE','OBSERVE_SAMPLE_MARK']) {
    assert.throws(()=>game.interact(type,{payload:{}}));
  }
  assert.throws(()=>game.interact('CAMPAIGN_INTERACT',{payload:{interactionId:'TEST_SAFE_SAMPLE'}}));
  assert.deepEqual(game.getAcceptedState(),before);
  assert.equal(game.exportReplay().actions.length,0);
});
