import test from 'node:test';
import assert from 'node:assert/strict';
import {openHollowSoulCampaign} from '../../campaign.mjs';
import {reachImperialJunction, moveImperialFixture as walk,
  rideImperialFixture, recoverImperialFixture} from '../../experiments/object-local-motion/imperial-authority-test-fixture.mjs';

test('Meet Brin in Kilnreach and bring the Measure Gate referral back to the counter',()=>{
  const profile={startProfile:'A',matchId:'counter-road-return'};
  const game=openHollowSoulCampaign(profile);
  const ask=interactionId=>game.interact('STORY_INTERACT',{payload:{interactionId}});
  ask('ASK_COUNTER');
  ask('ASK_COUNTER');
  const beforeTrip=game.getCampaignContent('ASK_COUNTER');
  assert.equal(beforeTrip.presentationSource,undefined);
  reachImperialJunction(game);
  game.interact('DISMOUNT');
  walk(game,4,0); game.handoff('starter:K10:from');
  walk(game,24,0); game.handoff('starter:K10:to');
  walk(game,4,0); ask('ASK_BRIN');
  assert.deepEqual(game.getCampaignContent('ASK_COUNTER'),beforeTrip);
  walk(game,-4,0); game.handoff('starter:K10:to');
  walk(game,-24,0); game.handoff('starter:K10:from');
  walk(game,-4,0); game.interact('MOUNT');

  const rideTo=(v,contact)=>{
    rideImperialFixture(game,0,v-game.getAcceptedBodies().avatar.position.v);
    if(contact){
      if(game.getAcceptedState().rules.resource.units===0) recoverImperialFixture(game);
      game.handoff(contact);
    }
  };
  rideTo(118,'G1R:to'); rideTo(38,'G1R:from');
  rideTo(22,'starter:AW:to'); rideTo(-30,'starter:AW:from');
  rideTo(-34); game.interact('DISMOUNT');
  walk(game,0,-4); game.handoff('starter:A12:to');
  walk(game,0,-24); game.handoff('starter:A12:from');
  walk(game,0,-8); game.handoff('starter:A01:to');
  walk(game,0,-24); game.handoff('starter:A01:from');
  walk(game,0,-4);
  const core=game.getCoreTaskSummary();
  ask('ASK_COUNTER');
  const page=game.getCampaignContent('ASK_COUNTER');
  assert.match(page.lines[0].text,/find Brin/);
  assert.match(page.lines[1].text,/Measure Gate/);
  assert.deepEqual(game.getCampaignContent().lines.slice(0,5),page.lines);
  assert.deepEqual(game.getCoreTaskSummary(),core);
  const reopened=openHollowSoulCampaign({...profile,replay:game.exportReplay()});
  assert.deepEqual(reopened.getAcceptedState(),game.getAcceptedState());
  assert.deepEqual(reopened.getCampaignContent('ASK_COUNTER'),page);
});

test('Discussing a work-floor document with Brin does not establish that Brin gave directions',async()=>{
  const {presentCounterRoadReturn}=await import('./counter-road-return.mjs');
  const record=(interactionId,objectId,sequence)=>({actorID:'hero',interactionId,objectId,
    sequence,actionID:'scene-'+sequence,variant:'first'});
  const intro=record('ASK_COUNTER','starter:A0',1);
  const brin=record('ASK_BRIN','starter:K0',3);
  const counter=record('ASK_COUNTER','starter:A0',4);
  const clue={actorID:'hero',actionID:'read',sequence:2};
  const rules={bodies:{avatar:{id:'hero'}},regionalStory:{records:[intro,brin,counter]},
    imperialStory:{actorID:'hero',clue,workApproach:'dispatch',
      records:[{...clue,type:'INSPECT_IMPERIAL_CLUE',workApproach:'dispatch'}]}};
  assert.equal(presentCounterRoadReturn(rules,counter),counter);
});
