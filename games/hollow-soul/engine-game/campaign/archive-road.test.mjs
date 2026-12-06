import test from 'node:test';
import assert from 'node:assert/strict';
import {openHollowSoulCampaign} from '../../campaign.mjs';
import {completeFinalRelease} from '../../experiments/object-local-motion/final-release-authority-test-fixture.mjs';
import {moveReturnWorksFixture as walk} from '../../experiments/object-local-motion/return-repair-authority-test-fixture.mjs';

test('Old Service Road leads from the released control to the records, discharge and Nell',()=>{
  const profile={matchId:'archive-walk',startProfile:'A',soulRole:'hollow',workApproach:'dispatch'};
  let game=openHollowSoulCampaign(profile);
  completeFinalRelease(game);
  const rules=()=>game.getAcceptedState().rules;
  const bike=rules().bodies.bike,release=rules().finalRelease.record;
  const credit=rules().coreTasks.story.ownership.length;
  const actions=[],doors=[];
  function reopen(){
    const state=game.getAcceptedState(),page=game.getCampaignContent();
    const save=JSON.stringify(game.exportReplay());
    game=openHollowSoulCampaign({...profile,replay:JSON.parse(save)});
    assert.deepEqual(game.getAcceptedState(),state);
    assert.deepEqual(game.getCampaignContent(),page);
    assert.equal(JSON.stringify(game.exportReplay()),save);
  }
  for(let i=0;i<100;i++){
    const {route}=game.getCampaignContent();
    const p=game.getAcceptedBodies().avatar.position;
    assert.ok(route,JSON.stringify([rules().travel.avatar.objectId,p,actions,doors]));
    if(route.heading){
      const k=['east','west'].includes(route.heading)?'u':'v';
      const d=route.target[k]-p[k];
      assert.equal(d>0,['north','east'].includes(route.heading));
      walk(game,k==='u'?d:0,k==='v'?d:0);
    }else if(route.contact){
      doors.push(route.contact);
      game.handoff(route.contact);
    }else{
      const id=route.interactionId??route.command;
      actions.push(id);
      game.interact(route.command,route.interactionId?{payload:{interactionId:id}}:{});
      assert.equal(game.getCampaignContent(id).route,undefined);
      if(id==='READ_ARCHIVE_NOTICE') assert.equal(rules().finalRelease.notice.releaseActionID,release.actionID);
      if(id==='READ_ARCHIVE_CANCELLATION'){
        assert.equal(rules().coreTasks.story.ownership.length,credit);
        assert.ok(game.getArchiveInvestigationLeads().every(l=>!l.mandatory));
        reopen();
      }
      if(id==='SPEAK_NELL') break;
    }
  }
  assert.deepEqual(actions,['READ_ARCHIVE_NOTICE','READ_ARCHIVE_CANCELLATION','SECURE_ARCHIVE_RETURN','RELEASE_ARCHIVE_DISCHARGE','SPEAK_NELL']);
  assert.ok(doors.includes('old-service:entry'));
  assert.ok(doors.includes('campaign:towpath-highfold'));
  assert.equal(rules().campaign.tokens.includes('RESERVOIR_APPROACH_OPEN'),true);
  assert.deepEqual(rules().finalRelease.record,release);
  assert.deepEqual(rules().bodies.bike,bike);
  assert.equal(rules().serviceRoute.feedHeld,true);
  assert.deepEqual(game.getArchiveInvestigationLeads().map(l=>l.status),['followed-up','optional-lead']);
  assert.equal(game.getCampaignContent().route,undefined);
  reopen();
});
