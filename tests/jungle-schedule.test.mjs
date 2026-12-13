import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createJungleSchedule,lineupTicks,junglePlayer,awardJungleHouse} from '../plate/jungle-schedule.js';

function court(t){
  const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
  t.after(()=>game.destroy());
  const map=game.start({mode:'play'}).map, course=map.sharedJungle;
  const pose=n=>({...course.lineup.seats[n-1],grounded:true});
  return {map,course,pose,s:createJungleSchedule(course)};
}
function signal(schedule,map,actor){
  const count=schedule.ticket.remaining;
  for(let i=1;i<count;i++)assert.equal(schedule.advance(map.space,null),undefined);
  return schedule.advance(map.space,actor);
}
const finish={ticks:18063,gateIndex:3,coins:75,order:[junglePlayer],entries:100};

test('one fresh Glob pays once and a wrong block at go consumes the ticket',t=>{
  const {map,pose,s,course}=court(t);
  assert.equal(s.snapshot().globs,1);
  assert.equal(s.request('advance'),false);
  const ticket=s.request('race');
  assert.equal(ticket.number,1);
  assert.equal(ticket.remaining,lineupTicks);
  assert.equal(s.snapshot().globs,0);
  assert.equal(s.request('race'),false);
  for(let i=0;i<lineupTicks-1;i++)s.advance(map.space,pose(1));
  const reopened=createJungleSchedule(course,s.snapshot());
  assert.equal(reopened.ticket.remaining,1);
  assert.equal(reopened.advance(map.space,pose(2)).phase,'forfeit');
  assert.equal(reopened.advance(map.space,pose(1)),undefined);
  assert.equal(reopened.finish(finish),false);
  assert.equal(reopened.snapshot().globs,0);
  const next=reopened.request('race');
  assert.equal(next.id,ticket.id+1);
  assert.equal(next.remaining,lineupTicks);
  assert.equal(next.free,true);
  assert.equal(reopened.snapshot().globs,0);
  assert.equal(reopened.request('race'),false);
  assert.equal(signal(reopened,map,pose(1)).phase,'racing');
  assert.equal(reopened.finish({...finish,entries:99}).coins,75);
  assert.equal(reopened.request('race').free,undefined);
  assert.equal(reopened.snapshot().globs,74);
  assert.equal(reopened.snapshot().claims,0);
});
test('no pre-start movement penalty and no duplicate claim, pass or coin settlement',t=>{
  const {map,pose,s,course}=court(t);
  const clock=s.request('race');
  clock.remaining=0;
  assert.equal(signal(s,map,pose(1)).phase,'racing');
  for(const row of [{gateIndex:2},{ticks:0},{coins:74},{order:['jungle-2']},{order:[junglePlayer,junglePlayer]}])
    assert.equal(s.finish({...finish,...row}),false);
  assert.equal(s.finish(finish).place,1);
  assert.equal(s.finish(finish),false);
  const saved=s.snapshot();
  assert.equal(saved.claims,1);
  assert.equal(saved.globs,75);
  assert.equal(saved.winner,junglePlayer);
  assert.deepEqual(saved.residents,[junglePlayer]);
  const b=createJungleSchedule(course,saved);
  assert.equal(b.finish(finish),false);
  assert.equal(b.request('spectator').destination,'rat-002');
  assert.equal(b.snapshot().claims,1);
  assert.equal(signal(b,map,null).phase,'admitted');
  assert.equal(b.snapshot().globs,75);
  assert.equal(b.request('advance').destination,'rat-002');
  assert.equal(b.snapshot().claims,0);
  assert.equal(b.request('advance'),false);
  const restored=createJungleSchedule(course,b.snapshot());
  assert.equal(signal(restored,map,null).kind,'advance');
  assert.equal(restored.snapshot().globs,0);
  assert.equal(restored.snapshot().banked,75);
  assert.equal(restored.request('advance'),false);
  assert.equal(restored.request('race').free,true);
  assert.equal(restored.snapshot().banked,75);
  assert.equal(restored.snapshot().globs,0);
  assert.equal(restored.snapshot().claims,0);
});
test('practice can earn coins and a place without granting the title or a pass',t=>{
  const {map,pose,s}=court(t);
  s.request('race');
  signal(s,map,pose(1));
  assert.equal(s.finish({...finish,entries:99}).full,false);
  const result=s.snapshot();
  assert.equal(result.globs,75);
  assert.equal(result.holder,null);
  assert.equal(result.claims,0);
  assert.equal(s.request('race').number,1);
});
test('the first chair follows a winner, and an absent owner retains title during a mission',t=>{
  const {map,pose,course,s}=court(t);
  s.request('race');signal(s,map,pose(1));
  assert.equal(s.finish({...finish,order:['jungle-4',junglePlayer]}).place,2);
  const prior=s.snapshot();
  assert.equal(prior.globs,125);
  assert.equal(prior.holder,'jungle-4');
  prior.away=true;
  const next=createJungleSchedule(course,prior);
  assert.equal(next.request('race').number,2);
  signal(next,map,pose(2));
  assert.equal(next.finish(finish).place,1);
  const result=next.snapshot();
  assert.deepEqual(result.residents,['jungle-4',junglePlayer]);
  assert.equal(result.winner,junglePlayer);
  assert.equal(result.holder,'jungle-4');
  assert.equal(result.claims,1);
  result.away=false;
  awardJungleHouse(result,junglePlayer);
  assert.equal(result.holder,junglePlayer);
  assert.deepEqual(result.residents,[junglePlayer]);
});
test('corrupt saved tickets cannot be turned into fresh paid seats',t=>{
  const {course,s}=court(t);
  s.request('race');
  const saved=s.snapshot();
  for(const patch of [{remaining:-1},{phase:'racing'},{id:0},{number:101},{number:2},{owner:'jungle-2'},{destination:'rat-002'},{source:'different'}])
    assert.throws(()=>createJungleSchedule(course,{...saved,ticket:{...saved.ticket,...patch}}),/Invalid/);
  assert.throws(()=>createJungleSchedule(course,{...saved,claims:2}),/Invalid/);
  assert.throws(()=>createJungleSchedule(course,{...saved,globs:-1}),/Invalid/);
  assert.deepEqual(s.snapshot(),saved);
});
