import assert from 'node:assert/strict';
import test from 'node:test';
import {openHollowSoulCampaign,upgradeHollowSoulCampaign} from '../../campaign.mjs';
import {createTransferCampaignSession} from '../../experiments/object-local-motion/transfer-session.mjs';
import {neutralTransferInputs} from './transfer/preparation.mjs';
import {surveyOptions,surveyContent} from './waterline-survey.mjs';
import {vectorToBits} from '../../experiments/object-local-motion/fp32-wire.mjs';

test('only a living, on-foot protagonist who spoke with Tovan can begin at the coupling',()=>{
 const r=openHollowSoulCampaign().getAcceptedState().rules;
 r.travel.avatar.objectId='node:J0'; r.bodies.avatar.positionBits=vectorToBits({u:200,v:30});
 const fact={factID:'met-tovan'};
 r.regionalStory.facts.find(a=>a.actorID!==r.bodies.avatar.id).known.push(fact);
 assert.deepEqual(surveyOptions(r),[]);
 r.regionalStory.facts.find(a=>a.actorID===r.bodies.avatar.id).known.push(fact);
 assert.equal(surveyOptions(r)[0].type,'INSPECT_WATERLINE_COUPLING');
 r.mode='riding';assert.deepEqual(surveyOptions(r),[]);
 r.mode='on-foot';r.playerResources.hp=0;assert.deepEqual(surveyOptions(r),[]);
 assert.equal(surveyContent(r,'CHECK_WATERLINE_SUPPORT'),null);
});

test('both Transfer-preparation starts reopen and upgrade with an empty Waterline survey',()=>{
 for(const startProfile of ['A','B']){
   const profile={startProfile};
   const old=createTransferCampaignSession({...neutralTransferInputs(profile),matchId:'survey-'+startProfile});
   old.navigationUpdate({heading:'north',move:true,attack:false,defend:false});
   const replay=old.exportReplay();
   assert.deepEqual(openHollowSoulCampaign({...profile,replay}).exportReplay(),replay);
   const {session,receipt}=upgradeHollowSoulCampaign({...profile,replay});
   assert.equal(receipt.sourceReplayHash,replay.replayHash);
   assert.deepEqual(session.getAcceptedState().rules.transferPreparation,old.getAcceptedState().rules.transferPreparation);
   assert.deepEqual(session.getAcceptedState().rules.waterlineSurvey,[]);
   assert.deepEqual(old.exportReplay(),replay);
 }
});
