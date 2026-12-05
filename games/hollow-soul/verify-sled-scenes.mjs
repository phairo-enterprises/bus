import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {openHollowSoulCampaign} from './campaign.mjs';
import {hashValue} from './engine-game/vendor/authority/state/hash-state.js';

const source=readFileSync(process.argv[2],'utf8');
const {replayHash,...journal}=JSON.parse(source);
assert.equal(hashValue(journal),replayHash);
const profile={startProfile:'A',soulRole:'hollow',workApproach:'dispatch'};
const game=openHollowSoulCampaign({...profile,matchId:journal.matchId});
const ruleset=game.getAcceptedState().ruleset;
const seen=[], pages=[];
let advances=0,credit;
for(const {action} of journal.actions){
  game.submit({...action,rulesetId:ruleset.id,rulesetVersion:ruleset.version});
  const id=action.payload?.interactionId ?? action.type;
  if(id==='ISOLATE_TEST_FLOOR'){
    assert.match(game.getCampaignContent().lines[1].text,/checked at its control/);
    credit=game.getAcceptedState().rules.coreTasks;
  }
  if(!['STOP_SLED','ADVANCE_SLED','VERIFY_SLED'].includes(id))continue;
  const page=game.getCampaignContent();
  if(id==='ADVANCE_SLED' && ++advances<10){
    assert.equal(page.interactionId,'STOP_SLED');
    assert.equal(game.getCampaignContent('ADVANCE_SLED'),null);
    continue;
  }
  assert.equal(page.interactionId,id);
  assert.equal(page.actionID,action.actionId);
  assert.equal(page.actorID,action.characterId);
  seen.push(id);pages.push(page);
  if(id==='VERIFY_SLED')break;
}
assert.deepEqual(seen,['STOP_SLED','ADVANCE_SLED','VERIFY_SLED']);
assert.match(pages[0].lines[0].text,/not settled/);
assert.match(pages[1].lines[0].text,/has settled/);
assert.match(pages[2].lines[0].text,/checked/);
const state=game.getAcceptedState();
assert.deepEqual(state.rules.coreTasks,credit);
assert.equal(state.rules.testSled.workerEgressVerified,false);
console.log('Earned scenes at',pages.map(row=>row.sequence));
const reopened=openHollowSoulCampaign({...profile,replay:game.exportReplay()});
assert.deepEqual(reopened.getAcceptedState(),state);
assert.deepEqual(reopened.getCampaignContent(),pages.at(-1));
for(const page of pages) assert.deepEqual(reopened.getCampaignContent(page.interactionId),page);
assert.equal(readFileSync(process.argv[2],'utf8'),source);
console.log('Reopened at',state.revision);
