import test from 'node:test';
import assert from 'node:assert/strict';
import {openHollowSoulCampaign} from '../../campaign.mjs';
import {moveImperialFixture,rideImperialFixture} from '../../experiments/object-local-motion/imperial-authority-test-fixture.mjs';

for (const startProfile of ['A','B']) {
  test(startProfile+' remembers Tovan’s first directions after a second conversation',()=>{
    const profile={startProfile,matchId:'tovan-meeting-'+startProfile};
    const game=openHollowSoulCampaign(profile);
    const along=(distance,move=moveImperialFixture)=>{
      if(startProfile==='A') move(game,0,distance);
      else move(game,-distance,0);
    };
    const cross=end=>game.handoff('starter:'+startProfile+end);
    assert.deepEqual(game.getRegionalJournal(),[]);
    along(4); cross('01:from'); along(24); cross('01:to');
    along(8); cross('12:from'); along(24); cross('12:to');
    along(4); game.interact('MOUNT');
    along(4,rideImperialFixture); cross('W:from');
    along(52,rideImperialFixture); cross('W:to');
    along(8,rideImperialFixture); game.interact('DISMOUNT');
    const ask=()=>game.interact('STORY_INTERACT',{payload:{interactionId:'ASK_TOVAN'}});
    const core=game.getCoreTaskSummary();
    ask();
    const first=game.getCampaignContent('ASK_TOVAN');
    assert.match(first.lines[0].text,/one hand on the vibrating pipe/);
    assert.deepEqual(first.lines.slice(1),game.getSceneContent().lines);
    ask();
    const before=game.getAcceptedState();
    const entries=game.getRegionalJournal();
    assert.deepEqual(entries.map(row=>row.variant),['first','revisit']);
    assert.deepEqual(entries[0].lines,first.lines);
    assert.deepEqual(entries[1].lines,game.getSceneContent().lines);
    assert.deepEqual(game.getCoreTaskSummary(),core);
    assert.deepEqual(game.getAcceptedState(),before);
    const reopened=openHollowSoulCampaign({...profile,replay:game.exportReplay()});
    assert.deepEqual(reopened.getRegionalJournal(),entries);
    assert.deepEqual(reopened.getAcceptedState(),before);
  });
}
