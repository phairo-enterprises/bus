import test from 'node:test';
import assert from 'node:assert/strict';
import {createCameraViewState} from '../plate/plate-camera.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {PLATE_DEVICES} from '../plate/plate-devices.js';
import {PLATE_SCALE} from '../plate/plate-movement.js';
import {stationApproach,arcadeDistrictPlates} from '../plate/arcade-district.js';
import {courtPlate} from '../plate/arcade-court.js';
import {createCourtyardActivities} from '../plate/courtyard-activities.js';
import {courtyardInputs} from './courtyard-inputs.mjs';

test('opening pullback stays independent of the saved follow stop and the maneuver lens',()=>{
  for(const mode of ['follow','close','first']){
    const lens=createCameraViewState(mode);
    const prior=mode==='first'?5:.65;
    lens.setZoom(prior);
    lens.setCinematic(true,true);
    assert.equal(lens.view,'director');
    lens.setZoom(.4);lens.setCinematic(true,true);
    assert.equal(lens.zoom,.4);
    lens.setCinematic(true,false);assert.equal(lens.zoom,1);
    lens.setCinematic(false);assert.equal(lens.view,mode);assert.equal(lens.zoom,prior);
    lens.setCinematic(true,true);assert.equal(lens.zoom,1);
  }
});

test('courtyard input sequences use live ground and air steps, time actual arrivals and yield to manual controls',()=>{
  const {game,step,view}=courtyardInputs(.3);
  game.start();
  const seen=new Set();
  let airborne=false,fast=false,prior=game.getState().actor,done=0;
  for(let t=0;t<2600;t+=4){
    step(4);
    const {actor,mode,openingActivity}=game.getState(),activity=view();
    assert.equal(mode,'play');assert.equal(openingActivity,undefined);
    assert.deepEqual(activity.target,{x:activity.target.x,z:activity.target.z},
      'public waypoints contain coordinates only');
    assert.ok(Math.hypot(prior.x-actor.x,prior.z-actor.z)<70,'continuous travel');
    prior=actor;
    airborne||=actor.y<410;
    fast||=Math.hypot(actor.vx,actor.vz)>3;
    if(activity.finished>done){
      const {from,to,ticks,name}=activity.last;
      assert.ok(ticks>0 && Math.hypot(to.x-from.x,to.z-from.z)>20);
      assert.ok(Math.hypot(actor.x-to.x,actor.z-to.z)<50);
      done=activity.finished;seen.add(name);
    }
  }
  assert.equal(seen.size,4);assert.ok(airborne&&fast);
  const pose=game.getState().actor;game.clearInput();
  assert.deepEqual(game.getState().actor,pose);
  const oldKey=game.playerSavePositionKey();
  game.press('right',true);game.step(22);
  assert.notEqual(game.playerSavePositionKey(),oldKey);
  assert.equal(game.getState().mode,'play');
  assert.equal(game.getState().openingActivity,undefined);
  game.destroy();
});

test('ordinary play stays at the entrance without a submitted input',()=>{
  const game=createPlateGame(null);const start=game.start();
  game.step(180);const after=game.getState();
  assert.equal(after.mode,'play');assert.equal(after.openingActivity,undefined);
  assert.equal(after.actor.x,start.actor.x);assert.equal(after.actor.z,start.actor.z);
  game.destroy();
});

test('a repeated shuffle varies all four approaches and coasts instead of hitting the cabinets',()=>{
  const {game,step,view}=courtyardInputs(.3);
  try{
    let prior=game.start().actor,done=0,lastName,departures=new Map();
    for(let t=4;t<=7200 && done<16;t+=4){
      step(4);
      const {actor}=game.getState(),activity=view();
      assert.ok(!actor.inVoid && actor.y<=courtPlate.floor);
      assert.ok(Math.hypot(actor.x-prior.x,actor.z-prior.z)<45,'continuous four-tick sample at '+t);
      if(activity.name!==lastName){
        if(!departures.has(activity.name))departures.set(activity.name,new Set());
        departures.get(activity.name).add(JSON.stringify(activity.target));
        lastName=activity.name;
      }
      if(done!==activity.finished){
        done=activity.finished;
        assert.ok(Math.hypot(actor.vx,actor.vz)<2.5,activity.name+' at '+t);
      }
      prior=actor;
    }
    assert.equal(done,16);
    assert.equal(departures.size,4);
    for(const [name,lanes] of departures)assert.equal(lanes.size,3,name);
  }finally{game.destroy();}
});

test('all saved cabinet starts keep the entrance pose and reach four real activities across the court',()=>{
  const bridge=arcadeDistrictPlates.find(p=>p.id==='arcade-west-bridge');
  for(const device of PLATE_DEVICES){
    const id=device.id,seed=id==='drive-revive'?.6:.3;
    const {game,step,view}=courtyardInputs(seed);
    try{
      const origin=game.start({deviceId:id}).actor;
      assert.deepEqual({x:origin.x,z:origin.z},stationApproach(device),id);
      assert.equal(origin.y,device.y,id);
      let prior=origin,done=0,crossed=false;
      const seen=new Set();
      for(let t=4;t<=2600 && seen.size<4;t+=4){
        step(4);
        const {actor}=game.getState(),activity=view();
        assert.ok(!actor.inVoid && actor.y<=courtPlate.floor,id+' left the court at '+t);
        assert.ok(Math.hypot(prior.x-actor.x,prior.z-actor.z)<70,id+' discontinuity at '+t);
        if(actor.x>=bridge.minX && actor.x<=bridge.maxX){
          assert.ok(actor.grounded && actor.z>=bridge.minZ && actor.z<=bridge.maxZ,id);
          crossed=true;
        }
        if(activity.finished!==done){
          assert.equal(actor.y,courtPlate.floor,id);
          assert.equal(actor.grounded,true,id);
          assert.ok(activity.last.from.x>=courtPlate.minX,id);
          seen.add(activity.last.name);
          done=activity.finished;
        }
        prior=actor;
      }
      assert.equal(seen.size,4,id);
      assert.equal(crossed,origin.x<courtPlate.minX,id);
      assert.equal(game.getState().selectedDeviceId,id);
    }finally{game.destroy();}
  }
});

test('western entrances allow a neutral release on approach and after repeated loops',()=>{
  for(const [deviceId,seed,ticks] of [
    ['drive-revive',.6,412],['drive-revive',.6,5000],
    ['drive-rat-race',.3,5000],['propeller-ride',.3,5000]
  ]){
    const {game,step,view}=courtyardInputs(seed);
    try{
      game.start({deviceId});step(ticks);
      const {actor,openingActivity}=game.getState();
      assert.equal(openingActivity,undefined);
      assert.ok(!actor.inVoid && actor.y<=courtPlate.floor);
      if(ticks===5000)assert.ok(view().finished>=4);
      game.clearInput();
      assert.deepEqual(game.getState().actor,actor);
      game.step(15);
      assert.equal(game.getState().openingActivity,undefined);
      assert.equal(game.getState().mode,'play');
      assert.ok(!game.getState().actor.inVoid);
    }finally{game.destroy();}
  }
});

test('a finish waits for landing at court elevation and ignores the basin underneath',()=>{
  const route=createCourtyardActivities(()=>.1);
  const at=(x,z,y=courtPlate.floor,grounded=true)=>({x:x*PLATE_SCALE,z:z*PLATE_SCALE,y:y*PLATE_SCALE,grounded});
  route.input(at(390,116),0);
  const via=route.view().target;
  route.input(at(via.x,via.z),10);
  const {x,z}=route.view().target;
  route.input(at(452,88),13);
  route.input(at(x,z,981),45);
  route.input(at(x,z,courtPlate.floor-5,false),46);
  assert.equal(route.view().finished,0);
  route.input(at(x,z),47);
  assert.equal(route.view().finished,1);
  assert.equal(route.view().last.ticks,47);
});
