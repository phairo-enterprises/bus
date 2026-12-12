import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';

function opening(t,random=.1,ticks=168){
  const game=createPlateGame(null,{openingActivities:true,demoRandom:()=>random});
  const world=createWorldPlay(game,()=>null,()=>{});
  t.after(()=>game.destroy());
  const start=game.start().actor,key=game.playerSavePositionKey();
  game.step(ticks);
  const demo=game.getState().actor;
  assert.notEqual(demo.x,start.x);
  assert.equal(world.canCapture(),false);
  world.takeOver();
  assert.deepEqual(game.getState().actor,demo);
  assert.equal(game.getState().openingActivity,undefined);
  assert.ok(world.canCapture());
  return {game,world,key,demo};
}

test('an opening dash or jump can finish after takeover without replacing a parked save',t=>{
  for(const [random,ticks] of [[.1,168],[.4,30]]){
    const {game,world,key,demo}=opening(t,random,ticks);
    assert.equal(game.playerSavePositionKey(),key);
    const handoff=world.capture();
    game.setAnalog(0,0);
    game.press('left',false);
    game.step(600);
    const settled=game.getState().actor;
    assert.notEqual(settled.x,demo.x);
    assert.equal(settled.grounded,true);
    assert.equal(game.playerSavePositionKey(),key);
    assert.notEqual(world.capture().session.actor.x,handoff.session.actor.x,
      'manual captures keep the actual live position');
  }
});

test('admitted movement, look and explicit travel resume normal autosaves',t=>{
  for(const input of [
    game=>game.press('forward'),
    game=>game.setAnalog(-1,0),
    game=>game.press('jump'),
    game=>game.turnAvatar(8,0),
    game=>game.eyeManeuver('front'),
    game=>game.placeActor({x:390,y:430,z:90},{arrival:true}),
    game=>game.selectDevice('hollow-soul')
  ]){
    const {game,key}=opening(t);
    game.step(600);
    input(game);
    game.step(12);
    assert.notEqual(game.playerSavePositionKey(),key,String(input));
    game.start({mode:'play'});
    assert.equal(game.playerSavePositionKey(),key);
    game.press('right');game.step(12);
    assert.notEqual(game.playerSavePositionKey(),key);
  }
});

test('the opening heading at a side-facing cabinet stays out of the player autosave',t=>{
  const game=createPlateGame(null,{openingActivities:true,demoRandom:()=>.1});
  t.after(()=>game.destroy());
  const start=game.start({deviceId:'subgame-3'}).actor,key=game.playerSavePositionKey();
  game.step(47);
  assert.notEqual(game.getState().actor.lookX,start.lookX);
  game.takeControl();game.turnAvatar(0,0);game.step(600);
  assert.equal(game.playerSavePositionKey(),key);
  game.turnAvatar(0,1);
  assert.notEqual(game.playerSavePositionKey(),key);
});

test('a movement recorder branch or blocked step cannot claim title motion as player travel',t=>{
  const {game,world,key}=opening(t);
  const recorder=world.recorder;
  assert.ok(recorder.freeze());
  assert.equal(recorder.step('left',12),12);
  assert.ok(recorder.return());
  assert.equal(game.playerSavePositionKey(),key);
  game.setLocalStepAdmission(()=>false);
  game.press('right');game.step(12);
  assert.equal(game.playerSavePositionKey(),key);
  game.setLocalStepAdmission(()=>true);game.step(12);
  assert.notEqual(game.playerSavePositionKey(),key);
});

function northboundTurn(deviceId,draw,visit){
  const game=createPlateGame(null,{openingActivities:true,demoRandom:()=>draw});
  try{
    game.start({deviceId});
    let previous=false;
    for(let tick=1;tick<=5000;tick++){
      game.step(1);
      const {name,target}=game.getState().openingActivity;
      const approaching=name==='Revive slalom' && target.x===290 && target.z===-87;
      if(approaching && !previous && --visit===0)return tick;
      previous=approaching;
    }
    assert.fail('Revive northbound turn missing at '+deviceId);
  }finally{game.destroy();}
}

test('Start during the Revive slalom leaves enough court to coast to rest without input',()=>{
  // Keep all reported takeover ticks. Also sample the actual northbound turn,
  // since braking sooner and varying the approach changes the travel time.
  for(const [deviceId,draw,first,last,visit=1] of [
    [undefined,.3,680,730],['subgame-1',.05,651,656],
    ['subgame-2',.3,755,765],['subgame-2',.3,1595,1605,2],
    ['subgame-3',.3,783,789],['hollow-soul',.3,742,748]
  ]){
    const turn=northboundTurn(deviceId,draw,visit);
    const ticks=new Set(),turnStart=turn-Math.floor((last-first)/2);
    for(let i=0;i<=last-first;i++){ticks.add(first+i);ticks.add(turnStart+i);}
    for(const tick of ticks){
      const game=createPlateGame(null,{openingActivities:true,demoRandom:()=>draw});
      try{
        const world=createWorldPlay(game,()=>null,()=>{});
        game.start({deviceId});
        const key=game.playerSavePositionKey(),label=(deviceId??'default')+' at '+tick;
        game.step(tick);
        const before=game.getState();
        assert.ok(before.openingActivity,label);
        if(tick>=turnStart && tick<=turnStart+last-first)assert.equal(before.openingActivity.name,'Revive slalom',label);
        world.takeOver();
        assert.deepEqual(game.getState().actor,before.actor,label);
        assert.equal(game.getState().openingActivity,undefined,label);
        for(let n=1;n<=180;n++){
          game.step(1);
          assert.equal(game.getState().actor.inVoid,false,label+' + '+n);
        }
        assert.equal(game.getState().actor.grounded,true,label);
        assert.equal(game.playerSavePositionKey(),key,label);
        game.press('right');game.step(12);
        assert.notEqual(game.playerSavePositionKey(),key,label);
      }finally{game.destroy();}
    }
  }
});
