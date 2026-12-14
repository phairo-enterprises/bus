import {startRace} from './start-race.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {PLATE_MAPS} from '../plate/plate-maps.js';

const courses=['rat-002','rat-023','rat-024','rat-025'].map(id=>PLATE_MAPS.find(map=>map.id===id));
function sideRace(t,map=courses[0]){
  let frame,pressure;
  const game=createPlateGame(null,{maps:[map],requestFrame:f=>{frame=f;return 1;},
    cancelFrame(){},readBudgetPressure:()=>pressure});
  t.after(()=>game.destroy());
  startRace(game,map.id);
  function plan(){pressure={interval:500};frame(0);pressure=null;}
  function play(){
    const first=game.playTurn.nextAt;
    frame(first);
    for(let i=1;i<=5;i++)frame(first+i*25);
  }
  return {game,actor:()=>game.getState().actor,plan,play};
}

test('the horizontal stick moves the side courses like Left and Right and releases cleanly',t=>{
  for(const map of courses){
    assert.ok(!map.space&&!map.depthCourse);
    const {game,actor}=sideRace(t,map);
    const x=actor().x;
    game.setAnalog(0,-1);game.step(3);
    game.setAnalog(.1,1);game.step(3);
    assert.equal(actor().x,x);
    game.setAnalog(.6,.6);game.step(6);
    assert.equal(actor().x,x+.1875,map.id);
    assert.equal(actor().z,0);
    game.setAnalog(0,0);game.step(4);assert.equal(actor().x,x+.4375);
    game.setAnalog(-.6,0);game.step(4);assert.equal(actor().x,x+.375);
    game.setAnalog(1,0);game.press('left');game.step(2);assert.equal(actor().x,x+.25);
    game.press('left',false);game.step();assert.equal(actor().x,x+.1875);
    game.step(12);assert.ok(actor().vx>0);
    game.setAnalog(0,0);game.step(18);assert.equal(actor().vx,0);
  }
});

test('Peaks submits the same horizontal move shown in the turn forecast',t=>{
  for(const [choice,sign] of [['continue',1],['reverse',-1],['stop',0]]){
    const {game,actor,plan,play}=sideRace(t);
    plan();
    game.configureTurn({choice,automatic:false});
    game.setAnalog(.8,-.55);
    const x=actor().x;
    const point=game.turnPredictions().find(p=>p?.choice===choice);
    assert.equal(point.x,x+sign*.85400390625,choice);
    assert.ok(game.submitTurn());game.setAnalog(0,0);
    play();assert.equal(actor().x,point.x,choice);assert.equal(actor().z,0);
  }
});

test('an earned Peaks Dash takes the stick direction at the press',t=>{
  for(const scheduled of [false,true]){
    const stick=sideRace(t),keys=sideRace(t);
    for(const sim of [stick,keys]){
      const {game}=sim;
      game.setHasDash(true);
      if(scheduled)sim.plan();
      if(sim===stick)game.setAnalog(1,0);else game.press('right');
      game.press('dash');game.press('dash',false);
      game.setAnalog(0,0);game.press('right',false);game.press('left');
      if(scheduled){assert.ok(game.submitTurn());sim.play();}else game.step();
    }
    assert.ok(keys.actor().x>courses[0].spawn[0]);
    assert.deepEqual(stick.actor(),keys.actor());
  }
});
