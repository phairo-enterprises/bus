import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {createWorldDemo,PROOF_COURSE} from '../plate/world-demo.js';
import {plateFloorAt} from '../plate/tectonic-plates.js';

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

test('a two-sample courtyard clip plays once before the bot continues from the last pose',()=>{
  const browser=device(),game=createPlateGame(null),demo=createWorldDemo(browser);
  try{
    const state=game.start({mode:'play'});
    demo.start(state);demo.view({...state,tick:240});demo.stop();
    const saved=browser.values.get(key);
    const x=state.actor.x+9;
    demo.record({...state,tick:1});
    demo.record({...state,tick:5,actor:{...state.actor,x}});
    demo.start({...state,tick:6});
    assert.equal(demo.view({...state,tick:6}).actor.x,state.actor.x);
    assert.equal(demo.view({...state,tick:10}).actor.x,x);
    const next=demo.view({...state,tick:14});
    assert.equal(next.actor.x,x);
    assert.equal(next.demoSource,'bot');
    assert.ok(demo.view({...state,tick:134}).actor.z>state.actor.z+20);
    demo.stop();
    assert.equal(browser.values.get(key),saved);
    assert.deepEqual(game.getState().actor,state.actor);
  }finally{game.destroy();}
});

test('a longer bot tour stops at several real stations without snapping back to spawn',()=>{
  const game=createPlateGame(null),demo=createWorldDemo({});
  try{
    const state=game.start(),stations=new Set();
    demo.start(state);
    let prior=state.actor,still=0;
    for(let tick=6;tick<=12000;tick+=6){
      const {actor}=demo.view({...state,tick});
      const travel=Math.hypot(actor.x-prior.x,actor.z-prior.z);
      assert.ok(travel<18 && actor.grounded && actor.y===430,'tick '+tick);
      still=travel===0?still+6:0;
      assert.ok(still<=60);
      if(still>=30){
        for(const d of state.map.devices){
          if(Math.hypot(actor.x-d.x-90*d.normalX,actor.z-d.z-90*d.normalZ)<12)stations.add(d.id);
        }
      }
      prior=actor;
    }
    assert.equal(stations.size,5);
  }finally{game.destroy();}
});

test('a recent Subgame 7 approach clears the Drive Revive counter and rejoins the courtyard tour',()=>{
  const browser=device(),game=createPlateGame(null),demo=createWorldDemo(browser);
  try{
    const state=game.start({mode:'play'});
    const cabinet=state.map.devices.find(d=>d.id==='subgame-7');
    const x=cabinet.x,z=cabinet.z+90;
    // End a short recording in the west gallery. Follow the temporary tour
    // through the motor hall without replacing the saved local bot.
    demo.record({...state,tick:0,actor:{...state.actor,x:x-1,z}});
    demo.record({...state,tick:4,actor:{...state.actor,x,z}});
    demo.start({...state,tick:8});
    let prior=demo.view({...state,tick:16}).actor,entered=false,reversals=0;
    assert.deepEqual([prior.x,prior.z],[x,z]);
    for(let tick=20;tick<=1456;tick+=4){
      const {actor}=demo.view({...state,tick});
      assert.ok(actor.grounded && actor.y===430);
      assert.ok(Math.hypot(actor.x-prior.x,actor.z-prior.z)<12,'continuous travel at '+tick);
      if(actor.x<0 && actor.lookX*prior.lookX<0)reversals++;
      if(actor.x>559 && actor.z>=553){entered=true;break;}
      prior=actor;
    }
    assert.ok(entered,'tour must reach Rat Race from the west gallery');
    assert.ok(reversals<10,'rapid reversals beside the counter: '+reversals);
    demo.stop();
    assert.equal(browser.values.has(key),false);
    assert.deepEqual(game.getState().actor,state.actor);
  }finally{game.destroy();}
});

test('the tour leaves tight gallery and house corners and completes the house bridge crossing on foot',()=>{
  const game=createPlateGame(null);
  try{
    const state=game.start({mode:'play'});
    for(const [label,x,z] of [
      ['gallery back edge',-1670,-41],
      ['shallow motor hall approach',-1668,0],
      ['south house corner',404,661],
      ['diagonal house corner',415,695],
      ['house bridge',531,589],
      ['motor hall wall contact',-356,56]
    ]){
      const demo=createWorldDemo({}),start={...state,actor:{...state.actor,x,z}};
      demo.start(start);
      let prior=demo.view(start).actor,spiral=false,arrived=false;
      for(let tick=4;tick<=1800;tick+=4){
        const {actor}=demo.view({...start,tick});
        assert.ok(actor.grounded && actor.y===430,label+' left the deck at '+tick);
        assert.ok(Math.hypot(actor.x-prior.x,actor.z-prior.z)<12,label+' skipped a segment at '+tick);
        if(Math.hypot(actor.x-600,actor.z-320)<18)spiral=true;
        if(spiral && Math.hypot(actor.x-600,actor.z-610)<18){arrived=true;break;}
        prior=actor;
      }
      assert.ok(arrived,label+' did not cross the spiral and reach Rat Race');
      demo.stop();
    }
  }finally{game.destroy();}
});

test('a saved tour behind the Peer counter clears the counter once and resumes mid-jump',()=>{
  const game=createPlateGame(null),browser=device(),demo=createWorldDemo(browser);
  try{
    game.start({mode:'play'});
    assert.ok(game.placeActor({x:852,y:430,z:480}));
    const state=game.getState();
    assert.ok(state.actor.grounded);
    demo.start(state);
    let prior=state.actor,jumps=0,arrived=false,resumed;
    for(let tick=1;tick<=1000;tick++){
      const frame={...state,tick},a=demo.view(frame).actor;
      if(!a.grounded && prior.grounded && a.vy<0)jumps++;
      if(resumed)assert.deepEqual(resumed.view(frame).actor,a);
      if(!resumed && !a.grounded && a.y<350){
        demo.checkpoint();
        const reloaded=device();
        reloaded.values.set(key,browser.values.get(key));
        resumed=createWorldDemo(reloaded);resumed.start(frame);
        assert.deepEqual(resumed.view(frame).actor,a);
      }
      assert.ok(a.y<=430 && Math.hypot(a.x-prior.x,a.z-prior.z)<4);
      if(a.grounded && Math.hypot(a.x-600,a.z-610)<18){arrived=true;break;}
      prior=a;
    }
    assert.equal(jumps,1);
    assert.ok(arrived && resumed);
    assert.deepEqual(game.getState().actor,state.actor);
  }finally{game.destroy();}
});

test('a saved bot or the end of a walk can rejoin the tour from the Peer entry board',()=>{
  const game=createPlateGame(null);
  try{
    const state=game.start({mode:'play'});
    const board=state.map.space.plates.find(p=>p.id==='nook-peer-1-0');
    for(const [x,z,clip] of [
      [852.096923828125,487.010986328125,false],
      [852.096923828125,540.904296875,true],
      [829,622,false],
      [875,488,false]
    ]){
      const browser=device(),demo=createWorldDemo(browser);
      const at=(depth,tick)=>({...state,tick,actor:{...state.actor,x,z:depth,y:plateFloorAt(board,x,depth)}});
      const start=at(z,4);
      if(clip){demo.record(at(z-1,0));demo.record(start);}
      demo.start(start);
      assert.equal(demo.source,clip?'recent':'bot');
      let prior=start.actor,deck=false,jumps=0,spiral=false,rat=false;
      for(let tick=5;tick<=2000;tick++){
        const a=demo.view({...start,tick}).actor;
        assert.ok(Math.hypot(a.x-prior.x,a.z-prior.z)<4);
        if(a.grounded && a.y===430 && a.z<=487)deck=true;
        if(!a.grounded && prior.grounded){assert.ok(deck && a.vy<0);jumps++;}
        if(a.grounded && Math.hypot(a.x-600,a.z-320)<12)spiral=true;
        if(spiral && a.grounded && Math.hypot(a.x-600,a.z-610)<18){rat=true;break;}
        prior=a;
      }
      assert.ok(rat,'missing tour from '+x+','+z);
      assert.equal(jumps,1);
      demo.stop();
      assert.equal(browser.values.has(key),!clip);
    }
    assert.deepEqual(game.getState().actor,state.actor);
  }finally{game.destroy();}
});

test('an old suspended bot near the Peer ramp can recover through an earned jump',()=>{
  const game=createPlateGame(null);
  try{
    const state=game.start({mode:'play'});
    for(const [offset,groundJump] of [[0,true],[0,false],[1,true]]){
      const browser=device(),prior=createWorldDemo(browser);
      // Coordinates from a previous millimetre save read as an exact
      // local pose. The stationary body is below the gravity plane.
      const start={...state,actor:{...state.actor,x:3490189/4096,y:1807962/4096+offset,
        z:2215498/4096,grounded:false,inVoid:true},abilities:{...state.abilities,groundJump}};
      prior.start(start);
      const before=prior.view({...start,tick:120}).actor;
      prior.stop();
      const saved=JSON.parse(browser.values.get(key));
      assert.equal(saved.blocked,120);
      assert.equal(saved.body.inVoid,true);
      const resumed=createWorldDemo(browser);
      resumed.start(state);
      let actor=resumed.view(state).actor,board=false,rejoined=false;
      assert.deepEqual([actor.x,actor.y,actor.z],[before.x,before.y,before.z]);
      for(let tick=1;tick<=1200;tick++){
        const a=resumed.view({...state,tick}).actor;
        assert.ok(Math.hypot(a.x-actor.x,a.y-actor.y,a.z-actor.z)<9);
        if(a.grounded && a.z>487)board=true;
        if(a.grounded && Math.hypot(a.x-600,a.z-320)<12){rejoined=true;break;}
        if(offset || !groundJump)assert.deepEqual([a.x,a.y,a.z],[before.x,before.y,before.z]);
        actor=a;
      }
      assert.equal(board,groundJump && !offset);
      assert.equal(rejoined,board);
      resumed.stop();
    }
    assert.deepEqual(game.getState().actor,state.actor);
  }finally{game.destroy();}
});

test('a tour without a ground jump cannot invent an exit over the Peer counter',()=>{
  const game=createPlateGame(null),demo=createWorldDemo({});
  try{
    const state=game.start({mode:'play'});
    demo.start({...state,actor:{...state.actor,x:852,z:480},abilities:{...state.abilities,groundJump:false}});
    for(let tick=1;tick<=240;tick++){
      const {actor}=demo.view({...state,tick});
      assert.equal(actor.y,430);
      assert.ok(actor.grounded && actor.z>=468);
    }
  }finally{game.destroy();}
});
