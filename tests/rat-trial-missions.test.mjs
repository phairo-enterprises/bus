import {test} from 'node:test';
import assert from 'node:assert/strict';
import {missionContract as contract,missionState,missionRun,observeMission,shadowResult,
 offerMissions,settleMission,cashOut,dropMission,recoverStake,winnerResidence,journey,missionSource} from '../plate/rat-course/challenges/missions.js';

const run=(id,level,ball='Shadow Ball')=>missionRun({id,level,host:'home',ball});
const send=(r,kind,data={})=>observeMission(r,{id:r.id,level:r.level,host:r.host,kind,...data});
const finish=(r,place=1,extras={})=>{assert(send(r,'finish',{place,...extras}));return r;};
const gate=(r,number,direction=1)=>send(r,'gate',{number,direction,accepted:true});
const pool=[contract('jungle'),contract('neverbrake'),contract('wooden',7),contract('tech',2)];
const open=(s,id='origin')=>offerMissions(s,finish(run(id,25)),pool,pool[0].id);
const jungle=(id,place=1)=>{
 const r=run(id,1);gate(r,1);send(r,'cut');send(r,'far-pick');gate(r,2,-1);gate(r,3);return finish(r,place);
};
test('one real blank, two generic templates, rotating offers on a win only',()=>{
 const s=missionState();
 assert.deepEqual(missionSource.templates,[768,890]);assert.equal(missionSource.jungle.at,838);
 assert.equal(offerMissions(s,finish(run('lost',25),4),pool),null);
 assert.equal(offerMissions(s,finish(run('early',25)),pool.slice(0,2)),null);
 const a=open(s);assert.equal(a.offers.length,4);assert.equal(open(s,'again'),null);
 dropMission(s,'left',{x:0,y:1,z:2});
 const b=open(s,'new');assert.notEqual(a.offers[0].id,b.offers[0].id);
});
test('finisher can run first, same heat objective plus win, later origin win only',()=>{
 const s=missionState();open(s);
 const wrong=run('other-host',1);gate(wrong,1);send(wrong,'cut');
 assert(!send(wrong,'far-pick',{host:'elsewhere'}));gate(wrong,2,-1);gate(wrong,3);
 assert.equal(settleMission(s,finish(wrong),pool[0].id),'outstanding');
 assert.equal(settleMission(s,jungle('second',2),pool[0].id),'needs-win');
 const first=jungle('first');
 assert.equal(settleMission(s,first,pool[0].id),'held');assert.equal(s.awards.length,0);
 assert.equal(cashOut(s,first),null);assert.equal(cashOut(s,finish(run('lower',23))),null);
 const side=run('side',7,'Legendary Wooden Ball');send(side,'site',{site:'side'});
 assert.equal(settleMission(s,finish(side,7),pool[2].id),'held');
 assert.equal(s.forms['home/7'],undefined);
 const close=finish(run('close',25));const paid=cashOut(s,close);assert.equal(paid.items.length,2);
 assert.equal(s.forms['home/7'],'unlocked');assert.equal(cashOut(s,close),null);
});
test('Void Dragrace binds rival and active Neverbrake to the finish and holds the prize',()=>{
 const s=missionState();open(s);
 const split=run('split',21);send(split,'rival-defeated');finish(split);
 assert.equal(settleMission(s,split,pool[1].id),'outstanding');
 assert.equal(settleMission(s,finish(run('other',21),1,{neverbrake:true}),pool[1].id),'outstanding');
 const r=run('valid',21);send(r,'rival-defeated');
 assert.equal(settleMission(s,finish(r,3,{neverbrake:true}),pool[1].id),'held');
 assert.equal(cashOut(s,finish(run('unsealed',25))),null);
 settleMission(s,jungle('fin'),pool[0].id);
 assert.equal(cashOut(s,finish(run('without-travel',26))),null);assert(!journey(s,'road'));assert(journey(s,'road',26));
 assert.equal(cashOut(s,finish(run('different',27))),null);
 assert.equal(cashOut(s,finish(run('higher',26))).higherBonus,true);
});
test('tunnel blocks higher win, dropped prizes travel only with another mission, recovery still requires a win',()=>{
 const s=missionState();open(s);settleMission(s,jungle('fin'),pool[0].id);
 journey(s,'tunnel');journey(s,'road',30);assert.equal(cashOut(s,finish(run('higher',30))),null);
 const p={x:1,y:45,z:100},lot=dropMission(s,'lot',p),t=missionState();
 assert(!recoverStake(t,lot,p));open(t,'another');assert(!recoverStake(t,lot,{...p,y:95}));
 assert(recoverStake(t,lot,p));assert(!recoverStake(t,lot,p));assert.equal(t.awards.length,0);
 settleMission(t,jungle('own'),pool[0].id);assert.equal(cashOut(t,finish(run('paid',25))).items.length,2);
});
test('100 distinct consecutive Shadow wins, limited earned retries and no substituting another form',()=>{
 const s=missionState();
 const win=n=>({...finish(run('w'+n,n)),earnedRetry:true});
 for(let i=1;i<100;i++)assert(!shadowResult(s,win(i)));
 assert(!shadowResult(s,win(99)));assert.equal(s.retries[99],1);
 assert(!shadowResult(s,{...win(99),id:'another'}));assert.equal(s.retries[99],2);
 assert(!shadowResult(s,{...win(99),id:'third'}));assert.equal(s.retries[99],2);
 assert(!shadowResult(s,{...finish(run('use',99),2),retry:true}));assert.equal(s.retries[99],1);
 assert.equal(s.streak.length,99);assert(shadowResult(s,win(100)));
 assert(!shadowResult(s,finish(run('wrong',1,'Camera Ball'))));assert.equal(s.streak.length,0);
 shadowResult(s,{...win(1),id:'again'});shadowResult(s,finish(run('no-retry',2),5));assert.equal(s.streak.length,0);
});
test('an interim winner receives use without taking the absent owner’s title',()=>{
 assert.deepEqual(winnerResidence({owner:'one'},'two',true),{owner:'one',winner:'two',residents:['one','two'],challenge:true});
});
