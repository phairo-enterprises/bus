import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {openHollowSoulCampaign} from './campaign.mjs';
import {hashValue} from './engine-game/vendor/authority/state/hash-state.js';
import {moveReturnWorksFixture} from './experiments/object-local-motion/return-repair-authority-test-fixture.mjs';

const path=process.argv[2], input=readFileSync(path,'utf8');
const {replayHash,...journal}=JSON.parse(input);
assert.equal(hashValue(journal),replayHash);
const profile={startProfile:'A',soulRole:'hollow',workApproach:'dispatch'};
let game=openHollowSoulCampaign({...profile,matchId:journal.matchId});
const {id,version}=game.getAcceptedState().ruleset;
for(const {action} of journal.actions) {
  game.submit({...action,rulesetId:id,rulesetVersion:version});
  if(action.type==='DISMOUNT' && game.getAcceptedState().rules.travel.avatar.objectId==='node:J0') break;
}
const [coupling,support,report]=['INSPECT_WATERLINE_COUPLING','CHECK_WATERLINE_SUPPORT','REPORT_WATERLINE_COMPARISON'];
const rules=()=>game.getAcceptedState().rules;
const walk=(u,v)=>{const p=game.getAcceptedBodies().avatar.position;moveReturnWorksFixture(game,u-p.u,v-p.v);};
function reject(type){
  const before=game.getAcceptedState();
  assert.equal(game.getAvailableInteractions().find(o=>o.type===type),undefined);
  assert.throws(()=>game.interact(type));
  assert.deepEqual(game.getAcceptedState(),before);
}
function use(type){
  assert.ok(game.getAvailableInteractions().find(o=>o.type===type)?.label);
  game.interact(type);
  assert.equal(game.getCampaignContent().variant,type);
  console.log(type,game.getAcceptedState().revision);
}
function reopen(){
  const replay=game.exportReplay(),before=game.getAcceptedState(),page=game.getCampaignContent();
  game=openHollowSoulCampaign({...profile,replay:JSON.parse(JSON.stringify(replay))});
  assert.deepEqual(game.getAcceptedState(),before);
  assert.deepEqual(game.getCampaignContent(),page);
}
assert.equal(rules().travel.avatar.objectId,'node:J0');
walk(200,30);
const credit=rules().coreTasks;
reject(coupling);
game.interact('STORY_INTERACT',{payload:{interactionId:'ASK_TOVAN'}});
reject(report); use(coupling); reject(support);
assert.match(game.getCampaignContent().lines.at(-1).text,/west/);
assert.equal(game.getCampaignContent(coupling).lines.length,1);
walk(196,30); use(support);
reopen(); reject(report);
assert.match(game.getCampaignContent().lines.at(-1).text,/east/);
walk(200,30); use(report); reject(coupling); reject(report);
assert.match(game.getCampaignContent().lines[0].text,/not found the cause/);
assert.deepEqual(rules().waterlineSurvey.map(e=>e.type),[coupling,support,report]);
assert.ok(rules().waterlineSurvey.every(e=>e.actorID===rules().bodies.avatar.id));
assert.equal(game.getCampaignContent(coupling).variant,coupling);
reopen();
assert.deepEqual(rules().coreTasks,credit);
assert.equal(readFileSync(path,'utf8'),input);
console.log('Reopened the Waterline comparison',game.getAcceptedState().revision);
