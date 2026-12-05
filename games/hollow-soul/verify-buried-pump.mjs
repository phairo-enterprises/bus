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
const steps=['INTERRUPT_FEED','STABILIZE_REGULATOR','RELEASE_GATE'];
const scenes=[];
for(const {action} of journal.actions){
  if(steps.includes(action.type)){
    assert.equal(game.getCampaignContent(action.type),null);
    if(action.type===steps[0]){
      const lines=game.getCampaignContent().lines;
      assert.ok(lines.some(l=>l.speaker==='PLATE' && l.text==='Release return before gate lift.'));
    }
  }
  game.submit({...action,rulesetId:ruleset.id,rulesetVersion:ruleset.version});
  if(!steps.includes(action.type)) continue;
  const scene=game.getCampaignContent(action.type);
  assert.equal(scene.actorID,action.characterId);
  assert.equal(scene.actionID,action.actionId);
  assert.equal(scene.interactionId,steps[scenes.length]);
  assert.deepEqual(scene.lines,game.getCampaignContent().lines.filter(l=>l.speaker!=='PLATE' && l.speaker!=='ROUTE'));
  scenes.push(scene);
  assert.equal(game.getAcceptedState().rules.storyEvidence.includes('E1'),scenes.length===3);
  if(scenes.length===3)break;
}
assert.equal(scenes.length,3);
assert.match(game.getCampaignContent().lines.at(-1).text,/parked bike/);
const state=game.getAcceptedState();
assert.throws(()=>game.interact('RELEASE_GATE'));
assert.deepEqual(game.getAcceptedState(),state);
const reopened=openHollowSoulCampaign({...profile,replay:game.exportReplay()});
assert.deepEqual(reopened.getAcceptedState(),state);
assert.deepEqual(reopened.getCampaignContent(),game.getCampaignContent());
for(const scene of scenes) assert.deepEqual(reopened.getCampaignContent(scene.interactionId),scene);
assert.equal(readFileSync(process.argv[2],'utf8'),source);
console.log('Pump scenes earned at',scenes.map(s=>s.sequence),'and reopened at',state.revision);
