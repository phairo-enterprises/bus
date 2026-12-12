import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {setImmediate as settle} from 'node:timers/promises';
import test from 'node:test';
import {createWorldOnline} from '../plate/world-online.js';
import {saveWorldHost} from '../plate/spacetime-world.js';

const start = {x:-6800,y:0,z:1200};
const moving = {x:-6650,y:96,z:1280};
const airborne = {x:-6500,y:154,z:1350};
const json = (body,status=200) => Response.json(JSON.stringify(status>=400 ? {...body,status,error:body.code} : body));
const unavailable = () => new Response('Method Not Allowed',{status:405});
const frame = pose => ({tick:1,app:{room:'world'},actor:pose});

function joined(pose,token='first-seat') {
  return json({id:token,displayName:'Indigo',courtyardPose:1,admissionPose:pose,frame:frame(pose)});
}

function setup(t,respond,identity=()=>Response.json({identity:'player',token:'player-token'}),readPlayTurn) {
  let clock=0, id=0, pose=start;
  const epoch=Date.UTC(2026,11,3,12);
  t.mock.method(Date,'now',()=>epoch+clock);
  const scheduled=new Map(), calls=[], frames=[];
  const browser=Object.assign(new EventTarget(),{
    location:new URL('http://127.0.0.1:3181/'),document:Object.assign(new EventTarget(),{cookie:'',hidden:false}),
    navigator:{onLine:true},crypto:{randomUUID},performance:{now:()=>clock},
    setTimeout(callback,ms) {
      scheduled.set(++id,{callback,time:clock+ms});
      return id;
    },
    clearTimeout(key) { scheduled.delete(key); },
    async fetch(url,init) {
      if (new URL(url).pathname==='/v1/identity') return identity();
      const path=new URL(url).pathname.split('/').pop();
      const args=JSON.parse(init.body);
      const call={path,args,body:path==='world_sync'?JSON.parse(args[1]):null,headers:new Headers(init.headers)};
      calls.push(call);
      return path==='world_leave' ? json({ok:true}) : respond(call);
    }
  });
  const client=createWorldOnline({browser,readPlayTurn,readPose:()=>pose,onFrame:next=>frames.push(next)});
  t.after(()=>client.leave());
  async function advance(ms) {
    const end=clock+ms;
    for (;;) {
      const next=[...scheduled.entries()].sort((a,b)=>a[1].time-b[1].time)[0];
      if (!next || next[1].time>end) break;
      const [key,event]=next;
      clock=event.time;
      scheduled.delete(key);
      event.callback();
      await settle();
    }
    clock=end;
  }
  return {client,browser,calls,frames,advance,move:point=>{pose=point;}};
}

test('slow receipts hold new input until its turn while an uncertain packet retries unchanged',async t=>{
  let release,attempt=0,turn=null;
  const {client,calls,advance,move}=setup(t,call=>{
    if(call.path==='world_join')return joined(start);
    attempt++;
    if(attempt===2 || attempt===3)return new Promise(resolve=>{release=resolve;});
    return json({accepted:call.body.seq,frame:frame(call.body.pose??start)});
  },undefined,()=>turn);
  await client.join('Indigo',start);await advance(0);
  move(moving);await advance(600);await advance(400);
  assert.equal(client.networkPressure(1000).waiting,true);
  turn={phase:'planning',serial:null,nextAt:1400};move(airborne);
  release(new Response('Unavailable',{status:503}));await settle();
  await advance(250);
  const packets=()=>calls.filter(c=>c.path==='world_sync').slice(1).map(c=>c.body);
  assert.equal(packets().length,2);assert.deepEqual(packets()[0],packets()[1]);
  assert.equal(client.networkPressure(1250)?.waiting,true);
  const retry=packets()[1];
  release(json({accepted:retry.seq,frame:frame(retry.pose??start)}));await settle();
  assert.equal(client.networkPressure(1250),null);
  await advance(500);
  const planningPackets=packets().slice(2);
  assert.ok(planningPackets.length>0,'planning must keep the online seat alive');
  for(const heartbeat of planningPackets)assert.deepEqual(heartbeat,retry);
  const beforePlayback=packets().length;
  turn={phase:'playback',serial:1,script:{wire:client.captureTurnWire({choice:'continue',ability:'input'})}};
  client.admitTurnWire(turn);await advance(150);
  const first=packets()[beforePlayback];
  assert.ok(first.seq>retry.seq);
  assert.deepEqual(first.pose,airborne);
  await advance(350);
  for(const heartbeat of packets().slice(beforePlayback+1))assert.deepEqual(heartbeat,first);
});

for(const supported of [true,false]) {
  test(`shared plate clutch hold, release and idle packets on a ${supported?'current':'legacy'} host`,async t=>{
    let onPlate=false;
    const {client,calls,advance}=setup(t,call=>{
      if(call.path==='world_join')return json({id:'rider',displayName:'Indigo',courtyardPose:1,
        plateParticipation:1,...(supported?{plateClutch:1}:{}),admissionPose:start,frame:frame(start)});
      const packet=call.body;
      if(packet.action==='platePlay:halo')onPlate=true;
      return json({accepted:packet.seq,frame:{...frame(start),...(onPlate?{plateId:'halo'}:{})}});
    });
    await client.join('Indigo',start);
    await advance(0);
    assert.ok(client.action('platePlay:halo'));
    await advance(400);
    assert.equal(client.audit().status,'plate-inputs');
    const first=calls.length;
    client.input({x:0,z:0,jump:false,clutch:true});
    await advance(500);
    const held=calls.slice(first).map(call=>call.body);
    assert.ok(held.length>2);
    if(supported){
      assert.ok(held.every(packet=>packet.clutch===true));
      assert.ok(held.every((packet,i)=>!i || packet.seq===held[i-1].seq+1));
    }else{
      assert.ok(held.every(packet=>!Object.hasOwn(packet,'clutch')));
      assert.equal(held.at(-1).seq,held[0].seq);
    }
    client.clearInput();
    await advance(100);
    const [release,rest]=calls.slice(-2).map(call=>call.body);
    assert.deepEqual(release,{seq:held.at(-1).seq+Number(supported),x:0,z:0,jump:false,action:''});
    assert.deepEqual(rest,release);
  });
}

test('a 405 keeps the sphere local and reconnects its latest position before reporting online',async t=>{
  const admission=Promise.withResolvers(), receipt=Promise.withResolvers();
  let joins=0;
  const {client,calls,frames,advance,move}=setup(t,call=>{
    if (call.path==='world_join') return ++joins===1 ? unavailable() : admission.promise;
    return receipt.promise;
  });
  const failed=await client.join('Indigo',start);
  assert.equal(failed.mode,'local');
  assert.equal(failed.connection,'retrying');
  move(moving);
  await advance(1999);
  assert.equal(joins,1);
  await advance(1);
  assert.equal(joins,2);
  assert.deepEqual(JSON.parse(calls[1].args[2]),moving);
  move(airborne);
  admission.resolve(joined(moving));
  await settle();
  assert.equal(client.state().connection,'confirming');
  assert.equal(frames.length,0);
  await advance(0);
  const packet=calls.at(-1);
  assert.equal(packet.path,'world_sync');
  assert.deepEqual(packet.body.pose,airborne);
  assert.equal(client.state().connection,'confirming');
  receipt.resolve(json({accepted:packet.body.seq,frame:frame(airborne)}));
  await settle();
  assert.equal(client.state().mode,'live');
  assert.equal(client.state().connection,'connected');
  assert.deepEqual(frames.map(value=>value.actor),[airborne]);
});

test('a name conflict leaves local play available without repeatedly claiming the name',async t=>{
  const {client,calls,advance}=setup(t,()=>json({code:'name_in_use'},409));
  assert.equal((await client.join('Indigo',start)).mode,'local');
  await advance(60000);
  assert.equal(calls.length,1);
});

test('a full World keeps local play active and admits the current pose when a seat opens',async t=>{
  let joins=0;
  const {client,calls,frames,advance,move}=setup(t,call=>{
    if (call.path==='world_join') {
      return ++joins===1 ? json({code:'room_full'},429) : joined(JSON.parse(call.args[2]));
    }
    return json({accepted:call.body.seq,frame:frame(call.body.pose)});
  });
  const waiting=await client.join('Indigo',start);
  assert.equal(waiting.mode,'local');
  assert.equal(waiting.connection,'retrying');
  assert.match(waiting.message,/World full/);
  assert.equal(frames.length,0);
  move(moving);
  await advance(2000);
  assert.equal(client.state().mode,'live');
  assert.notEqual(calls[0].args[1],calls[1].args[1]);
  assert.deepEqual(JSON.parse(calls[1].args[2]),moving);
  assert.deepEqual(frames.map(f=>f.actor),[moving]);
});

test('a transport throttle after a lost join retries the original seat request when its cooldown expires',async t=>{
  let joins=0;
  const {client,browser,calls,advance,move}=setup(t,call=>{
    if (call.path==='world_join') {
      if (++joins===1) throw new TypeError('Failed to fetch');
      if (joins===2) return new Response(null,{status:429,headers:{'Retry-After':'10'}});
      return joined(JSON.parse(call.args[2]));
    }
    return json({accepted:call.body.seq,frame:frame(call.body.pose)});
  });
  await client.join('Indigo',start);
  move(moving);
  await advance(2000);
  assert.equal(client.state().connection,'retrying');
  assert.equal(joins,2);
  move(airborne);
  browser.document.hidden=true;
  browser.document.dispatchEvent(new Event('visibilitychange'));
  await advance(3000);
  browser.document.hidden=false;
  browser.document.dispatchEvent(new Event('visibilitychange'));
  browser.dispatchEvent(new Event('online'));
  await advance(6999);
  assert.equal(joins,2);
  await advance(1);
  assert.deepEqual(calls[1].args,calls[0].args);
  assert.deepEqual(calls[2].args,calls[0].args);
  assert.equal(client.state().mode,'live');
  assert.deepEqual(calls.at(-1).body.pose,airborne);
});

test('first-time identity throttling preserves local play and retries on the date supplied by the host',async t=>{
  let identities=0;
  const {client,calls,frames,advance,move}=setup(t,call=>call.path==='world_join'
    ? joined(JSON.parse(call.args[2]))
    : json({accepted:call.body.seq,frame:frame(call.body.pose)}),()=>{
    if(++identities===1)return new Response(null,{status:429,headers:{'Retry-After':new Date(Date.now()+8000).toUTCString()}});
    return Response.json({identity:'player',token:'player-token'});
  });
  assert.equal((await client.join('Indigo',start)).mode,'local');
  assert.equal(client.state().connection,'retrying');
  move(moving);
  await advance(7999);
  assert.equal(identities,1);
  assert.equal(calls.length,0);
  assert.equal(frames.length,0);
  await advance(1);
  assert.equal(identities,2);
  assert.deepEqual(JSON.parse(calls[0].args[2]),moving);
  assert.deepEqual(frames.map(f=>f.actor),[moving]);
  assert.equal(client.state().mode,'live');
});

test('Reconnect then Play retains a database cooldown while cancellation drops the scheduled join',async t=>{
  let joins=0;
  const {client,calls,advance}=setup(t,call=>{
    if (call.path==='world_join') {
      if (++joins===1) return new Response(null,{status:429,headers:{'Retry-After':'10'}});
      return joined(JSON.parse(call.args[2]));
    }
    return json({accepted:call.body.seq,frame:frame(call.body.pose)});
  });
  await client.join('Indigo',start);
  await advance(1000);
  // Reconnect calls disconnect (seat.leave), then the Play form starts a foreground join.
  client.leave();
  assert.equal((await client.join('Indigo',moving)).connection,'retrying');
  await advance(8999);
  assert.equal(joins,1);
  client.continueLocally();
  await advance(10000);
  assert.equal(joins,1);
  assert.equal(client.state().connection,'manual');
  await client.join('Indigo',moving);
  await advance(0);
  assert.equal(joins,2);
  assert.deepEqual(calls[1].args,calls[0].args);
  assert.equal(client.state().mode,'live');
});

test('an identity cooldown follows its server across database changes while another server can connect',async t=>{
  let identities=0;
  const {client,browser,advance}=setup(t,call=>call.path==='world_join'
    ? joined(JSON.parse(call.args[2])) : json({accepted:call.body.seq,frame:frame(call.body.pose)}),
    ()=>++identities===1 ? new Response(null,{status:429,headers:{'Retry-After':'8'}})
      : Response.json({identity:'player',token:'player-token'}));
  const saved=new Map();
  browser.localStorage={getItem:key=>saved.get(key),setItem:(key,value)=>saved.set(key,value)};
  saveWorldHost(browser,'https://first.example','original');
  await client.join('Indigo',start);
  await advance(1000);
  client.leave();
  saved.set('max.spacetime.identity.v1:https://first.example/v1/database/original:blue','existing-token');
  await client.join('Blue',start);
  await advance(0);
  assert.equal(identities,1);
  assert.equal(client.state().mode,'live');
  client.leave();
  saveWorldHost(browser,'https://first.example','other-database');
  assert.equal((await client.join('Indigo',start)).connection,'retrying');
  assert.equal(identities,1);
  client.leave();
  saveWorldHost(browser,'https://second.example','original');
  await client.join('Indigo',start);
  await advance(0);
  assert.equal(identities,2);
  assert.equal(client.state().mode,'live');
  client.leave();
  saveWorldHost(browser,'https://first.example','original');
  await client.join('Indigo',start);
  await advance(6999);
  assert.equal(identities,2);
  await advance(1);
  assert.equal(identities,3);
  assert.equal(client.state().mode,'live');
});

test('a throttled first movement receipt holds the original packet and delays the online state',async t=>{
  let syncs=0;
  const receipt=Promise.withResolvers();
  const {client,calls,frames,advance,move}=setup(t,call=>{
    if(call.path==='world_join')return joined(JSON.parse(call.args[2]));
    if(++syncs===1)return new Response(null,{status:429,headers:{'Retry-After':'6'}});
    return receipt.promise;
  });
  await client.join('Indigo',start);
  await advance(0);
  assert.equal(syncs,1);
  assert.notEqual(client.state().mode,'live');
  move(moving);
  client.input({x:1});
  await advance(5999);
  assert.equal(syncs,1);
  await advance(1);
  assert.equal(syncs,2);
  assert.deepEqual(calls[2].args,calls[1].args);
  assert.equal(frames.length,0);
  assert.notEqual(client.state().mode,'live');
  receipt.resolve(json({accepted:calls[1].body.seq,frame:frame(start)}));
  await settle();
  assert.equal(client.state().mode,'live');
  assert.deepEqual(frames.map(f=>f.actor),[start]);
});

test('cancelling and rejoining during first confirmation preserves the sync cooldown without delaying admission',async t=>{
  let syncs=0;
  const {client,calls,advance,move}=setup(t,call=>{
    if (call.path==='world_join') return joined(JSON.parse(call.args[2]));
    if (++syncs===1) return new Response(null,{status:429,headers:{'Retry-After':'6'}});
    return json({accepted:call.body.seq,frame:frame(call.body.pose)});
  });
  await client.join('Indigo',start);
  await advance(1000);
  assert.equal(syncs,1);
  client.leave();
  move(moving);
  await client.join('Indigo',moving);
  await advance(4999);
  assert.equal(calls.filter(call=>call.path==='world_join').length,2);
  assert.equal(calls.filter(call=>call.path==='world_leave').length,1);
  assert.equal(syncs,1);
  assert.notEqual(client.state().mode,'live');
  await advance(1);
  assert.equal(syncs,2);
  assert.equal(client.state().mode,'live');
  assert.notEqual(calls.filter(call=>call.path==='world_join')[0].args[1],calls.at(-1).args[0]);
  assert.deepEqual(calls.at(-1).body.pose,moving);
});

test('a profile rejection stops admission retries',async t=>{
  const {client,calls,advance}=setup(t,()=>json({code:'invalid_profile'},403));
  assert.equal((await client.join('Indigo',start)).mode,'error');
  await advance(60000);
  assert.equal(calls.length,1);
});

test('an unconfigured public title stays local without issuing an identity or a join',async t=>{
  const {client,browser,calls,advance}=setup(t,()=>assert.fail('Unexpected admission'),()=>assert.fail('Unexpected identity'));
  browser.location=new URL('https://backupstrats.com/');
  const status=await client.join('Indigo',start);
  assert.equal(status.mode,'local');
  assert.equal(status.localHost,true);
  assert.notEqual(status.connection,'retrying');
  await advance(60000);
  assert.equal(calls.length,0);
});

test('a lost admission can be replayed and replaced after the host confirms its lease ended',async t=>{
  let admissions=0;
  const {client,calls,frames,advance,move}=setup(t,call=>{
    if(call.path==='world_sync')return json({accepted:call.body.seq,frame:frame(call.body.pose)});
    admissions++;
    if(admissions===1)throw new TypeError('Failed to fetch');
    if(admissions===2)return json({code:'join_ended'},409);
    return joined(JSON.parse(call.args[2]));
  });
  assert.equal((await client.join('Indigo',start)).connection,'retrying');
  move(moving);
  await advance(2000);
  assert.deepEqual(calls[1].args,calls[0].args,'Replay the uncertain admission unchanged');
  assert.equal(client.state().mode,'local');
  assert.equal(frames.length,0);
  move(airborne);
  await advance(4000);
  assert.equal(client.state().mode,'live');
  assert.notEqual(calls[2].args[1],calls[0].args[1]);
  assert.deepEqual(JSON.parse(calls[2].args[2]),airborne);
  assert.deepEqual(frames.map(value=>value.actor),[airborne]);
});

test('leaving while the background join is pending releases its late seat once',async t=>{
  const admission=Promise.withResolvers();
  let joins=0;
  const {client,calls,frames,advance}=setup(t,()=>++joins===1 ? unavailable() : admission.promise);
  await client.join('Indigo',start);
  await advance(2000);
  assert.equal(joins,2);
  client.leave();
  admission.resolve(joined(start,'late-seat'));
  await settle();
  await advance(60000);
  assert.equal(client.state().mode,'idle');
  assert.deepEqual(calls.map(call=>call.path),['world_join','world_join','world_leave']);
  assert.deepEqual(calls[2].args,[calls[1].args[1]]);
  assert.equal(calls.at(-1).headers.get('Authorization'),'Bearer player-token');
  assert.equal(frames.length,0);
});

test('an interrupted request to resume keeps the saved pose through the first movement receipt',async t=>{
  let attempts=0;
  const {client,calls,frames,advance}=setup(t,call=>{
    if(call.path==='world_join')return ++attempts===1 ? unavailable() : joined(airborne);
    if(attempts===2)return json({code:'seat_expired'},401);
    return json({accepted:call.body.seq,frame:frame(call.body.pose)});
  });
  assert.equal((await client.join('Indigo')).connection,'retrying');
  await advance(2000);
  assert.equal(client.state().mode,'local');
  await advance(2000);
  const admissions=calls.filter(c=>c.path==='world_join');
  assert.deepEqual(admissions.map(c=>c.args[2]),['','','']);
  assert.deepEqual(frames.map(f=>f.actor),[airborne]);
  assert.equal(client.state().mode,'live');
});

test('retrying an uncertain admission with different name casing keeps the original request',async t=>{
  let attempts=0;
  const {client,calls,advance}=setup(t,call=>{
    if(call.path==='world_join'){
      if(++attempts===1)throw new TypeError('Failed to fetch');
      return joined(start);
    }
    return json({accepted:call.body.seq,frame:frame(call.body.pose)});
  });
  await client.join('Indigo',start);
  await client.join('INDIGO',moving);
  assert.deepEqual(calls[1].args,calls[0].args);
  await advance(0);
  assert.equal(client.state().mode,'live');
});

test('an expired live seat holds the shared scene until local fallback and an explicit server-position rejoin',async t=>{
  let joins=0,syncs=0;
  const {client,calls,advance,move}=setup(t,call=>{
    if (call.path==='world_join') {
      return joined(call.args[2]?JSON.parse(call.args[2]):moving,'seat-'+(++joins));
    }
    if (++syncs===2) return json({code:'seat_expired'},401);
    return json({accepted:call.body.seq,frame:frame(call.body.pose)});
  });
  await client.join('Indigo',start);
  await advance(0);
  assert.equal(client.state().mode,'live');
  move(moving);
  await advance(600);
  assert.equal(client.state().mode,'interrupted');
  await advance(60000);
  assert.equal(joins,1);
  assert.equal(client.continueLocally().connection,'manual');
  move(airborne);
  await advance(60000);
  assert.equal(joins,1);
  await client.join('Indigo',undefined,false,true);
  await advance(0);
  assert.equal(client.state().mode,'live');
  const admissions=calls.filter(call=>call.path==='world_join');
  assert.equal(admissions.length,2);
  assert.equal(admissions[1].args[2],'');
  assert.notEqual(admissions[0].args[1],admissions[1].args[1]);
  assert.equal(calls.at(-1).headers.get('Authorization'),'Bearer player-token');
  assert.deepEqual(calls.at(-1).body.pose,moving);
});

test('manual rejoin offers a parked profile after the player chose local play during admission',async t=>{
  let joins=0;
  const {client,calls,frames,advance,move}=setup(t,call=>{
    if(call.path==='world_join'){
      joins++;
      if(joins===1)return json({code:'room_full'},429);
      if(call.args[2])return json({code:'resume_required'},409);
      return joined(start);
    }
    return json({accepted:call.body.seq,frame:frame(call.body.pose)});
  });
  assert.equal((await client.join('Indigo',start)).connection,'retrying');
  client.continueLocally();
  move(airborne);
  const choice=await client.join('Indigo',airborne,false,true);
  assert.equal(choice.connection,'manual');
  assert.equal(choice.canResume,true);
  assert.equal(choice.restoreSaved,true);
  await advance(60000);
  assert.equal(joins,2);
  assert.deepEqual(frames,[]);

  await client.join(choice.name,undefined,false,true);
  await advance(0);
  const admissions=calls.filter(call=>call.path==='world_join');
  assert.deepEqual(admissions.map(call=>call.args[2]),[JSON.stringify(start),JSON.stringify(airborne),'']);
  assert.deepEqual(admissions.map(call=>call.headers.get('Authorization')),Array(3).fill('Bearer player-token'));
  assert.deepEqual(frames.map(value=>value.actor),[start]);
  assert.equal(client.state().connection,'connected');
});

const plateSeat=(pose,id)=>json({id,displayName:'Indigo',courtyardPose:1,admissionPose:pose,
  frame:frame(pose),catalog:{version:0,linkPlates:[],support:{}}});
const vote=id=>({op:'vote',id});
const voted=(id,version=1)=>json({id,plateSeq:1,catalog:{version,linkPlates:[],support:{}}});
const movement=call=>json({accepted:call.body.seq,frame:frame(call.body.pose??start)});

test('an expired edit cuts off the older in-flight movement and holds the shared scene',async t=>{
  const old=Promise.withResolvers();
  let joins=0,syncs=0;
  const {client,calls,frames,advance,move}=setup(t,call=>{
    if(call.path==='world_join')return plateSeat(joins++?airborne:start,'seat-'+joins);
    if(call.path==='world_plate_edit')return json({code:'seat_expired'},401);
    if(++syncs===2)return old.promise;
    return movement(call);
  });
  await client.join('Indigo',start);await advance(0);
  move(moving);await advance(600);
  const prior=calls.at(-1);
  assert.deepEqual(prior.body.pose,moving);
  assert.equal(client.action('enterHouse'),true);
  await assert.rejects(client.editPlate(vote('halo')),{code:'seat_expired'});
  assert.equal(client.state().mode,'interrupted');
  assert.equal(client.state().restoreSaved,true);
  assert.equal(client.action('enterRace'),false);
  old.resolve(movement(prior));await settle();await advance(2000);
  assert.equal(client.state().mode,'interrupted');
  assert.deepEqual(frames.map(f=>f.actor),[start]);
  assert.equal(calls.filter(c=>c.path==='world_leave').length,1);
  assert.equal(syncs,2);
  assert.equal(client.continueLocally().restoreSaved,true);
  await client.join('Indigo',undefined,false,true);await advance(0);
  assert.deepEqual(frames.map(f=>f.actor),[start,airborne]);
  assert.equal(calls.at(-1).body.seq,1);
  assert.equal(calls.at(-1).body.action,'');
  move(start);await advance(600);
  assert.deepEqual(calls.at(-1).body.pose,start);
  assert.equal(client.state().connection,'connected');
});

for(const [code,status] of [['seat_expired',401],['plate_room',409]]){
  test('a late '+code+' edit error belongs to the former seat while its replacement edits',async t=>{
    const old=Promise.withResolvers(),current=Promise.withResolvers();
    let edits=0,joins=0;
    const {client,advance,calls,move}=setup(t,call=>{
      if(call.path==='world_join')return plateSeat(joins++?airborne:start,'seat-'+joins);
      if(call.path==='world_plate_edit')return edits++?current.promise:old.promise;
      return movement(call);
    });
    await client.join('Indigo',start);await advance(0);
    const original=assert.rejects(client.editPlate(vote('halo')),/shared plate session ended/i);
    client.continueLocally();move(moving);
    await client.join('Indigo',undefined,false,true);await advance(0);
    const newer=client.editPlate(vote('gears'));
    old.resolve(json({code},status));await original;
    assert.equal(client.state().connection,'connected');
    await assert.rejects(client.editPlate(vote('halo')),/awaiting acknowledgement/);
    current.resolve(voted('gears',4));assert.equal(await newer,'gears');
    await advance(600);
    const requests=calls.filter(c=>c.path==='world_plate_edit');
    assert.notEqual(requests[0].args[0],requests[1].args[0]);
    assert.deepEqual(requests.map(r=>JSON.parse(r.args[1]).seq),[1,1]);
    assert.equal(JSON.parse(calls.at(-1).args[2]).catalogVersion,4);
    assert.deepEqual(calls.at(-1).body.pose,moving);
  });
}

test('a plate throttle preserves the original edit until due while movement continues',async t=>{
  let attempts=0;
  const {client,advance,calls,move,frames}=setup(t,call=>{
    if(call.path==='world_join')return plateSeat(start,'one');
    if(call.path==='world_plate_edit')return attempts++?voted('halo'):
      new Response('Slow down',{status:429,headers:{'Retry-After':'5'}});
    return movement(call);
  });
  await client.join('Indigo',start);await advance(0);
  const result=client.editPlate(vote('halo'));await settle();
  move(moving);await advance(4999);
  assert.equal(attempts,1);
  assert.deepEqual(frames.at(-1).actor,moving);
  await assert.rejects(client.editPlate(vote('gears')),/awaiting acknowledgement/);
  await advance(1);assert.equal(await result,'halo');
  const edits=calls.filter(c=>c.path==='world_plate_edit');
  assert.equal(edits.length,2);
  assert.deepEqual(edits[0].args,edits[1].args);
});

test('fallback cancels a sleeping plate edit and the new seat keeps the host deadline',async t=>{
  let attempts=0,joins=0,ended;
  const {client,advance,calls,frames}=setup(t,call=>{
    if(call.path==='world_join')return plateSeat(joins++?moving:start,'seat-'+joins);
    if(call.path==='world_plate_edit')return attempts++?voted('gears'):
      new Response('Slow down',{status:429,headers:{'Retry-After':new Date(Date.now()+4000).toUTCString()}});
    return movement(call);
  });
  await client.join('Indigo',start);await advance(0);
  const original=client.editPlate(vote('halo')).catch(e=>{ended=e.message;});
  await settle();client.continueLocally();await settle();
  assert.match(ended??'',/shared plate session ended/i);
  await original;
  await client.join('Indigo',undefined,false,true);await advance(0);
  assert.equal(client.state().connection,'connected');
  assert.deepEqual(frames.at(-1).actor,moving);
  const next=client.editPlate(vote('gears'));await settle();
  await advance(3999);assert.equal(attempts,1);
  await advance(1);assert.equal(await next,'gears');
  const edits=calls.filter(c=>c.path==='world_plate_edit');
  assert.notEqual(edits[0].args[0],edits[1].args[0]);
  assert.deepEqual(edits.map(c=>JSON.parse(c.args[1]).id),['halo','gears']);
});

for(const [method,path,op] of [
  ['waitRoom','world_wait_room','leave'],['portalCommand','world_portal','list'],['workRecord','world_work_record','contacts']
]){
  test('a terminal '+method+' receipt interrupts only the current live seat',async t=>{
    let joins=0,requests=0;
    const old=Promise.withResolvers(),expired=()=>json({status:401,error:'World seat expired.'});
    const {client,advance,calls,move}=setup(t,call=>{
      if(call.path==='world_join')return plateSeat(joins++?moving:start,'seat-'+joins);
      if(call.path===path)return requests++?expired():old.promise;
      return json({accepted:call.body.seq,frame:{...frame(call.body.pose),
        waitRooms:{version:1,currentId:null},waitRoomId:null,waitRoomVersion:1}});
    });
    await client.join('Indigo',start);await advance(0);
    const denied=assert.rejects(client[method]({op}),{status:401});
    client.continueLocally();move(moving);
    await client.join('Indigo',undefined,false,true);await advance(0);
    old.resolve(expired());await denied;
    assert.equal(client.state().mode,'live');
    assert.equal(calls.filter(c=>c.path==='world_leave').length,1);
    await assert.rejects(client[method]({op}),{status:401});
    assert.equal(client.state().mode,'interrupted');
    assert.equal(client.state().restoreSaved,true);
    assert.equal(client.action('enterHouse'),false);
    assert.equal(calls.filter(c=>c.path==='world_leave').length,2);
  });
}

for(const problem of ['room_full','lost join','expired confirmation','delayed confirmation']){
  test('local fallback keeps a requested saved position after '+problem,async t=>{
    let joins=0,syncs=0;
    const {client,calls,advance,move,frames}=setup(t,call=>{
      if(call.path==='world_join'){
        if(++joins===1){
          if(problem==='room_full')return json({code:'room_full'},429);
          if(problem==='lost join')throw new TypeError('Failed to fetch');
        }
        return joined(call.args[2]?JSON.parse(call.args[2]):moving,'seat-'+joins);
      }
      if(++syncs===1){
        if(problem==='expired confirmation')return json({code:'seat_expired'},401);
        if(problem==='delayed confirmation')return new Response('Unavailable',{status:503});
      }
      return movement(call);
    });
    await client.join('Indigo');await advance(0);
    assert.equal(client.state().connection,'retrying');
    const local=client.continueLocally();
    move(airborne);await advance(6000);
    assert.equal(joins,1);assert.equal(frames.length,0);
    // Rejoin uses the session's restoreSaved choice after local play.
    await client.join(local.name,local.restoreSaved?undefined:airborne,false,true);await advance(0);
    assert.deepEqual(frames.map(f=>f.actor),[moving]);
    assert.deepEqual(calls.filter(c=>c.path==='world_join').map(c=>c.args[2]),['','']);
    assert.equal(local.restoreSaved,true);
    assert.equal(client.state().connection,'connected');
  });
}
