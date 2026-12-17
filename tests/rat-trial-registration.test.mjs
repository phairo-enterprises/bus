// Compare native authority surfaces without creating network objects or
// changing a saved entry. The pack placement function here is the real one.
import test from 'node:test';
import assert from 'node:assert/strict';
import {makeWorld} from './rat-trial-fixture.mjs';
import {placePackRacer,PACK_RACE_GATES} from '../spacetimedb/src/world/pack-race.mjs';
import {practiceGround} from '../plate/rat-course/ground.js';
import {trialAtlas} from '../plate/rat-course/challenges/trials.js';
import {registration,createHeat} from '../plate/rat-course/challenges/race.js';
import {acceptsJungleCheckpoint,occupiesStartingBlock} from '../plate/jungle-lineup.js';
import {winnerResidence} from '../plate/rat-course/challenges/missions.js';
const {hub,map}=makeWorld(),legacy=hub.sharedJungle,registered=registration(map,1);
test('the green start, audience turn and single line share physical seats through the last plank',()=>{
 assert.equal(registered.seats,practiceGround(hub).sharedJungle.lineup.seats);
 const source={};
 for(const [i,p] of registered.seats.entries()){
  assert.equal(p.number,i+1);
  assert(occupiesStartingBlock(map.space,p,{...p,grounded:true}));
  assert(!occupiesStartingBlock(map.space,p,{...p,grounded:false}));
  (source[p.support]??=[]).push(p.number);
 }
 const range=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i);
 assert.deepEqual(source,{'s9-basin-04-003':[1],'s9-basin-04-001':[...range(2,16),89,90],
  's9-tee-02-001':[...range(17,88),91],'s9-tee-02-007':[92],'s9-plank-01-001':range(93,100)});
 const plank=registered.seats.slice(92);
 for(const [i,p] of plank.entries()){
  assert.equal(p.x,-64-50*i);
  assert.equal(p.z,-5005+Math.round((p.x+414)*62/675));
 }
 assert(!acceptsJungleCheckpoint(map.sharedJungle,legacy.raceRecordId));
 assert(!acceptsJungleCheckpoint(legacy,registered.id));
});
test('pack placement in millimetres cannot register as a surveyed stage or receipt',()=>{
 const entries=[];
 for(let i=0;i<100;i++){
  const s={id:'P'+i,epochTick:0,tick:0,heldUntil:0,actor:{x:0,y:0,z:0},app:{room:'rat',matchKind:'regular',gate:0}};
  placePackRacer(s,entries);entries.push(s);
 }
 assert.deepEqual(entries.slice(0,7).map(p=>p.actor.x),[0,420,-420,840,-840,1260,-1260]);
 assert.equal(entries[7].actor.z,-420);assert.equal(entries.at(-1).actor.z,-5880);
 assert.deepEqual(PACK_RACE_GATES,[{x:-2000,z:4000},{x:2000,z:8000},{x:0,z:12000}]);
 const lineup=structuredClone(map.sharedJungle.lineup);
 for(const [i,row] of entries.entries()){
  const p=lineup.seats[i];
  assert(!occupiesStartingBlock(map.space,p,{...row.actor,grounded:true}));
  Object.assign(p,row.actor);
 }
 const adapted=sharedJungle=>registration({...map,sharedJungle},1);
 assert.throws(()=>adapted({...map.sharedJungle,lineup}),/Incompatible/);
 assert.throws(()=>adapted({...map.sharedJungle,checkpoints:PACK_RACE_GATES}),/Incompatible/);
});
test('one registered Jungle rule across the old markers and the new coin fans',()=>{
 const bundle=registered.coins;
 assert.deepEqual([1,2,3].map(a=>bundle.filter(p=>p.area===a).reduce((s,p)=>s+p.value,0)),[250,350,400]);
 for(const c of [legacy,registered]){
  assert.deepEqual(c.checkpoints.map(p=>p.requiredCoins),[25,50,75]);
  assert.equal(c.coins.reduce((a,p)=>a+p.value,0),1000);
 }
 const spans=c=>c.checkpoints.map(p=>[p.x,p.z]);
 assert.deepEqual(spans(legacy),spans(registered));
 assert.notDeepEqual(legacy.checkpoints.map(p=>p.y),registered.checkpoints.map(p=>p.y));
 assert.deepEqual([registered.exit.x,registered.exit.z],[legacy.exit[0],legacy.exit[2]]);
 assert.notEqual(registered.exit.y,legacy.exit[1]);
 assert.equal(legacy.coins.length,27);assert.equal(registered.coins.length,200);
 assert(registered.exit.z>registered.checkpoints[2].z);
 const f=map.sharedJungle;
 const altered=patch=>registration({...map,sharedJungle:{...f,...patch}},1);
 assert.throws(()=>altered({exit:[f.exit[0],f.exit[1],f.checkpoints[2].z]}),/Incompatible/);
 assert.throws(()=>altered({checkpoints:f.checkpoints.map((v,i)=>({...v,requiredCoins:33*(i+1)}))}),/Incompatible/);
});
test('displaced and airborne starters forfeit with no eligible field or changed resident',()=>{
 const holder={owner:'Keeper',residents:['Keeper']};
 const race=createHeat(map,{level:1,host:'local',id:'false-start',home:holder});
 for(let n=1;n<=100;n++){
  const r=race.enroll({number:n,owner:'Player '+n});
  if(n===26)r.body.x+=500*4096;
  if(n===51)r.body.grounded=false;
 }
 assert(race.begin());assert(!race.full);
 assert.deepEqual([...race.players.values()].filter(r=>r.phase==='forfeit').map(r=>r.number),[26,51]);
 assert.equal(race.title,holder);
 assert.deepEqual(winnerResidence(holder,'Newcomer',true).residents,['Keeper','Newcomer']);
 assert.deepEqual(winnerResidence(holder,'Newcomer',false).residents,['Newcomer']);
});

test('all 10,000 seats are native, unique within their registration and grounded',()=>{
 const cards=trialAtlas(map.ratWorld);
 assert.equal(cards.length,100);
 for(const [i,card]of cards.entries()){
  const entry=registration(map,i+1);
  assert.equal(entry.level,card.level);
  assert.equal(entry.seats.length,100);
  assert.equal(new Set(entry.seats.map(s=>s.surface.join(','))).size,100);
  for(const [j,p]of entry.seats.entries()){
   assert.equal(p.number,j+1);
   assert(occupiesStartingBlock(map.space,p,{...p,grounded:true}),entry.course+'/'+p.number);
  }
  assert(map.ratWorld.ctx.sites.has(card.at));
  assert(map.ratWorld.ctx.sites.has(card.wood));
  assert(entry.coins.every(c=>c.course===entry.course));
 }
 assert.equal(cards.filter(p=>!p.home).length,37);
 assert.equal(cards[86].line,'rat-087/everywhere');
});
