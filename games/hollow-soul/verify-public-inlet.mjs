import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {openHollowSoulCampaign} from './campaign.mjs';
import {hashValue} from './engine-game/vendor/authority/state/hash-state.js';
import {moveReturnWorksFixture} from './experiments/object-local-motion/return-repair-authority-test-fixture.mjs';

// Re-enter accepted inputs in a new disposable match through the first public
// feed isolation. Preserve the old save's own ruleset and all its later inputs.
const path = process.argv[2];
const original = readFileSync(path,'utf8');
const {replayHash,...journal} = JSON.parse(original);
assert.equal(hashValue(journal),replayHash);
const profile = {startProfile:'A',soulRole:'hollow',workApproach:'dispatch'};
const game = openHollowSoulCampaign({...profile,matchId:journal.matchId});
const {id,version} = game.getAcceptedState().ruleset;
const available = type => game.getAvailableInteractions().find(item => item.type === type);
for (const {action} of journal.actions) {
  game.submit({...action,rulesetId:id,rulesetVersion:version});
  if (action.payload?.interactionId === 'ISOLATE_PUBLIC_FEED') break;
}
const rules = () => game.getAcceptedState().rules;
assert.equal(rules().travel.avatar.objectId,'campaign:public-gallery');
const isolation = rules().campaign.records.find(r => r.interactionId === 'ISOLATE_PUBLIC_FEED');
assert.ok(isolation);
console.log('Isolated public feed',isolation.sequence);
const credit = structuredClone(rules().coreTasks);
const walk = (u,v,contact) => {
  const p = game.getAcceptedBodies().avatar.position;
  moveReturnWorksFixture(game,u-p.u,v-p.v);
  if (contact) game.handoff('campaign:'+contact);
};
const trace = 'TRACE_INLET_JUNCTION', observe = 'OBSERVE_PUBLIC_OUTLET';
function reject(type) {
  const before = game.getAcceptedState();
  assert.equal(available(type),undefined);
  assert.throws(()=>game.interact(type));
  assert.deepEqual(game.getAcceptedState(),before);
}
reject(trace);
walk(270,248,'public-gallery');
walk(270,240);
walk(252,240,'station-entrance');
walk(224,240,'crane-station-approach');
walk(220,244,'crane-gauge');
walk(220,262,'gauge-reservoir');
walk(220,280);
walk(224,280);
reject(observe);
walk(216,280);
assert.match(available(trace).label,/junction/);
game.interact(trace);
reject(trace);
walk(224,280);
assert.match(available(observe).label,/outlet/);
game.interact(observe);
reject(observe);
const scene = game.getCampaignContent();
assert.match(scene.lines[0].text,/public outlet still flows/);
const records = rules().publicInlet.records;
assert.deepEqual(records.map(r=>r.type),[trace,observe]);
assert.ok(records.every(r=>r.isolationActionID===isolation.actionID && r.actorID===isolation.actorID));
assert.equal(scene.causeSequence,records[1].sequence);
assert.deepEqual(rules().coreTasks,credit);
console.log('Outlet observed',scene.causeSequence,scene.lines[0].text);
const replay = game.exportReplay();
const fresh = openHollowSoulCampaign({...profile,replay:JSON.parse(JSON.stringify(replay))});
assert.deepEqual(fresh.getAcceptedState(),game.getAcceptedState());
assert.deepEqual(fresh.getCampaignContent(),scene);
assert.equal(readFileSync(path,'utf8'),original);
console.log('Reopened',fresh.getAcceptedState().revision,replay.replayHash);
