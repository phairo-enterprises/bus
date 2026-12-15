import assert from 'node:assert/strict';
import test from 'node:test';
import {createTextNavigation} from '../plate/text-navigation.js';
import {createCarVisit} from '../plate/driving-avatars.js';
import {createPlateGame,PLATE_DEVICES} from '../plate/plate-runtime.js';
import {PLATE_MAPS} from '../plate/plate-maps.js';
import {createWorldPlay} from '../plate/world-play.js';
import {WORLD_ACTIVITY_MAPS} from '../plate/activities-world.js';
import {startingDistrictEntrances,newsroomArrival} from '../plate/starting-district.js';
import {creatorLocation} from '../plate/creator-atlas.js';
import {plateSurfaceAt} from '../plate/tectonic-plates.js';
import {nearbyAxiomWorld} from '../plate/axiom-world.js';
import {atTutorialGate} from '../plate/tutorial-rooms.js';

function play(t,basis=()=>null) {
  const game=createPlateGame(null,{cameraBasis:basis,maps:[...PLATE_MAPS,...WORLD_ACTIVITY_MAPS]});
  game.start({mode:'play'});
  t.after(()=>game.destroy());
  const world=createWorldPlay(game,basis,()=>{});
  const carVisit=createCarVisit(game,()=>!world.live());
  const state={open:true,guest:null,prepared:0},timers=new Map();
  let timer=0;
  const navigation=createTextNavigation({game,world,maps:PLATE_MAPS,districtCourses:[],devices:PLATE_DEVICES,
    setManualDriving:manual=>game.driving.configure({manual}),dismountCar:()=>carVisit.visit('dismount'),
    guestScene:()=>state.guest,isOpen:()=>state.open,prepareMovement:()=>{state.prepared++;},
    hold(key,_source,down){world.input(key,down);game.press(key,down);},
    enterMap:game.enterMap,selectDevice:game.selectDevice,use:game.interact,
    setTimer(fn){timers.set(++timer,fn);return timer;},clearTimer:id=>timers.delete(id)});
  return {world,game,state,navigation,timers,carVisit};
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

test('the text directory places the same player at each physical starting-district entrance',async t=>{
  const {game,navigation}=play(t);
  for(const {id,name,arrival,districtFloor} of startingDistrictEntrances){
    const destination=navigation.read().destinations.find(row=>row.id==='place:'+id);
    assert.equal(destination?.label,name);
    await navigation.travel(destination.id);
    const {map,mapId,actor}=game.getState();
    assert.equal(mapId,'backup-strats');
    assert.deepEqual([actor.x,actor.y,actor.z,actor.lookX,actor.lookZ],
      [arrival.x,arrival.y,arrival.z,arrival.lookX,arrival.lookZ]);
    assert.equal(map.space.plates.filter(p=>p.id===districtFloor).length,1);
    for(const dx of [-map.space.radius,map.space.radius])for(const dz of [-map.space.radius,map.space.radius])
      assert.equal(plateSurfaceAt(map,actor.x+dx,actor.z+dz),actor.y);
    if(id==='engine-tutorial-gate')assert.ok(atTutorialGate(actor));
    if(id==='axiom-hall')assert.equal(nearbyAxiomWorld(actor),'axiom-world/home');
  }
  const {map}=game.getState();
  for(const [x,z,name] of [[-1200,65,'West cabinet gallery'],[1180,-48,'Tutorial terrace'],
    [1660,-130,'Tectonic newsroom'],[1930,-345,'Axiom Gauge hall']]){
    game.placeActor({x,z,y:newsroomArrival.y},{arrival:true});
    const {actor}=game.getState();
    assert.equal(creatorLocation(map,actor),name);
    assert.equal(navigation.read().location,map.name+' · '+name);
  }
  assert.equal(creatorLocation(map,{x:1930,z:-345,y:newsroomArrival.y-100}),'');
});

test('a destination the shared seat cannot visit stays visible with its reason',async t=>{
  const {world,game}=play(t);
  const course={id:'course-preview',name:'Course start',campaign:'Rat Race'};
  const unavailable=new Set(['axiom-hall',course.id]);
  const reason='The connected host does not serve this destination.';
  const restricted=Object.create(world);
  restricted.travelUnavailable=place=>unavailable.has(place.id)?reason:null;
  const nav=createTextNavigation({world:restricted,game,maps:[],devices:[],districtCourses:[course],
    guestScene:()=>null,isOpen:()=>true});
  const before=nav.read();
  for(const id of unavailable){
    const row=before.destinations.find(p=>p.id==='place:'+id);
    assert.equal(row.available,false);
    assert.equal(row.reason,reason);
    await assert.rejects(nav.travel(row.id),{message:reason});
  }
  assert.deepEqual(nav.read().position,before.position);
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

test('parked View Car keeps text movement and player identity through boarding, live recovery and stale exit',async t=>{
  const {game,navigation,carVisit,state,timers}=play(t);
  const d=game.driving,person=navigation.read();
  assert.equal(d.park(game.getState()),true);
  const parked=structuredClone(d.pose);
  assert.equal(navigation.read().controls.find(c=>c.id==='car-avatar').label,'View Car');
  await navigation.act('car-avatar');
  assert.equal(d.camera,'director');assert.equal(state.prepared,0);
  assert.deepEqual(navigation.read().position,person.position);
  await navigation.act('right');game.step(24);
  for(const end of [...timers.values()])end();
  game.clearInput();
  const after=navigation.read();
  assert.ok(after.position.x>person.position.x);
  assert.equal(after.actorName,person.actorName);assert.deepEqual(d.pose,parked);
  await navigation.act('manual-avatar');
  assert.equal(carVisit.visit('teleport'),true);
  const ground=navigation.read().position;
  assert.ok(carVisit.visit('ride'));
  await navigation.act('car-avatar');
  assert.equal(navigation.read().controls.find(c=>c.id==='manual-avatar').label,'Seat view');
  const samples=[0,1000].map((xMm,i)=>Object.freeze({tMs:i*250,xMm,yMm:0,zMm:0,yawMrad:0}));
  for(const sample of samples){
    assert.ok(game.acceptVehicleInput(Object.freeze({trip:'7'.repeat(32),segment:0,sample})));
    assert.equal(navigation.read().position.z,d.pose.z);
    assert.equal(navigation.read().actorName,person.actorName);
    assert.equal(game.getState().actor.z,ground.z);
    await assert.rejects(navigation.act('right'),/unavailable/);
  }
  assert.equal(d.pose.z,parked.z-29);
  const frozen=structuredClone(d.pose);
  d.markStale();
  await navigation.act('manual-avatar');
  await navigation.act('dismount-car');
  assert.equal(navigation.read().actorName,person.actorName);
  assert.deepEqual(navigation.read().position,ground);
  await navigation.act('right');game.step(24);
  assert.ok(navigation.read().position.x>ground.x);
  assert.deepEqual(d.pose,frozen);
});

test('World and text navigation preserve the same player throughout car camera changes and boarding',async t=>{
  const {game,navigation,carVisit,state}=play(t);
  const sample=(tMs,xMm)=>game.acceptVehicleInput({trip:'a'.repeat(32),segment:0,
    sample:{tMs,xMm,yMm:0,zMm:0,yawMrad:0}});
  const start=navigation.read();
  sample(1,0);sample(2,2000);
  await navigation.act('car-avatar');
  assert.equal(game.driving.camera,'director');
  assert.equal(state.prepared,0);
  assert.equal(navigation.read().actorName,start.actorName);
  assert.deepEqual(navigation.read().position,start.position);
  await navigation.act('right');game.step(24);
  const walked=navigation.read().position;
  assert.ok(walked.x>start.position.x);
  sample(3,3000);
  await navigation.act('manual-avatar');
  assert.equal(game.driving.camera,null);
  assert.deepEqual(navigation.read().position,walked);
  assert.ok(carVisit.visit('teleport'));
  assert.ok(carVisit.visit('ride'));
  await navigation.act('car-avatar');
  assert.equal(navigation.read().controls.find(c=>c.id==='manual-avatar').label,'Seat view');
  await assert.rejects(navigation.act('right'),/unavailable/);
  await assert.rejects(navigation.travel('place:halo'),/unavailable/);
  sample(4,3500);
  assert.equal(navigation.read().position.z,game.driving.pose.z);
  assert.equal(navigation.read().actorName,start.actorName);
  game.driving.markStale();
  await navigation.act('manual-avatar');
  await assert.rejects(navigation.act('car-avatar'),/unavailable/);
  await navigation.act('dismount-car');
  assert.ok(game.driving.manual);
  assert.deepEqual(navigation.read().position,{x:game.getState().actor.x,y:game.getState().actor.y,z:game.getState().actor.z});
});
