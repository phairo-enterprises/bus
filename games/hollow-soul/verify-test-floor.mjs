import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {upgradeHollowSoulCampaign,openHollowSoulCampaign} from './campaign.mjs';
import {moveReturnWorksFixture} from './experiments/object-local-motion/return-repair-authority-test-fixture.mjs';

const input = readFileSync(process.argv[2], 'utf8');
const profile = {startProfile:'A', soulRole:'hollow', workApproach:'dispatch'};
const {session:game, receipt} = upgradeHollowSoulCampaign({...profile,replay:JSON.parse(input)});
const rules = () => game.getAcceptedState().rules;
assert.equal(rules().travel.avatar.objectId, 'campaign:shelter-gallery');
assert.equal(rules().shelterBrace.phase, 'pinned');
console.log('Upgraded shelter slot', receipt.acceptedActions);

function walk(u,v,contact) {
  const p=game.getAcceptedBodies().avatar.position;
  moveReturnWorksFixture(game,u-p.u,v-p.v);
  if (contact) game.handoff('campaign:'+contact);
}
function operate(interactionId) {
  game.interact('CAMPAIGN_INTERACT',{payload:{interactionId}});
  console.log(game.getAcceptedState().revision,interactionId);
}
function rejected(fn) {
  const before=game.getAcceptedState();
  assert.throws(fn);
  assert.deepEqual(game.getAcceptedState(),before);
}

walk(270,232,'shelter-gallery');
walk(270,248,'public-gallery');
walk(270,260);
operate('ISOLATE_PUBLIC_FEED');
walk(270,248,'public-gallery');
walk(270,240);
walk(280,240,'test-gallery');
walk(290,240);
rejected(()=>game.interact('STOP_SLED'));
operate('ISOLATE_TEST_FLOOR');
assert.match(game.getCampaignContent().lines[0].text,/Power .* is isolated/);
walk(300,240,'intake');
walk(320,240,'regulator');
walk(326,240);
rejected(()=>operate('VERIFY_PRESERVE_CIRCUIT'));
walk(320,240,'regulator');
walk(300,240,'intake');
walk(290,240);
game.interact('STOP_SLED');
for (let i=0;i<9;i++) game.interact('ADVANCE_SLED');
assert.equal(rules().testSled.positionHalfUnits,584);
rejected(()=>game.interact('VERIFY_SLED'));
game.interact('ADVANCE_SLED');
const verify=game.interactionEnvelope('VERIFY_SLED');
const result=game.submit(verify);
assert.deepEqual(game.submit(verify),result);
assert.equal(rules().testSled.updates,10);
assert.equal(rules().testSled.verified,true);
assert.equal(rules().testSled.workerEgressVerified,false);
assert.equal(rules().testSled.records.length,12);
const isolation=rules().campaign.records.find(record=>record.interactionId==='ISOLATE_TEST_FLOOR');
assert.ok(rules().testSled.records.every(record=>record.isolationActionID===isolation.actionID));
console.log(game.getAcceptedState().revision,'Verified the settled sled');
walk(300,240,'intake');
walk(320,240,'regulator');
walk(326,240);
operate('VERIFY_PRESERVE_CIRCUIT');
walk(334,240);
operate('COMMIT_PRESERVE');
walk(330,240,'dry-exit');
walk(330,202,'return-walk');
walk(222,202,'crane-return');
walk(222,232,'crane-arrival');
walk(220,240);
walk(192,240,'overweir-crane');
walk(164,240,'highfold-overweir');
walk(160,240);
operate('COMPLETE_PROVISIONAL_ROUTE');
const replay=game.exportReplay();
const reopened=openHollowSoulCampaign({...profile,replay:JSON.parse(JSON.stringify(replay))});
assert.deepEqual(reopened.getAcceptedState(),game.getAcceptedState());
assert.deepEqual(reopened.getCampaignContent('COMPLETE_PROVISIONAL_ROUTE'),game.getCampaignContent('COMPLETE_PROVISIONAL_ROUTE'));
assert.equal(reopened.getCampaignContent('COMPLETE_PROVISIONAL_ROUTE').variant,'preserve-return');
assert.equal(readFileSync(process.argv[2],'utf8'),input);
if (process.argv[3]) writeFileSync(process.argv[3],JSON.stringify(replay),{flag:'wx'});
console.log('Reopened Preserve return',reopened.getAcceptedState().revision,replay.replayHash);
