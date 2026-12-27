import test from 'node:test';
import assert from 'node:assert/strict';
import {EngineLessons} from '../tutorial-catalog.js';
import {createTutorialMap,tutorialRoomAt} from '../plate/tutorial-rooms.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {compileMovement,MOVEMENT_COMPONENTS,gravyReplayPlan,spawnPlateBody,stepPlateBody,PLATE_SCALE as S} from '../plate/plate-movement.js';
const map=createTutorialMap(EngineLessons),room=map.tutorial.rooms[24];
const live=compileMovement(MOVEMENT_COMPONENTS.gravy);
const earned={groundJump:true,airJump:true,airDash:true,earnedAirDash:true};
const direct={...earned,earnedAirDash:false};
const jump={jump:true},use={right:true,dash:true};
function setup(skills=earned,plan=live){
 const b=spawnPlateBody(room.x,room.y,{...map,space:{...map.space,spawnZ:room.z+26}});
 assert.ok(b.grounded);
 const tick=(input={},access=skills)=>stepPlateBody(b,input,plan,map,map.space.width*S,access);
 function land(){
   for(let i=0;!b.grounded && i<600;i++)tick();
   assert.ok(b.grounded);
 }
 function launch(){tick(jump);tick();assert.ok(!b.grounded && b.vy<0);}
 function first(charge){
   launch();tick(charge?jump:{});
   assert.equal(b.airJumpSpent,charge);
   land();
   while(b.logicTick<1200)tick();
 }
 return {b,tick,land,launch,first};
}
test('25 | normal tutorial travel and grounded arrival',()=>{
 const g=createPlateGame(null,{maps:[map]});
 try{
  g.start({mode:'play'});const hub=g.getState().mapId;
  g.enterMap(map.id);
  for(const [n,id] of [[19,'move-jump'],[22,'move-dash'],[25,'move-cast']]){
   const r=map.tutorial.rooms[n-1];assert.equal(r.id,id);
   g.placeActor({x:r.x,y:r.y,z:r.z+26,lookX:0,lookZ:-1024},{arrival:true});g.step();
   const s=g.getState();assert.ok(s.actor.grounded);assert.equal(tutorialRoomAt(s.map,s.actor)?.id,id);
  }
  g.enterMap(hub);assert.equal(g.getState().mapId,hub);
 }finally{g.destroy?.();}
});
test('25 | matched previous air jump against no jump and direct access',()=>{
 const runs=[];
 for(const skills of [direct,earned])for(const prior of [false,true]){
  const {b,first,launch,tick}=setup(skills);
  first(prior);launch();tick({dash:true});assert.equal(b.dashTicks,0);
  runs.push([b.x,b.y,b.z,b.vx,b.vy,b.vz,b.logicTick]);
  const x=b.x;tick(use);
  console.log({earned:skills.earnedAirDash,prior,dx:(b.x-x)/S,ticks:b.dashTicks});
  assert.equal(b.airDashSpent,!skills.earnedAirDash||prior);
 }
 for(const pose of runs)assert.deepEqual(pose,runs[0]);
});
test('25 | immediate puff, repeated puff, lock, neutral, spend and fresh flight',()=>{
 const {b,tick,launch,land,first}=setup();
 first(true);assert.equal(b.puffReady,true);
 launch();tick(jump);assert.ok(b.airJumpSpent && b.puffReady===true);
 land();launch();
 tick(use,{...earned,airDash:false});assert.equal(b.dashTicks,0);assert.ok(b.puffReady);
 tick({dash:true});assert.equal(b.dashTicks,0);assert.ok(b.puffReady);
 tick(use);assert.ok(b.airDashing);assert.equal(b.puffReady,false);
 land();launch();assert.equal(b.airDashSpent,false);
 tick(use);assert.equal(b.dashTicks,0);
});
test('25 | disabled air jump cannot charge, unlock and successful rise can',()=>{
 const {b,tick,launch}=setup();
 launch();tick(jump,{...earned,airJump:false});assert.ok(!b.airJumpSpent&&!b.puffReady);
 tick();tick(jump);assert.ok(b.airJumpSpent && b.puffReady===true);
});
test('25 | archived revision 14 retains direct directed dash without puff',()=>{
 const {b,tick,launch}=setup(earned,gravyReplayPlan(14));
 launch();tick({dash:true});assert.equal(b.dashTicks,0);tick(use);
 assert.ok(b.airDashing && !b.puffReady);
});
test('25 | archived World drive bypasses live earned admission',async()=>{
 const {archivedWorldDrive}=await import('../plate/plate-movement.js');
 const {b,tick,launch}=setup(earned,archivedWorldDrive);
 launch();tick(use);
 assert.ok(b.airDashing && !b.puffReady);
});
