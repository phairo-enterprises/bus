import assert from 'node:assert/strict';
import test from 'node:test';
import {createDistantActorView,distantObservation} from '../plate/distant-actor-view.js';

const eye={x:0,y:0,z:0},map='courtyard',range=630;
const start={x:83,y:-18,z:1003},end={...start,x:113};

test('far color and motion follow a timed sector while the scope runs into precise position',()=>{
  const world=createDistantActorView(),scope=createDistantActorView();
  const actor={...start,id:'resident',color:'#c06032',farClock:0,farMotion:distantObservation(start,end,0)};
  const sample=(view,clock,fromWorld)=>view.update([actor],map,clock,eye,range,fromWorld)[0];
  assert.equal(actor.farMotion.status,'walking');
  const first=sample(world,0);
  assert.deepEqual([first.x,first.y,first.z,first.color],[80,-18,1008,actor.color]);
  actor.x+=15;actor.farClock=15;
  const walked=sample(world,15);
  assert.equal(walked.x,95);
  const precise=sample(scope,15,world.snapshot());
  assert.deepEqual([precise.x,precise.z],[walked.x,walked.z]);
  actor.x+=6;
  const moving=sample(scope,21,world.snapshot());
  assert.ok(moving.x>walked.x && moving.x<actor.x);
  assert.ok(moving.z<walked.z && moving.z>actor.z);
  assert.equal(sample(scope,39,world.snapshot()),actor);
  assert.equal(actor.z,1003);
  assert.deepEqual(actor.farMotion,distantObservation(start,end,0));
});

test('standing actors hold their sector and departures only finish along a known exit',()=>{
  const world=createDistantActorView(),other={...start,id:'seat',farClock:0,farMotion:distantObservation(start,start,0)};
  const exit={...start,x:120},visitor={...start,id:'visitor',farClock:0,farMotion:distantObservation(start,end,0,30,exit)};
  assert.equal(other.farMotion.status,'standing');
  world.update([visitor,other],map,0,eye,range);
  other.farClock=visitor.farClock=20;
  const held=world.update([visitor,other],map,20,eye,range);
  assert.equal(held[1].x,80);assert.equal(held[1].z,1008);
  const leaving=world.update([],map,21,eye,range);
  assert.deepEqual(leaving.map(p=>p.id),['visitor']);
  assert.ok(leaving[0].x>held[0].x && leaving[0].x<exit.x);
  assert.equal(world.update([],map,32,eye,range).length,0);
  world.update([visitor],map,35,eye,range);
  assert.equal(world.update([],'another-room',36,eye,range).length,0);
});

test('legacy seat receipts interpolate once per observation and stop at the last known sector',()=>{
  const world=createDistantActorView(),peer={...start,id:'seat',color:0};
  const sample=tick=>world.update([peer],map,tick,eye,range)[0];
  assert.equal(sample(0).x,80);
  peer.x=113;
  assert.equal(sample(15).x,80);
  assert.equal(sample(30).x,80);
  assert.equal(sample(45).x,96);
  assert.equal(sample(60).x,112);
  assert.equal(sample(120).x,112);
  const precise=world.update([peer],map,121,{...start},range)[0];
  assert.equal(precise.x,112);
  assert.equal(world.update([peer],map,145,{...start},range)[0].x,113);
});

test('a Jungle trial hides pending resident exits without interrupting the admitted race roster',()=>{
  const world=createDistantActorView(),ordinary=createDistantActorView(),room={};
  const a={x:180,y:430,z:-10},b={x:146,y:430,z:-58},origin={x:15646,y:430,z:-58};
  const farMotion={...distantObservation(a,b,2721,24,b),x:a.x,z:a.z};
  const resident={...a,id:'sandbox-B0005',kind:'approximation',farMotion,farClock:2721};
  const racer={...a,id:'racer',kind:'bot',liveSeat:true,farMotion};
  for(const tick of [2721,2721,2722,2727,2733,2746]){
    const show=tick===2721 && !world.snapshot().tracks.size;
    const rival={...racer,farClock:tick};
    const poses=show?[resident,rival]:[rival];
    const shown=world.update(poses,room,tick,origin,range,null,null,[],show);
    const expected=ordinary.update(poses,room,tick,origin,range);
    assert.deepEqual(shown,show?expected:expected.filter(p=>p.id===racer.id));
    if(tick===2722)assert.equal(expected.length,2,'visible World still animates the doorway exit');
    assert.equal(world.snapshot().tracks.has(resident.id),show);
  }
  assert.deepEqual(world.update([],room,2747,origin,range,null,null,[],true),[]);
});

test('hidden exterior ignores stale observer seeds, parked bodies and late exit receipts',()=>{
  const world=createDistantActorView(),scope=createDistantActorView(),room={};
  const parked={...start,id:'plate-body:home',kind:'parked'};
  const visitor={...start,id:'visitor',kind:'approximation',farMotion:{...distantObservation(start,end,0,30,end),x:start.x,z:start.z}};
  const racer={...start,id:'racer',kind:'player',liveSeat:true};
  const seats=[parked,visitor,racer];
  world.update(seats,room,0,eye,range);
  const held=world.snapshot(),exits=seats.map(({id})=>({...end,id}));
  scope.update([],room,0,eye,range);
  const departed=scope.update([],room,1,eye,range,held,null,exits,false);
  assert.deepEqual(departed.map(p=>p.id),[racer.id]);
  assert.equal(held.tracks.size,3);
  const dormant=createDistantActorView();
  dormant.update(seats,room,0,eye,range);
  dormant.update([],room,undefined,eye,range,null,null,[],false);
  assert.deepEqual(dormant.update([],room,1,eye,range),[]);
  assert.deepEqual(scope.update(seats,room,undefined,eye,range,held,null,exits,false),[racer]);
  assert.deepEqual(world.update([],room,1,eye,range,null,null,exits,false),departed);
  assert.deepEqual(world.update([],room,2,eye,range,null,null,[],true).map(p=>p.id),[racer.id]);
  assert.deepEqual(world.update([],{},3,eye,range,null,null,exits,true),[]);
});

test('an admitted seat reusing an exterior ID starts at the admitted position',()=>{
  const world=createDistantActorView(),scope=createDistantActorView();
  const old={...start,id:'guest',kind:'parked'};
  const admitted={...end,id:'guest',kind:'player',liveSeat:true};
  world.update([old],map,0,eye,range);
  const held=world.snapshot();
  for(const view of [world,scope]){
    const shown=view.update([old,admitted],map,1,end,range,held,null,[],false);
    assert.deepEqual(shown,[admitted]);
    assert.equal(view.snapshot().tracks.get('guest').peer,admitted);
  }
});

test('sampled and reconciled seats keep independent poses and the original source identity',()=>{
  const view=createDistantActorView();
  const sample={tick:0,duration:30,x:1,y:2,z:3,dx:30,dy:0,dz:0,status:'walking'};
  const peer={id:'live',kind:'player',liveSeat:true,wireCoarse:true,farMotion:sample,x:1,y:2,z:3,mask:9};
  const at=tick=>view.update([peer],map,tick,eye,range)[0];
  const first=at(0),start=view.snapshot().tracks.get(peer.id);
  assert.notEqual(first,peer);
  assert.equal(start.peer,peer);assert.equal(start.sample,sample);
  first.x=999;peer.x=15;
  assert.deepEqual(start.pose,{x:1,y:2,z:3});
  const second=at(6),advance=view.snapshot().tracks.get(peer.id);
  assert.equal(second.x,7);assert.equal(second.mask,9);
  second.x=-99;
  assert.equal(advance.pose.x,7);assert.equal(start.pose.x,1);
  peer.wireCoarse=false;
  const correction=at(7),held=view.snapshot().tracks.get(peer.id);
  assert.equal(correction.x,7);assert.notEqual(correction,peer);
  correction.x=101;
  assert.equal(held.pose.x,7);
  assert.equal(at(31),peer);
  const direct=view.snapshot().tracks.get(peer.id);
  peer.x=99;
  assert.equal(direct.pose.x,15);assert.equal(held.pose.x,7);
});

test('simultaneous exits retain actor insertion order and omit hidden exterior bodies',()=>{
  const view=createDistantActorView();
  const actors=['later','earlier','parked'].map((id,i)=>({
    id,kind:i===2?'parked':'player',x:i,y:0,z:5,liveSeat:true,mask:1<<i
  }));
  view.update(actors,map,0,eye,range);
  const exits=actors.map(({id,x,y,z})=>({id,x:x+12,y,z})).reverse();
  const departing=view.update([],map,1,eye,range,null,null,exits,false);
  assert.deepEqual(departing.map(p=>[p.id,p.x,p.mask]),[['later',4,1],['earlier',5,2]]);
  assert.deepEqual([...view.snapshot().tracks.keys()],['later','earlier']);
  assert.deepEqual(view.update([],map,3,eye,range),[]);
});
