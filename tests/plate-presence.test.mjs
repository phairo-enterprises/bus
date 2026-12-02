import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {parseSceneSnapshot} from '../world/scene-snapshots.js';

function scene(browser) {
  const game=createPlateGame(null);
  game.start({mode:'play'});
  const world=createWorldPlay(game,()=>null,()=>{},browser);
  const place=id=>world.places.find(p=>p.id===id);
  const pose=()=>{
    const {x,y,z,lookX,lookZ}=game.getState().actor;
    return {x,y,z,lookX,lookZ};
  };
  const walk=()=>{
    game.press('left');game.step(12);game.press('left',false);
  };
  return {game,world,place,pose,walk};
}

test('free travel parks the component; each community plate resumes independently until deleted',()=>{
  const {game,world,place,pose,walk}=scene();
  assert.equal(world.enterPlate('north-climb'),false);
  assert.ok(world.enterPlate('halo'));
  const spawn=pose();
  game.setMovement('spring');walk();
  const parked=pose();
  assert.notDeepEqual(parked,spawn);
  assert.ok(world.go(place('gears')));
  assert.equal(world.activePlateId,null);
  assert.ok(world.hasPlate('halo'));
  assert.equal(world.hasPlate('gears'),false);
  const [visible]=world.view(game.getState()).peers;
  assert.equal(visible.id,'plate-body:halo');
  assert.deepEqual([visible.x,visible.y,visible.z],[parked.x,parked.y,parked.z]);
  assert.equal(world.peerCount,0);
  assert.ok(world.enterPlate('gears'));
  walk();
  const second=pose();
  assert.ok(world.enterPlate('halo'));
  assert.deepEqual(pose(),parked);
  assert.equal(game.getState().movement,'spring');
  assert.equal(game.getState().actor.vx,0);
  assert.ok(world.deletePlate('halo'));
  assert.equal(world.activePlateId,null);
  assert.equal(world.hasPlate('halo'),false);
  assert.ok(world.hasPlate('gears'));
  assert.ok(world.enterPlate('halo'));
  assert.deepEqual(pose(),spawn);
  assert.equal(game.getState().movement,'gravy');
  assert.ok(world.enterPlate('gears'));
  assert.deepEqual(pose(),second);
});

test('a city body follows its foundation through a support vote and a file round trip',()=>{
  const {game,world,place,pose,walk}=scene();
  const id=world.addPlace('Third city','https://example.org/city');
  assert.ok(world.enterPlate(id));
  game.setMovement('spring');walk();
  const start=pose(), old=place(id);
  world.supportPlace(id);
  world.supportPlace(id);
  const moved=place(id), current=pose();
  assert.notEqual(moved.x,old.x);
  assert.equal(current.x-moved.x,start.x-old.x);
  assert.equal(current.z-moved.z,start.z-old.z);
  assert.equal(world.activePlateId,id);
  const saved=parseSceneSnapshot(JSON.stringify(world.capture()));
  const next=scene();
  assert.ok(next.world.restore(saved));
  assert.equal(next.world.activePlateId,id);
  assert.deepEqual(next.pose(),current);
  const outside=structuredClone(saved);
  outside.app.platePresences.bodies[0][1].x+=50000000;
  assert.equal(next.world.restore(outside),false);
  assert.equal(next.world.activePlateId,id);
  assert.deepEqual(next.pose(),current);
  assert.equal(next.game.getState().movement,'spring');
  const broken=structuredClone(saved);
  broken.app.platePresences.bodies[0][1]=null;
  assert.equal(next.world.restore(broken),false);
  assert.equal(next.world.activePlateId,id);
  assert.deepEqual(next.pose(),current);
  delete saved.app.platePresences;
  assert.ok(next.world.restore(saved));
  assert.equal(next.world.activePlateId,null);
  assert.equal(next.world.hasPlate(id),false);
});

test('a cabinet warp detaches before moving the actor',()=>{
  const {game,world,pose,walk}=scene();
  assert.ok(world.enterPlate('halo'));walk();
  const old=pose();
  game.selectDevice('subgame-0');
  assert.equal(world.activePlateId,null);
  assert.notDeepEqual(pose(),old);
  assert.ok(world.enterPlate('halo'));
  assert.deepEqual(pose(),old);
});

test('walking across the foundation edge parks the last in-bounds body, while free movement continues',()=>{
  const {game,world,pose}=scene();
  assert.ok(world.enterPlate('halo'));
  game.setMovement('spring');
  game.press('left');
  let prior;
  for (let t=0;t<1000 && world.activePlateId;t++) {prior=pose();game.step();}
  assert.equal(world.activePlateId,null);
  const outside=pose();
  assert.notDeepEqual(outside,prior);
  game.step(3);
  assert.notDeepEqual(pose(),outside);
  assert.ok(world.enterPlate('halo'));
  assert.deepEqual(pose(),prior);
});

test('resuming mid-jump keeps vertical motion and the spent air jump',()=>{
  const {game,world}=scene();
  assert.ok(world.enterPlate('halo'));
  const jump=()=>{game.press('jump');game.step();game.press('jump',false);};
  jump();game.step(12);jump();game.step(8);
  const before=game.getState().actor;
  assert.equal(before.grounded,false);
  assert.ok(before.vy<0);
  assert.ok(world.enterPlate('gears'));
  assert.ok(world.enterPlate('halo'));
  const resumed=game.getState().actor;
  assert.equal(resumed.y,before.y);
  assert.equal(resumed.vy,before.vy);
  jump();
  assert.ok(game.getState().actor.vy>resumed.vy);
});

test('joining sends only the courtyard pose and keeps private bodies out of the shared seat',async()=>{
  const timers=new Set(), calls=[];
  const browser={
    location:new URL('https://backupstrats.com/'),document:{cookie:''},crypto:globalThis.crypto,performance,
    localStorage:{getItem:key=>key==='max.world.shared-host.v1' ? '{"server":"https://example.org","database":"test-world"}' : null},
    setTimeout(fn){timers.add(fn);return fn;},clearTimeout(fn){timers.delete(fn);},
    async fetch(url,init) {
      const path=new URL(url).pathname;
      if (path==='/v1/identity') return Response.json({identity:'guest',token:'token'});
      const method=path.split('/').pop(), args=JSON.parse(init.body);
      calls.push({method,args});
      const pose=method==='world_join' ? JSON.parse(args[2]) : method==='world_sync' ? JSON.parse(args[1]).pose : null;
      const frame={tick:1,app:{room:'world'},actor:pose};
      const reply=method==='world_join' ? {id:args[1],displayName:'Guest',courtyardPose:1,admissionPose:pose,frame} :
        method==='world_sync' ? {accepted:JSON.parse(args[1]).seq,frame} : {ok:true};
      return Response.json(JSON.stringify(reply));
    }
  };
  const {game,world}=scene(browser);
  assert.ok(world.enterPlate('halo'));game.press('jump');game.step();
  assert.equal(game.getState().actor.grounded,false);
  const privateSave=world.capture();
  const joining=world.join('Guest');
  assert.equal(world.activePlateId,null);
  assert.equal(world.hasPlate('halo'),false);
  assert.equal((await joining).mode,'joining');
  const sync=[...timers][0];
  await sync();
  assert.equal(world.status().mode,'live');
  assert.equal(world.enterPlate('halo'),false);
  assert.equal(world.deletePlate('halo'),false);
  assert.equal(world.capture(),null);
  assert.deepEqual(calls.map(c=>c.method),['world_join','world_sync']);
  const admission=JSON.parse(calls[0].args[2]), packet=JSON.parse(calls[1].args[1]);
  assert.deepEqual(Object.keys(admission).sort(),['x','y','z']);
  assert.deepEqual(packet.pose,admission);
  assert.equal(packet.action,'');
  assert.ok(world.restore(privateSave));
  assert.equal(world.status().mode,'idle');
  assert.equal(world.activePlateId,'halo');
});
