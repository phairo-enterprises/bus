import test from 'node:test';
import assert from 'node:assert/strict';
import {createCourtyardMap} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {acceptsJungleCheckpoint,occupiesStartingBlock} from '../plate/jungle-lineup.js';
import {survey} from '../plate/recovered-blocks.js';
import {surveyedTerrain} from '../plate/recovered-terrain.js';
import {practiceGround} from '../plate/rat-course/ground.js';
import {practiceRace} from '../plate/rat-course/race.js';
import {createHash} from 'node:crypto';
import {prepareField} from '../plate/rat-course/recorded.js';
import {controlsAt,pilot} from '../plate/rat-course/field.js';
import {routes} from './jungle-practice-inputs.mjs';

const hub=sharedJungleWorld(createCourtyardMap(null,true));
const source=hub.sharedJungle,snapshot=JSON.stringify([source.lineup,source.coins,source.checkpoints,survey.groups]);
const map=practiceGround(hub),course=map.sharedJungle;
function* input(key){
 for(const record of routes[key])for(let i=0;i<record[0];i++)yield controlsAt(record,i);
}
test('all 100 controller recordings reproduce the native fixed-point path including support breaks',async()=>{
 const table=await prepareField(map),h=practiceRace(map,'decode'),hash=createHash('sha256'),frame=Buffer.alloc(13);
 let total=0;
 for(let number=1;number<=100;number++){
  const r=h.enroll({number,owner:'Seat '+number}),p=table.passenger(r),b=r.body;
  const n=pilot(number).duration;
  for(let tick=1;tick<=n;tick++){
   p.advance(tick);total++;
   frame.writeInt32LE(b.x,0);frame.writeInt32LE(b.y,4);frame.writeInt32LE(b.z,8);
   frame[12]=Number(b.grounded);hash.update(frame);
  }
  assert(p.complete);
 }
 assert.equal(total,2434039);
 assert.equal(hash.digest('hex'),table.checksum);
 assert.equal(table.checksum,'9348b109977290ddc451df49ec94db82b009ecc786c1680906cd5bb4b13bffa9');
});
function run(key){
 const history=[],h=practiceRace(map,key,p=>history.push(p)),plank=key.startsWith('plank');
 const r=h.enroll({number:plank?100:key==='no-return-51'?51:1,owner:'Player'}),body=r.body;
 if(plank)assert(h.enroll({number:1,owner:'Front'}));
 assert(h.begin());const keys=new Map(),lead=input('reverse');
 let catchAt,downAt,backAt;
 for(const move of input(key)){
  keys.set(r.owner,move);
  if(plank)keys.set('Front',lead.next().value??{});
  h.advance(keys);
  if(!catchAt&&r.support==='rat-001-stage-toe')catchAt=h.clock;
  if(r.physical===99){downAt??=h.clock;assert.equal(r.level,1);assert.equal(r.bank,0);}
  if(downAt&&r.physical===1)backAt??=h.clock;
 }
 assert.equal(r.body,body);assert.equal(r.id,key);
 assert(!history.some(e=>!e.practice||e.eligible));
 const events=h.journal.filter(e=>e.racer===r.owner);
 const gates=events.filter(e=>e.kind==='gate').map(e=>[e.tick,e.number,e.direction,e.bank,e.reason]);
 return {h,r,history,events,gates,catchAt,downAt,backAt};
}
test('the booked T, public gate bearings and R11 receipts survive the practice registration',()=>{
 assert.equal(hub.sharedJungle,source);assert.equal(practiceGround(hub),map);
 assert.equal(source.raceRecordId,'rat-001/super-s9-r11-1');
 assert.equal(JSON.stringify([source.lineup,source.coins,source.checkpoints,survey.groups]),snapshot);
 assert.equal(surveyedTerrain().digest,survey.sha256);
 assert(acceptsJungleCheckpoint(source,'rat-001/super-s9-r8-1'));
 assert(!acceptsJungleCheckpoint(source,course.raceRecordId));
 assert(!acceptsJungleCheckpoint(course,source.raceRecordId));
 assert.notEqual(map.space.plates,hub.space.plates);
 assert.equal(map.jungleGround.exterior,hub.jungleGround.exterior);
 assert.equal(course.lineup.seats.length,100);
 for(let i=0;i<100;i++){
  const p=course.lineup.seats[i];
  assert.equal(p.number,i+1);assert(occupiesStartingBlock(map.space,p,{...p,grounded:true}));
  if(i<50||i>=92)assert.deepEqual(p,source.lineup.seats[i]);
 }
 for(const [i,g]of course.checkpoints.entries()){
  assert.equal(g.requiredCoins,25*(i+1));assert.equal(g.x,source.checkpoints[i].x);assert.equal(g.z,source.checkpoints[i].z);
  assert.equal(course.coins.filter(p=>p.area===i+1).reduce((n,p)=>n+p.value,0),[250,350,400][i]);
 }
 assert.equal(new Set(course.coins.map(p=>p.id)).size,200);
 assert(course.coins.every(p=>p.y<430&&!p.support.startsWith('rat-099-')));
});
test('the assigned seat, support and grounded start must all match the same registration',()=>{
 const h=practiceRace(map,'registration'),driver=h.enroll({owner:'D',number:1});
 const roster=Array.from({length:99},(_,i)=>h.enroll({owner:'Player '+(i+2),number:i+2}));
 assert(driver&&roster.every(Boolean));assert.equal(h.players.size,100);
 assert.equal(h.enroll({owner:'D',number:2}),null);
 assert.equal(h.enroll({owner:'Other',number:100}),null);
 const a=roster[47],b=roster.at(-1);
 a.body.x=b.body.x;a.body.y=b.body.y;a.body.z=b.body.z;
 b.body.grounded=false;
 assert(h.begin());assert(!h.full);assert.equal(a.phase,'forfeit');assert.equal(b.phase,'forfeit');
 assert.equal([...h.players.values()].filter(p=>p.phase==='running').length,98);
 assert(!h.begin());
});
test('stale playback on a practice seat cannot bypass the movement component',()=>{
 const h=practiceRace(map,'solo'),r=h.enroll({owner:'Player',number:1}),body=r.body;
 r.playback={advance(){assert.fail('A recording took control of the seat');}};
 assert(h.begin());const z=body.z;
 const keys=new Map([[r.owner,{forward:true}]]);
 for(let t=0;t<12;t++)h.advance(keys);
 assert.equal(h.clock,12);assert.equal(r.body,body);assert.notEqual(body.z,z);
});
test('the forward pass and the high cut approach gate two on opposite faces',()=>{
 const forward=run('forward'),back=run('reverse');
 assert.deepEqual(forward.gates,[[4267,1,1,25,null],[16797,2,1,130,null],[22069,3,1,180,null]]);
 assert.deepEqual(back.gates,[[4267,1,1,25,null],[11046,2,-1,55,null],[11160,2,1,55,'repeat'],[16369,3,1,100,null]]);
 assert.equal(forward.r.elapsed,23236);assert.equal(back.r.elapsed,17536);
 for(const {r,h,history} of [forward,back]){
  assert.equal(r.place,1);assert.equal(history.length,1);assert.equal(r.bank,h.taken.size*5);
 }
});
test('insufficient coins require a real recross and missing two gates prevents placing',()=>{
 const thin=run('thin'),poor=run('poor'),miss=run('no-return-51');
 assert.deepEqual(thin.gates.slice(1,3),[[11898,2,-1,35,'balance'],[13527,2,1,55,null]]);
 assert.equal(thin.r.elapsed,19965);
 assert.deepEqual(poor.gates,[[5704,1,1,20,'balance'],[7868,1,-1,25,null]]);
 assert.equal(miss.r.bank,75);assert.equal(miss.r.gate,1);assert.equal(miss.r.place,null);
 assert.equal(miss.events.find(e=>e.kind==='exit-denied').tick,14676);
 assert(!miss.history.length);
});
test('the rear plank has a short save and a long physical return eight inputs apart',()=>{
 const caught=run('plank-catch'),late=run('plank-late');
 assert.equal(caught.catchAt,178);assert.equal(caught.downAt,undefined);
 assert.equal(late.downAt,1096);assert.equal(late.backAt,27879);assert(late.backAt-late.downAt>120*220);
 assert.equal(caught.r.elapsed,25467);assert.equal(late.r.elapsed,52412);
 for(const {r,history}of [caught,late]){
  assert.equal(r.bank,135);assert.equal(r.place,2);
  assert.deepEqual(history.map(q=>q.owner),['Front','Player']);assert.equal(history[0].ticks,17536);
 }
});
