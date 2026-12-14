import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createWorldPlay} from '../plate/world-play.js';
import {createWorldSandbox} from '../plate/world-sandbox.js';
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
  // The unchanged T coordinates now use the real Gravy gearbox. Observe
  // two complete laps of each patrol, including the brake at each corner.
  const corners=[
    [[125,418,-6630],[228,418,-6586],[349,473,-6586],[452,473,-6630],[900,473,-6630]],
    [[89,572,-6619],[165,572,-6586],[257,539,-6586],[333,539,-6619],[669,539,-6619]]
  ];
  const moving=[0,0],idle=[0,0];
  for(let tick=1;tick<=900;tick++){
    if(tick===34)assert.ok(game.setRaceExteriorVisible(false));
    game.step();
    const now=runners();
    for(let i=0;i<2;i++){
      const p=now[i];
      assert.equal(p.id,pair[i].id);
      const distance=Math.hypot(p.x-previous[i].x,p.z-previous[i].z);
      if(distance){moving[i]++;idle[i]=0;}else idle[i]++;
      assert.ok(distance<.59 && idle[i]<=16);
      if(tick===14)assert.equal(distance,.125);
      if(tick===30)assert.ok(distance>.4);
      if(tick===corners[i][0]?.[0]){
        assert.deepEqual([tick,p.x,p.z],corners[i].shift());
        if(p.x===pair[i].x && p.z===pair[i].z)assert.deepEqual(p,pair[i]);
      }
      assert.ok(!p.name && !p.vehicle);
      previous[i]=p;
    }
  }
  assert.deepEqual(corners,[[],[]]);
  assert.deepEqual(moving,[845,777]);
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

test('local Jungle lobby runners leave World human capacity unchanged',async t=>{
  const host={performance,clearTimeout,crypto:{getRandomValues:values=>values.fill(42)}};
  const sandbox=createWorldSandbox(host);
  const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
  t.after(()=>{game.destroy();sandbox.housing.destroy();});
  const world=createWorldPlay(game,()=>null,()=>{},host,sandbox);
  game.start({mode:'play'});

  const capacity={};
  function observe(phase,active,exterior){
    const local=game.getState();
    assert.equal(world.live(),false,phase);
    assert.equal(sandbox.online,false,phase);
    assert.equal(local.ratRaceActive,active,phase);
    assert.equal(local.raceExteriorVisible,exterior,phase);
    const view=world.view(local);
    assert.equal(view.mobilePlates!=null,exterior,phase);
    const pair=(view.peers??[]).filter(p=>p.id?.startsWith('stage-runner-'));
    assert.deepEqual(pair.map(p=>p.id).sort(),active?['stage-runner-1','stage-runner-2']:[],phase);
    assert.ok(pair.every(p=>p.strawman===true && p.kind==='strawman'),phase);
    assert.equal(sandbox.visiblePopulation,sandbox.population,phase);
    const {people,networkPeople,localPeople}=sandbox.visiblePopulation.counts();
    capacity[phase]=[people,networkPeople,localPeople];
    t.diagnostic(phase+' runners='+pair.length+' total='+people+' network='+networkPeople+' local='+localPeople);
  }

  observe('before',false,true);
  assert.ok(game.setRatRaceActive(true));
  observe('entered',true,true);
  assert.ok(game.setRaceExteriorVisible(false));
  observe('hidden',true,false);
  assert.ok(game.setRaceExteriorVisible(true));
  observe('shown',true,true);
  await world.jungle.prepare();
  assert.ok(world.jungle.request('race'));
  const group=world.view(game.getState()).peers.filter(p=>p.id.startsWith('jungle-') && p.strawman);
  assert.equal(group.length,99);
  assert.equal(sandbox.visiblePopulation.counts().networkPeople,0);
  assert.ok(game.setRatRaceActive(false));
  observe('left',false,true);

  // One local player plus 99 approximations. No network player joined.
  const offline=[100,0,99];
  assert.deepEqual(capacity,{before:offline,entered:offline,hidden:offline,shown:offline,left:offline},
    'Synthetic lobby runners must not consume human slots');
});
