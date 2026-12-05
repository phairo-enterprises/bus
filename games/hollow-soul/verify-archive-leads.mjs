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
const cabinet='READ_ARCHIVE_CANCELLATION',nell='SPEAK_NELL',corvin='SPEAK_CORVIN';
assert.deepEqual(game.getArchiveInvestigationLeads(),[]);
let historical;
const checkpoints=[];
for(const {action} of journal.actions){
  game.submit({...action,rulesetId:ruleset.id,rulesetVersion:ruleset.version});
  const id=action.payload?.interactionId;
  if(![cabinet,nell,corvin].includes(id)) continue;
  const state=game.getAcceptedState(), leads=game.getArchiveInvestigationLeads();
  assert.deepEqual(leads.map(l=>l.id),[nell,corvin]);
  assert.ok(leads.every(l=>!l.mandatory && !l.grantsStoryCredit));
  const page=game.getCampaignContent();
  assert.equal(page.lines.filter(l=>l.speaker==='NOTEBOOK').length,2);
  if(id===cabinet){
    historical=game.getCampaignContent(cabinet);
    assert.match(historical.lines[0].text,/relief completed/);
    assert.match(historical.lines[2].text,/assignment canceled/);
    assert.ok(leads.every(l=>l.status==='optional-lead'));
  }else{
    assert.equal(leads[0].status,'followed-up');
    assert.equal(leads[1].status,id===corvin?'followed-up':'optional-lead');
    const target=leads.find(l=>l.id===id);
    assert.equal(target.itinerary.available,true);
    assert.deepEqual(target.itinerary.steps,[]);
    assert.deepEqual(game.getCampaignContent(cabinet),historical);
  }
  assert.deepEqual(game.getAcceptedState(),state);
  checkpoints.push([id,state.revision]);
  if(id===corvin) break;
}
assert.deepEqual(checkpoints.map(([id])=>id),[cabinet,nell,corvin]);
const firstConversation=game.getCampaignContent(corvin);
assert.equal(firstConversation.variant,'records-corroborated');
assert.match(firstConversation.lines[0].text,/later record cancels the replacement/);
assert.match(firstConversation.lines.at(-1).text,/comes back through the shelters/);
const beforeRepeat=game.getAcceptedState().rules;
game.interact('CAMPAIGN_INTERACT',{payload:{interactionId:corvin}});
const repeat=game.getCampaignContent(corvin);
assert.ok(repeat.sequence>firstConversation.sequence);
assert.deepEqual(repeat.lines,firstConversation.lines);
const afterRepeat=game.getAcceptedState().rules;
assert.deepEqual(afterRepeat.coreTasks,beforeRepeat.coreTasks);
assert.deepEqual(afterRepeat.campaign.facts,beforeRepeat.campaign.facts);
assert.deepEqual(afterRepeat.campaign.records,beforeRepeat.campaign.records);
const reopened=openHollowSoulCampaign({...profile,replay:game.exportReplay()});
assert.deepEqual(reopened.getAcceptedState(),game.getAcceptedState());
assert.deepEqual(reopened.getCampaignContent(),game.getCampaignContent());
assert.deepEqual(reopened.getCampaignContent(cabinet),historical);
assert.deepEqual(reopened.getCampaignContent(corvin),repeat);
assert.deepEqual(reopened.getArchiveInvestigationLeads(),game.getArchiveInvestigationLeads());
assert.equal(readFileSync(process.argv[2],'utf8'),source);
console.log('Reopened both leads and paired records',checkpoints);
