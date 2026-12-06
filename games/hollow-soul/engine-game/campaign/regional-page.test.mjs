import test from 'node:test';
import assert from 'node:assert/strict';
import {openHollowSoulCampaign} from '../../campaign.mjs';
import {moveReturnWorksFixture as walk} from '../../experiments/object-local-motion/return-repair-authority-test-fixture.mjs';

const routes = [
  {start:'A', opening:'ASK_COUNTER', entry:'ASK_SELLA', result:'restored', machine:'sluice',
    steps:['RELIEVE_SLUICE_LOAD','CLEAR_SLUICE_JAM','INSPECT_SLUICE_RESULT','ASK_SELLA']},
  {start:'B', opening:'READ_INTAKE_MARK', entry:'INSPECT_INTAKE_MOUNT', result:'proven', machine:'intake',
    steps:['SEAT_INTAKE_TEST','RUN_INTAKE_TEST','INSPECT_INTAKE_RESULT']}
];

for (const {start, opening, entry, machine, result, steps} of routes) {
  test('Start ' + start + ' can follow the workshop directions and reopen the result', () => {
    const profile = {startProfile:start, matchId:'regional-page-' + start};
    let game = openHollowSoulCampaign(profile);
    const rules = () => game.getAcceptedState().rules;
    const credit = rules().coreTasks;
    const speak = id => game.interact('STORY_INTERACT', {payload:{interactionId:id}});
    function reopen() {
      const saved = JSON.stringify(game.exportReplay());
      const state = game.getAcceptedState(), page = game.getCampaignContent();
      const journal = game.getRegionalJournal();
      game = openHollowSoulCampaign({...profile, replay:JSON.parse(saved)});
      assert.deepEqual(game.getAcceptedState(), state);
      assert.deepEqual(game.getRegionalJournal(),journal);
      assert.deepEqual(game.getCampaignContent(), page);
      assert.equal(JSON.stringify(game.exportReplay()), saved);
    }
    assert.equal(game.getCampaignContent(), null);
    assert.equal(game.getCampaignContent(opening), null);
    speak(opening);
    const openingPage = game.getCampaignContent();
    assert.deepEqual(openingPage, game.getSceneContent());
    assert.equal(openingPage.variant, 'first');
    assert.equal(openingPage.actorID, rules().bodies.avatar.id);

    const lane = (distance) => start === 'A' ? walk(game,0,distance) : walk(game,-distance,0);
    const stair = (distance) => start === 'A' ? walk(game,-distance,0) : walk(game,0,distance);
    lane(4); game.handoff('starter:' + start + '01:from');
    lane(24); game.handoff('starter:' + start + '01:to'); lane(4);
    stair(4); game.handoff('starter:' + start + '13:from');
    stair(start === 'A' ? 24 : 20); game.handoff('starter:' + start + '13:to');
    assert.equal(game.getCampaignContent().route, undefined);
    const intake=()=>game.getCampaignContent().lines.filter(line=>line.speaker==='INTAKE').map(line=>line.text).join(' ');
    if(start==='B') assert.match(intake(),/cradle is empty/);
    const sluice=()=>game.getCampaignContent().lines.filter(line=>line.speaker==='SLUICE').map(line=>line.text).join(' ');
    if(start==='A') assert.match(sluice(),/wheel is jammed/);
    speak(entry);
    for (const [i, expected] of steps.entries()) {
      let used = false;
      for (let n = 0; n < 64; n++) {
        const {route} = game.getCampaignContent();
        assert.ok(route);
        if (route.interactionId) {
          assert.equal(route.command, 'STORY_INTERACT');
          assert.equal(route.interactionId, expected);
          game.interact(route.command,{payload:{interactionId:route.interactionId}});
          used = true;
          break;
        }
        assert.ok(['north','south','east','west'].includes(route.heading));
        game.navigationUpdate({heading:route.heading, move:true, attack:false, defend:false});
      }
      assert.ok(used, expected);
      const page = game.getCampaignContent(expected);
      assert.equal(page.sequence, game.getAcceptedState().logicalTime);
      assert.equal(page.route, undefined);
      assert.deepEqual(page.lines, game.getSceneContent().lines);
      if(start==='B'){
        assert.match(intake(),[/test has not run/,/needs inspection/,/working assembly stays installed/][i]);
        assert.ok(page.lines.every(line=>line.speaker!=='INTAKE'));
      }
      if(start==='A'){
        assert.match(sluice(),[/jam is loose/,/Inspect the turning wheel/,/old fitting carries/,/old fitting carries/][i]);
        assert.ok(page.lines.every(line=>line.speaker!=='SLUICE'));
      }
      if (i === 0) reopen();
    }
    assert.equal(rules().regionalStory.mechanisms[machine], result);
    {
      reopen();
      const laneId='starter:'+start+'1';
      const crossings=[];
      for(let n=0;n<100 && rules().travel.avatar.objectId!==laneId;n++){
        const {route}=game.getCampaignContent();
        assert.ok(route);
        if(route.contact){
          game.handoff(route.contact);
          crossings.push(route.contact);
          assert.equal(intake()+sluice(),'');
          if(crossings.length===1) reopen();
        }else{
          game.navigationUpdate({heading:route.heading,move:true,attack:false,defend:false});
        }
      }
      assert.deepEqual(crossings,['starter:'+start+'13:to','starter:'+start+'13:from']);
      assert.equal(rules().travel.avatar.objectId,laneId);
    }
    assert.equal(game.getCampaignContent().route, undefined);
    if (start === 'A') assert.equal(game.getCampaignContent().variant, 'restored');
    const journal=game.getRegionalJournal();
    assert.deepEqual(journal.map(row=>row.interactionId),[opening,entry,...steps]);
    if(start==='A'){
      const visits=journal.filter(row=>row.interactionId==='ASK_SELLA');
      assert.match(visits[0].lines.map(line=>line.text).join(' '),/new fitting will not seat/);
      assert.match(visits[1].lines[0].text,/old fitting holds/);
    }
    assert.deepEqual(game.getCampaignContent(opening), openingPage);
    assert.deepEqual(rules().coreTasks, credit);
    assert.deepEqual(rules().regionalStory.facts.find(a => a.actorID === 'unplayed-counterpart').known, []);
    reopen();
  });
}
