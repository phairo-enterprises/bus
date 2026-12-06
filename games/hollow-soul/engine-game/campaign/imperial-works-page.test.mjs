import test from 'node:test';
import assert from 'node:assert/strict';
import {openHollowSoulCampaign} from '../../campaign.mjs';
import {reachImperialJunction,reachImperialParking,reachImperialHall,reachImperialClue,moveImperialFixture as walk} from '../../experiments/object-local-motion/imperial-authority-test-fixture.mjs';

for(const approach of ['dispatch','recovery']){
  test(approach+' clue leads on foot to Davi and retains its evidence on reopen',()=>{
    const profile={workApproach:approach,matchId:'works-lead-'+approach};
    const game=openHollowSoulCampaign(profile);
    reachImperialJunction(game); reachImperialParking(game); reachImperialHall(game);
    const desk=game.getCampaignContent();
    assert.equal(desk.source,'MG01');
    assert.match(desk.lines[0].text,/can open/);
    walk(game,2,4);
    assert.match(game.getCampaignContent().lines[0].text,/public counter first/);
    assert.equal(game.getAcceptedState().rules.imperialStory.request,null);
    walk(game,-2,-4);
    const driver={...game,interact(type){
      const receipt=game.interact(type);
      const local=game.getCampaignContent();
      if(type==='REQUEST_IMPERIAL_WORK') assert.match(local.lines.at(-1).text,/Have this request checked/);
      if(type==='ACCEPT_IMPERIAL_ADMISSION'){
        assert.equal(local.source,'MG02');
        assert.match(local.lines[1].text,approach==='dispatch'?/records.*counter/:/report.*bench/);
      }
      return receipt;
    }};
    reachImperialClue(driver);
    const clue='INSPECT_IMPERIAL_CLUE', request='REQUEST_RETURN_WORKS';
    assert.equal(game.getCampaignContent(clue),null);
    assert.equal(game.getCampaignContent(request),null);
    game.interact(clue);
    const before=game.getAcceptedState().rules, history=game.getCampaignContent(clue);
    assert.deepEqual(history.lines,game.getImperialContent().lines);
    const local=game.getCampaignContent();
    assert.equal(local.source,approach==='dispatch'?'MG03A':'MG03B');
    assert.ok(local.route);
    assert.deepEqual(game.getAcceptedState().rules,before);
    const crossings=[];
    for(let n=0;n<500;n++){
      const route=game.getCampaignContent().route;
      assert.ok(route);
      if(route.heading) game.navigationUpdate({heading:route.heading,move:true,attack:false,defend:false});
      else if(route.contact){game.handoff(route.contact);crossings.push(route.contact);}
      else{assert.equal(route.command,request);game.interact(route.command);break;}
    }
    const state=game.getAcceptedState(), r=state.rules;
    const letter=approach==='dispatch'?'D':'R';
    assert.deepEqual(crossings,['imperial:'+letter+'0:to','imperial:'+letter+'0:from','works:E0:from','works:E0:to']);
    assert.equal(r.travel.avatar.objectId,'works:P0');
    assert.equal(r.returnWorks.request.knowledgeBranch,approach==='dispatch'?'dispatch-record':'recovery-report');
    assert.deepEqual(game.getCampaignContent().lines,game.getReturnWorksContent(request).lines);
    assert.equal(game.getCampaignContent().route,undefined);
    assert.deepEqual(r.coreTasks,before.coreTasks);
    assert.deepEqual(r.bodies.bike,before.bodies.bike);
    const reopened=openHollowSoulCampaign({...profile,replay:game.exportReplay()});
    assert.deepEqual(reopened.getAcceptedState(),state);
    assert.deepEqual(reopened.getCampaignContent(),game.getCampaignContent());
    assert.deepEqual(reopened.getCampaignContent(clue),history);
    console.log(approach,'Davi request reopened at',state.revision);
  });
}
