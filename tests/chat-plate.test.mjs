import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {createWorldPlay} from '../plate/world-play.js';
import {buildWaitRoomScene} from '../plate/wait-room-scene.js';
import {joinWorld,syncWorld} from '../spacetimedb/src/world-service.mjs';
import {createPlateGame} from '../plate/plate-runtime.js';
import {PLATE_SCALE} from '../plate/plate-movement.js';
import {plateAtFixed} from '../plate/tectonic-plates.js';
import {worldToPlate,plateToWorld} from '../plate/world-coordinates.js';
import {createDeviceWaitRooms} from '../plate/wait-rooms.js';
import {roomCommand,readWaitBook} from '../spacetimedb/src/wait-rooms.mjs';

function table(key='id'){
  const store=new Map();
  const put=row=>{store.set(row[key],row);return row;};
  return {iter:()=>store.values(),insert:put,[key]:{find:k=>store.get(k),update:put}};
}
const anchor={x:2400,y:8000,z:3500};

test('a quoted term uses the sponsor wallet once, respects room grants, and expires without losing chat identity',()=>{
  const session=randomUUID(),owners=['host','guest','other'],ids=['1','2','3'].map(id=>id.padStart(16,'0'));
  const db={worldWaitRooms:table(),worldSeat:table(),globPlayer:table('owner'),currencyReceipt:table(),
    worldAdmission:{sessionKey:{find:key=>{
      const i=owners.findIndex(o=>key===o+'/'+session);
      return i>=0?{serial:BigInt(i+1)}:null;
    }}}};
  let now=1000;
  for(const [i,owner] of owners.entries()){
    const id=ids[i],seat={id,displayName:owner,lastSeen:now,app:{room:'world'},actor:anchor};
    db.worldSeat.insert({id,profileKey:owner+'/display',body:JSON.stringify(seat)});
    db.globPlayer.insert({owner,balance:owner==='other'?0n:12n});
  }
  const env={};
  const book=()=>JSON.parse(db.worldWaitRooms.id.find(1)?.book??'{"version":0}');
  const cmd=(owner,op,values={})=>roomCommand({db,env,sender:{toHexString:()=>owner},
    timestamp:{microsSinceUnixEpoch:BigInt(now)*1000n}},session,JSON.stringify({op,version:book().version,...values}));
  const privateRoom=cmd('host','create',{name:'Private table',visibility:'members'}).view.rooms[0];
  const room=cmd('host','create',{name:'Public table',admission:'approval',speech:'owner'}).view.rooms[1],roomId=room.id;
  assert.equal(cmd('guest','plateQuote',{roomId:privateRoom.id}).status,403);
  assert.equal(cmd('guest','plateQuote',{roomId}).plateTerms,null);
  assert.equal(cmd('guest','subscribePlate',{roomId,units:1,periodMs:2000,previousPaidThrough:0}).status,409);
  env.WAIT_ROOM_PLATE_TERMS=JSON.stringify({units:3,periodMs:2000});
  const terms=cmd('guest','plateQuote',{roomId}).plateTerms;
  assert.deepEqual(terms,{units:3,periodMs:2000,previousPaidThrough:0});
  assert.equal(cmd('other','subscribePlate',{roomId,...terms}).code,'insufficient_balance');
  assert.equal(cmd('guest','subscribePlate',{roomId,...terms,units:1}).status,409);
  const version=book().version;
  const subscribed=cmd('guest','subscribePlate',{roomId,...terms}).view;
  assert.equal(subscribed.currentId,null);
  const target=subscribed.rooms.find(r=>r.id===roomId);
  assert.equal(target.isOwner,false);
  assert.equal(target.canSpeak,false);
  assert.equal(target.canEnter,false);
  assert.deepEqual(target.plateSubscription,{active:true,startedAt:1000,units:3,paidThrough:3000,plateId:'chat-plate/'+roomId});
  assert.equal(cmd('host','subscribePlate',{roomId,...terms,version}).stale,true);
  assert.equal(cmd('guest','subscribePlate',{roomId,...terms}).status,409);
  assert.equal(db.globPlayer.owner.find('guest').balance,9n);
  assert.equal(db.globPlayer.owner.find('host').balance,12n);
  const queue=cmd('guest','enter',{roomId}).view;
  assert.equal(queue.waitingFor,roomId);
  now=3000;
  const seats=Array.from(db.worldSeat.iter(),row=>JSON.parse(row.body));
  readWaitBook(db,seats,now);
  const expired=cmd('guest','plateQuote',{roomId});
  const sameRoom=expired.view.rooms.find(r=>r.id===roomId);
  assert.equal(sameRoom.queuePosition,1);
  assert.equal(sameRoom.plateSubscription.active,false);
  assert.equal(sameRoom.plateSubscription.plateId,target.plateSubscription.plateId);
  assert.equal(cmd('guest','subscribePlate',{roomId,...terms}).status,409);
  const renewed=cmd('host','subscribePlate',{roomId,...expired.plateTerms}).view.rooms.find(r=>r.id===roomId);
  assert.equal(renewed.plateSubscription.paidThrough,5000);
  assert.equal(renewed.plateSubscription.plateId,target.plateSubscription.plateId);
  assert.equal(db.globPlayer.owner.find('host').balance,9n);
  assert.equal([...db.currencyReceipt.iter()].length,2);
});

test('the subscribed chat foundation supports the simulated avatar and is withdrawn independently of its location',()=>{
  const game=createPlateGame(null);
  game.start({mode:'play'});
  const room={id:'cubby-1',anchor,plateSubscription:{active:true,plateId:'chat-plate/cubby-1'}};
  const at=worldToPlate(anchor.x/1000,anchor.y/1000,anchor.z/1000);
  game.setChatPlate(room);
  const map=game.getState().map,slab=plateAtFixed(map,at.x*PLATE_SCALE,at.z*PLATE_SCALE,PLATE_SCALE);
  assert.equal(slab.id,room.plateSubscription.plateId);
  game.placeActor({x:at.x,y:slab.floor-20,z:at.z,lookX:0,lookZ:1});
  game.step(120);
  const body=game.getState().actor;
  assert.equal(body.y,slab.floor);
  assert.equal(body.grounded,true);
  game.setChatPlate({...room,plateSubscription:{...room.plateSubscription,active:false}});
  assert.equal(game.getState().map.space.plates.some(p=>p.id===slab.id),false);
  game.step(30);
  assert.ok(game.getState().actor.y>slab.floor);
});

test('an offline chat remains available without a spendable host wallet',()=>{
  const local=createDeviceWaitRooms({},()=>anchor);
  const room=local.command({op:'create',name:'Local'}).rooms[0];
  assert.throws(()=>local.command({op:'subscribePlate',roomId:room.id}),/Connect online for a paid chat plate/);
  assert.equal(local.state().rooms[0].id,room.id);
  assert.equal(local.state().rooms[0].plateSubscription,null);
});

test('live pose admission acknowledges the actual room floor and its 3D scene draws the same surface',async()=>{
  const owner='host',timers=new Set(),admissions=table('sessionKey');
  const db={worldWaitRooms:table(),worldSeat:table(),worldProfile:table('key'),worldCatalog:table(),worldLink:table(),
    globPlayer:table('owner'),currencyReceipt:table(),worldAdmission:{...admissions,insert:r=>admissions.insert({...r,serial:1n})}};
  db.globPlayer.insert({owner,balance:2n});
  let now=1000,receipt;
  const tx=()=>({db,env:{WAIT_ROOM_PLATE_TERMS:'{"units":1,"periodMs":60000}'},
    sender:{toHexString:()=>owner},timestamp:{microsSinceUnixEpoch:BigInt(now)*1000n}});
  const storage=new Map([['max.world.shared-host.v1','{"server":"https://example.org","database":"test-world"}']]);
  const browser={location:new URL('https://backupstrats.com/'),document:{cookie:''},crypto:globalThis.crypto,performance,
    localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
    setTimeout:fn=>{timers.add(fn);return fn;},clearTimeout:fn=>timers.delete(fn),
    async fetch(url,init){
      if(new URL(url).pathname==='/v1/identity')return Response.json({token:'guest-token'});
      const op=new URL(url).pathname.split('/').pop(),args=JSON.parse(init.body);
      let reply;
      if(op==='world_join')reply=joinWorld(db,owner,now,...args);
      else if(op==='world_sync'){reply=syncWorld(db,owner,now,...args);receipt=reply.frame;}
      else if(op==='world_wait_room')reply=roomCommand(tx(),...args);
      else if(op==='world_leave')reply={ok:true};
      else throw Error('Unexpected call '+op);
      return Response.json(JSON.stringify(reply));
    }};
  async function poll(){
    const [next]=timers;assert.ok(next);timers.delete(next);now+=200;await next();
  }
  const game=createPlateGame(null),world=createWorldPlay(game,()=>null,()=>{},browser);
  game.start({mode:'play'});
  game.placeActor(worldToPlate(anchor.x/1000,anchor.y/1000,anchor.z/1000));
  await world.join('Builder');await poll();
  assert.equal(world.status().mode,'live');
  const cmd=(op,fields={})=>world.waitRooms.command({op,...fields});
  const roomId=(await cmd('create',{name:'Observatory'})).rooms[0].id;
  const {plateTerms}=await cmd('plateQuote',{roomId});
  await cmd('subscribePlate',{roomId,...plateTerms});await cmd('enter',{roomId});
  world.tick(now);
  const roomMap=world.view(game.getState()).map;
  assert.equal(roomMap.waitRoom.id,roomId);
  const slab=roomMap.space.plates.find(p=>p.id===roomMap.waitRoom.plateSubscription.plateId);
  assert.ok(slab);
  game.step(60);await poll();
  const actor=game.getState().actor,mm=plateToWorld(actor.x,actor.y,actor.z);
  assert.equal(actor.y,slab.floor);
  for(const k of ['x','y','z'])assert.equal(receipt.actor[k],Math.round(mm[k]*1000));
  assert.equal(receipt.waitRoomId,roomId);
  assert.equal(world.status().connection,'connected');
  const T=createRequire(import.meta.url)('../vendor/three-r128.min.js'),stage=new T.Group();
  buildWaitRoomScene(T,stage,r=>r,new T.BoxGeometry(1,1,1),roomMap);
  const surface=stage.children.find(mesh=>mesh.userData.plateId===slab.id && mesh.isMesh);
  assert.ok(surface?.visible);
  assert.equal(new T.Box3().setFromObject(surface).max.y,-slab.floor);
  world.disconnect();game.destroy();
});
