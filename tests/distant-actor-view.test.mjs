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
