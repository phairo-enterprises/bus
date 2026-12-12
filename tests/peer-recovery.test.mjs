import test from 'node:test';
import assert from 'node:assert/strict';
import {createPeerRace,replayPeerEpoch} from '../plate/peer-race.js';
import {createPeerTurns} from '../plate/peer-turns.js';
import {raceTurnView,advanceRaceTurn} from '../spacetimedb/src/world/race-turn.mjs';

// Independent player clocks and the actual sealed-turn reducer. Only direct
// delivery scheduling is controlled here. Each step produces one contact.
function fixture(){
  const messages=[[],[]],saved=[[],[]],link={kind:'race',phase:'open',turns:true};
  const anchor=[0,300].map(x=>({pose:{x,y:0,z:0,vy:0,steps:0},component:{speed:24,jump:30,gravity:5}}));
  let now=0,healthy=true;
  const seats=saved.map((log,i)=>createPeerRace(anchor,i===0,m=>messages[1-i].push(structuredClone(m)),e=>log.push(e)));
  const drivers=seats.map((race,i)=>createPeerTurns({race,now:()=>now,linkHealthy:()=>healthy,report:assert.fail,
    request:async m=>{
      const result=advanceRaceTurn(link,i,m);
      assert.ok(result.ok,result.error);return result;
    }}));
  const deliver=(omit=()=>false)=>seats.forEach((s,i)=>{
    for(const m of messages[i].splice(0))if(!omit(m,i))s.receive(m);
  });
  const advance=(count,omit)=>{
    for(let n=0;n<count;n++){
      for(const seat of seats)seat.tick();
      deliver(omit);deliver(omit);
    }
  };
  async function until(test,limit=160){
    for(let n=0;n<limit;n++){
      drivers.forEach((d,i)=>d.observe(raceTurnView(link,i)));
      if(test())return;
      drivers.forEach(d=>d.tick());
      await new Promise(setImmediate);
      now+=34;
    }
    assert.fail('Recovery timed out');
  }
  const settle=()=>until(()=>drivers.every(d=>!d.active));
  const plan=()=>until(()=>drivers.every(d=>d.state?.phase==='planning'));
  function verify(expected,starts){
    assert.deepEqual(saved[0],saved[1],'both journals agree');
    for(const [i,s] of seats.entries()){
      const {slot,confirmed,hits}=s.state();
      assert.deepEqual([slot,confirmed,hits],[expected,expected,expected]);
      assert.deepEqual(saved[i].map(e=>e.first),starts);
      for(const entry of saved[i]){
        assert.equal(entry.status,'agreed');
        assert.deepEqual(replayPeerEpoch(entry),entry.proof);
      }
    }
  }
  seats.forEach((s,i)=>s.input({x:i?-1:1,z:0,jump:false}));
  return {seats,drivers,messages,saved,advance,deliver,plan,settle,verify,until,setHealthy:v=>{healthy=v;}};
}
const drop=(target,held)=>(m,i)=>i===target && m.t==='proof' && held.push(m);

for(const target of [0,1])for(const phase of ['hold','planning','playback']){
  test('a final direct proof reaches seat '+target+' during '+phase+' without losing contacts',async()=>{
    const f=fixture(),held=[];
    f.advance(30,drop(target,held));
    assert.equal(held.length,1);
    assert.equal(f.seats[target].state().confirmed,0);
    f.drivers[target].begin('network');
    if(phase==='planning')await f.plan();
    if(phase==='playback')await f.until(()=>f.drivers.every(d=>d.state?.phase==='playback'));
    f.seats[target].receive(held[0]);
    await f.settle();
    f.advance(30);
    f.verify(75,[1,31,46]);
  });
}

test('a delayed disagreement during a hold is retained immediately and earns no credit',()=>{
  const f=fixture(),held=[];
  f.advance(30,drop(0,held));
  f.drivers[0].begin('network');
  held[0].end[1][0]++;
  assert.throws(()=>f.seats[0].receive(held[0]),/replay disagreed/);
  assert.equal(f.seats[0].state().hits,0);
  assert.deepEqual(f.saved[0].map(e=>[e.first,e.status,e.diagnosis]),[[1,'disputed','mismatch']]);
});

test('one missing direct receipt blocks later ones through the hold, then flushes in order exactly once',async()=>{
  const f=fixture(),held=[];
  f.advance(150,drop(1,held));
  f.drivers[0].begin('network');
  await f.plan();
  for(const n of [3,4,1,2])f.seats[1].receive(held[n]);
  assert.equal(f.seats[1].state().hits,0);
  assert.deepEqual(f.saved[1],[]);
  f.seats[1].receive(held[0]);
  await f.settle();
  f.seats[1].receive(held[0]);
  f.advance(30);
  f.verify(195,[1,31,61,91,121,151,166]);
});
test('all five missing batches can be repaired out of order while direct activity continues',()=>{
  const f=fixture(),held=[];
  f.advance(30,drop(0,held));
  assert.equal(f.seats[0].missingProofs(),undefined);
  f.advance(120,drop(0,held));
  const [a,b]=f.seats,request=a.missingProofs();
  assert.deepEqual(request.map(r=>r.slot),[30,60,90,120,150]);
  const retransmit=structuredClone(b.proofsFor(request));
  assert.equal(retransmit.length,5);
  assert.equal(b.proofsFor([...request,...request]),undefined);
  assert.deepEqual(b.proofsFor([{slot:30,generation:77}]),[]);
  a.repair(request,retransmit.slice(1).reverse());
  assert.equal(a.state().confirmed,0);
  a.repair(request,[{...retransmit[0],generation:5}]);
  a.repair([],retransmit);
  assert.equal(a.state().hits,0);
  a.repair(request,[retransmit[0]]);
  a.repair(request,retransmit);
  f.verify(150,[1,31,61,91,121]);
  f.advance(30);
  f.verify(180,[1,31,61,91,121,151]);
  assert.equal(b.proofsFor(request).length,4);
});

test('the direct proof cut away by an earlier rewind cannot grant credit',()=>{
  const f=fixture(),held=[];
  f.advance(30,drop(0,held));
  const race=f.seats[0];
  race.hold();const request=race.missingProofs();
  assert.ok(race.seam(29,1));
  race.receive(held[0]);race.repair(request,held);
  assert.equal(race.state().hits,0);
  assert.deepEqual(f.saved[0],[]);
  assert.deepEqual(race.proofsFor(request),[]);
});

test('repair requires the original proof, preserves prior sealed turns and never rewinds confirmation',async()=>{
  const f=fixture(),held=[];
  f.advance(30,drop(1,held));
  f.drivers[1].begin('network');f.setHealthy(false);
  await f.until(()=>f.drivers.every(d=>d.state?.round===12 && d.state?.phase==='planning'),600);
  const [a,b]=f.seats,before=b.state();
  assert.equal(before.confirmed,195);
  assert.equal(before.hits,165);
  const req=b.missingProofs();
  b.repair(req,undefined);
  assert.equal(b.state().hits,165);
  b.repair(req,a.proofsFor(req));
  assert.equal(b.state().confirmed,before.confirmed);
  assert.equal(b.state().hits,195);
  f.setHealthy(true);await f.settle();
  f.advance(30);
  assert.equal(b.state().confirmed,240);assert.equal(b.state().hits,240);
  // IndexedDB indexes by race and first slot, independently of arrival.
  assert.deepEqual(f.saved[0],f.saved[1].toSorted((a,b)=>a.first-b.first));
});

test('an invalid repair is disputed and never counted as a late success',()=>{
  const f=fixture(),held=[];
  f.advance(60,drop(0,held));
  const [a,b]=f.seats,req=a.missingProofs();
  const invalid=structuredClone(b.proofsFor(req));
  invalid[1].contacts.pop();
  assert.throws(()=>a.repair(req,[invalid[1]]),/replay disagreed/);
  assert.equal(a.state().confirmed,0);assert.equal(a.state().hits,0);
  assert.deepEqual(f.saved[0].map(e=>[e.first,e.status,e.diagnosis]),[[31,'disputed','mismatch']]);
});
