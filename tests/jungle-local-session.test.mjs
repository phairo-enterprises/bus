import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createWorldPlay} from '../plate/world-play.js';
import {plateToWorld} from '../plate/world-coordinates.js';

function scene(t){
  const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
  const world=createWorldPlay(game,()=>null,()=>{});
  game.start({mode:'play'});
  t.after(()=>game.destroy());
  return {game,world};
}
function mm({x,y,z}){
  const p=plateToWorld(x,y,z);
  return [p.x,p.y,p.z].map(n=>Math.round(n*1000));
}
test('a real transfer planning window cannot spend the countdown or advance a runner',t=>{
  let frame,link=null;
  const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld,
    requestFrame:fn=>{frame=fn;return 1;},cancelFrame(){},readBudgetPressure:()=>link});
  t.after(()=>game.destroy());
  const world=createWorldPlay(game,()=>null,()=>{});
  game.start({mode:'play'});
  assert.equal(world.jungle.request('race').remaining,3600);
  const actors=()=>world.view(game.getState()).peers;
  const initial=actors();
  frame(0);
  link={source:'network',interval:500,waiting:false};
  frame(25);
  assert.equal(game.playTurn.phase,'planning');
  const due=game.playTurn.nextAt;
  link=null;
  frame(due-1);
  assert.equal(world.jungle.ticket.remaining,3600);
  assert.deepEqual(actors(),initial);
  frame(due);
  assert.equal(game.playTurn.phase,'playback');
  assert.equal(world.jungle.ticket.remaining,3600);
  for(let i=1;i<=5;i++)frame(due+i*100);
  assert.equal(game.getState().tick,60);
  assert.equal(world.jungle.ticket.remaining,3540);
  assert.notDeepEqual(actors(),initial);
  game.setPaused(true);
  frame(due+8000);
  assert.equal(world.jungle.ticket.remaining,3540);
});
test('two synthetic runners move on the T only in the local race phase',t=>{
  const {game,world}=scene(t);
  const runners=()=>(world.view(game.getState()).peers??[]).filter(p=>p.id.startsWith('stage-runner-'));
  assert.deepEqual(runners(),[]);
  const original=game.getState().actor;
  assert.ok(game.setRatRaceActive(true));
  const pair=runners();
  assert.equal(pair.length,2);
  assert.ok(pair.every(p=>p.strawman && !p.name && !p.badge && p.kind==='strawman'));
  const previous=structuredClone(pair);
  for(let tick=1;tick<=288;tick++){
    if(tick===34)assert.ok(game.setRaceExteriorVisible(false));
    game.step();
    const now=runners();
    for(let i=0;i<2;i++){
      const p=now[i];
      assert.equal(p.id,pair[i].id);
      assert.ok(Math.hypot(p.x-previous[i].x,p.z-previous[i].z)>0);
      assert.equal(Math.hypot(p.x-previous[i].x,p.z-previous[i].z),2.75);
      assert.ok(!p.name && !p.vehicle);
      previous[i]=p;
    }
  }
  assert.deepEqual(previous,pair);
  const end=game.getState().actor;
  for(const key of ['x','y','z'])assert.equal(end[key],original[key]);
  assert.ok(game.setRatRaceActive(false));
  assert.deepEqual(runners(),[]);
  assert.equal(world.jungle.save(),undefined);
});
test('local Watch Rat Race samples the actual registered racer and active gates',t=>{
  const {game,world}=scene(t);
  assert.equal(world.localRaceSample(),null);
  assert.ok(world.action('enterRace'));
  const course=game.courtyardMap.sharedJungle;
  const first=world.localRaceSample(),initial=game.getState(),player=first.racers[0];
  assert.equal(first.registered,true);
  assert.equal(first.racers.length,1);
  assert.equal(player.id,'device-player');
  assert.deepEqual([player.x,player.y,player.z],mm(initial.actor));
  assert.deepEqual(first.landmarks.gates.map(({x,y,z})=>[x,y,z]),course.checkpoints.map(mm));
  assert.ok(game.setRaceExteriorVisible(false));
  game.press('left');game.step(30);game.press('left',false);
  const current=game.getState();
  const next=world.localRaceSample(),row=next.racers[0];
  assert.notEqual(row.x,player.x);
  assert.equal(row.sampledTick,current.tick);
  assert.deepEqual([row.x,row.y,row.z],mm(current.actor));
  assert.deepEqual(next.landmarks,first.landmarks);
  assert.deepEqual(game.getState().actor,current.actor);
  assert.ok(world.action('leaveRoom'));
  assert.equal(world.localRaceSample(),null);
});
