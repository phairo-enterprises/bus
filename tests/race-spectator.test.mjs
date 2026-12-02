import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorldSeat,applyWorldCommand} from '../spacetimedb/src/world/authority.mjs';
import {PACK_RACE_GATES,placePackRacer,packRaceView} from '../spacetimedb/src/world/pack-race.mjs';
import {PACK_TICKS_PER_SLOT} from '../spacetimedb/src/world/pack-pose.mjs';
import {readRaceSpectators} from '../spacetimedb/src/world/race-spectator.mjs';

const now=120000, lease=30000;
function readSnapshot(field,time,leaseMs) {
  const serialized=field.map(seat=>({id:seat.id,body:JSON.stringify(seat)}));
  // Only the production table iterator is available to an anonymous spectator.
  return readRaceSpectators({worldSeat:{iter:()=>serialized.values()}},time,leaseMs);
}
function enter(field,id,name) {
  const seat=createWorldSeat(id,name,now);
  assert.ok(applyWorldCommand(seat,{seq:1,x:0,z:0,jump:false,action:'enterRace'},now));
  field.push(seat);
  placePackRacer(seat,field);
  return seat;
}

test('a full 100-racer field remains unchanged while spectators see stable IDs, official ranks and published poses',()=>{
  const field=[];
  for (let i=0;i<100;i++) enter(field,'seat-'+i,'Shared name');
  const leader=field[30];
  Object.assign(leader.actor,{x:1300,z:5500});
  Object.assign(leader.app,{gate:1});
  Object.assign(leader,{profileId:'private-profile',held:{x:1,z:1}});
  const original=structuredClone(field);
  const actual=readSnapshot(field,now+100,lease);
  const raceView=packRaceView(field[0],field);
  const expectedRanks=new Map([...raceView.racers,...raceView.strawmen].map(r=>[r.id,r.rank]));
  expectedRanks.set(field[0].id,raceView.rank);
  assert.equal(actual.population,100);
  assert.equal(actual.pollAfterMs,500);
  assert.equal(new Set(actual.racers.map(r=>r.id)).size,100);
  assert.deepEqual(actual.landmarks,{start:{x:0,z:0},finish:PACK_RACE_GATES.at(-1)});
  assert.equal(actual.racers[0].id,leader.id);
  assert.deepEqual(actual.racers[0],{id:leader.id,name:leader.displayName,band:leader.packRace.band,rank:1,gate:1,
    x:leader.packRace.sample.x,y:leader.packRace.sample.y,z:leader.packRace.sample.z,
    sampledTick:leader.packRace.sample.slot*PACK_TICKS_PER_SLOT});
  assert.notEqual(actual.racers[0].z,leader.actor.z);
  for (const [i,racer] of actual.racers.entries()) {
    assert.equal(racer.rank,i+1);
    assert.equal(racer.rank,expectedRanks.get(racer.id));
  }
  assert.deepEqual(field,original);
});

test('spectating excludes expired leases, other games and private races and preserves finish ties',()=>{
  const field=[];
  for(const id of ['won-later','won-first','z','a','departed','expired','challenge','unassigned'])
    enter(field,id,id);
  for (const [i,finishTick] of [[0,250],[1,220]]) {
    field[i].app.gate=PACK_RACE_GATES.length;
    field[i].app.racing=false;
    field[i].app.results.push({kind:'regular',tick:finishTick});
  }
  field[2].actor.x=field[3].actor.x; field[2].actor.z=field[3].actor.z;
  field[4].app.room='world';
  field[5].lastSeen=now-lease;
  field[6].app.matchKind='challenge';
  delete field[7].packRace;
  const snapshot=readSnapshot(field,now,lease);
  assert.deepEqual(snapshot.racers.map(r=>r.id),['won-first','won-later','a','z']);
  assert.equal(readSnapshot(field,now+lease,lease).population,0);
});
