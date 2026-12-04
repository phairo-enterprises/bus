import assert from 'node:assert/strict';
import test from 'node:test';
import {createTextNavigation} from '../plate/text-navigation.js';
import {createPlateGame,PLATE_DEVICES} from '../plate/plate-runtime.js';
import {PLATE_MAPS} from '../plate/plate-maps.js';
import {createWorldPlay} from '../plate/world-play.js';
import {WORLD_ACTIVITY_MAPS} from '../plate/activities-world.js';

function play(t,basis=()=>null) {
  const game=createPlateGame(null,{cameraBasis:basis,maps:[...PLATE_MAPS,...WORLD_ACTIVITY_MAPS]});
  game.start({mode:'play'});
  t.after(()=>game.destroy());
  const world=createWorldPlay(game,basis,()=>{});
  const state={open:true,guest:null,prepared:0},timers=new Map();
  let timer=0;
  const navigation=createTextNavigation({game,world,maps:PLATE_MAPS,districtCourses:[],devices:PLATE_DEVICES,
    setManualDriving:manual=>game.driving.configure({manual}),
    guestScene:()=>state.guest,isOpen:()=>state.open,prepareMovement:()=>{state.prepared++;},
    hold(key,_source,down){world.input(key,down);game.press(key,down);},
    enterMap:game.enterMap,selectDevice:game.selectDevice,use:game.interact,
    setTimer(fn){timers.set(++timer,fn);return timer;},clearTimer:id=>timers.delete(id)});
  return {world,game,state,navigation,timers};
}

test('text movement steps the real avatar and course travel restores the same exterior pose',async t=>{
  const {game,navigation,timers}=play(t);
  const before=navigation.read();
  await navigation.act('right');
  game.step(24);
  const moving=navigation.read();
  assert.ok(moving.position.x>before.position.x);
  assert.equal(moving.position.x,game.getState().actor.x);
  for (const end of [...timers.values()]) end();
  assert.equal(timers.size,0);

  await navigation.travel('map:safeside-jungle');
  assert.equal(game.getState().mapId,'safeside-jungle');
  assert.equal(navigation.read().location,game.getState().map.name);
  assert.deepEqual(navigation.read().position,{x:game.getState().actor.x,y:game.getState().actor.y,z:game.getState().actor.z});
  await navigation.travel('map:backup-strats');
  assert.equal(game.getState().actor.x,moving.position.x);
  assert.equal(navigation.read().actorName,before.actorName);
});

test('world landmark and activity clicks use real entries and retain their normal exits',async t=>{
  const {world,game,navigation}=play(t);
  await navigation.travel('place:halo');
  const landmark=world.places.find(p=>p.id==='halo');
  assert.equal(game.getState().actor.x,landmark.arrival.x);
  assert.ok(navigation.read().location.includes(landmark.name));
  await navigation.travel('play:halo');
  assert.equal(world.activePlateId,'halo');
  await assert.rejects(navigation.travel('activity:enterCourse'));
  await navigation.travel('return:plate');
  assert.equal(world.activePlateId,null);
  await navigation.travel('activity:enterCourse');
  assert.equal(game.getState().map.worldActivity,'course');
  await assert.rejects(navigation.travel('place:gears'));
  await navigation.travel('activity:leaveRoom');
  assert.equal(game.getState().mapId,'backup-strats');
});

test('stale room, locked course, guest scene and closed panel commands cannot escape their scopes',async t=>{
  const {game,world,navigation,state}=play(t);
  const initial=game.getState().mapId;
  await assert.rejects(navigation.travel('map:dev-spiral'),/secret/);
  await world.waitRooms.command({op:'create',name:'Subchat'});
  const room=world.waitRooms.state().rooms.find(r=>r.name==='Subchat');
  await world.waitRooms.command({op:'enter',roomId:room.id});
  assert.equal(navigation.read().location,'Subchat');
  assert.equal(navigation.read().destinations.length,0);
  await assert.rejects(navigation.travel('map:safeside-jungle'));
  assert.equal(game.getState().mapId,initial);
  await world.waitRooms.command({op:'leave'});
  let taken='';
  state.guest={state:game.getState(),actions:[{id:'west',label:'West',run:()=>{taken='west';}}],
    leave:()=>{state.guest=null;}};
  assert.equal(navigation.read().guest,true);
  await navigation.act('west');
  assert.equal(taken,'west');
  await assert.rejects(navigation.travel('place:halo'));
  await navigation.travel('return:cabinet');
  assert.equal(navigation.read().guest,false);
  state.open=false;
  await assert.rejects(navigation.act('right'),/Open the world text view/);
});


test('distant chat entrance guidance follows the current movement axes and actual admission radius',async t=>{
  const {game,world,navigation}=play(t,()=>({rightX:0,rightZ:1024}));
  const start=game.getState().actor;
  game.placeActor({...start,x:start.x+116});
  await world.waitRooms.command({op:'create',name:'East table'});
  const room=world.waitRooms.state().rooms.find(room=>room.name==='East table');
  game.placeActor(start);
  assert.deepEqual(world.waitRooms.entranceGuidance(room),{distance:4,right:0,forward:4,up:0,hasDepth:true});
  await assert.rejects(world.waitRooms.command({op:'enter',roomId:room.id}),/three metres/);
  await navigation.act('forward');
  for(let i=0;i<180 && !world.waitRooms.nearEntrance(room);i++) game.step();
  navigation.release();
  assert.ok(world.waitRooms.entranceGuidance(room).distance<3);
  await world.waitRooms.command({op:'enter',roomId:room.id});
  assert.equal(world.waitRooms.state().currentId,room.id);
});

test('proof-course directions follow the projected grid even when the camera is rotated',async t=>{
  const {game,world,navigation}=play(t,()=>({rightX:0,rightZ:1024}));
  await navigation.travel('activity:enterCourse');
  const before=game.getState().actor;
  await navigation.act('forward');
  game.step(6);world.tick(50);navigation.release();
  const after=game.getState().actor;
  assert.ok(after.z>before.z);
  await world.waitRooms.command({op:'create',name:'North table'});
  const room=world.waitRooms.state().rooms.find(room=>room.name==='North table');
  game.placeActor(before);
  const guidance=world.waitRooms.entranceGuidance(room);
  assert.ok(guidance.forward>0 && Math.abs(guidance.right)<0.001);
});

test('text and courtyard follow the same car and manual bodies across a control handoff',async t=>{
  const {game,navigation}=play(t);
  const sample=(tMs,xMm)=>game.acceptVehicleInput({trip:'a'.repeat(32),segment:0,
    sample:{tMs,xMm,yMm:0,zMm:0,yawMrad:0}});
  sample(1,0);sample(2,2000);
  const car=game.driving.pose;
  assert.equal(navigation.read().actorName,car.name);
  assert.deepEqual(navigation.read().position,{x:car.x,y:car.y,z:car.z});
  await assert.rejects(navigation.act('right'),/unavailable/);
  await assert.rejects(navigation.travel('place:halo'),/unavailable/);
  await navigation.act('manual-avatar');
  const before=navigation.read().position;
  await navigation.act('right');game.step(24);
  const walked=navigation.read().position;
  assert.ok(walked.x>before.x);
  sample(3,3000);
  assert.deepEqual(navigation.read().position,walked);
  await navigation.act('car-avatar');
  assert.equal(navigation.read().position.z,game.driving.pose.z);
  await navigation.act('manual-avatar');
  assert.deepEqual(navigation.read().position,walked);
});
