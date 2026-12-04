import test from 'node:test';
import assert from 'node:assert/strict';
import {CAR_LIMITS,CAR_MODEL,carPose,createCarState,stepCar,validateCarControl,validateCarState}
  from '../spacetimedb/src/world/car-movement.mjs';
import {MOVEMENT_COMPONENTS,compileMovement,PLATE_SCALE,resetPlateMotion,spawnPlateBody,stepPlateBody}
  from '../plate/plate-movement.js';
import {unitsPerMetre} from '../plate/community-geometry.js';

const initial=(extra={})=>createCarState({xMm:0,yMm:0,zMm:0,yawMrad:0,...extra});
const idle={drive:0,brake:0,steer:0};
function run(state,count,control) {
  for(let i=0;i<count;i++)state=stepCar(state,control);
  return state;
}
test('canonical car tick integrates acceleration, coast, braking priority and zero crossing',()=>{
  const drive={...idle,drive:1000}, reverse={...idle,drive:-1000};
  const accelerating=run(initial(),CAR_LIMITS.tickHz,drive);
  assert.deepEqual(carPose(accelerating),{xMm:2400,yMm:0,zMm:0,yawMrad:0,speedMmps:4800});
  const coasting=run(accelerating,120,idle);
  assert.equal(carPose(coasting).xMm,7200);
  const stopped=run(coasting,120,{...reverse,brake:1000});
  assert.equal(carPose(stopped).speedMmps,0);
  assert.equal(carPose(stopped).xMm,8400);
  assert.equal(carPose(run(stopped,120,reverse)).speedMmps,-2400);
  assert.equal(carPose(run(initial({speedMmps:80}),10,reverse)).speedMmps,-120);
  assert.equal(carPose(run(initial({speedMmps:79980}),40,drive)).speedMmps,80000);
  assert.equal(carPose(run(initial({speedMmps:-14999}),40,reverse)).speedMmps,-15000);
});
test('steering couples to signed distance, stationary steering holds heading, constant grade reverses',()=>{
  const steer={...idle,steer:1000};
  assert.deepEqual(run(initial(),120,steer),initial());
  const corner=carPose(run(initial({speedMmps:1000,gradePermille:100}),120,steer));
  assert.equal(corner.yawMrad,220);
  assert.equal(corner.zMm,100);
  assert.ok(Math.abs(corner.xMm-992)<=1 && Math.abs(corner.yMm-110)<=1);
  const reverse=carPose(run(initial({speedMmps:-1000,gradePermille:100}),120,steer));
  assert.equal(reverse.yawMrad,-220);
  assert.equal(reverse.zMm,-100);
  assert.ok(Math.abs(reverse.xMm+992)<=1 && Math.abs(reverse.yMm-110)<=1);
  const crossing=run(initial({yawMrad:3070,speedMmps:1000}),120,steer);
  assert.ok(Math.abs(carPose(crossing).yawMrad+2993)<=1);
});
test('input and state are strictly bounded and JSON checkpoints retain all sub-tick remainders',()=>{
  const control={drive:127,brake:0,steer:-139};
  const initialState=initial({xMm:-2147483000,gradePermille:-9});
  const mid=run(initialState,77,control);
  assert.deepEqual(run(JSON.parse(JSON.stringify(mid)),54,control),run(initialState,131,control));
  assert.throws(()=>validateCarControl({...control,grade:2}),/Invalid car/);
  assert.throws(()=>validateCarControl({...control,drive:NaN}),/Invalid car/);
  assert.throws(()=>validateCarState({...mid,rideHeight:4}),/Invalid car/);
  assert.throws(()=>validateCarState({...mid,xUm:Infinity}),/Invalid car/);
  assert.throws(()=>createCarState({xMm:0,yMm:0,zMm:0,yawMrad:0,gradePermille:301}),/Invalid car/);
  assert.throws(()=>stepCar(initial({xMm:2147483647,speedMmps:500}),idle),/range/);
});
test('constant vertical curvature follows analytic crests and sags through a complete powered reversal',()=>{
  // 100 metres at 10 m/s, full reverse through zero to -10 m/s, then
  // 100 metres back. The signed travel during the reversal sums to zero.
  for (const sign of [-1,1]) {
    let state=initial({speedMmps:10000,gradePermille:sign*50,gradeChangePer100m:-sign*100});
    let stationMm=0, previousSpeed=10000, maxError=0;
    for (let tick=1;tick<=3400;tick++) {
      const reversing=tick>1200 && tick<=2200;
      const nextSpeed=reversing ? previousSpeed-20 : previousSpeed;
      stationMm+=(previousSpeed+nextSpeed)/240;
      state=stepCar(state,reversing?{...idle,drive:-1000}:idle);
      const expectedRise=sign*(0.05*stationMm-stationMm*stationMm/2000000);
      maxError=Math.max(maxError,Math.abs(carPose(state).zMm-expectedRise));
      if (tick===600) assert.equal(state.zMm,sign*1250);
      if (tick===1713)state=JSON.parse(JSON.stringify(state));
      previousSpeed=nextSpeed;
    }
    assert.ok(maxError<=1.001,'maximum elevation residual was '+maxError+' mm');
    assert.equal(state.zMm,0);assert.equal(state.stationUm,0);assert.equal(state.stationRemainder,0);
  }
});
test('grade curvature saturates at the road bound and zero curvature preserves the original checkpoint',()=>{
  const constant=initial({speedMmps:12000,gradePermille:9});
  assert.deepEqual(constant,initial({speedMmps:12000,gradePermille:9,gradeChangePer100m:0}));
  assert.equal(Object.hasOwn(constant,'stationUm'),false);
  const profile=initial({speedMmps:12000,gradePermille:299,gradeChangePer100m:100});
  const end=run(profile,100,idle); // 10 m: 299.5 mm rise for first metre, then 9 m × 300‰.
  assert.ok(Math.abs(end.zMm-2999.5)<=1);
  assert.throws(()=>validateCarState({...profile,gradeChangePer100m:101}),/Invalid car/);
  assert.throws(()=>validateCarState({...profile,stationRemainder:240}),/Invalid car/);
  assert.throws(()=>validateCarState({...constant,gradeRemainder:1}),/Invalid car/);
  assert.throws(()=>stepCar({...profile,stationUm:2147483647000},idle),/station range/);
});
test('derived Gravy component steps the original plate body and matches authority on an unobstructed flat',()=>{
  const plan=compileMovement(MOVEMENT_COMPONENTS.car),gravy=compileMovement(MOVEMENT_COMPONENTS.gravy);
  assert.equal(plan.vehicle,CAR_MODEL);assert.deepEqual(plan.gears,gravy.gears);assert.equal(plan.gravity,gravy.gravity);
  const map={platforms:[[0,200,10000]],space:{spawnZ:0,minZ:-3000,maxZ:3000,radius:16,solids:[]}};
  const body=spawnPlateBody(2000,200,map),origin={x:body.x,z:body.z};
  const factor=unitsPerMetre*PLATE_SCALE/1000000;
  let authority=initial();
  for(let i=0;i<700;i++) {
    const control={drive:i<400?900:-800,brake:i>=400 && i<422?900:0,steer:i<300?0:130};
    authority=stepCar(authority,control);
    stepPlateBody(body,{jump:true,carControl:control},plan,map,10000*PLATE_SCALE);
    assert.deepEqual(body.carState,authority);
    assert.equal(body.x,origin.x+Math.round(authority.yUm*factor));
    assert.equal(body.z,origin.z-Math.round(authority.xUm*factor));
    assert.ok(body.grounded);
    assert.equal(body.carFitBoundary,undefined);
  }
});
test('plate wall resolves against original collision sweep and latches divergence',()=>{
  const map={platforms:[[0,200,2000]],space:{spawnZ:0,minZ:-35,maxZ:50,radius:16,solids:[]}};
  const body=spawnPlateBody(100,200,map),plan=compileMovement(MOVEMENT_COMPONENTS.car);
  for(let i=0;i<200;i++)stepPlateBody(body,{carControl:{...idle,drive:1000}},plan,map,2000*PLATE_SCALE);
  assert.equal(body.z,-19*PLATE_SCALE);
  assert.equal(body.carFitBoundary,'world-contact');
  resetPlateMotion(body);assert.equal(body.carState,undefined);assert.equal(body.carFitBoundary,undefined);
});
