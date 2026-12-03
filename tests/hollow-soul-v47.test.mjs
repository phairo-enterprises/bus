import test from 'node:test';
import assert from 'node:assert/strict';
import {createV47Edition} from '../plate/hollow-soul-v47.js';

const counter={type:'STORY_INTERACT',payload:{interactionId:'ASK_COUNTER'}};
const bits=value=>new Uint32Array(new Float32Array([value]).buffer)[0];
const makeBody=(id,x,y)=>({id,positionBits:{u:bits(x),v:bits(y)}});
const origin=10n**40n;
function chart(room) {
  const polygon=[{x:-8,z:-136},{x:8,z:-136},{x:8,z:-120},{x:-8,z:-120}];
  const vertices=polygon.map(({x,z})=>({x:String(origin+BigInt(x*1000)),y:'0',z:String(origin+BigInt(z*1000))}));
  return {origin:{x:String(origin),y:'0',z:String(origin)},unitsPerMeter:1000,
    records:[{objectId:room,topPolygon:polygon,vertices,triangles:[0,2,1,0,3,2]}]};
}
function fixture(waterline=false) {
  const room=waterline?'node:J0':'starter:A0';
  return {schema:'experimental-long-route-play.v1',remainingActions:4000,
    state:{revision:waterline?471:0,rules:{
      travel:{avatar:{objectId:room},bike:{objectId:waterline?room:'starter:A2'}},mode:waterline?'riding':'on-foot',
      bodies:{avatar:makeBody('recovery-avatar',200,waterline?23:-98),bike:makeBody('bike',100,waterline?-57:-114)},
      combat:{yawBits:bits(0)},bikeNavigation:{yawBits:bits(Math.PI/2)},resource:{units:waterline?24:160},
      pocket:{phase:'unentered'},encounter:{objectId:'node:R1I'},laneTrial:{activeAttemptId:null,attempts:[]},
      playerResources:{hp:3,maxHP:3,remainingPortions:3},regionalStory:{records:[]},imperialStory:{records:[]},
      returnWorks:{records:[],inspections:{}},returnRepair:{records:[]},serviceRoute:{records:[]},finalRelease:{}}},
    scenario:{combatObjectIds:['node:R1I'],avatarContactIds:[],bikeContactIds:['starter:AW:to']},
    contacts:waterline?[{objectId:'starter:AW',contactId:'starter:AW:to'}]:[],
    interactions:waterline?[{type:'DISMOUNT',payload:{bikeId:'bike'}}]:[counter],
    renderBindings:{bodies:{avatar:{offsetU:-200,offsetV:-30},bike:{offsetU:-100,offsetV:50}},
      imperialMarkers:[],machine:{stages:[]},returnWorksProjection:{cues:[]}}};
}

test('v47 maps original geometry without losing integer precision and shows only recorded dialogue',async()=>{
  const snap=fixture(), calls=[];
  const client=createV47Edition({edition:'crosswell',request:async(path,options)=>{
    calls.push([path,options]);
    if(path.endsWith('scene'))return chart('starter:A0');
    if(path.endsWith('state'))return snap;
    const {requestId,expectedRevision,type,payload}=options.body;
    assert.deepEqual([expectedRevision,type,payload],[0,counter.type,counter.payload]);
    if(calls.filter(([p])=>p.endsWith('action')).length===1)throw Error('Lost response');
    snap.state.revision=1;
    snap.state.rules.regionalStory.records.push({interactionId:'ASK_COUNTER',sequence:1,actorID:'recovery-avatar',
      actionID:requestId,variant:'first'});
    return {...snap,accepted:true,duplicate:true,receipt:{actionId:requestId,revision:1}};
  }});
  const start=await client.open(), floor=start.exploreFloor(start,8,430);
  assert.deepEqual(start.avatar,{name:'recovery-avatar',x:200,y:-98,facing:0});
  assert.deepEqual(floor.vertices,[[0,-430,128],[128,-430,128],[128,-430,0],[0,-430,0]]);
  assert.deepEqual(start.records,[]);
  assert.equal(start.editionActions.find(a=>a.action==='interact').label,'Ask at the counter');
  await assert.rejects(client.input('interact'),/Lost response/);
  const accepted=await client.retry();
  assert.deepEqual(calls.at(-1),calls.at(-2));
  assert.equal(accepted.records[0].id,'ASK_COUNTER');
  assert.equal(accepted.conversation.lines.at(-1).text,'Waterline first. Kilnreach, if the mill road opens.');
  assert.equal((await client.open()).records.length,1);
  assert.equal(calls.filter(([path])=>path.endsWith('scene')).length,1);
});

test('Waterline uses its own slot, original bike coordinates and heading, and accepted contact ID',async()=>{
  const snap=fixture(true);
  const client=createV47Edition({edition:'waterline',request:async(path,options)=>{
    assert.ok(path.startsWith('v47/waterline/api/'));
    if(path.endsWith('scene'))return chart('node:J0');
    if(path.endsWith('state'))return snap;
    const command=options.body;
    assert.deepEqual([command.type,command.expectedRevision,command.payload],['HANDOFF_CONTACT',471,{contactId:'starter:AW:to'}]);
    return {...snap,state:{...snap.state,revision:472},accepted:true,receipt:{actionId:command.requestId,revision:472}};
  }});
  const opened=await client.open();
  assert.equal(opened.mode,'riding');
  assert.equal(opened.room,'node:J0');
  assert.deepEqual(opened.bike,{x:200,y:23,room:'node:J0'});
  assert.equal(opened.avatar.facing,Math.fround(Math.PI/2));
  assert.equal(opened.resourceUnits,24);
  await assert.rejects(client.input('cross:invented'),/unavailable/);
  assert.equal((await client.input('cross:starter:AW:to')).revision,472);
});
