/** Reconstructed integration tests; not full continuation playthrough. */
import test from 'node:test';import assert from 'node:assert/strict';
import {createIntegratedCampaignSession} from './campaign-session.mjs';
import {createExperimentalLongRouteSession} from './long-route-session.mjs';
import {exampleLongRouteInputs} from './example-long-route-bindings.mjs';
import {integratedCampaignInputs} from '../../engine-game/campaign/integrated-bindings.mjs';
import {hashValue} from '../../engine-game/vendor/authority/state/hash-state.js';
const nav={heading:'north',move:true,attack:false,defend:false};
function retained(r){const {bindingHash,coreTasks,campaign,...rest}=r;return {...rest,occurrences:coreTasks.occurrences,ownership:coreTasks.story.ownership};}
test('integrated candidate physically moves original A/B starts using one journal and replays',()=>{
 for(const startProfile of ['A','B']){const inputs=integratedCampaignInputs({startProfile}),candidate=createIntegratedCampaignSession({...inputs,matchId:'integrated-'+startProfile}),source=createExperimentalLongRouteSession({...exampleLongRouteInputs({startProfile}),matchId:'source-'+startProfile}),initial=candidate.getAcceptedState();assert.deepEqual(retained(initial.rules),retained(source.getAcceptedState().rules));
  for(let i=0;i<4;i++){candidate.navigationUpdate(nav,{actionId:'nav-'+i});source.navigationUpdate(nav,{actionId:'nav-'+i});assert.deepEqual(retained(candidate.getAcceptedState().rules),retained(source.getAcceptedState().rules));}
  assert.notDeepEqual(candidate.getAcceptedState().rules.bodies.avatar.positionBits,initial.rules.bodies.avatar.positionBits);assert.equal(candidate.getAcceptedState().rules.campaign.records.length,0);assert.equal(candidate.getAcceptedState().rules.coreTasks.catalog.storyMilestones.length,4);
  const replay=candidate.exportReplay();assert.equal(replay.schema,'reconstructed-integrated-campaign-replay.v1');assert.equal(replay.actions.length,4);assert.deepEqual(createIntegratedCampaignSession({...inputs,matchId:'integrated-'+startProfile,replay}).getAcceptedState(),candidate.getAcceptedState());
 }
});
test('continuation cannot be offered or committed before actual source release; rejects atomically',()=>{
 const s=createIntegratedCampaignSession({...integratedCampaignInputs(),matchId:'integrated-reject'});assert(!s.getAvailableInteractions().some(i=>i.type==='CAMPAIGN_INTERACT'));
 const before=s.getAcceptedState();assert.throws(()=>s.interact('CAMPAIGN_INTERACT',{payload:{interactionId:'SECURE_ARCHIVE_RETURN'}}),/UNAVAILABLE/);assert.throws(()=>s.interact('CAMPAIGN_INTERACT',{payload:{interactionId:'SECURE_ARCHIVE_RETURN',teleport:true}}));assert.throws(()=>s.handoff('campaign:records-valve'));
 const foreign=s.navigationEnvelope(nav,{actionId:'foreign'});foreign.characterId='unplayed-counterpart';assert.throws(()=>s.submit(foreign));assert.deepEqual(s.getAcceptedState(),before);assert.equal(s.exportReplay().actions.length,0);
});
test('integrated journal preserves duplicate receipts and rejects changed retries or transplanted replays',()=>{
 const inputs=integratedCampaignInputs(),s=createIntegratedCampaignSession({...inputs,matchId:'integrated-idempotent'}),a=s.navigationEnvelope(nav,{actionId:'once'}),receipt=s.submit(a),before=s.getAcceptedState();assert.deepEqual(s.submit(a),receipt);assert.equal(s.exportReplay().actions.length,1);assert.throws(()=>s.submit({...a,payload:{...nav,move:false}}));assert.deepEqual(s.getAcceptedState(),before);
 const bad=s.exportReplay();bad.actions[0].action.type='CAMPAIGN_INTERACT';bad.actions[0].action.payload={interactionId:'SECURE_ARCHIVE_RETURN'};const {replayHash,...body}=bad;bad.replayHash=hashValue(body);assert.throws(()=>createIntegratedCampaignSession({...inputs,matchId:'integrated-idempotent',replay:bad}));
 const original=createExperimentalLongRouteSession({...exampleLongRouteInputs(),matchId:'integrated-idempotent'}).exportReplay();assert.throws(()=>createIntegratedCampaignSession({...inputs,matchId:'integrated-idempotent',replay:original}),/REPLAY_PROFILE/);
});
