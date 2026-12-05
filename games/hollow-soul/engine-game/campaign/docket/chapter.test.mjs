import assert from 'node:assert/strict';
import test from 'node:test';
import {openHollowSoulCampaign,upgradeHollowSoulCampaign} from '../../../campaign.mjs';
import {createSurveyCampaignSession} from '../../../experiments/object-local-motion/survey-session.mjs';
import {neutralTransferInputs} from '../transfer/preparation.mjs';
import {vectorToBits} from '../../../experiments/object-local-motion/fp32-wire.mjs';
import {DOCKET_ID} from './native.mjs';
import {advanceDocket,validateDocket,docketOptions} from './chapter.mjs';

test('a signed docket binds its three survey actions and requires personal contact with Corvin',()=>{
 const r=openHollowSoulCampaign().getAcceptedState().rules;
 const actorID=r.bodies.avatar.id;
 r.travel.avatar.objectId='node:J0';r.bodies.avatar.positionBits=vectorToBits({u:200,v:30});
 r.waterlineSurvey=['INSPECT_WATERLINE_COUPLING','CHECK_WATERLINE_SUPPORT','REPORT_WATERLINE_COMPARISON']
   .map((type,i)=>({actorID,type,actionID:'survey-'+i,sequence:i+1}));
 function act(type,sequence){r.waterlineWork=advanceDocket(r,{characterId:actorID,type,payload:{caseId:DOCKET_ID},actionId:'case-'+sequence,logicalTime:sequence},true);}
 act('CREATE_SURVEY_DOCKET',4);act('TAKE_SURVEY_DOCKET',5);
 const clock={logicalTime:5,lastActionId:'case-5'};
 validateDocket(r,clock);
 const bad=structuredClone(r);bad.waterlineWork.records[0].origin[1].actionID='different-support';
 assert.throws(()=>validateDocket(bad,clock),/OWN_SURVEY/);
 r.travel.avatar.objectId='campaign:station';r.bodies.avatar.positionBits=vectorToBits({u:270,v:240});
 r.campaign.tokens.push('RESERVOIR_READY');
 r.campaign.records.push({interactionId:'SPEAK_CORVIN',actorID,sequence:6,actionID:'corvin'});
 const conversation={...r.campaign.records.at(-1),variant:'narrow-admission'};
 r.campaign.dialogueReceipts.push({...conversation,actorID:'unplayed-counterpart'});
 assert.deepEqual(docketOptions(r,true),[]);
 r.campaign.dialogueReceipts.push(conversation);
 assert.deepEqual(docketOptions(r,false),[]);
 assert.equal(docketOptions(r,true)[0].type,'ACKNOWLEDGE_WATERLINE_INSPECTION');
});

test('either survey-edition start upgrades without acquiring a docket',()=>{
 for(const startProfile of ['A','B']){
   const profile={startProfile};
   const old=createSurveyCampaignSession({...neutralTransferInputs(profile),matchId:'docket-'+startProfile});
   old.navigationUpdate({heading:'north',move:true,attack:false,defend:false});
   const replay=old.exportReplay();
   assert.deepEqual(openHollowSoulCampaign({...profile,replay}).exportReplay(),replay);
   const {session,receipt}=upgradeHollowSoulCampaign({...profile,replay});
   assert.equal(receipt.sourceReplayHash,replay.replayHash);
   assert.deepEqual(session.getAcceptedState().rules.waterlineSurvey,old.getAcceptedState().rules.waterlineSurvey);
   assert.deepEqual(session.getAcceptedState().rules.waterlineWork.records,[]);
   assert.deepEqual(old.exportReplay(),replay);
 }
});
