import assert from 'node:assert/strict';
import test from 'node:test';
import {createWorldSeat,parseWorldCommand,applyWorldCommand,worldFrame} from '../spacetimedb/src/world/authority.mjs';
import {applyPlateParticipation} from '../spacetimedb/src/plate-participation.mjs';
import {createLocalPlates} from '../plate/local-link-plates.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {plateToWorld} from '../plate/world-landmarks.js';
import {applyPlateEdit} from '../spacetimedb/src/plate-catalog.mjs';

const catalog={version:0,support:{halo:3,gears:2},linkPlates:[]};
function participant(name) {
  const pose={x:0,y:0,z:0},seat=createWorldSeat(name,name,0,pose);
  let seq=0,last=null,layout=catalog;
  function send(now,op={},retry=false){
    const cmd=retry?last:parseWorldCommand({seq:++seq,x:0,z:0,jump:false,action:'',...op});
    assert(cmd);last=cmd;
    const issue=applyPlateParticipation(seat,cmd,now,retry,layout.version,()=>layout);
    assert.equal(issue,undefined);
    assert.ok(applyWorldCommand(seat,cmd,now));
    return worldFrame(seat,[seat],now,{peerProtocol:1});
  }
  return {seat,send,layout(value){layout=value;}};
}

test('a shared plate pairs a dash with its own direction across same-tick packets',()=>{
  const parked=participant('parked'),walking=participant('walking'),burst=participant('burst');
  for(const p of [parked,walking,burst])p.send(0,{action:'platePlay:halo'});
  parked.send(0,{plateMove:'dash'});parked.send(0,{x:1});
  walking.send(0,{x:1});
  burst.send(0,{plateMove:'dash',z:-1});burst.send(0,{x:1});
  for(const p of [parked,walking,burst])p.send(10);
  assert.deepEqual(parked.seat.plateRun.body,walking.seat.plateRun.body);
  assert.equal(burst.seat.plateRun.body.dashTicks,11);
  assert.equal(burst.seat.plateRun.body.dashX,0);
  assert.ok(burst.seat.plateRun.body.dashZ<0);
});

test('a held clutch is an expiring plate input, compatible with legacy neutral packet retries',()=>{
  const neutral={seq:1,x:0,z:0,jump:false,action:''};
  assert.deepEqual(parseWorldCommand(neutral),neutral);
  assert.deepEqual(parseWorldCommand({...neutral,clutch:false}),neutral);
  for(const extra of [{clutch:1},{clutch:true,action:'plateLeave'},{clutch:true,pose:{x:0,y:0,z:0}}]){
    assert.equal(parseWorldCommand({...neutral,...extra}),null);
  }
  const rider=participant('coast'),braked=participant('brake');
  for(const p of [rider,braked]){
    p.send(0,{action:'platePlay:halo'});
    p.send(0,{x:1});
    p.send(225,{clutch:p===rider});
  }
  const before=rider.seat.plateRun.holdUntil;
  rider.send(300,{},true);
  assert.equal(rider.seat.plateRun.holdUntil,before);
  assert.ok(rider.send(375,{clutch:true}).actor.x>braked.send(375).actor.x);
  assert.ok(rider.seat.plateRun.holdUntil>before);
  rider.send(1200);
  assert.equal(rider.seat.plateRun.body.vx,0);
  assert.equal(rider.seat.plateRun.clutch,false);
});
test('a rider sees the other rider jump even before the jumper polls again',()=>{
  const rider=participant('rider'),witness=participant('witness');
  for(const p of [rider,witness])p.send(100,{action:'platePlay:halo'});
  const floor=rider.send(200,{jump:true}).actor.y;
  const before=JSON.stringify(rider.seat);
  const observed=worldFrame(witness.seat,[witness.seat,rider.seat],300,{peerProtocol:1}).peers[0];
  assert.equal(observed.plateId,'halo');
  assert.ok(observed.y>floor);
  assert.equal(JSON.stringify(rider.seat),before,'an observer cannot consume the jump input');
  assert.equal(observed.y,rider.send(300).actor.y);
});
test('a shared plate starts at its foundation, moves by the integer component and exits to free travel',()=>{
  const p=participant('a');
  const pose={x:12345,y:9900,z:12345};
  assert.equal(p.send(100,{pose}).plateId,undefined);
  const joined=p.send(200,{action:'platePlay:halo'});
  assert.equal(joined.plateId,'halo');
  assert.deepEqual([joined.actor.x,joined.actor.y,joined.actor.z],[-12000,0,16100]);
  const game=createPlateGame(null);game.start({mode:'play'});
  const local=createWorldPlay(game,()=>null,()=>{});
  assert.ok(local.enterPlate('halo'));
  game.press('left');game.press('jump');
  p.send(200,{x:1,jump:true});game.step(12);
  const moved=p.send(300,{x:1});
  const actor=game.getState().actor,world=plateToWorld(actor.x,actor.y,actor.z);
  for (const k of ['x','y','z']) assert.equal(moved.actor[k],Math.round(world[k]*1000));
  assert(moved.actor.y>0);
  const at=moved.actor.x;
  const repeated=p.send(300,{},true);
  assert.equal(repeated.actor.x,at);
  const observer=participant('b');
  const viewed=worldFrame(observer.seat,[observer.seat,p.seat],300,{peerProtocol:1});
  assert.equal(viewed.peers[0].plateId,'halo');
  assert.equal(viewed.peers[0].plateRun,undefined);
  const free=p.send(310,{pose});
  assert.equal(free.plateId,undefined);
  for(const k of ['x','y','z'])assert.equal(free.actor[k],pose[k]);
  const reset=worldFrame(observer.seat,[observer.seat,p.seat],310,{peerProtocol:1,peerCursor:viewed.peerView.cursor});
  assert.ok(reset.peerView.reset);
  assert.equal(reset.peers[0].plateId,undefined);
});
test('shared placement follows a support change, expires at the edge and never accepts a client traversal claim',()=>{
  const p=participant('a');
  const layout={version:2,support:{halo:0,gears:5,'link-1':2},linkPlates:[{id:'link-1',name:'Place',url:'https://example.org/'}]};
  p.layout(layout);
  const first=p.send(0,{action:'platePlay:link-1'});
  const place=createLocalPlates(layout).places.find(p=>p.id==='link-1');
  const at=plateToWorld(place.arrival.x,place.arrival.y,place.arrival.z);
  assert.equal(first.actor.x,Math.round(at.x*1000));assert.equal(first.actor.z,Math.round(at.z*1000));
  p.layout({...layout,version:3,support:{...layout.support,'link-1':8}});
  const changed=p.send(4,{x:1});
  assert.equal(changed.actor.x,-12000);
  for(let t=100;t<6000 && p.seat.plateRun;t+=100)p.send(t,{x:1});
  assert.equal(p.seat.plateRun,undefined);
  assert.equal(parseWorldCommand({seq:1,x:0,z:0,jump:false,action:'',plateId:'halo'}),null);
});

test('the committed support edit, replay, late reader, and shared rider use the same bounded trajectory',()=>{
  function table(){let row;return {id:{find:()=>row,update:value=>{row=value;}},insert:value=>{row=value;}};}
  const db={worldCatalog:table(),worldCityDrift:table(),worldLink:{iter:()=>[]}};
  const voter={},p=participant('rider'),before=p.send(90,{action:'platePlay:halo'}).actor.x;
  const change={seq:1,op:'vote',id:'gears'};
  const first=applyPlateEdit(db,voter,change,100);
  assert.ok(first.catalog.cityRoutes.halo);
  const replay=applyPlateEdit(db,voter,change,150);
  assert.equal(replay.catalog.cityRoutes.halo.tick,first.catalog.cityTick);
  assert.equal(replay.catalog.version,first.catalog.version);
  p.layout(replay.catalog);
  const client=createLocalPlates(replay.catalog),anchor=()=>client.places.find(s=>s.id==='halo').arrival;
  for(const now of [150,400,1000,10000,100_000,500_000_000]){
    const time=Math.floor(now*120/1000);client.advance(time);
    const wire=p.send(now).actor,place=anchor(),expected=plateToWorld(place.x,place.y,place.z);
    assert.equal(wire.x,Math.round(expected.x*1000));
    assert.equal(wire.z,Math.round(expected.z*1000));
    if(now===150)assert.equal(wire.x,before);
    if(now===10000)assert.ok(wire.x>before&&wire.x<=before+1);
  }
  assert.equal(p.seat.actor.x,14000);
});

for(const path of ['clear','tower'])test('Gravy on a '+path+' line agrees in free, attached, resumed and host frames',t=>{
  const p=participant('gearbox'),blocked=path==='tower';
  const axis=blocked?'z':'x',direction=blocked?'forward':'left';
  p.send(0,{action:'platePlay:halo'});
  p.send(0,{[axis]:1});
  function start(){
    const game=createPlateGame(null);
    t.after(()=>game.destroy());
    game.start({mode:'play'});
    const world=createWorldPlay(game,()=>null,()=>{});
    // The idle host catalogue has generic towers. Match the collision
    // layout for the head-on test. The transverse line clears both layouts.
    if(blocked)assert.ok(world.setCityExamples([],world.plateScope));
    return {game,world};
  }
  const local=start(),resumed=start(),travel=start();
  assert.ok(local.world.enterPlate('halo'));
  assert.ok(resumed.world.restore(JSON.parse(JSON.stringify(local.world.capture()))));
  assert.equal(resumed.world.activePlateId,'halo');
  assert.ok(travel.world.go(travel.world.places.find(place=>place.id==='halo')));
  const shifts=[],riders=[local,resumed,travel];
  for(const {game} of riders){
    assert.equal(game.getState().movement,'gravy');
    game.press(direction);
  }
  for(let tick=1;tick<=128;tick++){
    for(const {game} of riders){
      if(tick===93)game.press(direction,false);
      game.step();
    }
    const {actor,gear}=local.game.getState(),wire=p.send(Math.ceil(tick*1000/120),{[axis]:tick<92?1:0});
    const expected=plateToWorld(actor.x,actor.y,actor.z);
    assert.equal(wire.plateId,'halo');
    for(const k of ['x','y','z']){
      assert.equal(wire.actor[k],Math.round(expected[k]*1000),'shared '+k+' at '+tick);
      assert.equal(resumed.game.getState().actor[k],actor[k],'resume '+k+' at '+tick);
      assert.equal(travel.game.getState().actor[k],actor[k],'free '+k+' at '+tick);
    }
    if(tick<=92&&actor['v'+axis]&&gear>shifts.length)shifts.push(tick);
    if(tick===92){
      if(blocked)assert.deepEqual([actor.z,actor.vz],[828,0]);
      else assert.equal(actor.vx*120,270);
    }
  }
  assert.deepEqual(shifts,[4,8,29,62]);
  assert.equal(local.game.getState().actor['v'+axis],0);
});
