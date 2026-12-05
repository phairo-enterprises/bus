import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {hashValue} from './engine-game/vendor/authority/state/hash-state.js';
import {openHollowSoulCampaign} from './campaign.mjs';
import {moveReturnWorksFixture} from './experiments/object-local-motion/return-repair-authority-test-fixture.mjs';

const original = readFileSync(process.argv[2],'utf8');
const {replayHash,...journal} = JSON.parse(original);
assert.equal(hashValue(journal),replayHash);
const profile = {startProfile:'A',soulRole:'hollow',workApproach:'dispatch'};
const game = openHollowSoulCampaign({...profile,matchId:journal.matchId});
const {id,version} = game.getAcceptedState().ruleset;
for (const {action} of journal.actions) {
  if (action.payload?.interactionId === 'VERIFY_PRESERVE_CIRCUIT') break;
  game.submit({...action,rulesetId:id,rulesetVersion:version});
}
const rules = () => game.getAcceptedState().rules;
const credit = structuredClone(rules().coreTasks);
assert.equal(rules().travel.avatar.objectId,'campaign:regulator');
const rack = 'INSPECT_TRANSFER_EQUIPMENT';
const receiver = 'INSPECT_TRANSFER_RECEIVER';
const isolate = 'ISOLATE_TRANSFER_RECEIVER';
const offered = type => game.getAvailableInteractions().find(o => o.type === type);
function reject(type) {
  assert.equal(offered(type),undefined);
  const before = game.getAcceptedState();
  assert.throws(()=>game.interact(type));
  assert.deepEqual(game.getAcceptedState(),before);
}
function walk(u,v) {
  const p = game.getAcceptedBodies().avatar.position;
  moveReturnWorksFixture(game,u-p.u,v-p.v);
}
function use(type) {
  assert.ok(offered(type)?.label);
  game.interact(type);
  assert.equal(game.getCampaignContent().variant,type);
}
console.log('Reached regulator',game.getAcceptedState().revision);
reject(receiver);
use(rack);
reject(rack);
walk(330,240);
game.handoff('campaign:dry-exit');
walk(330,220);
reject(isolate);
use(receiver);
use(isolate);
reject(isolate);
assert.equal(rules().transferPreparation.isolated,true);
assert.equal(rules().transferPreparation.ownerID,null);
assert.equal(rules().campaign.tokens.includes('FINAL_PRESERVE_COMMITTED'),false);
assert.deepEqual(rules().coreTasks,credit);
walk(330,202);
const beforeShutter = game.getAcceptedState();
assert.throws(()=>game.handoff('campaign:return-walk'));
assert.deepEqual(game.getAcceptedState(),beforeShutter);
walk(330,240);
game.handoff('campaign:dry-exit');
walk(326,240);
assert.ok(game.getAvailableInteractions().some(o=>o.payload?.interactionId==='VERIFY_PRESERVE_CIRCUIT'));
const records=rules().transferPreparation.records;
assert.deepEqual(records.map(e=>e.type),[rack,receiver,isolate]);
assert.ok(records.every(e=>e.actorID===rules().bodies.avatar.id));
console.log('Preparation completed',records.map(e=>e.sequence));
const replay=game.exportReplay();
const reopened=openHollowSoulCampaign({...profile,replay:JSON.parse(JSON.stringify(replay))});
assert.deepEqual(reopened.getAcceptedState(),game.getAcceptedState());
assert.deepEqual(reopened.getCampaignContent(),game.getCampaignContent());
assert.equal(readFileSync(process.argv[2],'utf8'),original);
console.log('Reopened',reopened.getAcceptedState().revision,replay.replayHash);
