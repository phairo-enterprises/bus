import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {courtPlate,court} from '../plate/arcade-court.js';
import {arcadeDistrictPlates} from '../plate/arcade-district.js';
import {worldSpace} from '../plate/world-landmarks.js';
import {residentPathBlocked} from '../plate/resident-navigation.js';

const obstruction=(x,z)=>({x,z,halfWidth:4,halfDepth:4,top:330});
const layout=s=>({space:{...worldSpace,solids:[...worldSpace.solids,s]}});
const bridge=arcadeDistrictPlates.find(p=>p.id==='arcade-west-bridge');

test('only an outward first segment can clear contact with a solid face',()=>{
  const wall=obstruction(421,102);
  const start={x:wall.x-wall.halfWidth-court.radius,z:wall.z,y:court.floor};
  const outward={...start,x:start.x-1};
  assert.ok(residentPathBlocked(start,outward,[wall]));
  assert.ok(!residentPathBlocked(start,outward,[wall],true));
  for(const goal of [start,{...start,x:start.x+1},{...start,z:start.z+1},{...start,x:480}]){
    assert.ok(residentPathBlocked(start,goal,[wall],true));
  }
  assert.ok(residentPathBlocked(start,{...start,x:270},[wall,obstruction(320,102)],true));
});

test('actual wall contact during the opening keeps the chosen activity and routes around the solid',()=>{
  const game=createPlateGame(null,{openingActivities:true,demoRandom:()=>.1});
  try{
    const {actor:start}=game.start();
    game.step();
    const {target,name}=game.getState().openingActivity;
    const wall=obstruction((start.x+target.x)/2,(start.z+target.z)/2);
    game.setWorldLayout(layout(wall));
    let contact=false,detour=false;
    for(let tick=1;tick<=600;tick++){
      game.step();
      const {actor,openingActivity:a}=game.getState();
      const gap=Math.max(Math.abs(actor.x-wall.x)-wall.halfWidth,Math.abs(actor.z-wall.z)-wall.halfDepth);
      assert.ok(gap>=court.radius);
      contact ||= gap===court.radius;
      if(contact && a.target!==target && !a.finished)detour=true;
      assert.equal(a.name,name);
      if(a.finished){
        assert.ok(actor.grounded && actor.y===court.floor && contact && detour);
        return;
      }
    }
    assert.fail('missing grounded finish after a cabinet detour');
  }finally{game.destroy();}
});

test('the saved card start completes Rat Race before the shuffle advances',()=>{
  const game=createPlateGame(null,{openingActivities:true,demoRandom:()=>.1});
  try{
    game.start({deviceId:'backup-strats-card'});
    for(let tick=1;tick<=600;tick++){
      game.step();
      const {actor,openingActivity:a}=game.getState();
      assert.equal(a.name,'Rat Race dash','abandoned the first activity at tick '+tick);
      assert.ok(actor.grounded && !actor.inVoid && actor.y===court.floor);
      if(a.finished)return;
    }
    assert.fail('Rat Race approach stalled');
  }finally{game.destroy();}
});

test('saved entrances detour across the actual gallery, ramp, motor hall and bridge before timing activities',()=>{
  for(const [id,x,z] of [
    ['drive-revive',-170,65],['propeller-ride',-170,65],['subgame-4',-170,65],
    ['subgame-8',-960,60],['propeller-ride',-385,-217]
  ]){
    const game=createPlateGame(null,{openingActivities:true,demoRandom:()=>.1});
    try{
      const wall=obstruction(x,z);
      game.setWorldLayout(layout(wall));
      let prior=game.start({deviceId:id}).actor,crossed=false;
      const key=game.playerSavePositionKey(),seen=new Set();
      for(let t=1;t<=2600 && seen.size<4;t++){
        game.step();
        const {actor,openingActivity:a}=game.getState();
        assert.ok(!actor.inVoid && actor.y<=court.floor,id);
        assert.ok(Math.hypot(actor.x-prior.x,actor.z-prior.z)<11,id);
        if(actor.x<courtPlate.minX){
          assert.ok(actor.grounded && !a.finished,id);
          assert.ok(Math.abs(actor.x-x)>=wall.halfWidth+court.radius ||
            Math.abs(actor.z-z)>=wall.halfDepth+court.radius,id);
          if(actor.x>=bridge.minX){
            assert.ok(actor.z>=bridge.minZ && actor.z<=bridge.maxZ);
            crossed=true;
          }
        }
        if(a.finished>seen.size){
          assert.ok(crossed && actor.grounded && actor.y===court.floor,id);
          assert.ok(a.last.from.x>=courtPlate.minX,id);
          seen.add(a.last.name);
        }
        prior=actor;
      }
      assert.equal(seen.size,4,id);
      assert.equal(game.getState().selectedDeviceId,id);
      assert.equal(game.playerSavePositionKey(),key);
    }finally{game.destroy();}
  }
});

test('a bridge obstruction leaves no safe rolling corner, and removing the obstruction restores travel',()=>{
  const game=createPlateGame(null,{openingActivities:true,demoRandom:()=>.1});
  try{
    game.setWorldLayout(layout(obstruction(-58,65)));
    game.start({deviceId:'drive-revive'});
    for(let t=0;t<1200;t++){
      game.step();
      const {actor,openingActivity}=game.getState();
      assert.ok(actor.grounded && !actor.inVoid && actor.x<bridge.maxX && actor.y===court.floor);
      assert.equal(openingActivity.finished,0);
    }
    game.setWorldLayout(null);
    game.step(1800);
    assert.ok(game.getState().openingActivity.finished>=4);
  }finally{game.destroy();}
});
