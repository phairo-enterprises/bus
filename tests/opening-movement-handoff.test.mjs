import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';

const motion=({x,y,z,vx,vy,vz,grounded,inVoid,spinAngle})=>[x,y,z,vx,vy,vz,grounded,inVoid,spinAngle];
const tap=(game,key)=>{game.press(key);game.press(key,false);};

function takeOver(ticks,action='idle'){
  const game=createPlateGame(null);
  const world=createWorldPlay(game,()=>null,()=>{});
  game.start({mode:'play'});
  if(action==='idle'){
    game.step(ticks);
    game.setAnalog(1,0); // Unconsumed stick input at the transfer.
  }else if(action==='dash'){
    game.press('forward');tap(game,'dash');game.step();
    game.press('forward',false);game.step(ticks-1);
  }else if(action==='run'){
    game.press('right');game.step(ticks);
  }else{
    game.press('right');
    if(action==='jump')tap(game,'jump');
    // Allow a complete input scan to release the stick before turning.
    game.step(ticks-4);game.press('right',false);game.step(4);
  }
  const parked=game.playerSavePositionKey();
  const {actor,gear}=game.getState();
  world.takeOver();
  assert.equal(game.getState().tick,ticks);
  assert.equal(game.getState().mode,'play');
  assert.equal(game.getState().movement,'gravy');
  assert.deepEqual(game.getState().actor,actor);
  assert.equal(game.getState().gear,gear);
  assert.equal(game.playerSavePositionKey(),parked);
  return {game,parked,actor};
}

test('handing back control clears unspent stick input without launching a stationary ball',()=>{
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

test('looking around after handoff cannot steer a neutral coast or an airborne landing',()=>{
  function coast(ticks,action,turn){
    const {game,actor,parked}=takeOver(ticks,action);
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
      if(!turn)assert.notEqual(game.playerSavePositionKey(),parked);
      else assert.notEqual(end.lookX,actor.lookX);
      return {actor,trace};
    }finally{game.destroy();}
  }
  for(const ticks of [10,30,160,180]){
    const action=ticks===30?'jump':'coast';
    const {actor,trace}=coast(ticks,action,0);
    assert.ok(actor.vx>0);
    assert.equal(actor.grounded,action!=='jump');
    for(const turn of [196,-196,393]){
      const rotated=coast(ticks,action,turn).trace;
      for(let i=0;i<trace.length;i++)assert.deepEqual(rotated[i],trace[i],ticks+' + '+(i+1));
    }
  }
});

test('the first tap after handoff during a forward dash survives the burst without bending the launch',()=>{
  for(let offset=0;offset<11;offset++){
    const neutral=takeOver(1+offset,'dash'),steer=takeOver(1+offset,'dash');
    try{
      assert.ok(neutral.actor.grounded && neutral.actor.spinAngle);
      assert.equal(neutral.actor.vz,-8);
      tap(steer.game,'right');
      let changed=false;
      for(let i=1;i<=90;i++){
        neutral.game.step();steer.game.step();
        const a=neutral.game.getState().actor,b=steer.game.getState().actor;
        if(i<=11-offset){
          assert.equal(a.vz,-8);
          assert.deepEqual(motion(b),motion(a));
        }
        changed ||= a.x!==b.x || a.z!==b.z;
      }
      assert.ok(changed,'lost tap at dash offset '+offset);
      assert.notEqual(neutral.game.playerSavePositionKey(),neutral.parked);
      assert.notEqual(steer.game.playerSavePositionKey(),steer.parked);
      assert.ok(steer.game.getState().actor.x>neutral.game.getState().actor.x);
    }finally{neutral.game.destroy();steer.game.destroy();}
  }
});

test('a handoff between blend deadlines never charges two coast steps in three ticks',()=>{
  for(let tick=150;tick<=162;tick++){
    const {game}=takeOver(tick,'run');
    try{
      let previous=0,last=-Infinity,deadline,brakes=0;
      game.onMovementSample((t,body)=>{
        const speed=body.motion?.speed;
        if(speed<previous){
          assert.equal(t-1,deadline);
          assert.ok(t-last>=3,'early second brake at '+t);
          last=t;brakes++;
        }
        previous=speed;
        deadline=body.motion?.nextAdmission;
      });
      game.step(10);
      assert.ok(brakes>=2);
    }finally{game.destroy();}
  }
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
