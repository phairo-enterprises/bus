import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalPlates} from '../plate/local-link-plates.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {restaurantSections,restaurantCounter} from '../plate/restaurant-sections.js';
import {nearestRestaurant} from '../plate/restaurant-scene.js';
import {createRestaurantOrders} from '../plate/restaurant-orders.js';
import {PLATE_SCALE} from '../plate/plate-movement.js';
import {court} from '../plate/arcade-court.js';
import {applyPlateParticipation} from '../spacetimedb/src/plate-participation.mjs';
import {createWorldSeat,parseWorldCommand,applyWorldCommand} from '../spacetimedb/src/world/authority.mjs';

test('stock visits retain their venue interaction and the whole sphere can stand at every restaurant',t=>{
  const game=createPlateGame(null);
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  const world=createWorldPlay(game,()=>null,()=>{});
  const initial=restaurantSections(world.places);
  for(const place of world.places){
    assert.equal(world.go(place),true);
    assert.equal(nearestRestaurant(initial,game.getState().actor),null,place.name+' visit');
    assert.equal(nearestRestaurant(initial,place),null,place.name+' landmark');
  }
  const local=createLocalPlates();
  local.add('Harbor','https://example.org/',0);
  game.setWorldLayout(local.layout);
  const sections=restaurantSections(local.places),map=game.getState().map;
  const r=map.space.radius;
  const harbor=local.places.find(p=>p.url);
  assert.equal(nearestRestaurant(sections,harbor.arrival),null);
  for(const stop of sections){
    const plate=map.space.plates.find(p=>p.id===stop.placeId);
    assert.ok(plate.minX<=stop.x-r && stop.x+r<=plate.maxX &&
      plate.minZ<=stop.z-r && stop.z+r<=plate.maxZ,stop.name+' patio');
    assert.ok(!map.space.solids.some(s=>s.top<stop.y && Math.abs(s.x-stop.x)<r+s.halfWidth &&
      Math.abs(s.z-stop.z)<r+s.halfDepth),stop.name+' clearance');
    game.placeActor(stop);
    game.step();
    const actor=game.getState().actor;
    assert.equal(actor.grounded,true,stop.name);
    assert.equal(actor.y,stop.y);
    assert.equal(nearestRestaurant(sections,actor).id,stop.id);
    assert.equal(nearestRestaurant(sections,{...actor,y:actor.y-64}),null);
  }
});

test('a parcel survives reload and follows its named receiving counter through a community rerank',()=>{
  const local=createLocalPlates();
  const stops=()=>restaurantSections(local.places);
  const find=id=>stops().find(s=>s.placeId===id);
  const sender=find('halo'),originalReceiver=find('gears'),food=sender.menu[0];
  const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  const first=createRestaurantOrders(storage);
  assert.throws(()=>first.pickUp(sender,sender,food,4));
  first.pickUp(sender,originalReceiver,food,4);
  assert.throws(()=>first.pickUp(sender,find('rat'),food,5));
  const restored=createRestaurantOrders(storage);
  assert.equal(restored.current.id,first.current.id);
  local.vote('gears',8);local.vote('gears',9);
  const track=find('gears'),startX=track.x;
  const trip=local.snapshot().cityRoutes.gears;
  local.advance(trip.tick+trip.stepTicks);
  assert.equal(track.x,startX-1/PLATE_SCALE);
  assert.equal(nearestRestaurant(stops(),track).id,originalReceiver.id);
  const arrival=trip.tick+Math.abs(originalReceiver.x-sender.x)*PLATE_SCALE*trip.stepTicks;
  local.advance(arrival);
  const wrong=nearestRestaurant(stops(),originalReceiver),receiver=find('gears');
  assert.equal(wrong.placeId,'halo');
  assert.throws(()=>restored.receive(wrong,arrival+1),/another restaurant/);
  assert.equal(restored.current.status,'in-transit');
  assert.equal(nearestRestaurant(stops(),receiver).id,originalReceiver.id);
  const delivered=restored.receive(receiver,arrival+2);
  assert.equal(delivered.status,'delivered');
  assert.equal(delivered.receipt.to,originalReceiver.id);
  assert.equal(createRestaurantOrders(storage).receive(receiver,arrival+5).receipt.receivedAt,arrival+2);
});

test('host-owned Halo movement reaches the restaurant and stops a sphere radius before the counter',()=>{
  const catalog={version:0,support:{halo:3,gears:2},linkPlates:[]};
  const local=createLocalPlates(catalog),place=local.places.find(p=>p.id==='halo');
  const stops=restaurantSections(local.places),stop=stops.find(s=>s.placeId===place.id);
  const counter=restaurantCounter(stop);
  const seat=createWorldSeat('visitor','visitor',0,{x:0,y:0,z:0});
  let seq=0;
  for(let time=0;time<=3500;time+=50){
    const x=(seat.plateRun?.body.x??0)/PLATE_SCALE;
    // Allow for the next 50 ms command and the turn at fourth-gear speed.
    const approach=x<stop.x-place.x-36;
    const cmd=parseWorldCommand({seq:++seq,x:approach?1:0,z:approach?0:1,jump:false,action:time?'':'platePlay:halo'});
    assert.equal(applyPlateParticipation(seat,cmd,time,false,catalog.version,()=>catalog),undefined);
    assert.ok(applyWorldCommand(seat,cmd,time));
  }
  const body=seat.plateRun.body;
  const pose={x:place.x+body.x/PLATE_SCALE,z:place.z+body.z/PLATE_SCALE,y:place.y+body.y/PLATE_SCALE};
  assert.equal(nearestRestaurant(stops,pose).id,stop.id);
  assert.equal(pose.z,counter.z-counter.halfDepth-court.radius);
});

test('a recovered parcel can be delivered when its clock checkpoint predates pickup',()=>{
  const sections=restaurantSections(createLocalPlates().places);
  const [source,destination]=sections;
  const items=new Map(),storage={getItem:k=>items.get(k),setItem:(k,v)=>items.set(k,v)};
  createRestaurantOrders(storage).pickUp(source,destination,source.menu[0],587);
  const receipt=createRestaurantOrders(storage).receive(destination,30).receipt;
  assert.equal(receipt.receivedAt,587);
  assert.equal(receipt.to,destination.id);
});
