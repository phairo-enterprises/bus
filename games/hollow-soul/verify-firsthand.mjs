import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {openHollowSoulCampaign, upgradeHollowSoulCampaign} from './campaign.mjs';
import {moveReturnWorksFixture} from './experiments/object-local-motion/return-repair-authority-test-fixture.mjs';

// The optional output must be a new file. The input is opened read-only.
const [input, output] = process.argv.slice(2);
const original = readFileSync(input, 'utf8');
const replay = JSON.parse(original);
const profile = {startProfile:'A', soulRole:'hollow', workApproach:'dispatch'};
const game = ['hollow-soul-firsthand-replay.v1','hollow-soul-inlet-replay.v1','hollow-soul-transfer-preparation-replay.v1','hollow-soul-waterline-survey-replay.v1','hollow-soul-waterline-docket-replay.v1'].includes(replay.schema)
  ? openHollowSoulCampaign({...profile,replay})
  : upgradeHollowSoulCampaign({...profile,replay}).session;
const state = () => game.getAcceptedState();
const rules = () => state().rules;
const sight = 'OBSERVE_TOVAN_ON_DUTY', report = 'REPORT_TOVAN_ON_DUTY';
const offers = id => game.getAvailableInteractions().some(option => option.payload?.interactionId === id);
function act(id) {
  assert.ok(offers(id), id);
  game.interact('CAMPAIGN_INTERACT', {payload:{interactionId:id}});
}
function deny(id) {
  assert.equal(offers(id), false);
  const before = state();
  assert.throws(() => game.interact('CAMPAIGN_INTERACT', {payload:{interactionId:id}}));
  assert.deepEqual(state(),before);
}
function walk(u,v) {
  const p = game.getAcceptedBodies().avatar.position;
  moveReturnWorksFixture(game,u-p.u,v-p.v);
}
const trail = [
  [160,222,'campaign:towpath-highfold'], [160,184,'campaign:towpath-entry'],
  [160,176,'old-service:cairn'], [160,136,'old-service:north'],
  [160,132], [164,132,'old-service:landing'], [190,132,'old-service:entry'],
  [200,132], [200,118,'G1R:to'], [200,38,'G1R:from']
];
assert.equal(rules().travel.avatar.objectId,'campaign:highfold');
assert.ok(rules().campaign.facts.some(f => f.fact === 'PROVISIONAL_ROUTE_COMPLETE'));
const credit = () => rules().coreTasks.story.ownership.filter(o => o.milestoneID === 'UNSELECTED-final-preserve');
const initialCredit = structuredClone(credit());
assert.equal(initialCredit.length,1);
deny(report);
deny(sight);
console.log('Starting Highfold return',state().revision);
for (const [u,v,contact] of trail) {
  walk(u,v);
  if (contact) game.handoff(contact);
}
walk(200,31);
deny(sight);
walk(200,30);
act(sight);
assert.equal(game.getCampaignContent().variant,'waterline-duty-continues');
deny(report);
const sighting = rules().campaign.facts.find(f => f.fact === 'SAW_TOVAN_ON_DUTY');
console.log('Waterline sighting',state().revision,sighting.actionID);
for (const [u,v,contact] of trail.toReversed()) {
  walk(u,v);
  if (contact) game.handoff(contact);
}
walk(160,240);
act(report);
const result = game.getCampaignContent();
assert.equal(result.variant,'firsthand-duty-report');
assert.ok(result.evidence.some(e => e.fact === sighting.fact && e.actionID === sighting.actionID));
assert.equal(result.actorID,sighting.actorID);
assert.equal(rules().campaign.facts.find(f => f.fact === 'REPORTED_TOVAN_ON_DUTY').actorID,sighting.actorID);
assert.deepEqual(credit(),initialCredit);
const saved = game.exportReplay();
const reopened = openHollowSoulCampaign({...profile,replay:JSON.parse(JSON.stringify(saved))});
assert.deepEqual(reopened.getAcceptedState(),state());
assert.deepEqual(reopened.getCampaignContent(),result);
assert.equal(readFileSync(input,'utf8'),original);
if (output) writeFileSync(output, JSON.stringify(saved),{flag:'wx'});
console.log('Highfold report reopened',state().revision,saved.replayHash,JSON.stringify(result.lines));
