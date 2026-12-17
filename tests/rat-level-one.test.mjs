import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {createCourtyardMap} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {standingOn,crossSection} from '../plate/survey-support.js';
import {mountRegisteredSurvey} from '../plate/survey-stage.js';
import {occupiesStartingBlock} from '../plate/jungle-lineup.js';
import {feet} from '../plate/runner-forecast.js';
import {raceWindow} from '../plate/rat-race-window.js';
import {raceDriver,steer} from '../plate/rat-race-steering.js';
import {levelOneMap,levelOneId,levelOneFormation} from '../plate/rat-course/level-one.js';
import {practiceGround} from '../plate/rat-course/ground.js';
import {connectedGround} from '../plate/rat-course/atlas/ground.js';
import {createHeat,registration,starter} from '../plate/rat-course/challenges/race.js';
import {traceHeat,steerLine} from '../tools/rat-level-one-drive.mjs';
import {BASIS_SCALE,PLATE_SCALE,compileMovement,MOVEMENT_COMPONENTS,stepPlateBody} from '../plate/plate-movement.js';
import {nativeMovementHistory} from '../plate/native-movement-history.js';

const resident=sharedJungleWorld(createCourtyardMap(null,true)),source=resident.sharedJungle;
const prior=structuredClone(source.lineup),local=levelOneMap(resident),map=connectedGround(local);
const {space,sharedJungle:course,ratWorld:model}=map,{seats,start}=course.lineup;
const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const vec=([x,y,z])=>new T.Vector3(x,-y,z);

test('a single Jungle registration survives the world expansion and preserves the older games',()=>{
 assert.equal(levelOneMap(resident),local);
 assert.equal(levelOneMap(local),local);
 assert.equal(connectedGround(map),map);
 assert.equal(course.raceRecordId,levelOneId);
 assert.equal(map.space.terrainRevision,levelOneId+'/atlas-1');
 assert.equal(course.lineup.formation,levelOneFormation);
 assert.equal(model.courses.length,100);
 assert.equal(model.stops.length,99);
 assert.equal(model.atlas.table[0].entry.support,seats[0].support);
 assert.deepEqual(model.atlas.table[0].path.map(p=>p.id),model.raceLine);
 assert.equal(registration(map,1).seats,local.sharedJungle.lineup.seats);
 assert.equal(registration(map,1).entryFee,1);
 assert.equal(registration(map,1).coins,local.sharedJungle.coins);
 assert.deepEqual(course.checkpoints.map(p=>[p.requiredCoins,p.reverse]),[[25,false],[50,true],[75,false]]);
 assert.deepEqual([1,2,3].map(n=>course.coins.filter(p=>p.area===n).reduce((t,p)=>t+p.value,0)),[250,350,400]);
 for(const coin of course.coins){
  assert.ok(coin.y<430);
  assert.deepEqual(standingOn(space,coin.x,coin.z,coin.support),[coin.x,coin.y,coin.z]);
 }
 const practice=practiceGround(resident);
 assert.notEqual(practice.sharedJungle.raceRecordId,levelOneId);
 assert.equal(registration(practice,1).entryFee,undefined);
 assert.equal(levelOneMap(practice),undefined);
 assert.equal(levelOneMap({...resident,sharedJungle:{...source,lineup:{...source.lineup,formation:'old-clip'}}}),undefined);
 assert.equal(source.raceRecordId,'rat-001/super-s9-r11-1');
 assert.deepEqual(source.lineup,prior);
});

test('one mounted post for every supported rider, a clear walk to 7, and the first rider exactly on the line',t=>{
 const group=new T.Group(),owned=new Set();
 t.after(()=>{for(const resource of owned)resource.dispose();});
 // Match the live foundation arguments in plate-render. The archive
 // omits both the walk glass and posts, preserving its surveyed triangles.
 assert.ok(mountRegisteredSurvey(T,group,q=>{owned.add(q);return q;},course,false,true));
 const posts=[];
 for(const mesh of group.children.filter(q=>q.name==='Starting posts')){
  const coords=mesh.geometry.attributes.position;
  for(const [i,n] of mesh.userData.startingPosts.entries()){
   const box=new T.Box3(),s=seats[n-1];
   for(let k=0;k<136;k++){
    const p=new T.Vector3().fromBufferAttribute(coords,i*136+k);
    box.expandByPoint(p);
    if(k>=132)assert.ok(crossSection(space,p.x,p.z,0).some(q=>q.id===s.support&&Math.abs(q.top+p.y)<1),'foot '+n);
   }
   assert.ok(!posts.some(q=>q.intersectsBox(box)));
   assert.equal(posts.push(box),n);
  }
 }
 assert.equal(posts.length,100);
 assert.deepEqual([seats[0].x,seats[0].y,seats[0].z],start);
 const actors=seats.map(s=>({body:starter(map,s)}));
 const hit=(i,p)=>{
  const b=new T.Box3(),center=vec([p.x,p.y-16,p.z]);
  b.set(center,center).expandByScalar(16);
  assert.equal(posts.findIndex(q=>q.intersectsBox(b)),-1,'rider '+(i+1));
 };
 for(const [i,s]of seats.entries()){
  assert.equal(s.number,i+1);
  assert.ok(occupiesStartingBlock(space,s,feet(actors[i].body)));
  hit(i,s);
  if(s.number>=89){
   if(i>88)assert.ok(seats[i-1].x>s.x,'single line at '+s.number);
   continue;
  }
  if(i%2)continue;
  const delta=vec(s.surface).sub(vec(seats[i+1].surface)),up=vec(s.normal).normalize();
  const across=vec(s.forward).cross(up).normalize(),along=up.clone().cross(across);
  assert.ok(Math.abs(delta.dot(across))>40&&Math.abs(delta.dot(along))>6,'pair '+s.number);
 }
 const hero=actors[6],s=seats[6],control=raceDriver(map,raceWindow(map));
 const [x,y,z]=standingOn(space,287,-5360,s.support);
 hero.body=starter(map,{x,y,z});
 for(let t=1;t<=191;t++){
  const p=feet(hero.body),dx=s.x-p.x,dz=s.z-p.z;
  control.move(hero,Math.hypot(dx,dz)>13?steer(dx,dz,.76):{},t);
  const q=feet(hero.body);hit(6,q);
  assert.ok(seats.every((a,i)=>i===6||Math.hypot(q.x-a.x,q.z-a.z)>40));
 }
 assert.ok(occupiesStartingBlock(space,s,feet(hero.body)));
 assert.ok(!hero.body.vx&&!hero.body.vz);
});

test('the local entry debits once at GO, and a wrong assigned block voids the ticket',()=>{
 const heat=createHeat(map,{id:'admission',host:'Test',practiceOnly:true});
 assert.equal(heat.enroll({owner:'empty',number:1,carry:0}),null);
 const first=heat.enroll({owner:'first',number:1,carry:1});
 const wrong=heat.enroll({owner:'wrong',body:starter(map,seats[5]),number:2,carry:101});
 assert.ok(heat.begin());
 assert.equal(first.bank,0);assert.equal(first.phase,'running');
 assert.equal(wrong.phase,'forfeit');
 assert.equal(heat.begin(),false);
 assert.equal(heat.journal.filter(e=>e.kind==='entry').length,1);
});

test('the intended route and the paid western cut finish from the same block',()=>{
 const [regular]=traceHeat(map,[{number:7,variant:'ordinary'}]).riders;
 assert.equal(regular.ticks,22616);
 assert.equal(regular.phase,'finished');assert.equal(regular.bank,75);
 assert.deepEqual(regular.visits.filter(p=>p.on!==p.expected),[]);
 const [cut]=traceHeat(map,[{number:7,variant:'reverse',fast:true}]).riders;
 assert.equal(cut.phase,'finished');assert.ok(cut.ticks<regular.ticks);
 assert.deepEqual(cut.events.filter(e=>e.kind==='gate').map(e=>[e.number,e.direction,e.reason]),
  [[1,1,null],[2,-1,null],[2,1,'repeat'],[3,1,null]]);
 assert.equal(cut.events.filter(e=>e.kind==='dash-fee').length,2);
 assert.ok(cut.flights.some(p=>p.from==='rat-001-cut-lip'&&p.on==='rat-001-cut-land'));
 assert.equal(cut.bank,cut.coins-6);
});

test('seat 75 walks over the green crest and drops to the bank without a recovery jump',()=>{
 const [r]=traceHeat(map,[{number:75,variant:'ordinary'}]).riders;
 const bank=r.flights.find(f=>f.from==='s9-basin-05-004'&&f.on==='s9-basin-03-001');
 assert.ok(bank);
 assert.deepEqual([bank.tick,bank.landed],[3313,3379]);
 assert.deepEqual(r.visits.filter(p=>p.on!==p.expected),[]);
 assert.deepEqual(r.events.filter(e=>e.kind==='gate').map(e=>[e.number,e.accepted,e.bank]),
  [[1,true,25],[2,true,50],[3,true,75]]);
 assert.equal(r.phase,'finished');
});

test('the same seat 75 step reopens exactly through the registered World collision window',()=>{
 const race=createHeat(map,{id:'crest',level:1,host:'Safe Side Jungle',practiceOnly:true});
 const r=race.enroll({number:75,owner:'seat-75',carry:1}),moves=steerLine(map,r,'ordinary',[]);
 assert.ok(race.begin());
 const advance=input=>race.advance(new Map([[r.owner,input]]));
 while(race.clock<3285)advance(moves.next().value);
 const body=structuredClone(r.body),input=moves.next().value;
 const plan=compileMovement(MOVEMENT_COMPONENTS.gravy),history=nativeMovementHistory();
 const skills={groundJump:true,airJump:true,groundDash:true,airDash:true};
 const basis={rightX:BASIS_SCALE,rightZ:0,invertedPitch:false};
 const args=[plan,resident,resident.space.width*PLATE_SCALE,skills,basis,race.clock,race.clock+1];
 const sample=history.prepare(body,...args);
 stepPlateBody(body,input,...args);
 history.record(race.clock+1,body,input,sample);
 advance(input);
 assert.deepEqual(body,r.body);
 const opened=nativeMovementHistory(JSON.parse(JSON.stringify(history.save())));
 assert.deepEqual(opened.replay(race.clock).body,body);
});

test('physical arrival without the three earlier receipts cannot place',()=>{
 for(const variant of ['debt','bypass']){
  const [r]=traceHeat(map,[{number:7,variant}]).riders;
  assert.equal(r.phase,'running');assert.equal(r.place,null);
  assert.equal(r.gate,variant==='debt'?0:1);
  assert.ok(r.events.some(e=>e.kind==='exit-denied'));
  if(!r.gate)assert.ok(r.events.some(e=>e.number===2&&e.direction===-1&&e.reason==='order'));
 }
});

test('eight ticks separate the wood catch from a running race below, preserving the host and changing the order',()=>{
 function play(name){
  return traceHeat(map,[{number:1,variant:'miss',carry:101},{number:50,variant:'ordinary',carry:101},
   {number:100,variant:name,carry:101}],name,{nearby:name==='plank-recover'});
 }
 const early=play('plank-catch'),late=play('plank-recover'),c=early.riders[2],d=late.riders[2];
 assert.deepEqual(early.order,['seat-50','seat-100','seat-1'],JSON.stringify({order:early.order,gate:c.gate,bank:c.bank,last:c.physical.at(-1)}));
 assert.deepEqual(late.order,['seat-50','seat-1','seat-100'],JSON.stringify({order:late.order,gate:d.gate,bank:d.bank,last:d.physical.at(-1)}));
 assert.equal(c.physical.find(q=>q.on==='rat-001-stage-toe').tick,178);
 assert.ok(!c.physical.some(q=>q.area===99));
 const fall=d.physical.find(q=>q.on==='rat-099-plank-bottom');
 assert.equal(fall.tick,1096);
 const climb=d.physical.find(q=>q.tick>fall.tick&&q.area===1);
 assert.equal(climb.on,'rat-001-valley-bend');
 assert.equal(climb.tick-fall.tick,26783);
 assert.equal(d.ticks,56438);
 assert.ok(d.visits.some(q=>q.on==='rat-001-flint'));
 assert.ok(d.events.some(q=>q.kind==='coin'&&q.id==='rat-001/flint'));
 assert.ok(d.events.every(q=>q.kind!=='coin'||q.id.startsWith('rat-001/')));
 assert.ok(late.neighbor.closest.gap<32);
 assert.equal(late.neighbor.closest.ours,late.neighbor.closest.theirs);
 assert.ok(late.neighbor.contacts.length>=5);
 assert.ok(late.neighbor.contacts.every(q=>q.here===null));
 assert.ok(late.neighbor.contacts.some(q=>q.there==='Passing 99'));
 assert.equal(early.riders[0].line,0);
 assert.ok(early.riders[0].flights.some(f=>f.from==='rat-001-cut-lip'&&f.on==='s9-basin-02-001'));
});
