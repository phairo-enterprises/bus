import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {courtyardInputs} from './courtyard-inputs.mjs';

function opening(t,random=.1,ticks=168){
  const game=createPlateGame(null,{openingActivities:true,demoRandom:()=>random});
  const world=createWorldPlay(game,()=>null,()=>{});
  t.after(()=>game.destroy());
  const start=game.start({mode:'demo'}).actor,key=game.playerSavePositionKey();
  game.step(ticks);
  assert.equal(game.getState().mode,'play');
  assert.deepEqual(game.getState().actor,start);
  assert.equal(game.playerSavePositionKey(),key);
  assert.ok(world.canCapture());
  world.takeOver();
  assert.deepEqual(game.getState().actor,start);
  assert.equal(game.getState().openingActivity,undefined);
  assert.ok(world.canCapture());
  return {game,world,key};
}

test('the title protects a parked save and admitted dash and jump momentum survive handback',t=>{
  const ui=readFileSync(new URL('../plate/plate-ui.js',import.meta.url),'utf8');
  const first=ui.indexOf('const entrancePosition='),last=ui.indexOf('function frame(time)',first);
  assert.ok(first>=0 && last>first);
  for(const [random,ticks,action] of [[.1,168,'dash'],[.4,30,'jump']]){
    const {game,world,key}=opening(t,random,ticks);
    const parked=world.capture(),prior=structuredClone(parked),writes=[];
    let checkpoint;
    const context={game,world,choosingEntry:true,sandbox:{},shellActive:()=>true,isHollowSoul:()=>false,
      raceSpectator:false,savedLocalPlayer:()=>parked,savedSceneHolds:new Set(),toast:assert.fail,
      demoSave:{start:(_,save)=>{checkpoint=save;},retainPlayer:(next,previous)=>{writes.push({next,previous});}}};
    runInNewContext(ui.slice(first,last),context);
    checkpoint();checkpoint(parked);
    assert.deepEqual(writes,[]);
    context.choosingEntry=false;
    checkpoint();
    assert.deepEqual(writes,[]);
    game.press('right');game.press(action);game.step(6);
    const moving=game.getState().actor;
    if(action==='jump')assert.equal(moving.grounded,false);
    assert.notEqual(game.playerSavePositionKey(),key);
    const handoff=world.capture();
    world.takeOver();
    assert.deepEqual(game.getState().actor,moving);
    game.step(600);
    const settled=game.getState().actor;
    assert.notEqual(settled.x,moving.x);
    assert.equal(settled.grounded,true);
    assert.notEqual(game.playerSavePositionKey(),key);
    checkpoint();
    assert.equal(writes.length,1);
    assert.deepEqual(parked,prior);
    assert.equal(JSON.parse(writes[0].next).session.actor.x,world.capture().session.actor.x);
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

test('a side-facing cabinet preserves the saved heading until an actual turn',t=>{
  const game=createPlateGame(null,{openingActivities:true,demoRandom:()=>.1});
  t.after(()=>game.destroy());
  const start=game.start({deviceId:'subgame-3'}).actor,key=game.playerSavePositionKey();
  game.step(47);
  assert.equal(game.getState().actor.lookX,start.lookX);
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
  const {game,step,view}=courtyardInputs(draw);
  try{
    game.start({deviceId});
    let previous=false;
    for(let tick=1;tick<=5000;tick++){
      step();
      const {name,target}=view();
      const approaching=name==='Revive slalom' && target.x===290 && target.z===-87;
      if(approaching && !previous && --visit===0)return tick;
      previous=approaching;
    }
    assert.fail('Revive northbound turn missing at '+deviceId);
  }finally{game.destroy();}
}

test('releasing admitted Revive slalom inputs leaves enough court to coast to rest',()=>{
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
      const {game,step,view}=courtyardInputs(draw);
      try{
        game.start({deviceId});
        const key=game.playerSavePositionKey(),label=(deviceId??'default')+' at '+tick;
        step(tick);
        const before=game.getState();
        assert.equal(before.mode,'play',label);
        if(tick>=turnStart && tick<=turnStart+last-first)assert.equal(view().name,'Revive slalom',label);
        game.takeControl();
        assert.deepEqual(game.getState().actor,before.actor,label);
        assert.equal(game.getState().openingActivity,undefined,label);
        for(let n=1;n<=180;n++){
          game.step(1);
          assert.equal(game.getState().actor.inVoid,false,label+' + '+n);
        }
        assert.equal(game.getState().actor.grounded,true,label);
        const settled=game.playerSavePositionKey();
        assert.notEqual(settled,key,label);
        game.press('right');game.step(12);
        assert.notEqual(game.playerSavePositionKey(),settled,label);
      }finally{game.destroy();}
    }
  }
});
