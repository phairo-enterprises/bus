import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {visit} from '../tools/rat-trial-drive.mjs';
import {controls} from '../tools/rat-atlas-walk.mjs';
import {makeBook,alternate} from '../tools/rat-opponent-lines.mjs';
import {forkName,paceSeat,hasPace} from '../plate/rat-course/challenges/pace.js';
import {paceLines,forks} from '../plate/rat-course/challenges/pace-lines.js';
import {PLATE_SCALE as S} from '../plate/plate-movement.js';

const extra=JSON.parse(readFileSync(new URL('../tools/rat-trial-lines.json',import.meta.url))).extra;
const other=h=>h.players.get('Route rival');
const events=(h,k)=>h.journal.filter(v=>v.kind===k);
const hands=h=>[...h.objectives.field.relay.turns.values()];
const retire=a=>{a.action('end');a.key('retire');};
const select=(a,n,mode=1)=>{a.open();a.select(n);a.action('opponent');a.key('rival-'+mode);};
const wait=(a,limit)=>{
 a.drive({clutch:true});
 for(let i=1;i<limit&&a.current().phase==='running';i++)a.drive({});
};
async function start(t){
 const a=await visit();
 t.after(a.close);return a;
}
test('the practice input book is reproducible with a real side route and a free seat at each offered start',()=>{
 assert.equal(makeBook(),readFileSync(new URL('../plate/rat-course/challenges/pace-lines.js',import.meta.url),'utf8'));
 assert.equal(Object.keys(paceLines).length,90);assert.equal(Object.keys(forks).length,64);
 const dedicated=[1,21,32,91,92,94,95,96,99,100];
 for(let n=1;n<=100;n++){
  assert.equal(hasPace(n),!dedicated.includes(n));
  if(!hasPace(n))continue;
  for(let i=1;i<=100;i++){
   const s=paceSeat(n,i);
   assert(s>0&&s<=100&&s!==i);
   if(n===8)assert.notEqual(Math.ceil(i/10),Math.ceil(s/10));
  }
  const route=alternate(n);
  assert.equal(!!route,!!forkName(n));
  if(!route)continue;
  const [,from,to,group]=route;
  assert.deepEqual(route,forks[n]);assert(group.length);
  assert.notDeepEqual(group,paceLines[n].slice(from,to));
 }
});

test('a side route can finish first, a late player gets second and a solo choice clears the rival',async t=>{
 const a=await start(t),{lens,book}=a;
 select(a,3,2);a.take(3);
 const h=lens.heat,r=a.current(),v=other(h);
 assert.equal(lens.view().branch,'left column');
 assert.equal(lens.view().racers.length,1);assert.equal(lens.view().fieldSize,2);
 assert.deepEqual([r.number,v.number],[1,2]);
 assert(r.body.grounded&&v.body.grounded);assert.notDeepEqual(r.body,v.body);
 a.drive({});assert.equal(h.clock,0);
 wait(a,361);
 for(const row of controls['rat-003/center'][1])a.row(row,3);
 assert.deepEqual(h.order,[v.owner,r.owner]);
 assert.deepEqual([v.elapsed,r.elapsed],[1301,1497]);
 assert.equal(r.place,2);assert.equal(lens.view().message,'First   Route rival');
 assert.deepEqual(book.shared.records.map(z=>[z.number,z.place,z.eligible]),[[2,1,false],[1,2,false]]);
 assert.equal(book.state.streak.length,0);assert(!book.state.active);
 a.release();a.open();a.select(8);
 assert.equal(lens.view().opponent,1);assert.equal(lens.view().branch,null);
 select(a,3,0);
 const solo=a.run(3);assert.equal(solo.entries,1);assert.equal(solo.place,1);
 assert.equal(solo.ticks,1136);
});

test('the long nine loses to the north cut, then the driver can beat that cut without leaving the cabinet',async t=>{
 const a=await start(t),{lens}=a;
 select(a,69,2);
 const long=a.run(69);
 assert.deepEqual([long.place,long.ticks],[2,21908]);
 assert.equal(lens.view().branch,'north cut');
 assert.equal(other(lens.heat).elapsed,11737);
 const main=controls['rat-069/digits'],side=controls['rat-069/north-cut'];
 const lo=main[0].indexOf(side[0][0]),hi=main[0].indexOf(side[0].at(-1));
 const alt=[...main[1].slice(0,lo),...side[1],...main[1].slice(hi)];
 const fast=a.run(69,{alt});assert.deepEqual([fast.place,fast.ticks],[1,11617]);
 assert.equal(other(lens.heat).phase,'running');
});

test('contested flags require a claim, a return to court and two separate climbs',async t=>{
 const a=await start(t),{lens}=a;
 select(a,8);a.take(8);
 assert.equal(other(lens.heat).number,21);
 a.action('flag');a.drive({});
 assert.equal(lens.heat.objectives.field.flag.carrier,a.current());
 retire(a);a.take(8,{seat:21});wait(a,17000);
 const h=lens.heat,v=other(h);assert.equal(v.number,2);
 assert.deepEqual(events(h,'flag').map(p=>[p.tick,p.second]),[[119,false],[11295,true]]);
 assert.deepEqual(events(h,'second-flag').map(p=>p.tick),[5660]);
 assert.equal(v.elapsed,16926);assert.equal(v.place,1);
 assert.equal(a.current().phase,'eliminated');
});

test('the two cave runners use the same doors but earn their own stamps',async t=>{
 const a=await start(t),{lens}=a;
 select(a,25);const end=a.run(25);
 const h=lens.heat,r=a.current(),v=other(h);
 assert.deepEqual([end.place,end.entries,end.ticks],[1,2,7657]);
 assert.notEqual(v.goal.zones,r.goal.zones);assert.equal(r.goal.zones.size,10);
 assert.equal(events(h,'paired-contact').filter(p=>p.racer===r.owner).length,10);
 assert.equal(v.level,25);assert.equal(h.players.size,2);
 assert(!v.place);assert(!v.eligible);
});

test('the first driver needs the returning shelf after a competing pickup, and only one reaches 10,000',async t=>{
 const a=await start(t),{lens}=a;select(a,30);
 const end=a.run(30);const r=a.current(),h=lens.heat,v=other(h);
 assert.equal(end.phase,'running');assert.equal(end.bank,9500);assert.equal(v.bank,1000);
 assert.equal(h.order.length,0);
 wait(a,2200);
 assert.equal(h.clock,18721);assert.equal(r.bank,10000);assert.equal(v.phase,'eliminated');
 assert.deepEqual(h.order,[r.owner]);assert.equal(r.place,1);
 const ids=events(h,'coin').map(e=>[e.id,Math.floor(e.tick/1440)].join('/'));
 assert.equal(new Set(ids).size,ids.length);
});

test('Fried Rice needs a cleared summit and gives both sides a chance to counter',async t=>{
 const a=await start(t),{lens,current,drive}=a;select(a,53);
 for(const respond of [false,true]){
  const top=a.run(53),h=lens.heat,v=other(h),r=current();
  assert.equal(top.phase,'running');assert.equal(top.ticks,17668);
  assert(r.goal.current.has('platform'));assert(!r.place);
  for(let j=1;r.phase==='running'&&j<=4200;j++){
   if(!respond){drive({});continue;}
   const x=v.body.x-r.body.x,z=v.body.z-r.body.z,d=Math.hypot(x,z),pulse=j%33===0;
   drive(d<24*S&&pulse?{right:true,dash:true}:d>800?
    {stick:{x:Math.round(1024*x/d),z:Math.round(1024*z/d),strength:525},dash:d<62*S&&pulse}:{});
  }
  const winner=respond?r:v,loser=respond?v:r;
  assert.equal(loser.phase,'eliminated');assert.equal(loser.bank,0);
  assert.deepEqual(h.order,[winner.owner]);
  assert.equal(events(h,'shunt').filter(p=>p.racer===winner.owner).length,respond?18:20);
  assert.equal(winner.elapsed,respond?19715:21505);
 }
});

function teams(a,n){
 a.open();a.select(n);a.action('legs');a.action('teams');
 assert.equal(a.lens.view().fieldSize,n===92?20:8);
}
test('Molten Prison requires the tenth exchange before individual competition on two climbs',async t=>{
 const a=await start(t),{lens}=a;
 teams(a,92);a.take(92);
 const h=lens.heat,r=a.current();
 assert.equal(r.number,10);
 assert.equal(new Set([...h.players.values()].map(p=>p.number)).size,20);
 assert.equal(lens.view().racers.filter(q=>q.ally).length,9);
 for(const v of extra[92].slice(0,10))a.row(v,92);
 assert.deepEqual(hands(h),[10,9]);
 assert.equal(events(h,'out-of-relay').length,10);assert.equal(events(h,'individual').length,10);
 assert.equal(h.order.length,0);assert.deepEqual(lens.view().targets.map(p=>p.id),['rat-092/spark','rat-092/forge']);
 const climb=controls['rat-092/shaft'][1];
 a.row(climb[0],92);assert.equal(lens.view().target.id,'rat-092/flint');
 for(const v of climb.slice(1))a.row(v,92);
 assert.deepEqual([r.place,r.elapsed],[1,5811]);
 assert(lens.view().plan.some(p=>p.id==='rat-092/spark'));
 const forge=a.run(92);assert.deepEqual([forge.place,forge.ticks],[4,8136]);
 assert.deepEqual(lens.heat.order,['Leg 9','Leg 6','Leg 3',r.owner]);
 assert(lens.view().plan.some(p=>p.id==='rat-092/forge'));
 a.take(92,{crew:true});wait(a,5900);
 assert.deepEqual(hands(lens.heat),[8,10]);
 assert.equal(lens.heat.objectives.field.relay.advancing,1);
 assert.equal(a.current().phase,'eliminated');
});

test('Staring Contest ends at four exchanges, opponents can win, and rehearsal remains available',async t=>{
 const a=await start(t),{lens}=a;
 teams(a,96);
 const race=a.run(96,{crew:false});
 assert.deepEqual([race.place,race.entries,race.ticks],[1,8,2285]);
 assert.deepEqual(hands(lens.heat),[4,3]);
 assert.equal(events(lens.heat,'individual').length,0);
 a.take(96,{crew:true});wait(a,2840);
 assert.deepEqual(lens.heat.order,['Away 4']);assert.deepEqual(hands(lens.heat),[2,4]);
 assert.equal(a.current().place,null);retire(a);
 const alone=a.run(96,{crew:false});
 assert.equal(alone.entries,1);assert.equal(alone.place,1);
 assert.equal(events(lens.heat,'handoff').filter(p=>p.rehearsal).length,4);
});
