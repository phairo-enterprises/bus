import test from 'node:test';
import assert from 'node:assert/strict';
import {visit} from '../tools/rat-trial-drive.mjs';
import {ballPrograms,outfit,supplies} from '../plate/rat-course/challenges/programs.js';
import {missionState,missionRun,observeMission,missionContract,offerMissions,
 settleMission,cashOut,journey,shadowResult} from '../plate/rat-course/challenges/missions.js';

const race=(id,level,ball='Gravy')=>missionRun({id,level,ball,host:'cabinet'});
const event=(r,kind,fields={})=>assert(observeMission(r,{id:r.id,level:r.level,host:r.host,kind,...fields}));
function win(r){event(r,'finish',{place:1});return r;}
const pool=['jungle','sparkle','shadow'].map(k=>missionContract(k));
function seal(s,origin){
 const a=offerMissions(s,win(race('origin',origin)),pool,pool[0].id);
 const r=race('jungle',1);
 event(r,'gate',{number:1,accepted:true});event(r,'cut');event(r,'far-pick');
 event(r,'gate',{number:2,accepted:true,direction:-1});event(r,'gate',{number:3,accepted:true});
 assert.equal(settleMission(s,win(r),a.finisher),'held');
}

for(const [n,origin,ticks] of [[11,10,5072],[84,21,11790]]){
 test('Exhibition '+n+' keeps its finish and Shadow credit without a prize',async t=>{
  const a=await visit();t.after(()=>a.close());
  const {book}=a,s=book.state;
  s.cameraFound=true;assert(book.changeBall('Shadow Ball'));
  const row=a.run(n);
  assert.deepEqual([row.exhibition,row.place,row.ticks,row.streak],[true,1,ticks,1]);
  assert.equal(a.current().eligible,false);assert.equal(book.runs.at(-1).place,1);
  assert.equal(s.active,null);assert(!s.cameraUnlocked);
  const m=a.current().mission;
  assert.equal(offerMissions(s,m,pool),null);
  seal(s,origin);
  a.open();a.key('missions');a.key('higher');a.key('higher-'+Math.floor((n-1)/10));
  const ids=a.readPage().items.map(v=>v.id);
  assert(!ids.includes('rat-target-'+n));assert(ids.includes('rat-target-'+(n+1)));
  assert(!book.depart(a.current(),n));assert(!book.risk(n));assert.equal(book.road,null);
  assert(!journey(s,'road',n));
  // A prior destination, even with a completed walk, cannot authorize a payout.
  Object.assign(s.active,{travelled:true,destination:n});
  const before=structuredClone(s);
  assert.equal(cashOut(s,m),null);assert.deepEqual(s,before);
  const stale=win(race('stale',n,'Shadow Ball'));
  book.end({...a.current(),id:stale.id,mission:stale,closing:true},{});
  assert.deepEqual(s.active,before.active);assert.deepEqual(s.awards,[]);assert.deepEqual(s.forms,{});
  assert(!s.cameraUnlocked);assert.equal(book.shared.prizes.length,0);
  assert.equal(cashOut(s,win(race('real',origin))).higherBonus,false);
  assert.equal(s.forms['jungle/1'],true);
 });
 test('Exhibition '+n+' cannot seal a draft card but can complete a full Shadow streak',()=>{
  const s=missionState(),wood=missionContract('wooden',n),crazy=missionContract('crazy');
  const cards=offerMissions(s,win(race('open',100)),[wood,crazy,...pool],crazy.id);
  assert(!cards.offers.some(c=>c.level===n));
  cards.offers.push(wood);
  const side=race('side',n,'Legendary Wooden Ball');event(side,'site',{site:'side'});
  assert.equal(settleMission(s,win(side),wood.id),'ineligible');assert.equal(cards.held.length,0);
  for(let i=1;i<=100;i++)if(i!==n)assert(!shadowResult(s,win(race('pass'+i,i,'Shadow Ball'))));
  const last=win(race('last',n,'Shadow Ball'));
  assert(shadowResult(s,last));assert.equal(settleMission(s,last,crazy.id),'held');
  assert.equal(cards.held.length,1);assert.equal(s.awards.length,0);
 });
}
test('only ordinary firsts stock a super jump and unlock a found Camera Ball',async t=>{
 const bag=supplies(),script=ballPrograms(()=>{});
 for(const level of [11,84,21]){
  const r={level,phase:'running',equipment:outfit({ball:24,level,bag})};
  script.open([r]);r.phase='finished';r.place=1;script.award(r);
  assert.equal(bag.supers,level===21?1:0);
 }
 const a=await visit();t.after(()=>a.close());
 a.book.state.cameraFound=true;assert.equal(a.run(21).place,1);
 assert(a.book.state.cameraUnlocked);assert.equal(a.book.state.active.origin,21);
});
