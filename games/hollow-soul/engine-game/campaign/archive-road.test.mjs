import test from 'node:test';
import assert from 'node:assert/strict';
import {openHollowSoulCampaign} from '../../campaign.mjs';
import {completeFinalRelease} from '../../experiments/object-local-motion/final-release-authority-test-fixture.mjs';
import {moveReturnWorksFixture as walk} from '../../experiments/object-local-motion/return-repair-authority-test-fixture.mjs';

test('Old Service Road leads from the released control to the records, discharge, Nell, the isolated sample and Corvin',()=>{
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
  assert.match(game.getCampaignContent().route.destination,/public inlet/);
  reopen();
  const sampleActions=[];
  const idle=()=>game.navigationUpdate({heading:null,move:false,attack:false,defend:false});
  for(let i=0;i<60;i++){
    const {route}=game.getCampaignContent();
    const p=game.getAcceptedBodies().avatar.position;
    assert.ok(route,JSON.stringify([rules().travel.avatar.objectId,p,sampleActions]));
    if(route.heading){
      const axis=['east','west'].includes(route.heading)?'u':'v';
      const delta=route.target[axis]-p[axis];
      assert.equal(delta>0,['east','north'].includes(route.heading));
      walk(game,axis==='u'?delta:0,axis==='v'?delta:0);
    }else if(route.contact) game.handoff(route.contact);
    else if(route.waitUpdates){
      assert.equal(route.waitUpdates,8);
      for(let n=0;n<4;n++) idle();
      assert.equal(game.getCampaignContent().route.waitUpdates,4);
      assert.equal(rules().campaign.tokens.includes('RESERVOIR_READY'),false);
      reopen();
      for(let n=0;n<4;n++) idle();
    }else{
      const id=route.interactionId??route.command;
      sampleActions.push(id);
      game.interact(route.command,route.interactionId?{payload:{interactionId:id}}:{});
      if(id==='PICKUP_SAMPLE_CARTRIDGE') assert.equal(rules().sampleFixture.holder,rules().bodies.avatar.id);
      if(id==='OBSERVE_SAMPLE_MARK') assert.equal(rules().campaign.tokens.includes('RESERVOIR_READY'),false);
      if(id==='SPEAK_CORVIN') break;
    }
  }
  assert.deepEqual(sampleActions,['INSPECT_PUBLIC_INLET','ISOLATE_SAMPLE_LOOP','PICKUP_SAMPLE_CARTRIDGE',
    'SEAT_SAMPLE_CARTRIDGE','OPEN_SAMPLE_VALVE','OBSERVE_SAMPLE_MARK','TEST_SAFE_SAMPLE','SPEAK_CORVIN']);
  assert.equal(rules().sampleFixture.source,8);
  assert.equal(rules().sampleFixture.level,8);
  assert.equal(game.getCampaignContent('SPEAK_CORVIN').variant,'records-corroborated');
  assert.deepEqual(rules().bodies.bike,bike);
  assert.match(game.getCampaignContent().route.destination,/public-feed gallery/);
  reopen();
});
