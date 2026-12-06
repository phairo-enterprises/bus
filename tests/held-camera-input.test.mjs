import assert from 'node:assert/strict';
import test from 'node:test';
import {createTurnRendering} from '../plate/turn-rendering.js';
import {createPlayTurnClock} from '../plate/play-turn-clock.js';

test('camera input refreshes a planning or waiting image once without consuming a movement tick',()=>{
  const clock=createPlayTurnClock(120),link={source:'network',waiting:true,interval:500};
  const state={map:{},actor:{x:0,y:0,z:0}};
  const game={get playTurn(){return clock.state;}};
  const captured=[];
  const still={style:{},setAttribute(){},remove(){this.parentNode=null;},
    getContext:()=>({clearRect(){},drawImage:source=>captured.push([source.paint,source.style.opacity])})};
  const source={style:{opacity:'.6'},width:800,height:450,paint:1,after(node){node.parentNode=this;},
    ownerDocument:{createElement:()=>still,defaultView:{requestIdleCallback:()=>1,cancelIdleCallback(){}}}};
  const renderer={cameraInputRevision:0,frameSource:()=>source,viewAngles:()=>['follow',0,0]};
  const turns=createTurnRendering(renderer);
  clock.advance(0);
  assert.deepEqual(turns.prepare(state,0,game),{hold:false,paint:false});
  turns.painted(state.map,false,90,16);
  assert.deepEqual(captured,[[1,'.6']]);
  clock.advance(10,link);
  clock.configure(1000,false);
  assert.equal(clock.state.phase,'planning');
  function frame(time,expectedPhase,changed){
    if(changed)renderer.cameraInputRevision++;
    assert.equal(clock.advance(time,link),0);
    assert.equal(clock.state.phase,expectedPhase);
    assert.deepEqual(turns.prepare(state,time,game),{hold:true,paint:changed});
    if(changed){
      assert.equal(still.parentNode,null);
      assert.equal(source.style.opacity,'.6');
      source.paint++;
      turns.painted(state.map,true,75,16);
    }
    assert.equal(still.parentNode,source);
    assert.equal(source.style.opacity,'0');
    assert.equal(still.style.opacity,'.6');
  }
  frame(20,'planning',false);
  frame(30,'planning',true);
  frame(40,'planning',false);
  assert.equal(clock.submit({choice:'continue'}),true);
  frame(50,'waiting',true);
  frame(60,'waiting',false);
  assert.deepEqual(captured,[[1,'.6'],[2,'.6'],[3,'.6']]);
  turns.reset();
  assert.equal(source.style.opacity,'.6');
});
