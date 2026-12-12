import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {RAT_MAPS} from '../plate/rat-maps.js';
import {worldToPlate} from '../plate/world-coordinates.js';
import {sectorReceipt,readSector} from '../plate/peer-sector.js';
import {createDistantActorView} from '../plate/distant-actor-view.js';
import {joinWorld,syncWorld,leaveWorld} from '../spacetimedb/src/world-service.mjs';

test('running receipts settle at the end of their observed interval, including late and retried observations',()=>{
  const previous={x:10,y:100,z:900},next={x:725,y:105,z:1100};
  const at=age=>readSector({id:'seat',sector:sectorReceipt(previous,next,500,age)},1200);
  assert.equal(at(499).sector.length,8);
  for(const age of [500,501,2000,60000]){
    const pose=at(age);
    assert.deepEqual(pose.sector,sectorReceipt(next));
    assert.equal(pose.sectorTick,1200);
  }
});

function table(key='id'){
  const store=new Map(),put=row=>(store.set(row[key],row),row);
  return {iter:()=>store.values(),insert:put,[key]:{find:k=>store.get(k),update:put,delete:k=>store.delete(k)}};
}
const origin={x:0,y:0,z:0},base={x:1321,y:2711,z:44117};
const packet=(seq,pose)=>JSON.stringify({seq,x:0,z:0,jump:false,action:'',pose});

async function movingRoster(t,latency,others=[]){
  let now=1000,local=now,serial=0n,next;
  t.mock.method(performance,'now',()=>local);
  const poll=async ms=>{now+=ms;local=now;await next();};
  const sessions=table('sessionKey'),requests=[],db={worldSeat:table(),worldProfile:table('key'),worldCatalog:table(),
    worldLink:table(),worldAdmission:{...sessions,insert:row=>sessions.insert({...row,serial:++serial})}};
  const session=randomUUID(),move=z=>({...origin,z});
  const actor=joinWorld(db,'moving',now,'Runner',session,JSON.stringify(move(60000)));
  const live=others.map((x,i)=>joinWorld(db,'live'+i,now,'Fresh'+i,randomUUID(),JSON.stringify({...move(56500),x})));
  const storage=new Map([['max.world.shared-host.v1','{"server":"https://example.org","database":"test-world"}']]);
  const browser={location:new URL('https://backupstrats.com/'),document:{cookie:''},crypto:globalThis.crypto,performance,
    localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
    setTimeout:fn=>next=fn,clearTimeout:()=>{next=null;},
    async fetch(url,init){
      const op=new URL(url).pathname.split('/').at(-1);
      if(op==='identity')return Response.json({token:'token'});
      const args=JSON.parse(init.body),reply=op==='world_join'?joinWorld(db,'viewer',now,...args):
        op==='world_leave'?leaveWorld(db,'viewer',now,...args):syncWorld(db,'viewer',now,...args);
      if(op==='world_sync'){
        requests.push({query:JSON.parse(args[2]),frame:reply.frame});
        local+=latency;
      }
      return Response.json(JSON.stringify(reply));
    }};
  const game=createPlateGame(null,{maps:[RAT_MAPS[0]]});
  game.start({mode:'play'});game.placeActor(worldToPlate(0,0,0));
  const world=createWorldPlay(game,()=>null,()=>{},browser,null,()=>({range:16}));
  t.after(()=>{world.disconnect();game.destroy();});
  await world.join('Viewer');await poll(0);
  assert.equal(requests.at(-1).frame.peers.find(p=>p.id===actor.id).sector[2],120);
  now+=100;
  syncWorld(db,'moving',now,session,packet(1,move(58000)),'','');
  await poll(400);
  const coarse=requests.at(-1).frame.peers.find(p=>p.id===actor.id);
  assert.deepEqual(coarse.sector,[0,0,116]);
  return {world,game,actor,live,session,db,requests,poll,move,time:()=>now};
}

for(const [interval,latency] of [[250,0],[200,0],[200,180]])
test(`approaching sector requests detail on the first eligible poll (${interval} ms cadence, ${latency} ms reply delay)`,async t=>{
  const {world,game,actor,session,db,requests,poll,move,time}=await movingRoster(t,latency);
  const future=worldToPlate(0,0,41);
  // The stationary estimate is 17 m away. Current observations predict
  // arrival inside 16 m in half a second. Only an eligible request changes.
  world.forecastPeers({...future,seconds:.5});
  assert.equal(world.view(game.getState()).peers.find(p=>p.id===actor.id).wireCoarse,true);
  await poll(interval);
  if(interval===200){
    const early=requests.at(-1);
    assert.equal(early.query.ahead,undefined);
    assert.equal(early.query.bytes,undefined);
    assert.deepEqual(early.frame.peers,[]);
    await poll(interval);
  }
  const {query,frame}=requests.at(-1);
  assert.deepEqual(query.ahead,[actor.id]);
  assert.ok(query.bytes<=768);
  assert.equal(frame.peers[0].z,58000);
  assert.equal(frame.peers[0].sector,undefined);
  if(interval===200){
    // The next ordinary refresh brings back a coarse location. Even with a
    // fresh approach the second eligible poll must respect the one-second cap.
    const sent=time();
    syncWorld(db,'moving',time()+100,session,packet(2,move(57000)),'','');
    for(let i=1;i<=6;i++){
      await poll(interval);
      if(i===2){
        assert.ok(requests.at(-1).frame.peers[0].sector);
        world.forecastPeers({...worldToPlate(0,0,56),seconds:.5});
      }
      if(time()-sent<=1000)assert.equal(requests.at(-1).query.ahead,undefined);
    }
    assert.deepEqual(requests.at(-1).query.ahead,[actor.id]);
    assert.equal(requests.at(-1).frame.peers[0].z,57000);
  }
});

for(const returning of [false,true]){
  test('the two live approach hints survive a peer '+(returning?'exiting and returning':'parking'),async t=>{
    const {world,actor,live,session,db,requests,poll,time}=await movingRoster(t,0,[300,900]);
    const focus={...worldToPlate(0,0,41),seconds:.5};
    // The approaching runner was ranked first at 15 m. Its parked body
    // is 17 m away, behind two current candidates just inside 16 m.
    world.forecastPeers(focus);
    for(const [i,action] of (returning?['enterHouse','leaveRoom']:['enterHouse']).entries()){
      syncWorld(db,'moving',time()+10,session,JSON.stringify({seq:2+i,x:0,z:0,jump:false,action}),'','');
      await poll(80);
      const {query,frame}=requests.at(-1);
      assert.equal(query.ahead,undefined);
      assert.equal(frame.peers.find(p=>p.id===actor.id).parkedIn,i?undefined:'house');
    }
    // With no new forecast, the other two pending hints must survive.
    if(returning)world.forecastPeers(focus);
    await poll(300);
    const {query,frame}=requests.at(-1);
    assert.deepEqual(query.ahead,live.map(s=>s.id));
    assert.ok(query.bytes<=768);
    for(const seat of live)assert.equal(frame.peers.find(p=>p.id===seat.id).z,56500);
  });
}

test('negotiated hub sectors survive sparse receipts and yield to the actual lens or primary approach',async t=>{
  const sessions=table('sessionKey'),timers=new Set(),calls=[];
  let serial=0n,now=1000,lens=null,legacyHost=false;
  const db={worldSeat:table(),worldProfile:table('key'),worldCatalog:table(),worldLink:table(),
    worldAdmission:{...sessions,insert:row=>sessions.insert({...row,serial:++serial})}};
  const gate={id:'gallery',realm:'world',x:2028,y:2710,z:44617,kind:'digital',owner:'other',open:true,label:'Gallery',
    to:{realm:'gallery-room',x:76000,y:0,z:45000,label:'Stacks'}};
  db.portalPlayer=table('owner');db.portalGate=table();db.portalLink=table();
  db.portalGate.cell={filter:k=>k==='world/0/1'?[{state:JSON.stringify(gate)}]:[]};
  const targetSession=randomUUID(),actor=joinWorld(db,'other',now,'Rover',targetSession,JSON.stringify(base));
  const editSeat=(id,fn)=>{
    const row=db.worldSeat.id.find(id),seat=JSON.parse(row.body);fn(seat);
    db.worldSeat.id.update({...row,body:JSON.stringify(seat)});
  };
  editSeat(actor.id,s=>{s.app.practice.component={name:'Fern',color:'#7fd028'};});
  const privatePeer=joinWorld(db,'other-realm',now,'Inside',randomUUID(),JSON.stringify(base));
  editSeat(privatePeer.id,s=>{s.portalRealm='other-realm';});
  const storage=new Map([['max.world.shared-host.v1','{"server":"https://example.org","database":"test-world"}']]);
  const browser={location:new URL('https://backupstrats.com/'),document:{cookie:''},crypto:globalThis.crypto,performance,
    localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
    setTimeout:fn=>(timers.add(fn),fn),clearTimeout:fn=>timers.delete(fn),
    async fetch(url,init){
      const op=new URL(url).pathname.split('/').at(-1);
      if(op==='identity')return Response.json({token:'token'});
      const args=JSON.parse(init.body);
      const reply=op==='world_join'?joinWorld(db,'viewer',now,...args):op==='world_leave'?
        leaveWorld(db,'viewer',now,...args):syncWorld(db,'viewer',now,...args);
      if(legacyHost && op==='world_join')delete reply.peerProtocol;
      calls.push({op,args,reply});return Response.json(JSON.stringify(reply));
    }};
  const game=createPlateGame(null,{maps:[RAT_MAPS[0]]});
  game.start({mode:'play'});game.placeActor(worldToPlate(0,0,0));
  let guestVisible=false;
  const world=createWorldPlay(game,()=>null,()=>{},browser,null,()=>guestVisible?{hubPeers:false}:{range:16,lens});
  t.after(()=>{world.disconnect();game.destroy();});
  const poll=async ms=>{
    now+=ms;game.step(Math.round(ms*.12));
    assert.equal(timers.size,1);const [next]=timers;timers.delete(next);await next();
    const call=calls.at(-1);assert.equal(call.op,'world_sync');assert.equal(world.status().mode,'live');
    assert.equal(call.reply.frame.peers.some(p=>p.id===privatePeer.id),false);
    return call;
  };
  const peer=()=>world.view(game.getState()).peers.find(p=>p.id===actor.id);
  await world.join('Viewer');
  const initial=await poll(0),wire=initial.reply.frame.peers[0];
  assert.equal(initial.reply.frame.peerView.version,2);
  assert.deepEqual(JSON.parse(initial.args[2]).pv,2);
  assert.deepEqual(wire.sector,[3,271,88]);assert.equal(wire.x,undefined);
  assert.equal(peer().farMotion.status,'standing');assert.equal(peer().color,'#7fd028');
  const idle=await poll(250);
  assert.deepEqual(idle.reply.frame.peers,[]);assert.equal(peer().id,actor.id);
  const moved={...base,x:base.x+330};
  syncWorld(db,'other',now,targetSession,packet(1,moved),'','');
  const walking=await poll(1); // The previous cadence gate still holds.
  assert.deepEqual(walking.reply.frame.peers,[]);
  // A fresh acknowledged motion produces a bounded trajectory for the next observer tick.
  now+=179;
  const finalPose={...moved,x:moved.x+377};
  syncWorld(db,'other',now,targetSession,packet(2,finalPose),'','');
  const watched=await poll(70);
  assert.ok(watched.reply.frame.peers[0].sector);
  assert.equal(peer().farMotion.status,'walking');
  assert.notEqual(peer().x,worldToPlate(finalPose.x/1000,finalPose.y/1000,finalPose.z/1000).x);
  const scene=game.getState(),worldView=createDistantActorView(),scope=createDistantActorView();
  const render=(view,p,tick,seed)=>view.update([p],scene.mapId,tick,scene.actor,16*29,seed)[0];
  const t0=scene.tick,seen=render(worldView,peer(),t0);
  assert.equal(render(scope,peer(),t0,worldView.snapshot()).x,seen.x);

  const aim={...worldToPlate(0,0,0),lookX:0,lookY:1,lookZ:0,fov:12};
  lens=aim;
  const vertical=await poll(251);
  assert.ok(!vertical.reply.frame.peers.some(p=>p.field==='scope'));
  lens={...aim,lookY:0,lookZ:1};
  const close=await poll(30);
  assert.equal(close.reply.frame.peerView.reset,true);
  const exact=close.reply.frame.peers[0];
  assert.equal(exact.field,'scope');assert.equal(exact.x,finalPose.x);assert.equal(peer().wireCoarse,undefined);
  assert.equal(exact.color,wire.color);
  const precise=peer();
  const start=render(scope,precise,t0+1,worldView.snapshot());
  assert.equal(start.x,seen.x);
  const midway=render(scope,precise,t0+13,worldView.snapshot());
  assert.ok(Math.abs(midway.x-precise.x)<Math.abs(start.x-precise.x));
  assert.equal(render(scope,precise,t0+25,worldView.snapshot()),precise);
  lens=null;
  game.placeActor(worldToPlate(finalPose.x/1000,0,finalPose.z/1000-3));
  const near=await poll(50);
  assert.equal(near.reply.frame.peers[0].field,'near');assert.equal(near.reply.frame.peers[0].x,finalPose.x);
  // Old clients on the same host keep ordinary coordinates even for their far orb.
  const lateSession=randomUUID();
  joinWorld(db,'late',now,'Legacy',lateSession,JSON.stringify(origin));
  const legacy=syncWorld(db,'late',now,lateSession,packet(1,origin),'','').frame;
  assert.equal(legacy.peerView.version,1);assert.equal(legacy.peers[0].x,finalPose.x);
  assert.equal(legacy.peers[0].sector,undefined);
  assert.ok(JSON.stringify(wire).length<JSON.stringify(legacy.peers[0]).length);

  const action=(seq,action)=>JSON.stringify({seq,x:0,z:0,jump:false,action});
  syncWorld(db,'other',now,targetSession,action(3,'enterHouse'),'','');
  const parked=await poll(30);
  const outside=parked.reply.frame.peers.find(p=>p.id===actor.id);
  assert.equal(outside.parkedIn,'house');assert.equal(outside.z,finalPose.z);
  assert.equal(parked.reply.frame.peerExits,undefined); // the outer body still exists
  assert.equal(peer().parkedIn,'house');
  syncWorld(db,'other',now,targetSession,action(4,'leaveRoom'),'','');
  const resumed=await poll(30);
  assert.equal(resumed.reply.frame.peers.find(p=>p.id===actor.id).parkedIn,undefined);
  const surface=world.view(game.getState()),seatAtDoor=peer(),optical=createDistantActorView();
  const present=(poses,tick,exits)=>optical.update(poses,surface.peerSpace,tick,surface.actor,464,{},null,exits);
  const source=present([seatAtDoor],0)[0];
  syncWorld(db,'other',now+1,targetSession,packet(5,{...finalPose,z:gate.z+100}),'','');
  const departed=await poll(40);
  assert.deepEqual(departed.reply.frame.peerExits,[{id:actor.id,x:finalPose.x,y:finalPose.y,z:gate.z}]);
  assert.equal(peer(),undefined); // the named roster is already authoritative
  const view=world.view(game.getState()),egress=view.peerExits[0];
  const leaving=present([],1,view.peerExits)[0];
  assert.ok(leaving.z>source.z && leaving.z<egress.z);
  assert.equal(present([],30,view.peerExits).length,0);
  const retry=syncWorld(db,'viewer',now,...departed.args).frame;
  assert.deepEqual(retry.peerExits,departed.reply.frame.peerExits,'a lost reset can be replayed');
  const late=syncWorld(db,'late',now,lateSession,packet(1,origin),JSON.stringify({pv:2,cursor:''}),'').frame;
  assert.equal(late.peerExits,undefined,'late observers cannot learn who left the space');
  assert.ok(!JSON.stringify(departed.reply.frame.peerExits).includes('gallery-room'));

  world.disconnect();await new Promise(resolve=>setImmediate(resolve));
  leaveWorld(db,'other',now,targetSession);
  await world.join('Viewer');const fresh=await poll(0);
  assert.equal(JSON.parse(fresh.args[2]).cursor,'');assert.equal(fresh.reply.frame.peerView.reset,true);
  assert.equal(peer(),undefined,'retired seats are not restored by a reconnect');
  const doorway={x:1000,y:2000,z:3000};
  game.placeActor(worldToPlate(1,2,3),{arrival:true,wireMillimetres:true});
  assert.ok(game.enterMap(RAT_MAPS[0].id));
  const inside=await poll(30);
  assert.deepEqual(JSON.parse(inside.args[1]).pose,doorway,'park the exact crossing between network samples');
  assert.equal(JSON.parse(inside.args[2]).hubPeers,false);
  assert.deepEqual(inside.reply.frame.peers,[]);
  assert.equal(inside.reply.frame.peerView,undefined);
  assert.equal(game.mapId,RAT_MAPS[0].id);
  assert.ok(!(world.view(game.getState()).peers??[]).some(p=>p.name==='Legacy'));
  const parkedPoll=await poll(600);
  assert.equal(parkedPoll.args[1],inside.args[1]);
  assert.equal(JSON.parse(parkedPoll.args[2]).observe,true);
  const observed=syncWorld(db,'late',now,lateSession,packet(1,origin),JSON.stringify({pv:2,cursor:''}),'').frame;
  const visitor=observed.peers.find(p=>p.name==='Viewer');
  assert.deepEqual([visitor.x,visitor.y,visitor.z],Object.values(doorway));
  assert.ok(game.enterMap('backup-strats'));
  const returned=await poll(1);
  assert.equal(JSON.parse(returned.args[2]).cursor,'');
  assert.equal(returned.reply.frame.peerView.reset,true);
  assert.ok(world.view(game.getState()).peers.some(p=>p.name==='Legacy'));
  guestVisible=true;
  const guest=await poll(250);
  assert.equal(game.mapId,'backup-strats','guest Revive borrows the parked hub scene');
  assert.equal(JSON.parse(guest.args[2]).hubPeers,false);
  assert.deepEqual(guest.reply.frame.peers,[]);
  guestVisible=false;
  assert.equal((await poll(250)).reply.frame.peerView.reset,true);
  world.disconnect();await new Promise(resolve=>setImmediate(resolve));legacyHost=true;
  await world.join('Viewer');const oldHost=await poll(0);
  assert.equal(JSON.parse(oldHost.args[2]).pv,undefined);
  assert.equal(oldHost.reply.frame.peerView.version,1);
});
