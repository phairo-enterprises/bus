import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {createTurnRendering} from '../plate/turn-rendering.js';
import {createPlayTurnClock} from '../plate/play-turn-clock.js';

test('both game entry points load the foreground pressure panel styles',async()=>{
  for(const file of ['../index.html','../plate/index.html']){
    const page=await readFile(new URL(file,import.meta.url),'utf8');
    assert.match(page,/<link\b[^>]*rel="stylesheet"[^>]*href="\/plate\/play-turn\.css(?:\?[^"]*)?"/,file);
  }
});

test('local preparation waits for the selected path, compositor and tile reads, then releases held movement',()=>{
  const clock=createPlayTurnClock(120),actor={x:0,y:0,z:0},state={map:{},actor};
  let idle,textureReady=false,tilesLoading=true,prepared=0,warms=0;
  const still={style:{},setAttribute(){},getContext:()=>null};
  const renderer={viewAngles:()=>['follow',0,0],warmView(){warms++;return textureReady;},
    frameSource:()=>({width:100,height:100,style:{},ownerDocument:{createElement:()=>still,
      defaultView:{requestIdleCallback(fn){idle=fn;return 1;},cancelIdleCallback(){idle=null;}}}})};
  const turns=createTurnRendering(renderer),game={
    get playTurn(){return clock.state;},get preparingTerrain(){return tilesLoading;},
    *turnPredictions(){for(const seconds of [.125,.25,.375,.5,1])yield {...actor,seconds,choice:'continue'};},
    finishPreparation(round){prepared++;clock.prepared(round);}
  };
  clock.notePaint(1,70);clock.notePaint(81,75);clock.advance(82);
  const move=()=>({choice:'continue',forward:true});
  let now=100;
  function render(){
    turns.prepare(state,now,game);idle({timeRemaining:()=>8});
    clock.advance(now,null,true,move);now+=16;
  }
  for(let i=0;i<5;i++)render();
  assert.ok(warms>0);assert.equal(prepared,0);
  textureReady=true;render();assert.equal(prepared,0);
  tilesLoading=false;render();
  assert.equal(prepared,1);assert.equal(clock.state.phase,'playback');
  assert.equal(clock.state.script.forward,true);assert.ok(now<1000);
});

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
  turns.painted(state.map,false,false);
  assert.equal(captured.length,0);
  turns.painted(state.map,false,true);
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
      turns.painted(state.map,true,false);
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

test('a held turn repaints once per viewport change and cannot reuse a pre-rotation image',()=>{
  const view={devicePixelRatio:1,requestIdleCallback:()=>1,cancelIdleCallback(){}};
  const sizes=[],still={style:{},setAttribute(){},remove(){this.parentNode=null;},
    getContext:()=>({clearRect(){},drawImage:s=>sizes.push([s.width,s.height])})};
  const source={style:{opacity:'.7'},width:800,height:450,clientWidth:800,clientHeight:450,
    after(node){node.parentNode=this;},ownerDocument:{createElement:()=>still,defaultView:view}};
  const renderer={cameraInputRevision:0,frameSource:()=>source,viewAngles:()=>['follow',0,0]};
  const turns=createTurnRendering(renderer),game={playTurn:null};
  const state={map:{},actor:{x:1,y:2,z:3},tick:12};
  let time=0;
  const prepare=()=>turns.prepare(state,time+=16,game);
  function repaint(){
    assert.deepEqual(prepare(),{hold:true,paint:true});
    assert.equal(source.style.opacity,'.7');
    assert.ok(!still.parentNode);
    source.width=source.clientWidth*view.devicePixelRatio;
    source.height=source.clientHeight*view.devicePixelRatio;
    turns.painted(state.map,true,false);
    assert.deepEqual(prepare(),{hold:true,paint:false});
    assert.equal(still.parentNode,source);
    assert.equal(source.style.opacity,'0');
  }
  prepare();turns.painted(state.map,false,true);
  source.clientWidth=390;source.clientHeight=844;
  game.playTurn={source:'network',phase:'planning',round:4,serial:1};
  repaint();
  source.clientWidth=844;source.clientHeight=390;
  repaint();
  game.playTurn.phase='waiting';
  view.devicePixelRatio=2;
  repaint();
  assert.deepEqual(sizes,[[800,450],[390,844],[844,390],[1688,780]]);
  assert.equal(state.tick,12);
  assert.equal(renderer.cameraInputRevision,0);
  game.playTurn=null;
  assert.deepEqual(prepare(),{hold:false,paint:true});
  assert.equal(source.style.opacity,'.7');
});
