// Measured practice exercises. Keep the older timed routes in rat-level-one.test.mjs unchanged.
import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {standingOn,crossSection} from '../plate/survey-support.js';
import {mountRegisteredSurvey} from '../plate/survey-stage.js';
import {occupiesStartingBlock} from '../plate/jungle-lineup.js';
import {feet} from '../plate/runner-forecast.js';
import {raceWindow} from '../plate/rat-race-window.js';
import {raceDriver} from '../plate/rat-race-steering.js';
import {starter} from '../plate/rat-course/challenges/race.js';
import {traceHeat,courseWorld} from '../tools/rat-level-one-drive.mjs';
import {routes} from './jungle-practice-inputs.mjs';

const map=courseWorld();
test('089 · approach seat 7 by native inputs, clear all posts and rest on the assigned block',t=>{
  const {space,sharedJungle:course}=map,{seats}=course.lineup;
  const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
  const group=new T.Group(),owned=new Set(),posts=[];
  t.after(()=>{for(const resource of owned)resource.dispose();});
  assert.ok(mountRegisteredSurvey(T,group,q=>{owned.add(q);return q;},course,false,true));
  for(const mesh of group.children.filter(q=>q.name==='Starting posts')){
    const coords=mesh.geometry.attributes.position;
    for(const [i,n] of mesh.userData.startingPosts.entries()){
      const box=new T.Box3(),s=seats[n-1];
      for(let k=0;k<136;k++){
        const p=new T.Vector3().fromBufferAttribute(coords,i*136+k);
        box.expandByPoint(p);
        if(k>=132)assert.ok(crossSection(space,p.x,p.z,0).some(q=>q.id===s.support&&Math.abs(q.top+p.y)<1));
      }
      assert.equal(posts.push(box),n);
    }
  }
  assert.equal(posts.length,100);
  const s=seats[6],control=raceDriver(map,raceWindow(map));
  const [x,y,z]=standingOn(space,287,-5360,s.support),hero={body:starter(map,{x,y,z})};
  let gap=Infinity;
  for(let tick=1;tick<=1075;tick++){
    control.move(hero,control.approachSeat(hero.body,s),tick);
    const q=feet(hero.body),center=new T.Vector3(q.x,16-q.y,q.z);
    const bounds=new T.Box3().set(center,center).expandByScalar(16);
    assert.ok(!posts.some(box=>box.intersectsBox(bounds)),'post at '+tick);
    for(const a of seats)if(a!==s)gap=Math.min(gap,Math.hypot(q.x-a.x,q.z-a.z));
    if(tick>=475)assert.ok(occupiesStartingBlock(space,s,q)&&!hero.body.vx&&!hero.body.vz);
  }
  assert.ok(gap>40);
  t.diagnostic(JSON.stringify({posts:posts.length,closestOtherSeat:gap,rest:[475,1075]}));
});

const gates=r=>r.events.filter(e=>e.kind==='gate').map(e=>[e.number,e.direction,e.reason]);
function finished(r){
  assert.equal(r.phase,'finished');
  assert.equal(r.gate,3);
}
test('089 · compare ordinary and paid lines and the seat 75 crest on the registered course',t=>{
  const solo=(number,variant='ordinary')=>traceHeat(map,[{number,variant,fast:variant==='reverse'}]).riders[0];
  const walk=solo(7),cut=solo(7,'reverse'),high=solo(75);
  for(const r of [walk,cut,high]){
    finished(r);
    assert.deepEqual(r.visits.filter(v=>v.expected!==v.on),[]);
  }
  for(const r of [walk,high]){
    assert.deepEqual(gates(r),[[1,1,null],[2,1,null],[3,1,null]]);
    assert.equal(r.bank,75);
  }
  assert.ok(cut.ticks<walk.ticks);
  assert.deepEqual(gates(cut),[[1,1,null],[2,-1,null],[2,1,'repeat'],[3,1,null]]);
  const fees=cut.events.filter(e=>e.kind==='dash-fee').length;
  assert.equal(fees,2);
  assert.equal(cut.bank,cut.coins-6);
  assert.ok(cut.flights.some(p=>p.from==='rat-001-cut-lip'&&p.on==='rat-001-cut-land'));
  const drop=high.flights.find(f=>f.from==='s9-basin-05-004'&&f.on==='s9-basin-03-001');
  assert.ok(drop&&drop.landed>drop.tick);
  assert.ok(high.physical.some(q=>q.tick===drop.landed&&q.on===drop.on));
  t.diagnostic(JSON.stringify({ordinary:walk.ticks,paid:cut.ticks,fees,coins:cut.coins,bank:cut.bank,
    gates:gates(cut),crest:[drop.tick,drop.landed],highFinish:high.ticks}));
});

test('089 · eight ticks change a toe catch to a physical return through 99',t=>{
  const play=variant=>traceHeat(map,[
    {number:1,variant:'miss',carry:101},{number:50,variant:'ordinary',carry:101},
    {number:100,variant,carry:101}],variant,{nearby:variant==='plank-recover'});
  assert.equal(routes['plank-late'][1][0]-routes['plank-catch'][1][0],8);
  const early=play('plank-catch'),late=play('plank-recover'),c=early.riders[2],d=late.riders[2];
  for(const r of [...early.riders,...late.riders])finished(r);
  assert.deepEqual(early.order,['seat-50','seat-100','seat-1']);
  assert.deepEqual(late.order,['seat-50','seat-1','seat-100']);
  const toe=c.physical.find(q=>q.on==='rat-001-stage-toe');
  assert.ok(toe&&!c.physical.some(q=>q.area===99));
  assert.ok(!d.physical.some(q=>q.on==='rat-001-stage-toe'));
  const fall=d.physical.find(q=>q.on==='rat-099-plank-bottom');
  assert.ok(fall&&fall.area===99);
  const back=d.physical.find(q=>q.tick>fall.tick&&q.area===1);
  assert.equal(back.on,'rat-001-valley-bend');
  assert.ok(d.visits.some(q=>q.site==='rat-001/flint'&&q.on==='rat-001-flint'));
  assert.ok(d.events.some(q=>q.kind==='coin'&&q.id==='rat-001/flint'));
  assert.ok(d.events.every(q=>q.kind!=='coin'||q.id.startsWith('rat-001/')));
  const {closest,contacts}=late.neighbor;
  assert.ok(closest.gap<32&&closest.ours===closest.theirs);
  assert.ok(contacts.length>=5&&contacts.every(q=>q.here===null));
  assert.ok(contacts.some(q=>q.there==='Passing 99'));
  assert.ok(early.riders[0].flights.some(f=>f.from==='rat-001-cut-lip'&&f.on==='s9-basin-02-001'));
  t.diagnostic(JSON.stringify({toe:toe.tick,early:early.order,late:late.order,fall:fall.tick,back:back.tick,
    recovery:back.tick-fall.tick,finish:d.ticks,gap:closest.gap,contacts:contacts.length}));
});
