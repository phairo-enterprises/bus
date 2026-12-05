import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {hashValue} from './engine-game/vendor/authority/state/hash-state.js';
import {openHollowSoulCampaign} from './campaign.mjs';
import {moveReturnWorksFixture} from './experiments/object-local-motion/return-repair-authority-test-fixture.mjs';

const path=process.argv[2], original=readFileSync(path,'utf8');
const {replayHash,...source}=JSON.parse(original);
assert.equal(hashValue(source),replayHash);
const profile={startProfile:'A',soulRole:'hollow',workApproach:'dispatch'};
let game=openHollowSoulCampaign({...profile,matchId:source.matchId});
const {id,version}=game.getAcceptedState().ruleset;
const rules=()=>game.getAcceptedState().rules;
const [create,take,leave,read,ack]=['CREATE_SURVEY_DOCKET','TAKE_SURVEY_DOCKET','LEAVE_SURVEY_DOCKET','READ_SURVEY_DOCKET','ACKNOWLEDGE_WATERLINE_INSPECTION'];
function walk(u,v){const p=game.getAcceptedBodies().avatar.position;moveReturnWorksFixture(game,u-p.u,v-p.v);}
function use(type){assert.ok(game.getAvailableInteractions().find(a=>a.type===type)?.label);game.interact(type);}
function reject(type){const before=game.getAcceptedState();assert.throws(()=>game.interact(type));assert.deepEqual(game.getAcceptedState(),before);}
function reopen(){
 const before=game.getAcceptedState(),page=game.getCampaignContent();
 game=openHollowSoulCampaign({...profile,replay:JSON.parse(JSON.stringify(game.exportReplay()))});
 assert.deepEqual(game.getAcceptedState(),before);
 assert.deepEqual(game.getCampaignContent(),page);
}
let visited=false, delivered=false;
for(const {action} of source.actions){
 const rev=game.getAcceptedState().revision;
 game.submit({...action,rulesetId:id,rulesetVersion:version,logicalTime:rev+1,expectedRevision:rev});
 if (!visited && action.type==='COLLECT_PACKET' && rules().travel.avatar.objectId==='node:J0'){
   visited=true;
   const p=game.getAcceptedBodies().avatar.position;
   const entryYaw=rules().combat.yawBits;
   // Reserve a distinct ID range for the added actions, leaving every source
   // action ID available when the original route resumes.
   game.navigationUpdate({heading:null,move:false,attack:false,defend:false},{actionId:source.matchId+':long-route:30000'});
   walk(200,30);reject(create);game.interact('STORY_INTERACT',{payload:{interactionId:'ASK_TOVAN'}});
   use('INSPECT_WATERLINE_COUPLING');walk(196,30);use('CHECK_WATERLINE_SUPPORT');walk(200,30);
   reject(create);use('REPORT_WATERLINE_COMPARISON');use(create);use(read);use(take);reject(read);
   walk(196,30);use(leave);reopen();
   walk(200,30);reject(take);walk(196,30);use(read);use(take);reject(ack);
   assert.deepEqual(rules().waterlineWork.origin.map(entry=>entry.actionID),rules().waterlineSurvey.map(entry=>entry.actionID));
   console.log('Recovered signed docket at support',game.getAcceptedState().revision);
   walk(p.u,p.v);
   // Restore the north-facing entry pose so the original route spends the
   // same number of its next navigation inputs turning toward the bike.
   for(let i=0;rules().combat.yawBits!==entryYaw && i<20;i++){
     game.navigationUpdate({heading:'north',move:false,attack:false,defend:false});
   }
   assert.equal(rules().combat.yawBits,entryYaw);
 }
 if(action.payload?.interactionId==='SPEAK_CORVIN'){
   const credit=rules().coreTasks;
   use(ack);reject(ack);
   const w=rules().waterlineWork;
   assert.equal(w.acknowledgmentReceipt.corvinCause.actionID,action.actionId);
   assert.deepEqual(w.acknowledgmentReceipt.origin,w.origin);
   assert.deepEqual(rules().coreTasks,credit);
   assert.match(game.getCampaignContent().lines.at(-1).text,/does not assign a crew/);
   assert.match(game.getCampaignContent(read).lines[0].text,/No acknowledgment/);
   console.log('Corvin acknowledged request',game.getAcceptedState().revision);
   reopen();delivered=true;break;
 }
}
assert.ok(visited && delivered);
assert.equal(readFileSync(path,'utf8'),original);
console.log('Reopened with Corvin’s acknowledgment and all three original survey actions.');
