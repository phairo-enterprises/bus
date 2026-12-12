import test from 'node:test';
import assert from 'node:assert/strict';
import {createCameraViewState} from '../plate/plate-camera.js';
import {createPlateGame} from '../plate/plate-runtime.js';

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

test('opening activities use live ground and air steps, time actual arrivals and yield to the first input',()=>{
  const game=createPlateGame(null,{openingActivities:true,demoRandom:()=>.3});
  game.start();
  const seen=new Set();
  let airborne=false,fast=false,prior=game.getState().actor,done=0;
  for(let t=0;t<2600;t+=4){
    game.step(4);
    const {actor,openingActivity:activity,mode}=game.getState();
    assert.equal(mode,'demo');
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
  const pose=game.getState().actor;game.takeControl();
  assert.deepEqual(game.getState().actor,pose);
  game.press('right',true);game.step(22);
  assert.equal(game.getState().mode,'play');
  assert.equal(game.getState().openingActivity,undefined);
  game.destroy();
});

test('the ordinary viewer and replay keep ownership of the observed ball',()=>{
  const game=createPlateGame(null);const start=game.start();
  game.step(180);const after=game.getState();
  assert.equal(after.openingActivity,undefined);
  assert.equal(after.actor.x,start.actor.x);assert.equal(after.actor.z,start.actor.z);
  game.destroy();
});
