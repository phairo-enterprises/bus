import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlateGame} from '../plate/plate-runtime.js';
import {forEachDrivingBody} from '../plate/driving-avatars.js';
import {PLATE_DEVICES} from '../plate/plate-runtime.js';

const input=(tMs,forward=0,right=0,up=0,segment=0)=>({trip:'3'.repeat(32),segment,
  sample:{tMs,xMm:forward,yMm:right,zMm:up,yawMrad:0}});
const positions=({x,y,z})=>[x,y,z];
function bodies(s,first=false){
  const ids=[];
  forEachDrivingBody(s,first,a=>ids.push(a.id));
  return ids;
}

test('car-only, two-body and manual-only modes operate in the native live courtyard; manual interaction remains independent',()=>{
  let cabinet;
  const game=createPlateGame(null,{onDevice:d=>{cabinet=d.id;}});
  const spawn=game.start({mode:'play'}).actor;
  const view=()=>game.driving.view(game.getState());
  assert.equal(view().drivingBodies,undefined);
  game.acceptVehicleInput(input(100));game.acceptVehicleInput(input(600,3000,1000,500));
  const expected=[spawn.x+29,spawn.y-14.5,spawn.z-87];
  assert.deepEqual(positions(view().actor),expected);
  assert.deepEqual(bodies(view()),['local-comma-car']);
  assert.deepEqual(bodies(view(),true),[]);
  game.press('right');game.step(24);game.clearInput();
  assert.deepEqual(positions(game.getState().actor),positions(spawn));
  game.driving.configure({manual:true});
  assert.deepEqual(bodies(view()),['local-comma-car','local-comma-manual']);
  assert.deepEqual(bodies(view(),true),['local-comma-car']);
  game.press('right');game.step(24);game.clearInput();
  const walked=game.getState().actor;
  assert.notDeepEqual(positions(walked),positions(spawn));
  game.acceptVehicleInput(input(800,4000,-2000,200));
  assert.deepEqual(positions(game.getState().actor),positions(walked));
  assert.notDeepEqual(positions(view().drivingBodies.car),expected);
  const nearest=PLATE_DEVICES.find(d=>d.id==='subgame-0');
  game.selectDevice(nearest.id,true);
  assert.equal(game.interact(nearest.id),true);assert.equal(cabinet,nearest.id);
  game.driving.configure({manual:false});
  assert.deepEqual(bodies(view()),['local-comma-car']);
  const car=game.driving.pose;
  game.driving.configure({car:false});
  assert.equal(game.acceptVehicleInput(input(1100,100000)),false);
  assert.equal(view().drivingBodies,undefined);
  const manual=game.getState().actor;
  assert.deepEqual(positions(view().actor),positions(manual));
  game.driving.configure({car:true});
  game.acceptVehicleInput(input(1300,110000));
  assert.deepEqual(positions(game.driving.pose),positions(car));
  game.acceptVehicleInput(input(1350,111000));
  assert.equal(game.driving.pose.z,car.z-29);
  game.destroy();
});

test('live detail is discretionary; stale data, duplicates and an older segment cannot move or revive the vehicle',()=>{
  const game=createPlateGame(null);game.start({mode:'play'});
  const cohort={peers:[{id:'real-guest'}],...game.getState()};
  const detail={...input(100),preview:{lanes:[],path:[[0,0,0],[1,0,0]]}};
  assert.equal(game.acceptVehicleInput(detail),true);
  assert.equal(game.driving.view(cohort).peers,cohort.peers);
  assert.equal(game.driving.view(cohort).commaRoad,null);
  game.driving.configure({details:true});
  game.acceptVehicleInput({...detail,...input(120,50)});
  assert.ok(game.driving.view(cohort).commaRoad);
  game.driving.markStale();
  assert.equal(game.driving.view(cohort).commaRoad,null);
  assert.equal(game.acceptVehicleInput(input(120,99999)),false);
  const last=positions(game.driving.pose);
  game.acceptVehicleInput(input(3000,0,0,0,1));
  assert.deepEqual(positions(game.driving.pose),last);
  assert.equal(game.acceptVehicleInput(input(9000,20000,0,0,0)),false);
  const other={...cohort,mapId:'subgame-0'};
  assert.equal(game.driving.view(other),other);
  game.destroy();
});
