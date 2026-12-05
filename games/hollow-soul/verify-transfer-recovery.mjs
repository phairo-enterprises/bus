import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {hashValue} from './engine-game/vendor/authority/state/hash-state.js';
import {openHollowSoulCampaign} from './campaign.mjs';
import {moveReturnWorksFixture} from './experiments/object-local-motion/return-repair-authority-test-fixture.mjs';

const original = readFileSync(process.argv[2],'utf8');
const {replayHash,...journal} = JSON.parse(original);
assert.equal(hashValue(journal),replayHash);
const profile = {startProfile:'A',soulRole:'hollow',workApproach:'dispatch'};
let game = openHollowSoulCampaign({...profile,matchId:journal.matchId});
const {id,version} = game.getAcceptedState().ruleset;
for (const {action} of journal.actions) {
  if (action.payload?.interactionId === 'VERIFY_PRESERVE_CIRCUIT') break;
  game.submit({...action,rulesetId:id,rulesetVersion:version});
}
const rules = () => game.getAcceptedState().rules;
const credit = structuredClone(rules().coreTasks);
assert.equal(rules().travel.avatar.objectId,'campaign:regulator');
const rack = 'INSPECT_TRANSFER_EQUIPMENT';
const receiver = 'INSPECT_TRANSFER_RECEIVER';
const isolate = 'ISOLATE_TRANSFER_RECEIVER';
const offered = type => game.getAvailableInteractions().find(o => o.type === type);
function reject(type) {
  assert.equal(offered(type),undefined);
  const before = game.getAcceptedState();
  assert.throws(()=>game.interact(type));
  assert.deepEqual(game.getAcceptedState(),before);
}
function walk(u,v) {
  const p = game.getAcceptedBodies().avatar.position;
  moveReturnWorksFixture(game,u-p.u,v-p.v);
}
function use(type) {
  assert.ok(offered(type)?.label);
  game.interact(type);
  assert.equal(game.getCampaignContent().variant,type);
}
const take='TAKE_TRANSFER_EQUIPMENT', pickup='PICKUP_TRANSFER_COMPONENT', seat='SEAT_TRANSFER_COMPONENT';
const view=()=>game.getTransferCustody();
const actor=rules().bodies.avatar.id;
const reopen=()=>{
  const replay=game.exportReplay(), before=game.getAcceptedState(), page=game.getCampaignContent(), custody=view();
  game=openHollowSoulCampaign({...profile,replay:JSON.parse(JSON.stringify(replay))});
  assert.deepEqual(game.getAcceptedState(),before);
  assert.deepEqual(game.getCampaignContent(),page);
  assert.deepEqual(view(),custody);
  console.log('Reopened',custody.phase,before.revision);
};
const start='START_TRANSFER_LOADED_CYCLE', advance='ADVANCE_TRANSFER_LOADED_CYCLE', reset='RESET_TRANSFER_LOADED_CYCLE';
reject(start);
reject(take); use(rack); use(take); reject(take);
assert.equal(view().equipment.ownerID,actor);
walk(334,240); reject(pickup);
walk(330,240); game.handoff('campaign:dry-exit'); walk(330,220);
reject(seat); reject(isolate); use(receiver); use(isolate);
walk(330,240); game.handoff('campaign:dry-exit'); walk(334,240); use(pickup);
assert.equal(view().component.carrierID,actor);
const before=game.getAcceptedState();
assert.throws(()=>game.navigationUpdate({heading:'west',move:false,attack:true,defend:false}));
assert.deepEqual(game.getAcceptedState(),before);
walk(330,240); game.handoff('campaign:dry-exit');
assert.equal(view().component.objectId,'campaign:dry-exit');
assert.deepEqual(view().component.positionBits,rules().bodies.avatar.positionBits);
reject(seat);
walk(330,220); reject(start); use(seat); reject(seat);
const seated=view().component;
assert.equal(view().receiver.occupiedBy,seated.id);
assert.equal(seated.carrierID,null);
walk(330,224);
assert.deepEqual(view().component,seated);
assert.equal(view().equipment.ownerID,actor);
assert.deepEqual(rules().transferPreparation.records.map(row=>row.type),[rack,take,receiver,isolate,pickup,seat]);
assert.ok(rules().transferPreparation.records.every(row=>row.actorID===actor));
assert.deepEqual(rules().coreTasks,credit);
assert.ok(!rules().campaign.tokens.includes('DRY_EXIT_OPEN'));
reject(start);
walk(330,220); reject(advance); reject(reset);
use(start); reject(start);
const back='RETURN_TRANSFER_SLED', rearm='REARM_TRANSFER_TEST';
for(let i=0;i<4;i++) use(advance);
use(reset); reject(start); reject(rearm);
assert.equal(game.getTransferLoadTest().passed,false);
walk(330,224); reject(back); walk(330,220);
for (const position of [661,660,659,658]) {
  use(back); assert.equal(game.getTransferLoadTest().positionHalfU,position);
}
reject(back); use(rearm); reject(rearm);
assert.equal(game.getTransferLoadTest().interruptedAttempts,1);
assert.equal(game.getTransferLoadTest().tick,0);
use(start);
const loads=[];
for(let tick=1;tick<=8;tick++){
  use(advance);
  const view=game.getTransferLoadTest();
  assert.equal(view.tick,tick);
  loads.push(view.load);
  assert.equal(view.passed,false);
}
assert.deepEqual(loads,[3,4,5,6,5,4,3,2]);
reject(advance);
use(reset); reject(start); reject(reset); reject(back); reject(rearm);
const result=game.getTransferLoadTest();
assert.equal(result.phase,'safe-waiting');
assert.equal(result.passed,true);
assert.equal(result.operatorID,actor);
assert.equal(result.positionHalfU,658);
assert.deepEqual(rules().coreTasks,credit);
assert.ok(!rules().campaign.tokens.includes('DRY_EXIT_OPEN'));
const historical=game.getCampaignContent(reset);
assert.equal(historical.route,undefined);
let crossings=0;
for(let n=0;n<180;n++){
  const route=game.getCampaignContent().route;
  assert.ok(route);
  if(route.review) break;
  if(route.contact){ game.handoff(route.contact); crossings++; }
  else {
    assert.ok(['east','west','north','south'].includes(route.heading));
    game.navigationUpdate({heading:route.heading,move:true,attack:false,defend:false});
  }
}
assert.equal(crossings,1);
assert.deepEqual(game.getAcceptedBodies().avatar.position,{u:334,v:240});
const review=game.getCampaignContent().route.review;
assert.deepEqual(review.missing,['supported-service-plan']);
assert.equal(review.met.length,5);
assert.equal(review.finalAction,null);
assert.deepEqual(game.getCampaignContent(reset),historical);
assert.deepEqual(rules().coreTasks,credit);
assert.equal(view().receiver.occupiedBy,seated.id);
if(process.argv.includes('--maintenance-bars')){
  const lower='LOWER_MAINTENANCE_BAR';
  const campaign=structuredClone(rules().campaign), bike=structuredClone(rules().bodies.bike);
  const cross=(u,v,id)=>{walk(u,v);game.handoff('campaign:'+id);};
  function closeBar(room){
    const option=offered(lower);
    assert.equal(option?.payload.objectId,room);
    game.interact(lower,{payload:option.payload});
    assert.equal(offered(lower),undefined);
    const page=game.getCampaignContent();
    assert.equal(page.roomId,room);
    assert.match(page.lines[0].text,/bar is down/);
    assert.ok(game.getMaintenanceBars().some(p=>p.objectId===room && p.state==='closed'));
  }
  assert.equal(offered(lower),undefined);
  cross(320,240,'regulator');
  walk(313,243);closeBar('campaign:intake');
  walk(313,240);walk(310,243);
  let blocked=false;
  for(let i=0;i<8 && !blocked;i++){
    const beforeBar=game.getAcceptedState();
    try {game.navigationUpdate({heading:'north',move:true,attack:false,defend:false});}
    catch(error){assert.match(error.message,/NATIVE_BAR_|CONTACT_OVERLAP/);assert.deepEqual(game.getAcceptedState(),beforeBar);blocked=true;}
  }
  assert.ok(blocked);
  walk(310,240);cross(300,240,'intake');
  walk(293,243);closeBar('campaign:test-gallery');
  walk(293,240);cross(280,240,'test-gallery');
  cross(270,232,'shelter-gallery');
  walk(273,217);closeBar('campaign:shelter-gallery');
  if(process.argv.includes('--reservoir-walk')){
    const checks=[],crossings=[];
    for(let n=0;n<1200;n++){
      const route=game.getCampaignContent().route;
      assert.ok(route);
      if(route.arrived) break;
      if(route.contact){game.handoff(route.contact);crossings.push(route.contact);}
      else if(route.command){game.interact(route.command);checks.push(route.command);}
      else{
        assert.ok(['north','south','east','west'].includes(route.heading));
        game.navigationUpdate({heading:route.heading,move:true,attack:false,defend:false});
      }
    }
    assert.equal(game.getCampaignContent().route.arrived,true);
    assert.deepEqual(checks,['TRACE_INLET_JUNCTION','OBSERVE_PUBLIC_OUTLET']);
    assert.deepEqual(crossings,['shelter-gallery','station-entrance','crane-station-approach','crane-gauge','gauge-reservoir','gauge-reservoir','crane-gauge'].map(id=>'campaign:'+id));
    assert.equal(rules().publicInlet.outlet.actorID,actor);
    assert.equal(rules().travel.avatar.objectId,'campaign:crane');
    console.log('Verified public outlet and returned to Crane Shelf',game.getAcceptedState().revision);
  }else{
    walk(273,220);cross(270,232,'shelter-gallery');
    assert.equal(rules().travel.avatar.objectId,'campaign:station');
  }
  const ledger=rules().maintenanceBars;
  assert.equal(ledger.records.length,3);
  assert.ok(ledger.records.every(row=>row.actorID===actor && ledger.closed[row.roomId]));
  assert.deepEqual(rules().campaign,campaign);
  assert.deepEqual(rules().bodies.bike,bike);
  console.log('Three maintenance bars closed',game.getAcceptedState().revision);
}
reopen();
assert.deepEqual(game.getTransferLoadTest(),result);
assert.equal(readFileSync(process.argv[2],'utf8'),original);
console.log('Load test reopened',loads,result);
