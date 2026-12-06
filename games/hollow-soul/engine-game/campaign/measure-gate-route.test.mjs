import test from 'node:test';
import assert from 'node:assert/strict';
import {openHollowSoulCampaign} from '../../campaign.mjs';
import {reachImperialJunction,moveImperialFixture as walk} from '../../experiments/object-local-motion/imperial-authority-test-fixture.mjs';

for(const [startProfile,workApproach] of [['A','dispatch'],['B','recovery']]){
  test(startProfile+' follows the Kilnreach notice to the '+workApproach+' clue',()=>{
    const profile={startProfile,workApproach,matchId:'notice-'+startProfile};
    let game=openHollowSoulCampaign(profile);
    const rules=()=>game.getAcceptedState().rules;
    const reopen=()=>{
      const before=game.getAcceptedState(),page=game.getCampaignContent();
      const saved=JSON.stringify(game.exportReplay());
      game=openHollowSoulCampaign({...profile,replay:JSON.parse(saved)});
      assert.deepEqual(game.getAcceptedState(),before);
      assert.deepEqual(game.getCampaignContent(),page);
      assert.equal(JSON.stringify(game.exportReplay()),saved);
    };
    reachImperialJunction(game);
    game.interact('DISMOUNT');
    const bike=rules().bodies.bike,core=rules().coreTasks;
    walk(game,4,0); game.handoff('starter:K10:from');
    walk(game,24,0); game.handoff('starter:K10:to');
    walk(game,4,0);
    const ask=interactionId=>game.interact('STORY_INTERACT',{payload:{interactionId}});
    ask('ASK_BRIN');
    walk(game,2,2);
    ask('READ_KILNREACH_BOARD');
    const notice=game.getCampaignContent('READ_KILNREACH_BOARD');
    assert.equal(notice.route,undefined);
    assert.equal(rules().imperialStory.request,null);
    const actions=[],doors=[];
    for(let i=0;i<45 && !rules().imperialStory.clue;i++){
      const {route}=game.getCampaignContent();
      const p=game.getAcceptedBodies().avatar.position;
      assert.ok(route,JSON.stringify([rules().travel.avatar,p,actions,doors]));
      if(route.heading){
        const k=['north','south'].includes(route.heading)?'v':'u';
        const d=route.target[k]-p[k];
        assert.equal(d>0,['north','east'].includes(route.heading));
        walk(game,k==='u'?d:0,k==='v'?d:0);
      }else if(route.contact){
        game.handoff(route.contact);
        doors.push(route.contact);
      }else{
        actions.push(route.command);
        game.interact(route.command);
        if(actions.length===1){
          assert.equal(rules().imperialStory.admission,null);
          reopen();
        }
      }
    }
    assert.deepEqual(actions,['REQUEST_IMPERIAL_WORK','ACCEPT_IMPERIAL_ADMISSION','INSPECT_IMPERIAL_CLUE']);
    const path=workApproach==='dispatch'?'imperial:D0':'imperial:R0';
    assert.deepEqual(doors,['starter:K10:to','starter:K10:from','imperial:W0:from','imperial:W0:to',
      'imperial:F0:from','imperial:F0:to',path+':from',path+':to']);
    assert.equal(rules().imperialStory.clue.actorID,rules().bodies.avatar.id);
    assert.deepEqual(game.getCampaignContent('READ_KILNREACH_BOARD'),notice);
    assert.match(game.getCampaignContent().route.destination,/Davi/);
    assert.deepEqual(rules().bodies.bike,bike);
    assert.deepEqual(rules().coreTasks,core);
    reopen();
  });
}
