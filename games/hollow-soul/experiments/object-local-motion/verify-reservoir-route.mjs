import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { exampleLongRouteInputs } from './example-long-route-bindings.mjs';
import { createExperimentalLongRouteSession } from './long-route-session.mjs';
import { completeServiceRouteDiagnosis } from './service-route-authority-test-fixture.mjs';
import { returnReturnWorksBike, enterReturnWorksObserver } from './return-works-authority-test-fixture.mjs';
import { reachServiceRouteHold, reachReturnWorksControl, reachReturnWorksInspection, moveReturnWorksFixture } from './return-repair-authority-test-fixture.mjs';

const highfold = true;
const profile = { startProfile: 'A', soulRole: 'hollow', workApproach: 'dispatch' };
const options = { matchId: 'crosswell-reservoir-route-check' };
const { openHollowSoulCampaign, upgradeHollowSoulCampaign } = await import('../../campaign.mjs');
const { createIntegratedCampaignSession } = await import('./campaign-session.mjs');
const { integratedCampaignInputs } = await import('../../engine-game/campaign/integrated-bindings.mjs');
const { getCampaignContent } = await import('../../engine-game/campaign/progression.mjs');
let create = settings => {
  const legacy = createIntegratedCampaignSession({ ...integratedCampaignInputs(profile), ...settings });
  return Object.freeze({ ...legacy, getCampaignContent: id => getCampaignContent(legacy.getAcceptedState().rules, id) });
};
const dir = await mkdtemp(join(tmpdir(), 'crosswell-t2-'));
const save = join(dir, 'disposable.json');
let game = create(options);
const rules = () => game.getAcceptedState().rules;
async function reopen() {
  const before = game.getAcceptedState();
  await writeFile(save, JSON.stringify(game.exportReplay()));
  game = create({...options, replay: JSON.parse(await readFile(save, 'utf8'))});
  assert.deepEqual(game.getAcceptedState(), before);
  console.log('Reopened revision', before.revision);
}
try {
  completeServiceRouteDiagnosis(game);
  game.interact('INSPECT_RETURN_PIECE');
  reachServiceRouteHold(game);
  game.interact('HOLD_RETURN_FEED');
  enterReturnWorksObserver(game);
  reachReturnWorksInspection(game);
  game.interact('INSPECT_RETURN_PIECE');
  game.interact('STORE_DAMAGED_T1');
  assert.equal(game.getAcceptedState().revision, 4118);
  assert.equal(rules().returnRepair.t1Placement, 'rack');
  // Legacy reopen is verified once by the checked upgrade below.
  game.interact('INSPECT_RECEIVER_STOP');
  game.interact('SEAT_RECEIVER_STOP');
  moveReturnWorksFixture(game, 2, 0);
  game.interact('INSPECT_VERIFICATION_PIECE');
  game.interact('LOAD_VERIFICATION_PIECE');
  for (const pass of [1, 2]) {
    reachReturnWorksControl(game);
    assert.equal(game.getFinalReleaseInteractions().some(i => i.type === 'RELEASE_SERVICE_ROAD'), false);
    game.interact('START_VERIFICATION_CYCLE');
    for (let update = 0; update < 96; update++) {
      game.navigationUpdate({heading:null, move:false, attack:false, defend:false});
    }
    reachReturnWorksInspection(game);
    game.interact('INSPECT_VERIFICATION_PIECE');
    const repair = rules().returnRepair;
    assert.equal(repair.cycles.at(-1).updates.length, 96);
    assert.equal(repair.cycles.at(-1).receipt.stoppedByBlock, true);
    assert.equal(repair.cycles.at(-1).receipt.plateContact, false);
    assert.equal(repair.inspections.returns.length, pass);
    assert.equal(repair.inspections.returns.at(-1).condition, 'intact');
    console.log('Intact return', pass, 'at revision', game.getAcceptedState().revision);
  }
  reachReturnWorksControl(game);
  assert.ok(game.getFinalReleaseInteractions().some(i => i.type === 'RELEASE_SERVICE_ROAD'));
  const prior = rules().coreTasks.story.ownership.length;
  game.interact('RELEASE_SERVICE_ROAD');
  assert.equal(rules().coreTasks.story.ownership.length, prior + 1);
  assert.equal(rules().serviceRoute.feedHeld, true);
  assert.deepEqual(rules().finalRelease.worldEvidence, ['RETURN_SERVICE_ROAD_RELEASED']);
  assert.equal(rules().finalRelease.record.actorID, rules().bodies.avatar.id);
  assert.equal(game.getFinalReleaseInteractions().some(i => i.type === 'RELEASE_SERVICE_ROAD'), false);
  // Legacy reopen is verified once by the checked upgrade below.
  returnReturnWorksBike(game);
  const crossings = [
    [200, 184, 'imperial:W0:to'], [200, 134, 'imperial:W0:from'],
    [190, 132, 'old-service:entry'], [164, 132, 'old-service:landing'],
    [160, 136, 'old-service:north'], [160, 176, 'old-service:cairn'],
    [154, 180, 'old-service:flood-from'], [134, 180, 'old-service:flood-to']
  ];
  function walkTo(u, v) {
    const position = game.getAcceptedBodies().avatar.position;
    moveReturnWorksFixture(game, u - position.u, v - position.v);
  }
  for (const [u, v, contact] of crossings) {
    walkTo(u, v);
    game.handoff(contact);
  }
  walkTo(128, 180);
  game.interact('READ_ARCHIVE_NOTICE');
  const notice = structuredClone(rules().finalRelease.notice);
  assert.equal(notice.objectId, 'old-service:A0');
  assert.equal(notice.releaseActionID, rules().finalRelease.record.actionID);
  game.interact('READ_ARCHIVE_NOTICE');
  assert.deepEqual(rules().finalRelease.notice, notice);
  assert.equal(rules().coreTasks.story.ownership.length, prior + 1);
  assert.equal(game.getFinalReleaseSummary('unplayed-counterpart').knownFacts.length, 0);
  // Legacy reopen is verified once by the checked upgrade below.

  if (highfold) {
    function act(interactionId) {
      const option = game.getAvailableInteractions().find(item =>
        item.type === 'CAMPAIGN_INTERACT' && item.payload.interactionId === interactionId);
      assert.ok(option, interactionId + ' must be offered here');
      game.interact(option.type, {payload:option.payload});
      console.log(game.getAcceptedState().revision, interactionId);
    }
    const routes = [
      [128,186,'campaign:archive-records'], [128,200,'READ_ARCHIVE_CANCELLATION'],
      [119,200,'campaign:records-valve'], [108,200,'SECURE_ARCHIVE_RETURN'],
      [98,200,'campaign:valve-witness'], [88,200,'RELEASE_ARCHIVE_DISCHARGE'],
      [98,200,'campaign:valve-witness'], [119,200,'campaign:records-valve'],
      [128,200], [128,186,'campaign:archive-records'], [128,180],
      [134,180,'old-service:flood-to'], [158,180,'old-service:flood-from'],
      [160,180], [160,184,'campaign:towpath-entry'], [160,222,'campaign:towpath-highfold'],
      [160,240,'SPEAK_NELL']
    ];
    for (const [u,v,action] of routes) {
      walkTo(u,v);
      if (!action) continue;
      if (action.includes(':')) game.handoff(action);
      else act(action);
    }
    const conversation = rules().campaign.dialogueReceipts.at(-1);
    assert.equal(conversation.interactionId, 'SPEAK_NELL');
    assert.equal(conversation.variant, 'cancellation-known');
    assert.equal(conversation.actorID, rules().bodies.avatar.id);
    const spoken = game.getCampaignContent('SPEAK_NELL');
    assert.ok(spoken.lines.some(line => line.speaker === 'NELL' && line.text === 'After the relief notice?'));
    assert.equal(spoken.evidence.find(e => e.fact === 'READ_CANCELLATION').actionID,
      rules().campaign.records.find(record => record.interactionId === 'READ_ARCHIVE_CANCELLATION').actionID);
    assert.deepEqual(rules().finalRelease.notice, notice);
    // Legacy reopen is verified once by the checked upgrade below.
    assert.deepEqual(game.getCampaignContent('SPEAK_NELL'), spoken);
  }
  const sourceReplay = game.exportReplay();
  assert.equal(game.getAcceptedState().revision, 5395);
  const sourceText = JSON.stringify(sourceReplay);
  const upgrade = upgradeHollowSoulCampaign({ ...profile, replay: sourceReplay });
  game = upgrade.session;
  create = settings => openHollowSoulCampaign({ ...profile, ...settings });
  assert.equal(JSON.stringify(sourceReplay), sourceText);
  assert.equal(upgrade.receipt.acceptedActions, 5395);
  assert.equal(game.exportReplay().actionSerial, sourceReplay.actionSerial);
  const upgradedActions = game.exportReplay().actions;
  for (let i = 0; i < sourceReplay.actions.length; i++) {
    const before = sourceReplay.actions[i].action;
    const after = upgradedActions[i].action;
    const { rulesetId: oldId, rulesetVersion: oldVersion, ...originalCause } = before;
    const { rulesetId: newId, rulesetVersion: newVersion, ...newCause } = after;
    assert.deepEqual(newCause, originalCause);
  }
  console.log('Upgraded the accepted Highfold journal without changing its actions:', upgrade.receipt);
  function reject(type, payload = {}) {
    const before = game.getAcceptedState();
    const journal = game.exportReplay().actions.length;
    assert.throws(() => game.interact(type, { payload }));
    assert.deepEqual(game.getAcceptedState(), before);
    assert.equal(game.exportReplay().actions.length, journal);
  }
  function sample(type) {
    assert.ok(game.getAvailableInteractions().some(i => i.type === type), type + ' must be offered');
    const action = game.interactionEnvelope(type);
    const receipt = game.submit(action);
    const accepted = game.getAcceptedState();
    assert.deepEqual(game.submit(action), receipt);
    assert.deepEqual(game.getAcceptedState(), accepted);
    console.log(game.getAcceptedState().revision, type);
  }
  function campaignAct(interactionId) {
    const option = game.getAvailableInteractions().find(i => i.type === 'CAMPAIGN_INTERACT' && i.payload.interactionId === interactionId);
    assert.ok(option, interactionId + ' must be offered');
    game.interact(option.type, { payload: option.payload });
    console.log(game.getAcceptedState().revision, interactionId);
  }
  for (const [u,v,contact] of [
    [164,240,'campaign:highfold-overweir'], [192,240,'campaign:overweir-crane']
  ]) { walkTo(u,v); game.handoff(contact); }
  walkTo(224,240);
  assert.equal(game.getAvailableContacts().some(c => c.contactId === 'campaign:crane-station-approach'), false);
  const closed = game.getAcceptedState();
  assert.throws(() => game.handoff('campaign:crane-station-approach'));
  assert.deepEqual(game.getAcceptedState(), closed);
  walkTo(220,244); game.handoff('campaign:crane-gauge');
  walkTo(220,262); game.handoff('campaign:gauge-reservoir');
  walkTo(220,280); walkTo(216,280); campaignAct('INSPECT_PUBLIC_INLET');
  walkTo(224,280);
  reject('CAMPAIGN_INTERACT', { interactionId: 'TEST_SAFE_SAMPLE' });
  reject('OPEN_SAMPLE_VALVE');
  sample('ISOLATE_SAMPLE_LOOP');
  reject('SEAT_SAMPLE_CARTRIDGE');
  walkTo(226,280); walkTo(226,274); sample('PICKUP_SAMPLE_CARTRIDGE');
  assert.equal(rules().sampleFixture.holder, rules().bodies.avatar.id);
  walkTo(220,274); walkTo(220,262);
  const carrying = game.getAcceptedState();
  assert.throws(() => game.handoff('campaign:gauge-reservoir'), /SAMPLE_NO_REMOTE_CARRY|UNAVAILABLE/);
  assert.deepEqual(game.getAcceptedState(), carrying);
  walkTo(220,280); walkTo(224,280);
  sample('SEAT_SAMPLE_CARTRIDGE'); sample('OPEN_SAMPLE_VALVE');
  const pump = () => game.navigationUpdate({heading:'north',move:false,attack:false,defend:false});
  for (let i=0;i<3;i++) pump();
  assert.equal(rules().sampleFixture.level, 3);
  assert.equal(rules().sampleFixture.source, 13);
  assert.equal(game.sampleFixtureNeedsUpdate(), true);
  reject('OBSERVE_SAMPLE_MARK');
  reject('CAMPAIGN_INTERACT', { interactionId: 'TEST_SAFE_SAMPLE' });
  await reopen();
  for (let i=0;i<5;i++) pump();
  assert.equal(rules().sampleFixture.valve, 'limit-stop');
  assert.equal(rules().sampleFixture.level, 8);
  assert.equal(rules().sampleFixture.source, 8);
  assert.equal(game.sampleFixtureNeedsUpdate(), false);
  reject('CAMPAIGN_INTERACT', { interactionId: 'TEST_SAFE_SAMPLE' });
  sample('OBSERVE_SAMPLE_MARK');
  campaignAct('TEST_SAFE_SAMPLE');
  assert.ok(rules().campaign.tokens.includes('RESERVOIR_READY'));
  const observation = structuredClone(rules().sampleFixture.observations[0]);
  assert.equal(observation.actorID, rules().bodies.avatar.id);
  let sampleContent = game.getCampaignContent('TEST_SAFE_SAMPLE');
  assert.equal(sampleContent.causeSequence, observation.sequence);
  assert.ok(sampleContent.lines.some(line => line.text === 'Sample limit reached. Supply remains outside the cartridge.'));
  const sampleCount = rules().campaign.records.filter(r => r.interactionId === 'TEST_SAFE_SAMPLE').length;
  campaignAct('TEST_SAFE_SAMPLE');
  assert.equal(rules().campaign.records.filter(r => r.interactionId === 'TEST_SAFE_SAMPLE').length, sampleCount);
  assert.deepEqual(rules().sampleFixture.observations[0], observation);
  sampleContent = game.getCampaignContent('TEST_SAFE_SAMPLE');
  for (const [u,v,contact] of [
    [220,280,null], [220,262,'campaign:gauge-reservoir'], [220,244,'campaign:crane-gauge'],
    [224,240,'campaign:crane-station-approach'], [252,240,'campaign:station-entrance'], [270,240,null]
  ]) { walkTo(u,v); if(contact) game.handoff(contact); }
  campaignAct('SPEAK_CORVIN');
  const corvin = game.getCampaignContent('SPEAK_CORVIN');
  assert.equal(corvin.variant, 'records-corroborated');
  assert.ok(corvin.evidence.some(e => e.fact === 'READ_ARCHIVE_NOTICE'));
  assert.ok(corvin.evidence.some(e => e.fact === 'READ_CANCELLATION'));
  await reopen();
  assert.deepEqual(game.getCampaignContent('SPEAK_CORVIN'), corvin);
  assert.deepEqual(game.getCampaignContent('TEST_SAFE_SAMPLE'), sampleContent);
  assert.deepEqual(rules().sampleFixture.observations[0], observation);
  assert.equal(rules().sampleFixture.source + rules().sampleFixture.level + rules().sampleFixture.drained, 16);
  console.log('Quiet Station accepted and reopened:', game.getAcceptedState().revision, game.exportReplay().replayHash);

  if (process.argv.includes('--shelter')) {
    walkTo(270,232);
    game.handoff('campaign:shelter-gallery');
    walkTo(270,220);
    reject('CAMPAIGN_INTERACT', { interactionId:'SECURE_SHELTER_RETURN' });
    walkTo(273,217);
    reject('PIN_SHELTER_BRACE');
    walkTo(276,217);
    sample('TAKE_SHELTER_BRACE');
    const owner = rules().bodies.avatar.id;
    assert.equal(rules().shelterBrace.holder, owner);
    walkTo(270,232);
    assert.ok(!game.getAvailableContacts().some(c=>c.contactId==='campaign:shelter-gallery'));
    const carrying = game.getAcceptedState();
    assert.throws(()=>game.handoff('campaign:shelter-gallery'));
    assert.deepEqual(game.getAcceptedState(), carrying);
    walkTo(273,217);
    sample('PIN_SHELTER_BRACE');
    walkTo(270,220);
    campaignAct('SECURE_SHELTER_RETURN');
    await reopen();
    assert.equal(rules().shelterBrace.securedBy, owner);
    assert.equal(rules().shelterBrace.phase, 'pinned');
    assert.deepEqual(rules().shelterBrace.records.map(r=>r.type), ['TAKE_SHELTER_BRACE','PIN_SHELTER_BRACE']);
    assert.ok(rules().campaign.tokens.includes('SHELTER_FEED_ISOLATED'));
    assert.equal(rules().campaign.mechanisms['shelter-feed'], 'isolated');
    console.log('Shelter return secured and reopened', game.getAcceptedState().revision);
  }

} finally {
  await rm(dir, {recursive:true, force:true});
}
