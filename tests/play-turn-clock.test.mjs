import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlayTurnClock} from '../plate/play-turn-clock.js';
import {createPlateGame} from '../plate/plate-runtime.js';

test('ordinary 30 Hz display delivers 120 Hz physics and an isolated missed frame recovers',()=>{
  const clock=createPlayTurnClock(120);
  let ticks=0;
  for(let i=0;i<=30;i++)ticks+=clock.advance(i*1000/30);
  assert.equal(ticks,120);
  assert.equal(clock.advance(1075),9);
  assert.equal(clock.state,null);
});

test('sustained rendering pressure enters bounded input turns and reopens capacity over successive slots',()=>{
  const clock=createPlayTurnClock(120);
  for(const t of [0,55,110,165])clock.advance(t);
  assert.equal(clock.state.source,'rendering');
  const due=clock.state.nextAt;
  assert.equal(clock.advance(due-1),0);
  assert.equal(clock.advance(due),8);
  const periods=[];
  for(let now=due+16;now<due+2200;now+=16){
    const ticks=clock.advance(now);
    if(clock.state?.phase==='recovering')periods.push(clock.state.interval);
    assert.ok(ticks<=8);
  }
  assert.ok(new Set(periods).size>=2);
  assert.equal(clock.state,null);
});

function driver(){
  let animate,link=null;
  const game=createPlateGame(null,{requestFrame:callback=>{animate=callback;return 1;},cancelFrame(){},
    readNetworkPressure:()=>link});
  game.start({mode:'play'});
  return {game,frame:t=>animate(t),link:value=>{link=value;}};
}

test('a stalled turn keeps the dash chord and ignores direction taps made before a neutral press',()=>{
  for(const [chord,heading] of [['released',null],['key','forward'],['stick','left']]){
    const sim=driver(),samples=[];
    sim.game.onMovementSample((_tick,_actor,input)=>samples.push(input));
    sim.frame(0);sim.frame(25);sim.link({waiting:true,interval:400,retryAt:750});sim.frame(40);
    if(chord==='stick'){
      sim.game.setAnalog(-1,0);sim.game.press('dash');sim.game.setAnalog(1,0);
    }else{
      sim.game.press('forward');
      if(chord==='released')sim.game.press('forward',false);
      sim.game.press('dash');sim.game.press('forward',false);sim.game.press('backward');
    }
    sim.link(null);sim.frame(851);
    const input=samples[3];
    assert.equal(input.dash,Boolean(heading));
    if(heading==='forward')assert.ok(input.forward && !input.backward);
    if(heading==='left')assert.ok(input.stick.x<0);
    sim.game.destroy();
  }
});

test('released movement and clutch survive a stalled receipt for one tick, and pause clears pending input',()=>{
  const sim=driver(),reference=driver(),samples=[];
  sim.game.onMovementSample((tick,actor,input)=>samples.push([input.right,input.clutch]));
  sim.frame(0);sim.frame(25);
  reference.game.step(3);
  sim.link({waiting:true,interval:400,retryAt:750});
  sim.frame(40);
  assert.equal(sim.game.playTurn.source,'network');
  for(const key of ['right','clutch']){
    sim.game.press(key);sim.game.press(key,false);
  }
  sim.frame(600);sim.frame(850);
  assert.equal(sim.game.getState().tick,3);
  sim.link(null);sim.frame(851);
  reference.game.press('right');reference.game.press('clutch');reference.game.step();
  reference.game.press('right',false);reference.game.press('clutch',false);reference.game.step(7);
  const moved=sim.game.getState(),expected=reference.game.getState();
  assert.equal(moved.tick,11);
  assert.deepEqual(moved.actor,expected.actor);
  assert.deepEqual(samples[3],[true,true]);
  assert.ok(samples.slice(4).every(([right,clutch])=>!right && !clutch));
  sim.game.press('right');sim.game.press('clutch');
  sim.game.setPaused(true);sim.game.setPaused(false);sim.frame(20000);
  assert.equal(sim.game.playTurn,null);assert.equal(sim.game.getState().tick,11);
  sim.frame(20010);
  assert.deepEqual(samples.at(-1),[false,false]);
});
