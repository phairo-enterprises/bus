import test from 'node:test';
import assert from 'node:assert/strict';
import {openHollowSoulCampaign} from '../../campaign.mjs';

for(const startProfile of ['A','B']){
  test('Follow the '+startProfile+' course, compare repeat finishes and reopen',()=>{
    const profile={startProfile,matchId:'foot-course-'+startProfile};
    let game=openHollowSoulCampaign(profile);
    const idle=()=>game.navigationUpdate({heading:null,move:false,attack:false,defend:false});
    const reopen=()=>{
      const before=game.getAcceptedState(),page=game.getCampaignContent();
      game=openHollowSoulCampaign({...profile,replay:game.exportReplay()});
      assert.deepEqual(game.getAcceptedState(),before);
      assert.deepEqual(game.getCampaignContent(),page);
    };
    const bike=game.getAcceptedState().rules.bodies.bike;
    const outcomes=[];
    for(const pad of [20,0,0,40]){
      game.interact('BEGIN_COURSE');
      for(let i=0;i<pad;i++) idle();
      const crossings=[],commands=[];
      for(let n=0;n<400;n++){
        const {route}=game.getCampaignContent();
        if(route.heading) game.navigationUpdate({heading:route.heading,move:true,attack:false,defend:false});
        else if(route.contact){game.handoff(route.contact);crossings.push(route.contact);}
        else {
          game.interact(route.command);
          commands.push(route.command);
          if(route.command==='FINISH_COURSE') break;
          if(!outcomes.length)reopen();
        }
      }
      assert.deepEqual(commands,['CHECK_COURSE_MARKER','FINISH_COURSE']);
      assert.deepEqual(crossings,['from','to','to','from'].map(end=>'starter:'+startProfile+'01:'+end));
      const page=game.getCampaignContent();
      assert.equal(page.outcome,game.getLaneTrialSummary().lastAttempt.benchmarkOutcome);
      outcomes.push(page.outcome);
    }
    assert.deepEqual(outcomes,['established','faster','equal','slower']);
    assert.deepEqual(game.getAcceptedState().rules.bodies.bike,bike);
    const credit=game.getAcceptedState().rules.coreTasks;
    assert.equal(credit.hollow.tasks.find(t=>t.taskID==='racing').count,4);
    reopen();
    game.interact('BEGIN_COURSE');game.interact('CANCEL_COURSE');
    assert.match(game.getCampaignContent().lines[0].text,/walk back/);
    assert.deepEqual(game.getAcceptedState().rules.coreTasks,credit);
  });
}
