import test from 'node:test';
import assert from 'node:assert/strict';
import {openHollowSoulCampaign} from '../../campaign.mjs';
import {moveImperialFixture as move} from '../../experiments/object-local-motion/imperial-authority-test-fixture.mjs';

for (const startProfile of ['A','B']) test(startProfile+' marker to Tovan with physical packet recovery',()=>{
  const profile={startProfile,matchId:'outside-'+startProfile};
  let game=openHollowSoulCampaign(profile);
  const rules=()=>game.getAcceptedState().rules;
  const along=n=>startProfile==='A'?move(game,0,n):move(game,-n,0);
  const cross=end=>game.handoff('starter:'+startProfile+end);
  along(4); cross('01:from'); along(24); cross('01:to');
  along(8); cross('12:from'); along(24); cross('12:to'); along(4);
  const marker='READ_WATERLINE_MARKER_'+startProfile;
  game.interact('STORY_INTERACT',{payload:{interactionId:marker}});
  const historical=game.getCampaignContent(marker);
  const core=rules().coreTasks;
  function reopen(){
    const before=game.getAcceptedState(), page=game.getCampaignContent();
    const save=JSON.stringify(game.exportReplay());
    game=openHollowSoulCampaign({...profile,replay:JSON.parse(save)});
    assert.deepEqual(game.getAcceptedState(),before);
    assert.deepEqual(game.getCampaignContent(),page);
    assert.equal(JSON.stringify(game.exportReplay()),save);
  }
  let packets=0, bike;
  for(let n=0;n<90;n++){
    const route=game.getCampaignContent().route;
    assert.ok(route,JSON.stringify([rules().travel,game.getAcceptedBodies(),rules().activeEpisode]));
    if(route.heading){
      const p=game.getAcceptedBodies().avatar.position;
      const k=['north','south'].includes(route.heading)?'v':'u';
      const sign=['north','east'].includes(route.heading)?1:-1;
      const distance=sign*Math.min(Math.abs(route.target[k]-p[k]),rules().mode==='riding'?rules().resource.units/8:Infinity);
      assert.ok(Number.isFinite(distance) && Math.abs(distance)<=64);
      move(game,k==='u'?distance:0,k==='v'?distance:0);
    }else if(route.contact) game.handoff(route.contact);
    else if(route.interactionId){
      assert.equal(route.interactionId,'ASK_TOVAN');
      game.interact(route.command,{payload:{interactionId:route.interactionId}});
      break;
    }else{
      game.interact(route.command);
      if(route.command==='DISMOUNT') bike=rules().bodies.bike;
      if(route.command==='COLLECT_PACKET'){
        assert.deepEqual(rules().bodies.bike,bike);
        if(++packets===1) reopen();
      }
    }
  }
  assert.equal(packets,3);
  assert.equal(rules().travel.avatar.objectId,'node:J0');
  assert.equal(game.getCampaignContent().interactionId,'ASK_TOVAN');
  assert.deepEqual(game.getCampaignContent(marker),historical);
  assert.deepEqual(rules().coreTasks,core);
  reopen();
});
