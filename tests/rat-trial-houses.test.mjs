import test from 'node:test';
import assert from 'node:assert/strict';
import {missionState} from '../plate/rat-course/challenges/missions.js';
import {houses,junglePlacement} from '../plate/rat-course/challenges/houses.js';

// Unit cases for the houses ledger. Movement has a separate drive.
function booked(league,id,{level=1,driver='Guest',credit=driver,number=1,defender,challenge,size=100}={}){
 const players=new Map();
 let winner;
 for(let i=1;i<=size;i++){
  const owner=i===number?driver:i===1&&defender?defender:'Filler '+i;
  const p={id,level,host:'local',owner,seatOwner:i===number?credit:owner,number:i,phase:'running'};
  players.set(owner,p);
  if(i===number)winner=p;
 }
 const session=league.open({host:'local',id,level,players,full:size===100,challenge});
 const finish=(place=1,detail)=>{winner.place=place;winner.phase='finished';return session.accept(winner,detail);};
 return {session,players,winner,finish};
}
test('the Jungle awards table separates entry coins and percentage bonuses',()=>{
 assert.deepEqual(junglePlacement(1,true),{place:1,pass:2,coins:0,handling:3,traction:2});
 assert.deepEqual(junglePlacement(1,false),{place:1,coins:0});
 assert.deepEqual(junglePlacement(2,true),{place:2,coins:50,jump:.1});
 assert.equal(junglePlacement(3,true).speed,.05);assert.equal(junglePlacement(3,true).coins,25);
 assert.equal(junglePlacement(4,true).speed,.5);assert.equal(junglePlacement(5,true).jump,.8);
 assert.deepEqual(junglePlacement(6,true),{place:6,coins:18,jump:2,speed:1});
 for(const [p,v] of [[10,18],[11,8],[49,8],[50,0],[100,0]])assert.equal(junglePlacement(p,true).coins,v);
 assert(!junglePlacement(0,true));assert(!junglePlacement(101,true));
 const league=houses(),q=booked(league,'practice',{size:2});
 assert.equal(q.finish(2),null);assert.deepEqual(q.winner.placement,{place:2,coins:50});
 assert.equal(league.winner(1),null);
});
test('first place is locked to a valid admission, unique heat and seat identity',()=>{
 const l=houses();
 for(const [i,key] of ['seatOwner','owner','id','level','host','number'].entries()){
  const q=booked(l,'stale-'+i);q.winner[key]='tampered';
  assert.equal(q.finish(),null);
 }
 assert(!l.at(1));
 const q=booked(l,'full',{driver:'Relief',credit:'Holder'});assert(q.session.eligible);
 assert.equal(q.finish().winner,'Holder');assert(!q.finish());assert.equal(l.winner(1),'Holder');
 assert.equal(l.summary('Relief').title,null);assert.equal(l.summary('Holder').title,1);
 assert.equal(l.summary('Relief').latest.credit,'Holder');
 assert(!booked(l,'full',{driver:'Holder'}).finish());
 const spare=booked(l,'forfeit');assert(!spare.session.defended);assert(!spare.finish());
 assert(!booked(l,'exhibition',{driver:'Holder'}).finish(1,{exhibition:true}));assert.equal(l.pending(1),1);
 const h=l.at(1);h.owner='Other';h.residents.length=0;
 assert.equal(l.at(1).owner,'Holder');assert.equal(l.at(1).residents.length,1);
});
test('a temporary co-resident needs a direct challenge or a mutually accepted exchange',()=>{
 const l=houses(),s=missionState();
 assert(l.follow('Keeper',s));
 booked(l,'a',{driver:'Keeper'}).finish();l.mission('Keeper',true);
 booked(l,'b',{driver:'Visitor'}).finish();assert.deepEqual(s.homes[1].residents,['Keeper','Visitor']);
 booked(l,'c',{driver:'Next'}).finish();assert.deepEqual(l.at(1).residents,['Keeper','Next']);
 l.mission('Keeper',false);
 booked(l,'d',{driver:'Next',number:2,defender:'Keeper'}).finish();assert.equal(l.seat(1),'Keeper');
 assert(!l.trade(1,'Keeper','Visitor',['Keeper','Visitor']));
 assert(!l.trade(1,'Keeper','Next',['Next']));
 assert(l.trade(1,'Keeper','Next',['Next','Keeper']));
 assert.equal(l.seat(1),'Next');assert.equal(l.winner(1),'Next');assert.equal(l.summary('Keeper').loser,0);
 assert.deepEqual(s.homes,{});
});
test('MAX! Boss goes on a mission, keeps a paused lease and faces a personal challenge',()=>{
 const l=houses({frontier:21,lease:240}),s=missionState();l.follow('Holder',s);
 const win=(id,driver,extra)=>booked(l,id,{driver,level:21,...extra}).finish();
 win('one','Holder');assert(!s.maxBoss);
 win('two','Holder');assert(s.maxBoss);l.advance(12);assert.equal(l.boss.remaining,228);
 l.mission('Holder',true);
 win('other','Away');win('again','Away');assert(s.maxBoss);
 assert.equal(l.winner(21),'Away');assert.equal(l.seat(21),'Holder');assert(!l.advance(1000));
 booked(l,'lower',{level:7,driver:'Holder'}).finish();
 assert.equal(l.winner(7),'Holder');assert.equal(l.seat(7),null);assert.equal(l.seat(21),'Holder');
 assert.equal(l.boss.remaining,228);
 l.mission('Holder',false);
 win('relief','Extra',{number:2,defender:'Holder',credit:'Away',challenge:'Away'});
 assert(s.maxBoss);assert.equal(l.seat(21),'Holder');
 win('challenge','Away',{number:2,defender:'Holder',challenge:'Away'});
 assert.equal(l.seat(21),'Away');assert(!s.maxBoss);assert.equal(l.boss.owner,'Away');
 assert.equal(l.summary('Holder').loser,20);l.advance(240);assert.equal(l.boss,null);
});
test('a frontier counts different credited winners and stops at the indexed century',()=>{
 const l=houses();
 for(let i=1;i<=100;i++){
  const row=booked(l,'w'+i,{driver:'R'+i,number:i===1?1:2,defender:'R'+(i-1)});
  assert(row.finish());if(i<100)assert.equal(l.frontier,1);
 }
 assert.equal(l.pending(1),100);assert.equal(l.frontier,2);
 assert(l.contest(100));assert(!l.contest(101));assert.equal(l.frontier,100);
 assert.throws(()=>houses({dominance:0}));assert.throws(()=>houses({frontier:0}));
});
