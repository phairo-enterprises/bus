import test from 'node:test';
import assert from 'node:assert/strict';
import {visit} from '../tools/rat-trial-drive.mjs';
import {controls} from '../tools/rat-atlas-walk.mjs';
import {drawAtlas} from '../plate/rat-course/atlas/paint.js';
import {relief} from '../plate/rat-course/hologram.js';

// Exercise the native cabinet and the projection commands. This is not a
// screen capture or a substitute for the physical operator's check.
const context=new Proxy({},{get(o,k){
 if(k in o)return o[k];
 if(k==='canvas')return undefined;
 return (...a)=>{for(const q of a)if(typeof q==='number')assert(Number.isFinite(q),String(k));};
}});
function painted(v,mini=false){
 const frame=drawAtlas(context,v.model,v,mini?560:912,mini?368:666,{mini});
 assert.equal(frame.selected,v.selected);
 assert(frame.pin.every(Number.isFinite));assert(frame.scale>0);
 return frame;
}
function retire(a){a.action('end');a.key('retire');}
test('the trial controls draw the selected terrain, active racers, guests and radar on both map layers',async t=>{
 const a=await visit();t.after(a.close);
 const {lens,open,key,select,frame,take,drive}=a;
 for(let n=1;n<=100;n++){
  open();select(n);const solid=lens.view();
  assert.equal(solid.selected,n);assert.equal(solid.layer,'solid');assert(solid.challenge);
  assert.ok(relief(solid.model,solid).length);
  assert(!painted(solid).follow);assert(!solid.actor);
  assert(lens.back());const glass=lens.view();assert.equal(glass.layer,'glass');
  const view=painted(glass);
  if(n===87)assert.equal(new Set(view.markers).size,99);
 }
 for(const n of [1,19,21,25,92,99,100]){
  take(n);const r=a.current();
  let view=lens.view();
  assert(view.primed);assert.equal(view.phase,'running');
  assert.equal(view.layer,'avatar');assert(painted(view).follow);
  assert(lens.focus());const inner=frame();
  assert.equal(inner.ratLens.layer,'inside');assert.equal(inner.map,lens.heat.map);
  assert(painted(inner.ratLens,true).follow);
  if(n===25){
   assert.equal(view.doors.length,5);
   assert.deepEqual(view.doors.map(q=>q.level),[9,13,35,60,93]);
   assert.equal(view.visitors.filter(q=>!q.nonRacer).length,5);
  }
  if(n===21||n===99){
   assert(view.racers.length>0);
   assert(inner.markers.some(p=>p.kind==='ratRival'));
  }else{
   assert.equal(view.racers.length,0);
   assert.equal(inner.markers.some(p=>p.kind==='ratRival'),false);
  }
  if(n===99){
   drive({forward:true});const bank=r.bank;
   assert(bank>=5);
   a.action('radar');drive({});
   view=lens.view();
   assert.match(view.short,/Radar/);
   assert.equal(view.targets.length,1);assert.equal(view.targets[0].name,'Practice challenger');
   assert.equal(r.bank,bank);
   assert.equal(lens.heat.objectives.field.radar.paidBy,r.owner);
   assert(painted(view,true).follow);
   for(let i=0;i<360;i++)drive({});
   assert.doesNotMatch(lens.view().short,/^Radar/);
  }
  assert(lens.back());assert.equal(lens.layer,'avatar');
  if(r.phase==='running')retire(a);else a.release();
 }
 a.run(21);open();key('missions');
 const options=a.readPage().items.filter(i=>i.id.startsWith('rat-offer-'));
 assert.equal(options.length,5);
 assert.equal(new Set(options.map(i=>i.short)).size,options.length);
 assert.equal(options.filter(i=>i.short.includes('★')).length,1);
});
test('the local lap and east avenue reach the end geometry but miss required landmarks',async t=>{
 const a=await visit();t.after(a.close);
 for(const [n,label,mark] of [[50,'laps','tier-1-high-pass'],[98,'avenue',null]]){
  const id='rat-0'+n+'/'+label,alt=controls[id][1];
  const result=a.run(n,{alt}),r=a.current(),h=a.lens.heat;
  assert.equal(result.support,h.map.ratWorld.atlas.table[n-1].terminal.support);
  assert.equal(result.phase,'running');assert.equal(result.place,null);
  assert.equal(r.goal.step,0);
  assert.equal(h.order.length,0);assert.equal(a.book.state.awards.length,0);
  const next=h.objectives.view(r).targets[0];
  assert.equal(next.id,'rat-0'+n+'/'+(mark??h.objectives.plan.steps[0][0]));
  retire(a);
 }
});
test('the second bridge crossing and both Concept Art exits keep their real approach order',async t=>{
 const a=await visit();t.after(a.close);
 const passed=()=>a.lens.heat.journal.filter(v=>v.kind==='passage').map(v=>v.key);
 assert.equal(a.run(19).place,1);
 assert.deepEqual(passed(),['east-head','west-head','tower-b','west-head','east-head','lip','sand']);
 const [sites,main]=controls['rat-069/digits'];
 const split=sites.indexOf('rat-069/six-15'),join=sites.indexOf('rat-069/nine-3');
 const first=sites.indexOf('rat-069/nine-15'),end=sites.lastIndexOf('rat-069/nine-15');
 assert(first<join&&first<end);
 const early=a.run(69,{alt:main.slice(0,first)});
 assert.equal(early.support,'rat-069-nine-15');assert.equal(early.place,null);
 assert.deepEqual(passed(),['six-15']);
 for(const step of main.slice(first))a.row(step,69);
 assert.equal(a.current().place,1);assert.equal(a.lens.heat.clock,21908);
 assert.deepEqual(passed(),['six-15','nine-3','nine-15']);
 const alt=[...main.slice(0,split),...controls['rat-069/north-cut'][1],...main.slice(join)];
 const short=a.run(69,{alt});assert.equal(short.place,1);assert.equal(short.ticks,11617);
 assert.deepEqual(passed(),['six-15','nine-3','nine-15']);
});
