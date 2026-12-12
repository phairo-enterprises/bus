import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';

const motion=({x,y,z,vx,vy,vz,grounded,inVoid,spinAngle})=>[x,y,z,vx,vy,vz,grounded,inVoid,spinAngle];
const tap=(game,key)=>{game.press(key);game.press(key,false);};

function takeOver(ticks,draw=.1){
  const game=createPlateGame(null,{openingActivities:true,demoRandom:()=>draw});
  const world=createWorldPlay(game,()=>null,()=>{});
  game.start();
  const parked=game.playerSavePositionKey();
  game.step(ticks);
  const {actor,gear}=game.getState();
  world.takeOver();
  assert.deepEqual(game.getState().actor,actor);
  assert.equal(game.getState().gear,gear);
  assert.equal(game.playerSavePositionKey(),parked);
  return {game,parked,actor};
}

test('Start drops unspent opening stick samples before a stationary ball can launch',()=>{
  for(const ticks of [1,2,3]){
    const {game,parked,actor}=takeOver(ticks);
    try{
      assert.equal(Math.hypot(actor.vx,actor.vz),0);
      game.step(60);
      assert.deepEqual(game.getState().actor,actor);
      assert.equal(game.playerSavePositionKey(),parked);
    }finally{game.destroy();}
  }
});

test('looking around after Start cannot steer a neutral coast or an airborne landing',()=>{
  function coast(ticks,draw,turn){
    const {game,actor,parked}=takeOver(ticks,draw);
    try{
      if(turn)assert.ok(game.turnAvatar(turn,0));
      const trace=[];
      for(let i=0;i<180;i++){
        game.step();
        const {actor:a}=game.getState();
        assert.equal(a.inVoid,false);
        trace.push(motion(a));
      }
      const end=game.getState().actor;
      assert.ok(end.grounded && !end.vx && !end.vy && !end.vz);
      if(!turn)assert.equal(game.playerSavePositionKey(),parked);
      else assert.notEqual(end.lookX,actor.lookX);
      return {actor,trace};
    }finally{game.destroy();}
  }
  for(const [ticks,draw] of [[10,.1],[30,.4],[160,.1],[180,.1]]){
    const {actor,trace}=coast(ticks,draw,0);
    if(draw===.4)assert.equal(actor.grounded,false);
    for(const turn of [196,-196,393]){
      const rotated=coast(ticks,draw,turn).trace;
      for(let i=0;i<trace.length;i++)assert.deepEqual(rotated[i],trace[i],ticks+' + '+(i+1));
    }
  }
});

test('the first tap during an opening dash survives the burst without bending the launch',()=>{
  const probe=createPlateGame(null,{openingActivities:true,demoRandom:()=>.1});
  let launch=0;
  try{
    probe.start();
    for(let i=1;i<=600;i++){
      probe.step();
      const {actor}=probe.getState();
      if(actor.grounded && actor.spinAngle){launch=i;break;}
    }
  }finally{probe.destroy();}
  assert.ok(launch);
  for(let offset=0;offset<11;offset++){
    const neutral=takeOver(launch+offset),steer=takeOver(launch+offset);
    try{
      tap(steer.game,'right');
      let changed=false;
      for(let i=1;i<=90;i++){
        neutral.game.step();steer.game.step();
        const a=neutral.game.getState().actor,b=steer.game.getState().actor;
        if(i<=11-offset)assert.deepEqual(motion(b),motion(a));
        changed ||= a.x!==b.x || a.z!==b.z;
      }
      assert.ok(changed,'lost tap at dash offset '+offset);
      assert.equal(neutral.game.playerSavePositionKey(),neutral.parked);
      assert.notEqual(steer.game.playerSavePositionKey(),steer.parked);
    }finally{neutral.game.destroy();steer.game.destroy();}
  }
});

test('a handoff between blend deadlines never charges two coast steps in three ticks',()=>{
  let brakes=0;
  for(let tick=150;tick<=162;tick++){
    const {game}=takeOver(tick);
    try{
      let previous=0,last=-Infinity;
      game.onMovementSample((t,body)=>{
        const speed=body.motion?.speed;
        if(speed && speed<previous){
          assert.ok(t-last>=3,'early second brake at '+t);
          last=t;brakes++;
        }
        previous=speed;
      });
      game.step(10);
    }finally{game.destroy();}
  }
  assert.ok(brakes);
});

test('a quick brake during a manual dash shortens the coast even after blocked simulation steps',()=>{
  function run(ticks,brake,block){
    const game=createPlateGame(null);
    try{
      game.start({mode:'play'});
      game.press('right');game.press('dash');game.step();
      game.press('dash',false);game.press('right',false);
      game.step(ticks-1);
      if(brake)tap(game,'left');
      if(block){
        game.setLocalStepAdmission(()=>false);game.step(60);
        game.setLocalStepAdmission(()=>true);
      }
      game.step(12-ticks);
      const launch=game.getState().actor;
      game.step(90);
      return {launch,stop:game.getState().actor};
    }finally{game.destroy();}
  }
  const neutral=run(1,false,false);
  for(let t=1;t<12;t++){
    const brake=run(t,true,false);
    assert.deepEqual(brake.launch,neutral.launch);
    assert.ok(brake.stop.x<neutral.stop.x,'brake at tick '+t);
    assert.deepEqual(run(t,true,true),brake);
  }
});
