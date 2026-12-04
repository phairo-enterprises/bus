import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { exampleLongRouteInputs } from './example-long-route-bindings.mjs';
import { createExperimentalLongRouteSession } from './long-route-session.mjs';
import { completeServiceRouteDiagnosis } from './service-route-authority-test-fixture.mjs';
import { returnReturnWorksBike, enterReturnWorksObserver } from './return-works-authority-test-fixture.mjs';
import { reachServiceRouteHold, reachReturnWorksControl, reachReturnWorksInspection, moveReturnWorksFixture } from './return-repair-authority-test-fixture.mjs';

const highfold = process.argv.includes('--highfold');
const profile = { startProfile: 'A', soulRole: 'hollow', workApproach: 'dispatch' };
const options = { matchId: 'crosswell-t2-road-check' };
const openCampaign = highfold ? (await import('../../campaign.mjs')).openHollowSoulCampaign : null;
const create = highfold
  ? settings => openCampaign({ ...profile, ...settings })
  : settings => createExperimentalLongRouteSession({ ...exampleLongRouteInputs(profile), ...settings });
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
  await reopen();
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
  await reopen();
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
  await reopen();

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
    await reopen();
    assert.deepEqual(game.getCampaignContent('SPEAK_NELL'), spoken);
  }
} finally {
  await rm(dir, {recursive:true, force:true});
}
