import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {BONUS_MAPS} from '../plate/bonus-maps.js';
import {createWorldPlay} from '../plate/world-play.js';
import {createWorldSandbox} from '../plate/world-sandbox.js';
import {parseSceneSnapshot} from '../world/scene-snapshots.js';
import {syncCityGeometry} from '../plate/community-drift.js';
import {atNewsroomTable} from '../plate/newsroom-controls.js';
import {worldToPlate} from '../plate/world-coordinates.js';
import {applyWorldCommand,createWorldSeat,parseWorldCommand,worldFrame,worldVisitIds,
  captureWorldProgress,restoreWorldProgress} from '../spacetimedb/src/world/authority.mjs';

function scene(browser,sandbox=null,gameOptions={}) {
  const game=createPlateGame(null,{stepSandbox:sandbox?.step,...gameOptions});
  game.start({mode:'play'});
  const world=createWorldPlay(game,()=>null,()=>{},browser,sandbox);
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

test('a local rider follows its compilation into a gallery berth and resumes after an offline restore',()=>{
  const {world,game,pose}=scene();
  const rows=['one','two','three'].map(id=>({id,title:id,destination:'museum-halo'}));
  world.setCityExamples(rows,world.plateScope);
  assert.ok(world.enterPlate('halo'));
  game.setMovement('spring');
  world.setCityExamples([rows[1],rows[2],rows[0]],world.plateScope);
  const moved=world.places.find(p=>p.exampleId==='one'),after=pose();
  assert.equal(moved.type,'district');
  assert.equal(world.activePlateId,'example/one');
  assert.equal(after.x,moved.arrival.x);
  assert.equal(after.z,moved.arrival.z);
  assert.equal(world.hasPlate('halo'),false);
  const saved=parseSceneSnapshot(JSON.stringify(world.capture()));
  const resumed=scene();
  assert.ok(resumed.world.restore(saved));
  assert.equal(resumed.world.activePlateId,moved.id);
  assert.equal(resumed.game.getState().movement,'spring');
  assert.deepEqual(resumed.pose(),pose());
  resumed.world.setCityExamples([rows[1],rows[2]],resumed.world.plateScope);
  assert.equal(resumed.world.activePlateId,null);
  assert.equal(resumed.world.hasPlate('halo'),false);
  assert.equal(resumed.world.hasPlate('example/one'),true);
});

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
  assert.equal(place(id).x,old.x);
  const monitor=structuredClone(game.getState().map);
  game.step(32);
  const moved=place(id), current=pose();
  const nextSample=structuredClone(game.getState().map.worldLayout);
  syncCityGeometry(monitor.worldLayout,nextSample);
  assert.equal(monitor.worldLayout.places.find(p=>p.id===id).x,moved.x);
  assert.equal(monitor.space.plates.find(p=>p.id===id).minX,game.getState().map.space.plates.find(p=>p.id===id).minX);
  assert.ok(Math.abs(moved.x-old.x)>0 && Math.abs(moved.x-old.x)<1/100);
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
  game.step(30);next.game.step(30);
  assert.deepEqual(next.pose(),pose());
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

function delayedRequest() {
  const sent=Promise.withResolvers(), response=Promise.withResolvers();
  return {
    sent:sent.promise,
    receive(args){sent.resolve(args);return response.promise;},
    reply(value){response.resolve(Response.json(JSON.stringify(value)));},
  };
}

function onlineScene(configured=true,withSandbox=false,respondToSync=null,gameOptions={}) {
  const timers=new Set(), calls=[];
  const admission=delayedRequest(), receipt=delayedRequest();
  const storage=new Map(configured?[['max.world.shared-host.v1','{"server":"https://example.org","database":"test-world"}']]:[]);
  const browser={
    location:new URL('https://backupstrats.com/'),document:{cookie:''},crypto:globalThis.crypto,performance,
    localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)},
    setTimeout(fn){timers.add(fn);return fn;},clearTimeout(fn){timers.delete(fn);},
    async fetch(url,init) {
      const path=new URL(url).pathname;
      assert.ok(configured,'An unconfigured browser should remain on this device.');
      if (path==='/v1/identity') return Response.json({identity:'guest',token:'token'});
      const method=path.split('/').pop(), args=JSON.parse(init.body);
      calls.push({method,args});
      if (method==='world_join') return admission.receive(args);
      if (method==='world_sync') return respondToSync?respondToSync(args):receipt.receive(args);
      assert.equal(method,'world_leave');
      return Response.json(JSON.stringify({ok:true}));
    }
  };
  function runFirstSync() {
    const [next]=timers;
    assert.equal(timers.size,1);
    timers.delete(next);
    return next();
  }
  const sandbox=withSandbox?createWorldSandbox(browser):null;
  return {...scene(browser,sandbox,gameOptions),storage,sandbox,admission,receipt,calls,runFirstSync};
}
const frame=actor=>({tick:1,app:{room:'world'},actor});

test('parked profiles from before example circulation retain their body at its physical dock',()=>{
  for(const [oldName,name] of [['Halo city','West community dock'],['Gears of War city','East community dock']]){
    const seat=createWorldSeat('returning','Guest',0);
    const saved={parkedBody:{x:-428,y:612,z:3251,vy:-73,place:oldName}};
    assert.ok(restoreWorldProgress(seat,saved));
    assert.equal(seat.app.outerName,name);
    for(const k of ['x','y','z','vy'])assert.equal(seat.actor[k],saved.parkedBody[k]);
  }
});

for(const profile of ['classic','older host','courtyard']){
  test('starting district travel preserves the '+profile+' shared seat',async t=>{
    const modern=profile==='courtyard',listed=profile==='classic';
    const origin={x:0,y:0,z:0},host=createWorldSeat('visitor','Guest',0,modern?origin:undefined);
    const packets=[];
    const {world,game,place,pose,admission,runFirstSync}=onlineScene(true,false,args=>{
      const packet=parseWorldCommand(JSON.parse(args[1]));
      assert.ok(packet,'the host must recognize every emitted trip');
      packets.push(packet);
      assert.ok(applyWorldCommand(host,packet,0));
      return Response.json(JSON.stringify({accepted:packet.seq,frame:worldFrame(host,[host],0)}));
    });
    t.after(()=>{world.disconnect();game.destroy();});
    const joining=world.join('Guest',{resume:true}),args=await admission.sent;
    const before=pose();
    assert.equal(world.go(place('tectonic-newsroom')),false);
    assert.deepEqual(pose(),before,'pending admission preserves the original body');
    admission.reply({id:args[1],displayName:'Guest',frame:worldFrame(host,[host],0),
      ...(modern?{courtyardPose:1,admissionPose:origin}:{}),...(listed?{visitPlaces:worldVisitIds}:{})});
    await joining;await runFirstSync();
    assert.equal(world.status().mode,'live');
    if(profile==='older host'){
      const parked=pose();
      assert.match(world.travelUnavailable(place('tectonic-newsroom')),/Walk there/);
      assert.equal(world.go(place('tectonic-newsroom')),false);
      assert.deepEqual(pose(),parked);
      assert.ok(world.go(place('spiral')));await runFirstSync();
      assert.equal(packets.at(-1).action,'visit:spiral');
    }else{
      for(const id of ['west-cabinet-gallery','engine-tutorial-gate','axiom-hall','tectonic-newsroom']){
        const destination=place(id);
        assert.equal(world.travelUnavailable(destination),null);
        assert.ok(world.go(destination));await runFirstSync();
        assert.equal(packets.at(-1).action,modern?'':'visit:'+id);
        const at=worldToPlate(host.actor.x/1000,host.actor.y/1000,host.actor.z/1000);
        assert.ok(Math.hypot(at.x-destination.arrival.x,at.z-destination.arrival.z)<0.025);
      }
      assert.ok(atNewsroomTable(game.getState()));
      if(listed){
        const enter=parseWorldCommand({seq:host.lastSeq+1,x:0,z:0,jump:false,action:'enterRace'});
        assert.ok(applyWorldCommand(host,enter,0));
        const restored=createWorldSeat('returning','Guest',0);
        assert.ok(restoreWorldProgress(restored,captureWorldProgress(host)));
        assert.equal(restored.app.outerName,'Tectonic newsroom');
        assert.deepEqual([restored.actor.x,restored.actor.z],[host.app.outer.x,host.app.outer.z]);
      }
    }
    assert.equal(world.status().mode,'live');
  });
}
function admit(request,args,pose=JSON.parse(args[2])) {
  request.reply({id:args[1],displayName:'Guest',courtyardPose:1,admissionPose:pose,frame:frame(pose)});
}

test('a delayed spectator sync cannot stall or rewind the local painting contact',async t=>{
  let nextFrame,session;
  const {world,game,admission,receipt,runFirstSync}=onlineScene(true,false,null,{
    maps:BONUS_MAPS,cameraBasis:()=>({rightX:1024,rightZ:0}),
    readNetworkPressure:()=>session?.networkPressure(),
    externalDriver:map=>session?.drives(map),
    requestFrame:fn=>{nextFrame=fn;return 1;},cancelFrame:()=>{}
  });
  session=world;
  t.after(()=>{world.disconnect();game.destroy();});
  const joining=world.join('Guest'),args=await admission.sent;
  admit(admission,args);
  await joining;
  const pending=runFirstSync(),packet=JSON.parse((await receipt.sent)[1]);
  game.enterMap(BONUS_MAPS[0].id);
  game.setAnalog(0.65,0);
  let now=0;
  while(game.getState().bonus.progress===0 && now<20000){
    nextFrame(now);
    now+=16;
  }
  const reached=game.getState();
  assert.equal(reached.bonus.progress,1);
  assert.equal(game.playTurn,null);
  receipt.reply({accepted:packet.seq,frame:frame({...packet.pose,x:packet.pose.x-15000})});
  await pending;
  const after=world.view(game.getState());
  assert.equal(after.mapId,reached.mapId);
  assert.deepEqual([after.actor.x,after.actor.y,after.actor.z],[reached.actor.x,reached.actor.y,reached.actor.z]);
  assert.equal(after.bonus.progress,1);
  assert.deepEqual(after.bonus.frame,reached.bonus.frame);
});

test('a legacy bot checkpoint cannot replace the named sphere or enter its admission packet',async()=>{
  const {world,game,pose,storage,admission,receipt,calls,runFirstSync}=onlineScene();
  const key='max.local-demo.attract.v1';
  const privateBot=JSON.stringify({waypoint:3,elapsedTicks:120,body:{logicTick:120}});
  storage.set(key,privateBot);
  assert.equal(world.beginDemo,undefined);
  assert.equal(game.demo,undefined);
  game.step(120);world.view(game.getState());world.takeOver();
  const joining=world.join('Guest'),args=await admission.sent;admit(admission,args);await joining;
  const sync=runFirstSync(),packet=JSON.parse((await receipt.sent)[1]);
  receipt.reply({accepted:packet.seq,frame:frame(packet.pose)});await sync;
  assert.equal(world.status().mode,'live');
  const parked=pose();game.step(120);
  const current=world.view(game.getState());
  assert.equal(current.demoSource,undefined);
  assert.equal(current.actor.z,parked.z);
  world.takeOver();
  assert.deepEqual(pose(),parked);assert.equal(storage.get(key),privateBot);
  assert.deepEqual(calls.map(c=>c.method),['world_join','world_sync']);
  assert.doesNotMatch(JSON.stringify(calls),/waypoint|elapsedTicks|attract|logicTick/);
  world.disconnect();game.destroy();
});

test('title households advance until a confirmed seat, then resume the same local save after logout',async()=>{
  const {game,world,sandbox,admission,receipt,calls,runFirstSync}=onlineScene(true,true);
  assert.equal(game.getState().mode,'play');game.step(120);
  const title=world.view(game.getState());
  assert.ok(title.housing.residents.length && title.housing.furniture.length);
  const joining=world.join('Guest'),args=await admission.sent;
  game.step(12);
  assert.ok(sandbox.housing.view().clock>title.housing.clock);
  admit(admission,args);
  assert.equal((await joining).connection,'confirming');
  const sync=runFirstSync(), packet=JSON.parse((await receipt.sent)[1]);
  receipt.reply({accepted:packet.seq,frame:frame(packet.pose)});await sync;
  assert.equal(world.status().mode,'live');
  const frozen=sandbox.housing.view(),population=sandbox.population.counts().clock;
  assert.equal(frozen.frozen,true);
  assert.equal(game.getState().map.space.housingPlates,undefined);
  game.step(360);
  assert.deepEqual(sandbox.housing.view(),frozen);
  assert.equal(sandbox.population.counts().clock,population);
  assert.doesNotMatch(JSON.stringify(calls),/sandbox-B|furniture|custody|housingPlates/);
  world.disconnect();game.step(1);
  assert.equal(sandbox.housing.view().clock,frozen.clock+1);
  assert.deepEqual(sandbox.housing.view().homes,frozen.homes);
  sandbox.housing.destroy();game.destroy();
});

test('an unconfigured browser keeps the active community plate through a device-only join',async()=>{
  const {world,pose,walk,calls}=onlineScene(false);
  assert.ok(world.enterPlate('halo'));walk();
  const before=pose(), status=await world.join('Guest');
  assert.equal(status.mode,'local');
  assert.equal(status.localHost,true);
  assert.equal(world.activePlateId,'halo');
  assert.deepEqual(pose(),before);
  walk();
  assert.notDeepEqual(pose(),before);
  assert.equal(world.capture().app.platePresences.activeId,'halo');
  assert.equal(calls.length,0);
});

for (const outcome of ['rejection','cancellation']) {
  test('a delayed admission '+outcome+' preserves the active component at its current position',async()=>{
    const {world,pose,walk,admission,calls}=onlineScene();
    assert.ok(world.enterPlate('halo'));
    const before=pose(), joining=world.join('Guest');
    const args=await admission.sent;
    assert.equal(world.activePlateId,'halo');
    walk();
    const moved=pose();
    assert.notDeepEqual(moved,before);
    if (outcome==='cancellation') {
      world.disconnect();
      admit(admission,args); // The cancelled request still returns a seat.
    } else admission.reply({error:'Declined',code:'declined',status:403});
    await joining;
    assert.equal(world.status().mode,outcome==='cancellation'?'idle':'error');
    assert.equal(world.activePlateId,'halo');
    assert.deepEqual(pose(),moved);
    assert.deepEqual(calls.map(c=>c.method),outcome==='cancellation'?['world_join','world_leave']:['world_join']);
  });
}

test('first confirmed shared pose parks the latest local body while only coordinates travel',async()=>{
  const {game,world,walk,pose,admission,receipt,calls,runFirstSync}=onlineScene();
  assert.ok(world.enterPlate('halo'));game.setMovement('spring');
  const start=pose();
  const joining=world.join('Guest');
  const args=await admission.sent;
  assert.equal(world.activePlateId,'halo');walk();
  assert.notDeepEqual(pose(),start);
  const initial=JSON.parse(args[2]);
  assert.deepEqual(Object.keys(initial).sort(),['x','y','z']);
  admit(admission,args);
  assert.equal((await joining).connection,'confirming');
  assert.equal(world.activePlateId,'halo');walk();
  const sampled=pose(), sync=runFirstSync();
  const packet=JSON.parse((await receipt.sent)[1]);
  assert.deepEqual(Object.keys(packet.pose).sort(),['x','y','z']);
  assert.notDeepEqual(packet.pose,initial);
  assert.equal(packet.action,'');
  game.press('jump');game.step();game.press('jump',false);
  const latest=pose();
  assert.notDeepEqual(sampled,latest);
  assert.equal(game.getState().actor.grounded,false);
  assert.equal(world.activePlateId,'halo');
  receipt.reply({accepted:packet.seq,frame:frame(packet.pose)});
  await sync;
  assert.equal(world.status().mode,'live');
  assert.equal(world.activePlateId,null);
  assert.equal(world.enterPlate('halo'),false);
  assert.equal(world.deletePlate('halo'),false);
  assert.equal(world.capture(),null);
  assert.deepEqual(calls.map(c=>c.method),['world_join','world_sync']);
  assert.doesNotMatch(JSON.stringify(calls),/platePresences|forcedVisibility|airJumpSpent|plate-body:halo|spring/);
  world.disconnect();
  assert.ok(world.enterPlate('halo'));
  assert.deepEqual(pose(),latest);
  assert.equal(game.getState().movement,'spring');
});

for (const accepted of [false,true]) {
  test('a saved server pose '+(accepted?'applies after a valid receipt':'cannot replace local position on an invalid first receipt'),async()=>{
    const {world,pose,walk,place,admission,receipt,runFirstSync}=onlineScene();
    assert.ok(world.enterPlate('halo'));walk();
    const before=pose(), remote={x:0,y:0,z:0};
    const joining=world.join('Guest',{resume:true});
    const args=await admission.sent;
    assert.equal(args[2],'');
    admit(admission,args,remote);
    assert.equal((await joining).connection,'confirming');
    assert.equal(world.activePlateId,'halo');
    assert.deepEqual(pose(),before);
    const sync=runFirstSync();
    const packet=JSON.parse((await receipt.sent)[1]);
    assert.deepEqual(packet.pose,remote);
    walk();
    const latest=pose();
    receipt.reply({accepted:accepted?packet.seq:packet.seq+1,frame:frame(remote)});
    await sync;
    if (accepted) {
      assert.equal(world.status().mode,'live');
      assert.equal(world.activePlateId,null);
      assert.equal(pose().x,place('spiral').x);
      assert.equal(pose().z,place('spiral').z);
      world.disconnect();
      assert.ok(world.enterPlate('halo'));
    } else {
      assert.equal(world.status().mode,'error');
      assert.equal(world.activePlateId,'halo');
    }
    assert.deepEqual(pose(),latest);
  });
}
