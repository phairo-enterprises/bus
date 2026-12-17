import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {visit} from '../tools/rat-trial-drive.mjs';
import {controls} from '../tools/rat-atlas-walk.mjs';
import {makeBook,alternate} from '../tools/rat-opponent-lines.mjs';
import {forkName,paceSeat,hasPace} from '../plate/rat-course/challenges/pace.js';
import {paceLines,forks} from '../plate/rat-course/challenges/pace-lines.js';

const extra=JSON.parse(readFileSync(new URL('../tools/rat-trial-lines.json',import.meta.url))).extra;
const events=(h,k)=>h.journal.filter(v=>v.kind===k);
async function start(t){
 const a=await visit();
 t.after(a.close);return a;
}
test('the archived input book remains reproducible for historical comparisons',()=>{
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

test('all 100 cabinet controls omit the recorded practice seats and preserve manual entry',async t=>{
 const a=await start(t);
 for(let n=1;n<=100;n++){
  a.open();a.select(n);a.action('seat');
  const seats=a.readPage().items;
  assert.equal(seats.length,10);
  a.open();a.key('control');
  const ids=a.readPage().items.map(c=>c.id);
  assert(ids.includes('rat-enter'));
  for(const key of ['opponent','rival-1','rival-2','teams','duel','legs','grid-5','grid-100']){
   assert(!ids.includes('rat-'+key),'retired '+key+' at '+n);
  }
  if(n===1){
   a.key('opening');
   assert.deepEqual(a.readPage().items.map(c=>c.id),[0,25,50,75].map(v=>'rat-stake-'+v));
   a.key('stake-25');a.key('stake-0');
  }
  const view=a.lens.view();
  assert.equal(view.opponent,undefined);assert.equal(view.branch,undefined);
  assert.equal(view.fieldSize,n===94?10:[21,32,91,95,99].includes(n)?2:1);
 }
});

function checkSolo(a,row,ticks){
 const h=a.lens.heat,r=a.current();
 assert.deepEqual([row.entries,row.place,row.ticks,row.phase],[1,1,ticks,'finished']);
 assert.deepEqual([...h.players.keys()],[r.owner]);
 assert.deepEqual(h.order,[r.owner]);
 assert.deepEqual(a.lens.view().racers,[]);
 assert.equal(r.eligible,false);
 assert.equal(h.players.has('Route rival'),false);
 assert.equal(a.lens.trial.visitor,undefined);
 return h;
}

test('course-only runs cannot re-enroll a retired input stream on navigation or release',async t=>{
 const a=await start(t);
 for(const [n,ticks] of [[3,1136],[19,12335],[3,1136]]){
  const h=checkSolo(a,a.run(n),ticks);
  assert.equal(h.players.get(a.current().owner).place,1);
  a.release();assert.equal(a.lens.heat,null);
 }
 assert.deepEqual(a.book.shared.records.map(z=>[z.number,z.place,z.eligible]),[[1,1,false],[1,1,false],[1,1,false]]);
});

test('the main arch and the north cut remain playable by the same driver',async t=>{
 const a=await start(t);
 checkSolo(a,a.run(69),21908);
 const main=controls['rat-069/digits'],side=controls['rat-069/north-cut'];
 const lo=main[0].indexOf(side[0][0]),hi=main[0].indexOf(side[0].at(-1));
 const alt=[...main[1].slice(0,lo),...side[1],...main[1].slice(hi)];
 checkSolo(a,a.run(69,{alt}),11617);
});

test('manual practice retains the flag, paired contacts, pickups and summit conditions',async t=>{
 const a=await start(t);
 const flags=checkSolo(a,a.run(8),16806);
 assert.ok(events(flags,'flag').length);
 const cave=checkSolo(a,a.run(25),7657);
 assert.equal(a.current().goal.zones.size,10);
 assert.equal(events(cave,'paired-contact').filter(p=>p.racer===a.current().owner).length,10);
 const coins=checkSolo(a,a.run(30),16629);
 assert.equal(a.current().bank,10000);
 const ids=events(coins,'coin').map(e=>[e.id,Math.floor(e.tick/1440)].join('/'));
 assert.equal(new Set(ids).size,ids.length);
 checkSolo(a,a.run(53),17640);
 assert(a.current().goal.current.has('platform'));
});

test('Molten Prison retains both real climbs after ten manual exchanges from the anchor seat',async t=>{
 const a=await start(t);
 const climb=controls['rat-092/shaft'][1];
 for(const [options,ticks] of [[{alt:[...extra[92].slice(0,10),...climb]},5811],[{},8136]]){
  const h=checkSolo(a,a.run(92,options),ticks);
  assert.equal(a.current().number,10);
  assert.equal(events(h,'handoff').length,10);
  assert.ok(events(h,'handoff').every(e=>e.rehearsal));
  assert.equal(events(h,'out-of-relay').length,0);
  assert.equal(events(h,'individual').length,1);
 }
});

test('Staring Contest keeps all four manual exchanges at the original start and the anchor',async t=>{
 const a=await start(t);
 for(const [seat,ticks] of [[1,2270],[4,2285]]){
  const h=checkSolo(a,a.run(96,{seat}),ticks);
  assert.equal(events(h,'handoff').filter(e=>e.rehearsal).length,4);
  assert.equal(events(h,'individual').length,0);
 }
});

test('Chaos Spiral keeps selectable control on the field side with no recorded team',async t=>{
 const a=await start(t);
 checkSolo(a,a.run(100,{seat:2}),34060);
 assert.equal(a.current().number,2);
});

test('the live practice challengers still generate movement from their own heat',async t=>{
 const a=await start(t);
 for(const [n,count] of [[21,2],[32,2],[91,2],[94,10],[95,2],[99,2]]){
  a.take(n);
  const h=a.lens.heat,r=a.current(),others=[...h.players.values()].filter(q=>q!==r);
  assert.equal(others.length,count-1);
  const initial=others.map(q=>[q.body.x,q.body.y,q.body.z]);
  for(let i=0;i<100&&r.phase==='running';i++)a.drive(i===0?{clutch:true}:{});
  assert(h.clock>0);
  assert.notDeepEqual(others.map(q=>[q.body.x,q.body.y,q.body.z]),initial);
  assert(!others.some(q=>q.body.warpSequence||q.playback));
  if(r.phase==='running'){a.action('end');a.key('retire');}
  else a.release();
 }
});
