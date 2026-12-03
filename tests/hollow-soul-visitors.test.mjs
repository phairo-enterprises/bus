import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createSandboxPopulation} from '../plate/sandbox-population.js';
import {createHollowVisit} from '../plate/hollow-soul-visitors.js';
import {exhibitGate} from '../plate/cabinet-exhibit.js';
import {createHollowWalk,hollowWalkExits,hollowWalkView,stepHollowWalk} from '../plate/hollow-soul-walk.js';
import {createHollowSoulScene,hollowExplorationPeers,hollowResidentScreen} from '../plate/hollow-soul-scene.js';
import {createWorldSandbox} from '../plate/world-sandbox.js';

test('the green pill gate precedes the first accepted map input and returning restores the same resident',()=>{
  const cabinet={id:'hollow-soul',x:144,y:430,z:-120,normalX:0,normalZ:1};
  const home={x:300,y:430,z:40},dining={base:home,period:4800,duty:3200,offset:0};
  const visitor=createHollowVisit({id:'sandbox-B0005',ordinal:4,home:{id:'backup-strats'},dining},cabinet,[],123);
  assert.ok(visitor);
  const phases=new Set();
  let previous,revision=0,firstWalk,lastReceipt;
  const rooms=new Set();
  for(let tick=0;tick<=dining.duty;tick++){
    const view=visitor.sample(tick);
    if(!view){assert.equal(tick,dining.duty);break;}
    phases.add(view.space);
    if(view.space==='exploration'){
      rooms.add(view.walk.room);
      if(!firstWalk){
        assert.equal(previous.space,'chamber');
        assert.equal(exhibitGate({cabinetExhibit:cabinet},previous.position),'enter');
        assert.equal(view.receipt,null);
        firstWalk=view.walk;
        assert.deepEqual(firstWalk,createHollowWalk('starter:K0'));
      }else if(view.walk!==previous.walk){
        const actions=['north','south','east','west',...hollowWalkExits(previous.walk.room).map(e=>e.action)];
        assert.ok(actions.some(action=>
          JSON.stringify(stepHollowWalk(previous.walk,action))===JSON.stringify(view.walk)));
        revision++;
      }
    }
    if(view.receipt){
      assert.equal(view.receipt.accepted,revision);
      assert.equal(view.receipt.kind,'map-exploration');
      lastReceipt=view.receipt;
    }
    previous=view;
  }
  assert.deepEqual([...phases],['courtyard','chamber','exploration']);
  assert.deepEqual(previous.position,home);
  assert.ok(rooms.size>=2);
  assert.ok(lastReceipt.accepted>0);
  assert.deepEqual(visitor.sample(2000).receipt,lastReceipt);
});

test('two shared courtyard visitors yield their original slots to housing or admitted bot identities',()=>{
  const game=createPlateGame(null),{map,actor}=game.start({mode:'play'});
  try{
    const pop=createSandboxPopulation({},()=>false,123);
    pop.view(map,actor);
    const initial=pop.hollowVisits();
    assert.equal(initial.length,2);
    assert.ok(initial.every(v=>v.residentId==='sandbox-B'+String(v.ordinal+1).padStart(4,'0')));
    const picked=initial[0];
    pop.setResidents([{id:picked.residentId,ordinal:picked.ordinal,x:390,y:430,z:116}]);
    assert.ok(!pop.hollowVisits().some(v=>v.residentId===picked.residentId));
    pop.setResidents([]);
    assert.deepEqual(pop.hollowVisits(),initial);
    const seats=Array.from({length:1000},(_,i)=>({id:'participant-'+i,kind:'bot',x:0,y:0,z:0}));
    pop.view(map,actor,seats);
    assert.deepEqual(pop.hollowVisits(),[]);
  }finally{game.destroy();}
});

test('the same moving resident is visible on the cabinet and inside its room as the parked courtyard advances',async()=>{
  const data=new Map([['max.sandbox.v1.seed','123']]);
  const sandbox=createWorldSandbox({localStorage:{getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)}});
  const game=createPlateGame(null,{stepSandbox:sandbox.step}),{map,actor}=game.start({mode:'play'});
  const room=createHollowSoulScene(),population=sandbox.population;
  try{
    await room.open('rooms');
    population.view(map,actor);
    const previous=hollowResidentScreen(population.hollowVisits());
    assert.ok(previous);
    const originalClock=population.counts().clock;
    game.step(12);
    const visits=population.hollowVisits(),next=hollowResidentScreen(visits,previous);
    assert.equal(population.counts().clock,originalClock+12);
    assert.equal(next.map,previous.map);
    const peer=next.peers[0];
    assert.equal(peer.id,previous.peers[0].id);
    assert.ok(peer.bot && peer.approximate);
    assert.notDeepEqual([peer.x,peer.z],[previous.peers[0].x,previous.peers[0].z]);
    const visit=visits.find(v=>v.residentId===peer.id);
    assert.deepEqual(hollowExplorationPeers(hollowWalkView(visit.walk),visits),next.peers);
    assert.ok(hollowExplorationPeers(room.getState().view,visits).every(p=>p.id!==peer.id));
    room.close();
    assert.equal(hollowResidentScreen([]),null);
  }finally{game.destroy();sandbox.housing.destroy();}
});
