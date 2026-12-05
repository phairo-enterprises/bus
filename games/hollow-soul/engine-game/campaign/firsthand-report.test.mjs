import test from 'node:test';
import assert from 'node:assert/strict';
import {openHollowSoulCampaign} from '../../campaign.mjs';
import {vectorToBits} from '../../experiments/object-local-motion/fp32-wire.mjs';
import {createPlacedCampaignExtension} from './data/firsthand-binding.mjs';
import {createCampaignProgression} from './firsthand-progression.mjs';
import {selectCampaignDialogue} from './firsthand-dialogue.mjs';

const chapter = createCampaignProgression(createPlacedCampaignExtension());
const sight = 'OBSERVE_TOVAN_ON_DUTY', report = 'REPORT_TOVAN_ON_DUTY';

test('the Preserve protagonist reports an earlier personal sighting at Nell’s position', () => {
  const r = openHollowSoulCampaign().getAcceptedState().rules;
  const actor = r.bodies.avatar.id;
  function stand(objectId,u,v) {
    r.travel.avatar.objectId = objectId;
    r.bodies.avatar.positionBits = vectorToBits({u,v});
  }
  const offers = id => chapter.getCampaignInteractions(r).some(option => option.interactionId === id);
  const act = (id,time) => chapter.advanceCampaign(r,{type:'CAMPAIGN_INTERACT',payload:{interactionId:id},
    characterId:actor,logicalTime:time,actionId:'epilogue-'+time});
  // Isolate the game chapter's eligibility rules on a detached rules projection.
  r.finalRelease.record = {actorID:actor};
  r.campaign.tokens.push('FINAL_PRESERVE_COMMITTED');
  r.campaign.facts.push({actorID:actor,fact:'PROVISIONAL_ROUTE_COMPLETE',actionID:'home'});
  const release = {actorID:'unplayed-counterpart',interactionId:'COMMIT_PRESERVE',sequence:1,actionID:'release'};
  r.campaign.records.push(release);
  stand('node:J0',200,30);
  assert.equal(offers(sight),false);
  release.actorID = actor;
  assert.equal(offers(sight),true);
  stand('node:J0',200,31);
  assert.equal(offers(sight),false);
  stand('node:J0',200,30);
  assert.deepEqual(act(sight,3).content.lines.map(line=>line.speaker),['HERO','TOVAN']);
  assert.equal(offers(report),false);
  stand('campaign:highfold',160,240);
  assert.equal(offers(report),true);
  assert.throws(()=>selectCampaignDialogue(r,report,3),/REQUIRES_OWN_SIGHTING/);
  const fact = r.campaign.facts.find(f => f.fact === 'SAW_TOVAN_ON_DUTY');
  fact.actorID = 'unplayed-counterpart';
  assert.equal(offers(report),false);
  assert.throws(()=>selectCampaignDialogue(r,report,4),/REQUIRES_OWN_SIGHTING/);
  fact.actorID = actor;
  const credit = structuredClone(r.coreTasks);
  const first = act(report,4);
  assert.deepEqual(first.content.evidence,[{fact:fact.fact,actionID:'epilogue-3'}]);
  assert.equal(first.content.variant,'firsthand-duty-report');
  assert.equal(act(report,5).record,null);
  assert.deepEqual(r.coreTasks,credit);
  assert.equal(r.campaign.facts.filter(f => f.fact === 'REPORTED_TOVAN_ON_DUTY').length,1);
});
