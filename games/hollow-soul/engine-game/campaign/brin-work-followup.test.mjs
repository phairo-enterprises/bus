import test from 'node:test';
import assert from 'node:assert/strict';
import {openHollowSoulCampaign} from '../../campaign.mjs';
import {
  reachImperialJunction, reachImperialParking, reachImperialHall, reachImperialClue,
  returnImperialBike, moveImperialFixture as walk
} from '../../experiments/object-local-motion/imperial-authority-test-fixture.mjs';

function visitBrin(game) {
  walk(game,4,0);
  game.handoff('starter:K10:from');
  walk(game,24,0);
  game.handoff('starter:K10:to');
  walk(game,4,0);
  game.interact('STORY_INTERACT',{payload:{interactionId:'ASK_BRIN'}});
}

for (const workApproach of ['dispatch','recovery']) {
  test(workApproach+' clue changes the next Brin conversation and survives reopen',()=>{
    const profile={workApproach,matchId:'brin-'+workApproach};
    const game=openHollowSoulCampaign(profile);
    reachImperialJunction(game);
    game.interact('DISMOUNT');
    visitBrin(game);
    const first=game.getCampaignContent('ASK_BRIN');
    assert.equal(first.presentationSource,undefined);
    walk(game,-4,0);
    game.handoff('starter:K10:to');
    walk(game,-24,0);
    game.handoff('starter:K10:from');
    walk(game,-4,0);
    game.interact('MOUNT');
    reachImperialParking(game);
    reachImperialHall(game);
    reachImperialClue(game);
    game.interact('INSPECT_IMPERIAL_CLUE');
    assert.deepEqual(game.getCampaignContent('ASK_BRIN'),first);
    returnImperialBike(game);
    walk(game,0,-6);
    game.handoff('imperial:W0:to');
    walk(game,0,-50);
    game.handoff('imperial:W0:from');
    walk(game,0,-8);
    const core=game.getCoreTaskSummary();
    visitBrin(game);
    const page=game.getCampaignContent('ASK_BRIN');
    assert.match(page.lines[0].text,workApproach==='dispatch'?/packing receipt/:/no current-setting result/);
    assert.deepEqual(game.getCampaignContent().lines.slice(0,4),page.lines);
    assert.deepEqual(game.getCoreTaskSummary(),core);
    const reopened=openHollowSoulCampaign({...profile,replay:game.exportReplay()});
    assert.deepEqual(reopened.getAcceptedState(),game.getAcceptedState());
    assert.deepEqual(reopened.getCampaignContent('ASK_BRIN'),page);
  });
}
