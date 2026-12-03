import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {createWorldDemo,PROOF_COURSE} from '../plate/world-demo.js';

const key='max.local-demo.attract.v1';
function device(){
  const values=new Map(), events=new EventTarget();
  return {values,clearTimeout,setTimeout,localStorage:{getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)},
    addEventListener:events.addEventListener.bind(events),pagehide:()=>events.dispatchEvent(new Event('pagehide'))};
}
function session(browser){
  let world;
  const game=createPlateGame(null,{externalDriver:map=>world?.drives(map)});
  game.start({mode:'demo'});
  world=createWorldPlay(game,()=>null,()=>{},browser);
  function view(steps){game.step(steps);return world.view(game.getState());}
  return {game,world,view};
}
test('a fresh title stays parked, then Demo resumes the bot turn and its full physics on the same sphere',()=>{
  const browser=device(),a=session(browser);
  const title=a.view(70);assert.equal(title.demoSource,undefined);assert.equal(browser.values.has(key),false);
  a.world.beginDemo();
  let before=a.view(120);
  for(let i=0;i<12 && !JSON.parse(browser.values.get(key)).waypoint;i++)before=a.view(120);
  assert.ok(JSON.parse(browser.values.get(key)).waypoint,'checkpoint at a new waypoint');
  before=a.view(7);browser.pagehide();
  const stored=browser.values.get(key),save=JSON.parse(stored);
  assert.equal(save.body.x,before.actor.x*4096);assert.equal(save.body.vx,before.actor.vx*4096);
  assert.equal(save.body.logicTick,save.nextTick);assert.equal(save.elapsedTicks,save.nextTick-70);
  assert.ok(save.body.motion);assert.deepEqual([...browser.values.keys()],[key]);
  const reference=a.view(37);
  const fresh=device();fresh.values.set(key,stored);
  const b=session(fresh),parked=b.view(3).actor;
  assert.equal(fresh.values.get(key),stored);
  b.world.beginDemo();
  assert.deepEqual(b.view(0).actor,before.actor);
  const resumed=b.view(37);
  assert.deepEqual(resumed.actor,reference.actor);
  assert.deepEqual(b.game.getState().actor,parked);
  b.world.takeOver();
  const taken=b.game.getState();
  assert.equal(taken.mode,'play');
  for(const axis of ['x','y','z'])assert.equal(taken.actor[axis],reference.actor[axis]);
  assert.equal(b.world.demoSource,null);
  a.game.destroy();b.game.destroy();
});

test('recent clips and course replay take priority, and an online or nonowner bot cannot replace device progress',()=>{
  const browser=device(),game=createPlateGame(null);
  const state=game.start({mode:'play'});let local=false,owner=true;
  const demo=createWorldDemo(browser,()=>local,()=>owner);
  demo.start(state);demo.view({...state,tick:120});demo.checkpoint();
  assert.equal(browser.values.has(key),false);
  local=true;demo.view({...state,tick:240});demo.stop();assert.equal(browser.values.has(key),false);
  owner=false;demo.start(state);demo.view({...state,tick:120});demo.stop();assert.equal(browser.values.has(key),false);
  owner=true;browser.values.set(key,'{"version":0}');
  demo.start(state);assert.equal(demo.view({...state,tick:5}).demoSource,'bot');demo.stop();
  let saved=browser.values.get(key);assert.equal(JSON.parse(saved).version,1);
  owner=false;demo.start(state);demo.view({...state,tick:120});
  assert.equal(browser.values.get(key),saved);
  owner=true;demo.view({...state,tick:121});demo.stop();
  const acquired=JSON.parse(browser.values.get(key));
  assert.equal(acquired.elapsedTicks,JSON.parse(saved).elapsedTicks+1);
  saved=browser.values.get(key);
  demo.record({...state,tick:1});demo.record({...state,tick:5,actor:{...state.actor,x:state.actor.x+9}});
  demo.start({...state,tick:6});assert.equal(demo.view({...state,tick:12}).demoSource,'recent');demo.stop();
  const route=[[1,2],[2,2],[3,2],[3,1],[4,1],[5,1],[6,1],[6,2],[6,3],[7,3],[8,3],[9,3],[9,2],[10,2],[11,2],[12,2]];
  demo.receive({replay:{courseId:PROOF_COURSE.id,encoding:'cell7-tick-v1',elapsedTicks:16,splits:[3,7,12,16],
    moves:route.map(([x,y],i)=>(i+1)*128+y*13+x)}});
  demo.start(state);assert.equal(demo.view({...state,tick:20}).demoSource,'course');assert.equal(demo.stop(),null);
  assert.equal(browser.values.get(key),saved);game.destroy();
});
