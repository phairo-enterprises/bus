import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {openHollowSoulCampaign} from './campaign.mjs';
import {hashValue} from './engine-game/vendor/authority/state/hash-state.js';
import {moveReturnWorksFixture} from './experiments/object-local-motion/return-repair-authority-test-fixture.mjs';

const input = readFileSync(process.argv[2],'utf8');
const {replayHash,...journal} = JSON.parse(input);
assert.equal(hashValue(journal),replayHash);
const profile = {startProfile:'A',soulRole:'hollow',workApproach:'dispatch'};
const game = openHollowSoulCampaign({...profile,matchId:journal.matchId});
const {id,version} = game.getAcceptedState().ruleset;
for (const {action} of journal.actions) {
  game.submit({...action,rulesetId:id,rulesetVersion:version});
  if (action.payload?.interactionId==='COMPLETE_PROVISIONAL_ROUTE') break;
}
assert.equal(game.getCampaignContent().route.destination,'Tovan at the Waterline rail');
assert.equal(game.getCampaignContent('COMPLETE_PROVISIONAL_ROUTE').route,undefined);
const credits = game.getAcceptedState().rules.coreTasks;
const visits = [],scenes = [];
for (let i=0;i<100;i++) {
  const {route,lines} = game.getCampaignContent();
  if (!route) break;
  assert.equal(lines.at(-1).text,route.text);
  if (route.heading) {
    const p=game.getAcceptedBodies().avatar.position;
    const horizontal=['east','west'].includes(route.heading);
    const du=horizontal?route.target.u-p.u:0, dv=horizontal?0:route.target.v-p.v;
    assert.equal(route.heading,du>0?'east':du<0?'west':dv>0?'north':'south');
    moveReturnWorksFixture(game,du,dv);
  } else if (route.contact) {
    game.handoff(route.contact);
    visits.push(route.contact);
  } else {
    assert.ok(route.interactionId,route.text);
    game.interact('CAMPAIGN_INTERACT',{payload:{interactionId:route.interactionId}});
    scenes.push(route.interactionId);
    console.log(route.interactionId,game.getAcceptedState().revision);
  }
}
assert.deepEqual(scenes,['OBSERVE_TOVAN_ON_DUTY','REPORT_TOVAN_ON_DUTY']);
assert.equal(visits.length,16);
assert.deepEqual(visits.slice(0,8).toReversed(),visits.slice(8));
assert.equal(game.getCampaignContent().route,undefined);
assert.equal(game.getCampaignContent().variant,'firsthand-duty-report');
assert.deepEqual(game.getAcceptedState().rules.coreTasks,credits);
assert.equal(readFileSync(process.argv[2],'utf8'),input);
console.log('Returned to Nell following the guide through all 16 crossings.');
