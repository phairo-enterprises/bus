import test from 'node:test';
import assert from 'node:assert/strict';
import {openHollowSoulCampaign} from '../../campaign.mjs';
import {moveImperialFixture,rideImperialFixture} from '../../experiments/object-local-motion/imperial-authority-test-fixture.mjs';

for (const startProfile of ['A','B']) {
  test(startProfile+' follows both pump plates through release and rides from Tovan to Kilnreach',()=>{
    const profile={startProfile,matchId:'pump-walk-'+startProfile};
    let game=openHollowSoulCampaign(profile);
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
    ask();
    const bike=game.getAcceptedState().rules.bodies.bike;
    const actions=[];
    function reopen(){
      const before=game.getAcceptedState(),page=game.getCampaignContent();
      const saved=JSON.stringify(game.exportReplay());
      game=openHollowSoulCampaign({...profile,replay:JSON.parse(saved)});
      assert.deepEqual(game.getAcceptedState(),before);
      assert.deepEqual(game.getCampaignContent(),page);
      assert.equal(JSON.stringify(game.exportReplay()),saved);
    }
    for(let i=0;i<60;i++){
      const {route}=game.getCampaignContent();
      const r=game.getAcceptedState().rules;
      const p=game.getAcceptedBodies().avatar.position;
      assert.ok(route,JSON.stringify([r.travel.avatar.objectId,p,actions,game.getCampaignContent().interactionId]));
      if(route.heading){
        const k=['north','south'].includes(route.heading)?'v':'u';
        const delta=route.target[k]-p[k];
        assert.equal(delta>0,['north','east'].includes(route.heading));
        moveImperialFixture(game,k==='u'?delta:0,k==='v'?delta:0);
      }else if(route.contact) game.handoff(route.contact);
      else{
        const id=route.interactionId??route.command;
        actions.push(id);
        assert.equal(r.storyEvidence.includes('E1'),actions.indexOf('RELEASE_GATE')>=0 && id!=='RELEASE_GATE');
        game.interact(route.command,route.interactionId?{payload:{interactionId:id}}:{});
        if(id==='STABILIZE_REGULATOR') reopen();
        if(id==='ASK_TOVAN') break;
      }
    }
    assert.deepEqual(actions,['READ_PUMP_PLATE','READ_FEED_PLATE','INTERRUPT_FEED','STABILIZE_REGULATOR','RELEASE_GATE','INSPECT_RELEASE','ASK_TOVAN']);
    assert.equal(game.getCampaignContent().variant,'released-return');
    assert.equal(game.getCampaignContent().route.command,'MOUNT');
    assert.deepEqual(game.getAcceptedState().rules.bodies.bike,bike);
    assert.equal(game.getAcceptedState().rules.storyEvidence.filter(e=>e==='E1').length,1);
    reopen();
    const credit=game.getCoreTaskSummary();
    const crossings=[],scenes=[];
    let anchor,packets=0;
    for(let i=0;i<100;i++){
      const route=game.getCampaignContent().route;
      const r=game.getAcceptedState().rules;
      const p=game.getAcceptedBodies().avatar.position;
      assert.ok(route,JSON.stringify([r.travel,p,r.resource,scenes,crossings]));
      if(route.heading){
        const k=['north','south'].includes(route.heading)?'v':'u';
        const delta=route.target[k]-p[k];
        assert.equal(delta>0,['north','east'].includes(route.heading));
        const n=Math.sign(delta)*Math.min(Math.abs(delta),r.mode==='riding'?r.resource.units/8:Infinity);
        moveImperialFixture(game,k==='u'?n:0,k==='v'?n:0);
      }else if(route.contact){
        game.handoff(route.contact);
        crossings.push(route.contact);
      }else if(route.interactionId){
        scenes.push(route.interactionId);
        game.interact(route.command,{payload:{interactionId:route.interactionId}});
        if(route.interactionId==='READ_KILNREACH_BOARD') break;
      }else{
        game.interact(route.command);
        if(route.command==='DISMOUNT') anchor=game.getAcceptedState().rules.bodies.bike;
        if(route.command==='COLLECT_PACKET'){
          assert.deepEqual(game.getAcceptedState().rules.bodies.bike,anchor);
          if(++packets===1) reopen();
        }
      }
    }
    assert.ok(packets>0);
    assert.deepEqual(crossings.slice(-2),['starter:K10:from','starter:K10:to']);
    assert.deepEqual(scenes,['ASK_BRIN','READ_KILNREACH_BOARD']);
    assert.equal(game.getAcceptedState().rules.travel.bike.objectId,'node:J1');
    assert.deepEqual(game.getAcceptedState().rules.bodies.bike,anchor);
    assert.deepEqual(game.getCoreTaskSummary(),credit);
    assert.equal(game.getCampaignContent().route.destination,'the Measure Gate public counter');
    assert.match(game.getCampaignContent().lines[0].text,/grants no credential/);
    reopen();
  });
}
