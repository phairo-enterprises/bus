import assert from 'node:assert/strict';
import test from 'node:test';
import {createPeerRace,replayPeerEpoch} from '../plate/peer-race.js';

// Two seats drive into contact on every direct step. Delay only the return
// receipts to seat zero, leaving both measured input streams in order.
function pair(){
  const anchor=[0,300].map(x=>({pose:{x,y:0,z:0,vy:0,steps:0},component:{speed:24,jump:30,gravity:5}}));
  const inputs=[],receipts=[],journal=[];
  const seats=[0,1].map(i=>createPeerRace(anchor,i===0,m=>{
    if(m.t==='input')inputs[i]=m;
    else if(i===1)receipts.push(m);
    else seats[1].receive(m); // proof can precede the last input at seat one
  },entry=>{if(i===0)journal.push(entry);}));
  for(const i of [0,1])seats[i].input({x:i?-1:1,z:0,jump:false});
  function advance(count){
    for(let n=0;n<count;n++){
      for(const seat of seats)seat.tick();
      seats[0].receive(inputs[1]);
      seats[1].receive(inputs[0]);
    }
  }
  return {race:seats[0],seats,advance,receipts,journal};
}

test('later proofs wait for a contiguous prefix before counting steps, contacts and journal entries',()=>{
  const {race,seats,advance,receipts,journal}=pair();
  advance(90);
  assert.equal(seats[1].state().confirmed,90,'valid early proofs survive until the last input');
  race.receive(receipts[2]);
  assert.equal(race.state().confirmed,0);
  assert.equal(race.state().hits,0);
  assert.deepEqual(journal,[]);
  assert.throws(()=>race.receive(receipts[2]),/Invalid peer race receipt/);
  race.receive(receipts[0]);
  assert.equal(race.state().confirmed,30);
  assert.equal(race.state().hits,30);
  race.receive(receipts[1]);
  assert.equal(race.state().confirmed,90);
  assert.equal(race.state().hits,90);
  assert.deepEqual(journal.map(e=>e.first),[1,31,61]);
  for(const entry of journal){
    assert.equal(entry.status,'agreed');
    assert.deepEqual(replayPeerEpoch(entry),entry.proof);
  }
  assert.throws(()=>race.receive(receipts[1]),/Invalid peer race receipt/);
});

test('a disputed receipt blocks subsequent credit and preserves the local replay',()=>{
  const {race,advance,receipts,journal}=pair();
  advance(60);
  race.receive(receipts[1]);
  receipts[0].end[1][0]++;
  assert.throws(()=>race.receive(receipts[0]),/replay disagreed/);
  assert.equal(race.state().confirmed,0);
  assert.equal(race.state().hits,0);
  assert.deepEqual(journal.map(e=>[e.first,e.status,e.diagnosis]),[[1,'disputed','mismatch']]);
  assert.deepEqual(journal[0].proof,replayPeerEpoch(journal[0]));
});

test('invalid later receipts still produce an immediate dispute across a gap',()=>{
  const {race,advance,receipts,journal}=pair();
  advance(60);
  assert.throws(()=>race.receive({...receipts[1],end:[null,null]}),/replay disagreed/);
  assert.deepEqual(journal.map(e=>[e.first,e.status,e.diagnosis]),[[31,'disputed','invalid']]);
  assert.equal(race.state().confirmed,0);
});

test('a missing proof cannot evade the five-epoch confirmation limit',()=>{
  const {race,advance,receipts}=pair();
  advance(150);
  for(const proof of receipts.slice(1))race.receive(proof);
  assert.throws(()=>advance(30),/confirmation timed out/);
});

test('a sealed turn clears queued proofs and establishes a new direct receipt boundary',()=>{
  const {race,seats,advance,receipts,journal}=pair();
  advance(60);
  race.receive(receipts[1]);
  for(const seat of seats){
    assert.equal(seat.seam(seat.hold(),1),true);
    const batch=seat.turnStart();
    for(let n=0;n<15;n++){
      const idle=[0,1].map(()=>({x:0,z:0,jump:false}));
      seat.turnStep(idle);
      batch.commands.push(idle);
    }
    seat.finishTurn(batch);
    seat.resume();
  }
  race.receive(receipts[0]); // stale generation
  advance(60);
  race.receive(receipts[3]);
  assert.equal(race.state().confirmed,75);
  race.receive(receipts[2]);
  assert.equal(race.state().confirmed,135);
  assert.equal(race.state().hits,60);
  assert.deepEqual(journal.map(e=>e.first),[61,76,106]);
});
