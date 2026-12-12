import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto as crypto} from 'node:crypto';
import {createStrawmanRoom,verifiedPost} from '../plate/strawman-room.js';
import {createRoomPredictor,projectStrawman} from '../plate/strawman-prediction.js';
import {WORLD_TOP_SPEED} from '../plate/plate-movement.js?v=void-20261202-1';
import {encodeSignal,verifySignal} from '../plate/strawman-identity.js';

import {strawmanPanel} from '../plate/strawman-panel.js';
import {IDBFactory} from 'fake-indexeddb';

const keyOptions={name:'ECDSA',namedCurve:'P-256'};
async function device(name){
  const pair=await crypto.subtle.generateKey(keyOptions,false,['sign','verify']);
  const raw=await crypto.subtle.exportKey('raw',pair.publicKey);
  return {
    id:Buffer.from(await crypto.subtle.digest('SHA-256',raw)).toString('hex'),name,publicKey:Buffer.from(raw).toString('base64'),
    async sign(fields){
      const data=new TextEncoder().encode(JSON.stringify(fields));
      return Buffer.from(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},pair.privateKey,data)).toString('base64');
    }
  };
}
test('manual signaling binds the device key, room, invite, display name, data-only description and role',async()=>{
  const owner=await device('Runner'),ticket=crypto.randomUUID();
  const description={type:'offer',sdp:'v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n'};
  const encoded=await encodeSignal(owner,owner.id,ticket,description);
  const offer=await verifySignal({crypto},encoded,'offer');
  assert.equal(offer.id,owner.id);assert.equal(offer.ticket,ticket);assert.deepEqual(offer.description,description);
  for(const [index,value] of [[3,crypto.randomUUID()],[5,'Renamed'],[6,description.sdp+'a=modified\r\n']]){
    const packet=JSON.parse(encoded);packet[index]=value;
    await assert.rejects(verifySignal({crypto},JSON.stringify(packet),'offer'),/signature/);
  }
  await assert.rejects(verifySignal({crypto},encoded,'answer'));
  const other=await device('Visitor');
  await assert.rejects(verifySignal({crypto},await encodeSignal(other,owner.id,ticket,description),'offer'),/owner/);
  await assert.rejects(verifySignal({crypto},await encodeSignal(owner,owner.id,ticket,{...description,sdp:description.sdp+'m=audio 9 RTP/AVP 0\r\n'}),'offer'));
});
function directNetwork(transfer=data=>data){
  const connections=new Map();
  class Channel{
    constructor(label){this.label=label;this.readyState='connecting';this.bufferedAmount=0;}
    send(data){queueMicrotask(()=>this.other.onmessage?.({data:transfer(data)}));}
    close(){
      if(this.readyState==='closed')return;
      this.readyState='closed';this.other?.close();this.onclose?.();
    }
  }
  return class {
    constructor(){this.id=crypto.randomUUID();this.iceGatheringState='complete';connections.set(this.id,this);}
    description(type){return {type,sdp:'v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\ns='+this.id};}
    createDataChannel(label){return this.channel=new Channel(label);}
    async createOffer(){return this.description('offer');}
    async createAnswer(){return this.description('answer');}
    async setLocalDescription(description){this.localDescription=description;}
    async setRemoteDescription(description){
      if(description.type==='offer')return;
      const guest=connections.get(description.sdp.split('s=').pop()),remote=new Channel(this.channel.label);
      this.channel.other=remote;remote.other=this.channel;guest.ondatachannel({channel:remote});
      this.channel.readyState=remote.readyState='open';this.channel.onopen();remote.onopen();
    }
    close(){connections.delete(this.id);this.channel?.close();}
  };
}
function browser(RTCPeerConnection){
  const records=new Map();
  const pins=[];
  return {RTCPeerConnection,crypto,setTimeout,clearTimeout,performance,localStorage:{
    get length(){return records.size;},key:i=>Array.from(records.keys())[i],
    getItem:key=>records.get(key)??null,setItem:(key,value)=>records.set(key,value)
  },pinStore:{async load(room){return pins.filter(p=>p.room===room);},async add(room,p){pins.push({...p,room});return p;}}};
}
test('signed room relays sparse reports, forecasts display copies only and settles without idle traffic',async t=>{
  const transport=directNetwork(),devices=await Promise.all(['Host','Runner','Watcher'].map(device));
  let now=0;
  const rooms=devices.map((_,i)=>{
    const b=browser(transport);
    b.performance={now:()=>now+12000*i};
    return createStrawmanRoom(b,b.pinStore);
  });
  const [host,runner,watcher]=rooms,id=devices[1].id;
  t.after(()=>rooms.forEach(r=>r.leave()));
  for(const i of [1,2])await host.accept(await rooms[i].answer(devices[i],await host.invite(devices[0])));
  const moved=(x,mapId='backup-strats')=>({mode:'play',mapId,actor:{x,y:10,z:4}});
  const view=room=>room.view(moved(-100)).peers?.find(p=>p.id==='strawman:'+id);
  async function publish(at,x,mapId){
    now=at;runner.view(moved(x,mapId));
    await new Promise(setImmediate);
  }
  await publish(0,0);
  await publish(750,90);
  now=1125;
  for(const room of [host,watcher]){
    assert.equal(view(room).x,135);
    assert.equal(view(room).approximate,true);
    assert.equal(room.prediction(id).fields.x.value,90);
  }
  await runner.publish('pin','Here');
  for(let i=0;i<30 && !watcher.state().pins.length;i++)await new Promise(resolve=>setTimeout(resolve,4));
  assert.equal(watcher.state().pins[0].pose.x,90);
  await publish(1500,90);
  now=1800;
  assert.equal(view(watcher).x,90);
  assert.equal(view(watcher).approximate,undefined);
  const stopped=watcher.prediction(id);
  await publish(2250,90);
  assert.deepEqual(watcher.prediction(id),stopped);
  await publish(3000,25000);
  assert.equal(watcher.prediction(id).fields.x.status,'mismatch');
  now=3300;assert.equal(view(watcher).x,25000);
  await publish(3750,25010,'other-map');
  assert.equal(view(watcher),undefined);
  assert.equal(watcher.prediction(id).fields.x.status,'unknown');
  watcher.block(id);assert.equal(watcher.prediction(id),null);
  runner.leave();await new Promise(setImmediate);
  assert.equal(host.prediction(id),null);
});
test('a stop before the second report reaches host and watcher at low and high refresh without idle traffic',async t=>{
  const devices=await Promise.all(['Host','Runner','Watcher'].map(device)),id=devices[1].id;
  for(const hz of [30,60,120,144,240]){
    let now=0;
    const reports=[];
    const transport=directNetwork(data=>{
      const packet=JSON.parse(data);
      if(packet.type==='pose' && packet.from===id)reports.push(packet);
      return data;
    });
    const rooms=devices.map((_,i)=>{
      const b=browser(transport);b.performance={now:()=>now+15000*i};
      return createStrawmanRoom(b,b.pinStore);
    });
    t.after(()=>rooms.forEach(r=>r.leave()));
    const [host,runner,watcher]=rooms;
    for(const i of [1,2])await host.accept(await rooms[i].answer(devices[i],await host.invite(devices[0])));
    const state=x=>({mode:'play',mapId:'court',tick:Math.floor(now*.12),actor:{x,y:10,z:0}});
    for(let frame=0;frame<=hz;frame++){
      now=1000*frame/hz;
      runner.view(state(Math.min(60,now/10)));
      await new Promise(setImmediate);
    }
    assert.equal(reports.length,4);
    assert.deepEqual(reports.slice(2).map(r=>r.motion),[[0,0],[0,0]],hz+' Hz');
    for(const room of [host,watcher]){
      const peer=room.view(state(0)).peers.find(p=>p.id==='strawman:'+id);
      assert.equal(peer.x,60,hz+' Hz');
      assert.equal(peer.approximate,undefined);
      assert.equal(room.prediction(id).revision,2);
    }
    for(let frame=hz+1;frame<=3*hz;frame++){
      now=1000*frame/hz;
      runner.view(state(60));
      await new Promise(setImmediate);
    }
    assert.equal(reports.length,6,'only the final settle and relay may follow');
    rooms.forEach(r=>r.leave());
  }
});

test('signed relay carries bounded turns, rejects malformed motion and never sends predictions to a late seat',async t=>{
  let now=0,corrupt=false;
  const devices=await Promise.all(['Host','Runner','Watcher','Late'].map(device)),id=devices[1].id;
  const packets=[];
  const transport=directNetwork(data=>{
    const packet=JSON.parse(data);
    if(packet.type!=='pose' || packet.from!==id)return data;
    packets.push(packet);
    return corrupt && packet.motion?JSON.stringify({...packet,motion:[999999,0]}):data;
  });
  const rooms=devices.map((_,i)=>{
    const b=browser(transport);b.performance={now:()=>now+15000*i};
    return createStrawmanRoom(b,b.pinStore);
  });
  const [host,runner,watcher,late]=rooms;
  t.after(()=>rooms.forEach(r=>r.leave()));
  const join=async i=>host.accept(await rooms[i].answer(devices[i],await host.invite(devices[0])));
  await join(1);await join(2);
  const state=(x,z)=>({mode:'play',mapId:'court',actor:{x,y:10,z}});
  const frame=(ms,x,z)=>{now=ms;runner.view(state(x,z));};
  const peer=room=>room.view(state(0,0)).peers?.find(p=>p.id==='strawman:'+id);
  frame(0,0,0);await new Promise(setImmediate);
  frame(700,90,-6);frame(750,90,0);await new Promise(setImmediate);
  frame(1450,96,45);frame(1500,90,45);
  await new Promise(setImmediate);
  now=1750;
  for(const room of [host,watcher]){
    assert.equal(peer(room).x,60);
    assert.equal(peer(room).z,45);
    assert.equal(room.prediction(id).fields.x.value,90);
  }
  await join(3);await new Promise(setImmediate);
  assert.equal(peer(late).x,90);
  assert.equal(late.prediction(id).revision,1);
  assert.deepEqual(packets.at(-1).motion,[-90,0]);
  assert.equal(packets.at(-1).sampledTick,180);
  corrupt=true;
  frame(2200,45,39);frame(2250,45,45);
  await new Promise(setImmediate);
  assert.equal(packets.at(-1).motion,undefined);
  assert.equal(watcher.prediction(id).fields.x.value,45);
  assert.notEqual(watcher.prediction(id).fields.x.provider,'velocity/1');
});

test('four invite seats relay presence, append pins and chat, and retain blocks when names change',async t=>{
  const transport=directNetwork(),devices=await Promise.all(['Host','First','Second','Third','Fifth'].map(device));
  const browsers=devices.map(()=>browser(transport)),connect=b=>createStrawmanRoom(b,b.pinStore),rooms=browsers.map(connect);
  t.after(()=>rooms.forEach(r=>r.leave()));
  const [host,guest,listener,observer]=rooms;
  const invites=await Promise.all(devices.slice(1,4).map(()=>host.invite(devices[0])));
  await assert.rejects(host.invite(),/Four seats/);
  const replies=await Promise.all(invites.map((invite,i)=>rooms[i+1].answer(devices[i+1],invite)));
  for(const reply of replies)await host.accept(reply);
  async function until(predicate){
    for(let i=0;i<100;i++){if(predicate())return;await new Promise(resolve=>setTimeout(resolve,5));}
    assert.fail('Timed out waiting for peer delivery.');
  }
  await until(()=>rooms.slice(0,4).every(room=>room.state().members.length===4));
  for(const room of rooms.slice(0,4))assert.equal(room.state().members.length,4);
  await assert.rejects(host.accept(replies[0]),/unused/);
  const scene={mode:'play',mapId:'backup-strats',actor:{x:132,y:10,z:9}};
  guest.view(scene);await guest.publish('chat','Courtyard ready');await guest.publish('pin','Start point');
  await until(()=>rooms.slice(0,4).every(room=>room.state().pins.length===1));
  for(const room of rooms.slice(0,4)){
    assert.equal(room.state().transcript[0].author.id,devices[1].id);
    assert.equal(room.state().pins[0].text,'Start point');
    assert.equal(room.view(scene).markers[0].x,132);
  }
  assert.ok(listener.view(scene).peers.some(p=>p.name==='First'));
  const original=host.state().pins[0];
  assert.ok(await verifiedPost(browsers[0],devices[0].id,original.author,original));
  assert.equal(await verifiedPost(browsers[0],devices[2].id,original.author,original),null);
  assert.equal(await verifiedPost(browsers[0],devices[0].id,original.author,{...original,text:'Changed'}),null);
  assert.equal(await verifiedPost(browsers[0],devices[0].id,{...original.author,name:'Different'},original),null);
  listener.block(devices[1].id);await guest.publish('chat','Next gate');
  await until(()=>observer.state().transcript.length===2);
  assert.equal(listener.state().transcript.length,0);assert.equal(listener.state().pins.length,0);
  assert.equal(observer.state().transcript.length,2);
  assert.ok(!listener.view(scene).peers.some(p=>p.name==='First'));
  host.block(devices[1].id);guest.leave();
  const retry=await host.invite(),renamed={...devices[1],name:'New Name'};
  await assert.rejects(host.accept(await guest.answer(renamed,retry)),/blocked/);
  host.leave();guest.leave();
  const restart=connect(browsers[0]);rooms.push(restart);
  const fresh=await restart.invite(devices[0]);
  await assert.rejects(restart.accept(await guest.answer(renamed,fresh)),/blocked/);
  const returning=connect(browsers[3]);rooms.push(returning);
  assert.equal(observer.state().pins.length,1);
  const joined=await returning.answer(devices[3],await restart.invite());
  await restart.accept(joined);
  assert.equal(returning.state().pins[0].text,'Start point');
});

test('a pin uses the latest local position between room reports, with the current interior and no extra pose traffic',async t=>{
  const devices=await Promise.all(['Owner','Runner'].map(device)),sent=[];
  const net=directNetwork(data=>{const packet=JSON.parse(data);if(packet.type==='pose')sent.push(packet);return data;});
  let now=0;
  const [host,guest]=devices.map(()=>{
    const b=browser(net);b.performance={now:()=>now};return createStrawmanRoom(b,b.pinStore);
  });
  t.after(()=>{guest.leave();host.leave();});
  await host.accept(await guest.answer(devices[1],await host.invite(devices[0])));
  const scene={mode:'play',mapId:'court',actor:{x:0,y:10,z:1}};
  guest.view(scene);await new Promise(setImmediate);
  now=120;scene.actor.x=94.8;scene.actor.z=-21.4;
  guest.view(scene,'court/gate');
  // A caller can reuse the same actor object between redraws.
  scene.actor.x=999;
  const posting=guest.publish('pin','Gate');
  now=210;guest.view(scene,'court/next');
  await posting;
  for(let n=0;n<100 && !guest.state().pins.length;n++)await new Promise(resolve=>setTimeout(resolve,4));
  assert.equal(sent.length,1);
  assert.equal(host.prediction(devices[1].id).fields.x.value,0);
  for(const r of [host,guest]){
    const pin=r.state().pins[0];
    assert.deepEqual(pin.pose,{map:'court/gate',x:95,y:10,z:-21});
    assert.ok(await verifiedPost({crypto},devices[0].id,pin.author,pin));
  }
});

test('an unmounted, demo or invalid pose cannot reuse a previous pin location',async t=>{
  const d=await device('Owner'),b=browser(directNetwork());
  let now=0;b.performance={now:()=>now};
  const room=createStrawmanRoom(b,b.pinStore);
  t.after(()=>room.leave());
  await room.invite(d);
  const scene={mode:'play',mapId:'court',actor:{x:20,y:10,z:40}};
  room.view(scene);
  for(const [s,scope] of [[scene,null],[{...scene,mode:'title'},'court'],[{...scene,actor:{...scene.actor,x:NaN}},'court']]){
    now+=60;room.view(s,scope);
    await assert.rejects(room.publish('pin','Stale'),/standing/);
  }
  now+=60;room.view(scene);await room.publish('pin','Valid');
  assert.equal(room.state().pins.length,1);
  room.leave();await room.invite(d);
  await assert.rejects(room.publish('pin','Before first view'),/standing/);
});

test('a signed post still awaiting completion belongs only to the room session that requested it',async t=>{
  const [one,two,guest]=await Promise.all(['First','Next','Guest'].map(device));
  const events=[],net=directNetwork(data=>{if(JSON.parse(data).type==='event')events.push(data);return data;});
  const rooms=[one,two,guest].map(()=>{const b=browser(net);return createStrawmanRoom(b,b.pinStore);});
  t.after(()=>rooms.forEach(r=>r.leave()));
  const [first,next,visitor]=rooms;
  await first.accept(await visitor.answer(guest,await first.invite(one)));
  const before=guest.sign,gate=Promise.withResolvers();
  guest.sign=async fields=>{await gate.promise;return before(fields);};
  const pending=visitor.publish('chat','First room only');
  guest.sign=before;visitor.leave();
  await next.accept(await visitor.answer(guest,await next.invite(two)));
  gate.resolve();
  await assert.rejects(pending,/closed/);
  await new Promise(setImmediate);
  assert.equal(events.length,0);
  assert.equal(next.state().transcript.length,0);
});
test('closing the room while a pin is being saved cannot insert it into a later room',{timeout:3000},async t=>{
  const [one,two,guest]=await Promise.all(['One','Two','Guest'].map(device));
  const net=directNetwork(),writing=Promise.withResolvers(),finish=Promise.withResolvers();
  const rooms=[one,two,guest].map((d,i)=>{
    const b=browser(net);
    if(i===2)b.pinStore.add=async (room,pin)=>{writing.resolve();await finish.promise;return {...pin,room};};
    return createStrawmanRoom(b,b.pinStore);
  });
  t.after(()=>{finish.resolve();rooms.forEach(r=>r.leave());});
  const [first,next,visitor]=rooms;
  await first.accept(await visitor.answer(guest,await first.invite(one)));
  first.view({mode:'play',mapId:'court',actor:{x:10,y:10,z:10}});
  await first.publish('pin','First room only');
  await writing.promise;
  visitor.leave();await next.accept(await visitor.answer(guest,await next.invite(two)));
  finish.resolve();await new Promise(setImmediate);
  assert.equal(visitor.state().room,two.id);
  assert.equal(visitor.state().pins.length,0);
});

// Only value and click bookkeeping. No browser, real clipboard or profile.
function controls(seat){
  const nodes=[],copied=[];
  let refresh;
  const panel={...seat.local,crypto,indexedDB:new IDBFactory(),setTimeout(fn){refresh=fn;},
    navigator:{clipboard:{async writeText(text){copied.push(text);}}},
    document:{cookie:'wf-guest-name=Guest',createElement(tag){
      const node={tag,isConnected:true,value:'',append(){},replaceChildren(){},setAttribute(){}};
      nodes.push(node);return node;
    }}};
  strawmanPanel(seat.room,panel);
  return {click:text=>nodes.find(n=>n.textContent===text).onclick(),copied,
    has:text=>nodes.some(n=>n.textContent===text),refresh:()=>refresh(),
    input:length=>nodes.find(n=>n.tag==='input' && n.maxLength===length),
    disabled:text=>nodes.find(n=>n.textContent===text).disabled,
    incoming:nodes.find(n=>n.tag==='textarea' && !n.readOnly)};
}

// Hold a single asynchronous boundary. Restore the original method before
// opening the next room, so later sessions always take the ordinary path.
function delayOnce(target,method,{after=false}={}){
  const entered=Promise.withResolvers(),release=Promise.withResolvers();
  const original=target[method];
  target[method]=async function(...args){
    target[method]=original;
    const value=after?await original.apply(this,args):undefined;
    entered.resolve();await release.promise;
    return after?value:original.apply(this,args);
  };
  return {ready:entered.promise,finish:release.resolve};
}
function waitDelivery(){return new Promise(setImmediate);}
const roomScene=(x,mapId='court')=>({mode:'play',mapId,actor:{x,y:10,z:4}});
async function transitionSeats(t,count=2){
  const packets=[],net=directNetwork(data=>{packets.push(JSON.parse(data));return data;});
  const people=await Promise.all(['Owner','Guest','Friend','Fourth'].slice(0,count).map(device));
  const seats=people.map(user=>{
    const pcs=[];
    const local=browser(class extends net{constructor(){super();pcs.push(this);}});
    const subtle=crypto.subtle;
    local.crypto={randomUUID:()=>crypto.randomUUID(),subtle:{
      digest:(...a)=>subtle.digest(...a),importKey:(...a)=>subtle.importKey(...a),verify:(...a)=>subtle.verify(...a)
    }};
    let now=0;
    local.performance={now:()=>now};
    const room=createStrawmanRoom(local,local.pinStore);
    return {user,room,pcs,local,move:(x,time=0,scope='court')=>{now=time;return room.view(roomScene(x,scope));}};
  });
  t.after(()=>seats.forEach(s=>s.room.leave()));
  async function join(host,guest){
    const offer=await host.room.invite(host.user);
    await host.room.accept(await guest.room.answer(guest.user,offer));
    await waitDelivery();
  }
  return {seats,packets,join};
}

test('an older position after exit cannot revive a player at the host, watcher or next admission',async t=>{
  const {seats:[a,b,c,d],packets,join}=await transitionSeats(t,4);
  await join(a,b);await join(a,c);
  const actor=b.user.id;
  b.move(37,0);b.move(88,750);b.move(0,1500,null);await waitDelivery();
  const reports=packets.filter(p=>p.type==='pose' && p.from===actor);
  const past=reports.find(p=>p.pose?.x===88);
  assert.equal(past.sampledTick,90);
  assert.equal(reports.at(-1).pose,null);
  assert.equal(reports.at(-1).sampledTick,180);
  for(const s of [a,c])assert.equal(s.room.prediction(actor),null);
  // Exercise both directions independently, including a delayed relay copy.
  a.pcs[0].channel.other.send(JSON.stringify(past));
  a.pcs[1].channel.send(JSON.stringify(past));
  await waitDelivery();await join(a,d);
  const seen=s=>s.move(0,1600).peers?.find(p=>p.id==='strawman:'+actor)?.x;
  assert.deepEqual([a,c,d].map(seen),[undefined,undefined,undefined]);
  for(const s of [a,c,d])assert.equal(s.room.prediction(actor),null);
  b.room.leave();await waitDelivery();await join(a,b);
  b.move(42,2000);await waitDelivery();
  assert.deepEqual([a,c,d].map(seen),[42,42,42]);
});

test('a congested roster broadcast cannot restore a departed seat at surviving guests',async t=>{
  const {seats:[a,b,c,d],join}=await transitionSeats(t,4);
  await join(a,b);await join(a,c);
  b.move(37);await waitDelivery();
  assert.equal(c.move(0).peers[0].x,37);await waitDelivery();
  a.pcs[0].channel.bufferedAmount=131073;
  await join(a,d);
  const names=s=>s.room.state().members.map(m=>m.name);
  assert.equal(b.room.state().joined,false);
  const survivors=[a,c,d],expected=survivors.map(s=>s.user.name);
  assert.deepEqual(survivors.map(names),survivors.map(()=>expected));
  for(const s of survivors){
    assert.equal(s.room.prediction(b.user.id),null);
    assert.ok(!s.move(0).peers?.some(p=>p.id==='strawman:'+b.user.id));
  }
  b.room.leave();b.user.name='Returned';await join(a,b);
  for(const s of [a,b,c,d])assert.deepEqual(names(s),[...expected,'Returned']);
});

for(const delay of [4,17]){
  test('a new seat sees the settled host after returning to the last broadcast position in '+delay+'ms',async t=>{
    const {seats:[a,b,c],packets,join}=await transitionSeats(t,3);
    let now=0;
    for(const [i,s] of [a,b,c].entries())s.local.performance.now=()=>now+i*11000;
    const frame=async(time,x)=>{now=time;a.move(x);await waitDelivery();};
    const seen=s=>s.move(0).peers.find(p=>p.id==='strawman:'+a.user.id).x;
    const reports=()=>packets.filter(p=>p.type==='pose' && p.from===a.user.id);
    await join(a,b);
    await frame(0,10);await frame(500,11);await join(a,c);
    assert.deepEqual([b,c].map(seen),[10,11]);
    await frame(500+delay,10);await frame(1300,10);await frame(2200,10);
    const count=reports().length;
    await frame(3100,10);
    assert.deepEqual([b,c].map(seen),[10,10]);
    assert.equal(reports().length,count);
  });
}

test('a same-tick admission cannot consume the final stop report while a forecast is active',async t=>{
  const {seats:[a,b,c],packets,join}=await transitionSeats(t,3);
  await join(a,b);
  a.move(0,0);await waitDelivery();
  b.move(0,750);c.move(0,750);
  a.move(21,700);a.move(24,750);await waitDelivery();
  await join(a,c);
  const reports=()=>packets.filter(p=>p.type==='pose' && p.from===a.user.id);
  assert.deepEqual(reports().at(-1).motion,[45,0]);
  a.move(24,754);a.move(24,1600);a.move(24,2400);await waitDelivery();
  const seen=s=>s.move(0,2400).peers.find(p=>p.id==='strawman:'+a.user.id);
  assert.deepEqual([b,c].map(s=>seen(s).x),[24,24]);
  assert.deepEqual(reports().map(p=>p.sampledTick),[0,90,90,90,90,192,192]);
});

for(const action of ['Create invitation','Answer invitation']){
  test(action+' cannot revive a room after page hide during identity unlock',async t=>{
    const {seats:[a,b],packets}=await transitionSeats(t);
    const panel=controls(b);
    if(action==='Answer invitation')panel.incoming.value=await a.room.invite(a.user);
    const started=panel.click(action);
    b.room.leave();
    const closed=structuredClone(b.room.state());
    await started;
    assert.deepEqual(b.room.state(),closed);
    assert.equal(b.pcs.length,0);
    assert.equal(packets.length,0);
  });
}

test('leave while verifying an offer cannot reserve a seat or produce a reply',async t=>{
  const {seats:[a,b],packets}=await transitionSeats(t);
  const code=await a.room.invite(a.user);
  const gate=delayOnce(b.local.crypto.subtle,'verify',{after:true});
  const answer=b.room.answer(b.user,code);
  await gate.ready;b.room.leave();
  const before=b.room.version;
  gate.finish();
  await assert.rejects(answer,/closed/);
  assert.equal(b.room.version,before);
  assert.equal(b.room.active,false);
  assert.equal(b.pcs.length,0);
  assert.equal(b.room.state().output,'');
  assert.equal(packets.length,0);
});

test('a replaced outgoing code cannot be copied between panel refreshes',async t=>{
  const {seats:[a]}=await transitionSeats(t);
  const old=await a.room.invite(a.user),panel=controls(a);
  a.room.cancel(JSON.parse(old)[3]);
  const current=await a.room.invite();
  await panel.click('Copy outgoing code');
  assert.equal(panel.copied.length,0);
  await panel.click('Copy outgoing code');
  assert.deepEqual(panel.copied,[current]);
});

test('only the matching cancelled, consumed or failed ticket retires the displayed code',async t=>{
  const {seats:[a,b]}=await transitionSeats(t);
  const first=await a.room.invite(a.user),second=await a.room.invite();
  a.room.cancel(JSON.parse(first)[3]);
  assert.equal(a.room.state().output,second);
  a.room.cancel(JSON.parse(second)[3]);
  assert.equal(a.room.state().output,'');
  const code=await a.room.invite(),reply=await b.room.answer(b.user,code);
  assert.equal(b.room.state().output,reply);
  const newer=await a.room.invite();
  await a.room.accept(reply);
  assert.equal(a.room.state().output,newer);
  assert.equal(b.room.state().output,'');
  const pc=a.pcs.at(-1);
  pc.connectionState='failed';pc.onconnectionstatechange();
  assert.equal(a.room.state().output,'');
  assert.equal(a.room.state().members.length,2);
  assert.equal(a.room.state().pending.length,0);
});

test('cancelling offer creation stops discovery and signing without replacing a newer output',async t=>{
  const {seats:[a],packets}=await transitionSeats(t);
  const gate=delayOnce(a.local.RTCPeerConnection.prototype,'createOffer',{after:true});
  const pending=a.room.invite(a.user);
  await gate.ready;
  const pc=a.pcs[0],calls=[];
  pc.setLocalDescription=async d=>{calls.push('gather');pc.localDescription=d;};
  a.room.cancel(a.room.state().pending[0]);
  await a.room.invite();
  const before=structuredClone(a.room.state()),sign=a.user.sign;
  a.user.sign=async fields=>{calls.push('sign');return sign(fields);};
  gate.finish();await assert.rejects(pending,/closed/);
  assert.deepEqual(calls,[]);
  assert.deepEqual(a.room.state(),before);
  assert.equal(packets.length,0);
});

test('an answer superseded by a rejoin on the same ticket cannot continue discovery',async t=>{
  const {seats:[a,b],packets}=await transitionSeats(t);
  const code=await a.room.invite(a.user);
  const gate=delayOnce(b.local.RTCPeerConnection.prototype,'setRemoteDescription',{after:true});
  const old=b.room.answer(b.user,code);
  await gate.ready;
  const pc=b.pcs[0],calls=[];
  pc.createAnswer=async()=>{calls.push('answer');return pc.description('answer');};
  b.room.leave();
  await a.room.accept(await b.room.answer(b.user,code));
  await waitDelivery();
  const before=structuredClone(b.room.state()),sent=packets.length;
  gate.finish();await assert.rejects(old,/closed/);
  assert.deepEqual(calls,[]);
  assert.deepEqual(b.room.state(),before);
  assert.equal(b.room.state().members.length,2);
  assert.equal(packets.length,sent);
});

for(const role of ['host','guest']){
  test('old admission cannot overwrite a new '+role+' session, its pose, pins or seats',async t=>{
    const {seats:[a,b,c],join,packets}=await transitionSeats(t,4);
    const offer=await a.room.invite(a.user),reply=await b.room.answer(b.user,offer);
    const gate=delayOnce(a.pcs[0],'setRemoteDescription',{after:true});
    const admission=a.room.accept(reply);
    await gate.ready;await waitDelivery();a.room.leave();
    if(role==='host')await join(a,c);else await join(c,a);
    a.move(14);c.move(72);
    await waitDelivery();
    const latest=a.move(65,60);
    assert.deepEqual(latest.peers.map(p=>p.x),[72]);
    if(role==='host')await a.room.invite();
    const before=structuredClone(a.room.state()),sent=packets.length;
    gate.finish();await assert.rejects(admission,/closed/);
    await waitDelivery();
    assert.deepEqual(a.room.state(),before);
    assert.equal(packets.length,sent);
    assert.equal(before.members.length,2);
    assert.equal(before.pending.length,role==='host'?1:0);
    assert.equal(before.room,role==='host'?a.user.id:c.user.id);
    assert.deepEqual(a.move(65,60).peers.map(p=>p.x),[72]);
    await a.room.publish('pin','Latest');
    for(let i=0;i<100 && !a.room.state().pins.length;i++)await new Promise(resolve=>setTimeout(resolve,3));
    assert.deepEqual(a.room.state().pins.map(p=>p.pose.x),[65]);
    assert.deepEqual(a.move(65,60).markers.map(p=>p.x),[65]);
  });
}

test('a four-seat shutdown sends no partial rosters and releases all seats',async t=>{
  const {seats,join}=await transitionSeats(t,4);
  const [a,b,c,d]=seats;
  for(const g of [b,c,d])await join(a,g);
  assert.ok(seats.every(s=>s.room.state().members.length===4));
  const sent=[];
  for(const pc of a.pcs){
    const send=pc.channel.send.bind(pc.channel);
    pc.channel.send=data=>{sent.push(JSON.parse(data).type);send(data);};
  }
  a.room.leave();await waitDelivery();
  assert.deepEqual(sent,[]);
  assert.ok(seats.every(s=>!s.room.state().joined && !s.room.state().members.length));
  assert.ok(seats.every(s=>!s.room.state().pending.length && !s.room.state().output));
});

for(const boundary of ['empty read','last pin verification']){
  test('a previous host history '+boundary+' cannot change a replacement room',async t=>{
    const {seats:[a,b],packets,join}=await transitionSeats(t);
    if(boundary==='last pin verification'){
      await a.room.invite(a.user);a.move(45);
      await a.room.publish('pin','Earlier room');a.room.leave();
    }
    const gate=boundary==='empty read'
      ?delayOnce(a.local.pinStore,'load',{after:true}):delayOnce(a.local.crypto.subtle,'verify',{after:true});
    const old=a.room.invite(a.user);
    await gate.ready;
    const pc=a.pcs.at(-1),create=pc.createDataChannel.bind(pc);
    let opened=0;
    pc.createDataChannel=label=>{opened++;return create(label);};
    a.room.leave();await join(b,a);
    b.move(80);await waitDelivery();a.move(20);await waitDelivery();
    const before=structuredClone(a.room.state()),sent=packets.length;
    gate.finish();await assert.rejects(old,/closed/);
    assert.equal(opened,0);
    assert.deepEqual(a.room.state(),before);
    assert.equal(packets.length,sent);
    const view=a.move(20,20);
    assert.deepEqual(view.peers.map(p=>p.x),[80]);
    assert.equal(view.markers.length,0);
  });
}

test('a guest losing the route during a history read ignores its late pins until a fresh join',async t=>{
  const {seats:[a,b],packets}=await transitionSeats(t);
  const code=await a.room.invite(a.user);
  a.move(76);await a.room.publish('pin','Saved');
  const entry=a.room.state().pins[0];
  b.local.pinStore.load=async()=>[entry];
  const gate=delayOnce(b.local.pinStore,'load',{after:true});
  const old=b.room.answer(b.user,code);
  await gate.ready;
  const pc=b.pcs[0];
  pc.connectionState='failed';pc.onconnectionstatechange();
  const before=structuredClone(b.room.state());
  gate.finish();await assert.rejects(old,/closed/);
  assert.equal(b.room.state().pins.length,0);
  assert.equal(b.move(18).markers?.length??0,0);
  assert.deepEqual(b.room.state(),before);
  assert.equal(packets.length,0);
  b.room.leave();
  await a.room.accept(await b.room.answer(b.user,code));await waitDelivery();
  assert.deepEqual(b.move(25).markers.map(p=>p.x),[76]);
  assert.equal(b.room.state().members.length,2);
});

for(const scope of ['court/inside',null]){
  test('admission uses the latest measured host frame with scope '+scope,async t=>{
    const {seats:[a,b],packets}=await transitionSeats(t);
    const code=await a.room.invite(a.user);
    a.move(34);a.move(94,60,scope);
    await a.room.accept(await b.room.answer(b.user,code));await waitDelivery();
    const poses=packets.filter(p=>p.type==='pose' && p.from===a.user.id);
    assert.deepEqual(poses.map(p=>p.pose),scope?[{map:scope,x:94,y:10,z:4}]:[]);
    assert.equal(b.move(25).peers?.length??0,0);
    if(scope){
      assert.equal(poses[0].sampledTick,7);
      assert.equal(poses[0].motion,undefined);
      assert.deepEqual(b.move(25,0,scope).peers.map(p=>p.x),[94]);
    }
  });
}

test('editing the invitation during unlock needs a fresh click for the replacement code',async t=>{
  const {seats:[a,b,c],packets}=await transitionSeats(t,4);
  const ui=controls(b);
  const intended=await a.room.invite(a.user),replacement=await c.room.invite(c.user);
  ui.incoming.value=intended;
  const first=ui.click('Answer invitation');
  ui.incoming.value=replacement;await first;
  assert.equal(b.room.active,false);
  assert.equal(b.pcs.length,0);
  assert.equal(ui.incoming.value,replacement);
  assert.equal(packets.length,0);
  await ui.click('Answer invitation');
  assert.equal(b.room.state().room,c.user.id);
  assert.equal(b.room.state().pending.length,1);
  assert.equal(ui.incoming.value,'');
});

test('Leave interrupts the panel while a second host offer is pending',async t=>{
  const {seats:[a],packets}=await transitionSeats(t);
  await a.room.invite(a.user);
  const ui=controls(a);
  const gate=delayOnce(a.local.RTCPeerConnection.prototype,'createOffer',{after:true});
  const offer=ui.click('Create invitation');
  await gate.ready;
  await ui.click('Leave room');
  const left=a.room.state();
  gate.finish();await offer;
  assert.equal(left.room,null);
  assert.equal(left.pending.length,0);
  assert.equal(left.output,'');
  assert.deepEqual(a.room.state(),left);
  assert.equal(packets.length,0);
});

test('admission finishing in the panel preserves a new incoming guest reply',async t=>{
  const {seats:[a,b,c]}=await transitionSeats(t,4);
  const one=await b.room.answer(b.user,await a.room.invite(a.user));
  const two=await c.room.answer(c.user,await a.room.invite());
  const ui=controls(a);
  const gate=delayOnce(a.local.crypto.subtle,'verify',{after:true});
  ui.incoming.value=one;
  const first=ui.click('Admit guest reply');
  await gate.ready;ui.incoming.value=two;gate.finish();
  await first;
  assert.equal(ui.incoming.value,two);
  assert.equal(a.room.state().members.length,2);
  await ui.click('Admit guest reply');
  assert.equal(a.room.state().members.length,3);
  assert.equal(ui.incoming.value,'');
});

test('same-tick host transfer does not attach motion from the previous map',async t=>{
  const {seats:[a,b,c],packets,join}=await transitionSeats(t,4);
  await join(a,b);
  a.move(0);a.move(20,700);a.move(24,750);a.move(80,751,'court/other');
  await waitDelivery();
  assert.deepEqual(packets.at(-1).motion,[60,0]);
  packets.length=0;
  await join(a,c);
  const poses=packets.filter(p=>p.type==='pose' && p.from===a.user.id);
  assert.equal(poses.length,1);
  assert.equal(poses[0].motion,undefined);
  assert.equal(poses[0].pose.map,'court/other');
  assert.equal(poses[0].pose.x,80);
});

test('a cancelled reservation is silent but a departing live seat updates both survivors',async t=>{
  const {seats:[a,b,c,d],packets,join}=await transitionSeats(t,4);
  await join(a,b);await join(a,c);
  const code=await a.room.invite();
  packets.length=0;
  a.room.cancel(JSON.parse(code)[3]);await waitDelivery();
  assert.equal(packets.length,0);
  await join(a,d);
  assert.equal(c.room.state().members.length,4);
  b.move(134);await waitDelivery();
  assert.ok(c.move(15).peers.some(p=>p.x===134));await waitDelivery();
  packets.length=0;
  b.room.leave();await waitDelivery();
  assert.deepEqual(packets.map(p=>[p.type,p.members.length]),[['roster',3],['roster',3]]);
  for(const s of [a,c,d]){
    assert.equal(s.room.state().members.length,3);
    assert.equal(s.room.prediction(b.user.id),null);
    assert.ok(!s.move(15).peers?.some(p=>p.x===134));
  }
});

test('a panel cancellation releases only its ticket while another offer is gathering',async t=>{
  const {seats:[a]}=await transitionSeats(t);
  const first=await a.room.invite(a.user),ticket=JSON.parse(first)[3];
  const ui=controls(a),gate=delayOnce(a.local.RTCPeerConnection.prototype,'createOffer',{after:true});
  const pending=ui.click('Create invitation');
  await gate.ready;
  await ui.click('Cancel invitation '+ticket.slice(0,8));
  const active=a.room.state();
  const gathering=ui.disabled('Create invitation');
  gate.finish();await pending;
  assert.ok(gathering,'the other reservation is still gathering');
  assert.equal(ui.disabled('Create invitation'),false);
  assert.equal(active.pending.length,1);
  assert.ok(!active.pending.includes(ticket));
  assert.equal(active.output,'');
  assert.equal(JSON.parse(a.room.state().output)[3],active.pending[0]);
});

test('a new host reservation is cancellable before its offer is ready',async t=>{
  const {seats:[a]}=await transitionSeats(t);
  const first=await a.room.invite(a.user),ticket=JSON.parse(first)[3];
  const ui=controls(a),gate=delayOnce(a.local.RTCPeerConnection.prototype,'createOffer',{after:true});
  const pending=ui.click('Create invitation');
  await gate.ready;
  const second=a.room.state().pending.find(id=>id!==ticket);
  ui.refresh();
  const label='Cancel invitation '+second.slice(0,8);
  const visible=ui.has(label);
  if(visible)await ui.click(label);
  const canInvite=!ui.disabled('Create invitation');
  gate.finish();await pending;
  assert.ok(visible);
  assert.ok(canInvite,'cancelling the active reservation releases its button immediately');
  assert.deepEqual(a.room.state().pending,[ticket]);
  assert.equal(a.room.state().output,first);
  assert.equal(a.room.state().note,'Invitation cancelled.');
});

for(const [label,length,kind] of [['Send room message',400,'transcript'],['Place pin at current position',60,'pins']]){
  test(label+' keeps an edited draft while signing the original text',async t=>{
    const {seats:[a]}=await transitionSeats(t);
    await a.room.invite(a.user);a.move(20);
    const ui=controls(a),field=ui.input(length),gate=delayOnce(a.user,'sign');
    field.value='Original';
    const posted=ui.click(label);
    await gate.ready;
    field.value='Next draft';
    gate.finish();await posted;
    assert.deepEqual(a.room.state()[kind].map(p=>p.text),['Original']);
    assert.equal(field.value,'Next draft');
    await ui.click(label);
    assert.deepEqual(a.room.state()[kind].map(p=>p.text),['Original','Next draft']);
    assert.equal(field.value,'');
  });
}

test('cancelling an unused invitation cannot re-enable a message still being signed',async t=>{
  const {seats:[a]}=await transitionSeats(t);
  const ticket=JSON.parse(await a.room.invite(a.user))[3];
  const ui=controls(a),gate=delayOnce(a.user,'sign'),send='Send room message';
  ui.input(400).value='Single delivery';
  const posted=ui.click(send);
  await gate.ready;
  await ui.click('Cancel invitation '+ticket.slice(0,8));
  const disabled=ui.disabled(send);
  if(!disabled)await ui.click(send);
  gate.finish();await posted;
  assert.deepEqual(a.room.state().pending,[]);
  assert.deepEqual(a.room.state().transcript.map(e=>e.text),['Single delivery']);
  assert.equal(disabled,true);
  assert.equal(ui.disabled(send),false);
});

for(const boundary of ['transfer','gap','relocation']){
  test('display timing starts with the current observations after a '+boundary,async t=>{
    const {seats:[a,b],packets,join}=await transitionSeats(t);
    await join(a,b);
    const actor=a.user.id;
    async function report(ms,x,delay=0,scope='court'){
      b.move(0,ms+delay,scope);a.move(x,ms,scope);
      await waitDelivery();
      const report=packets.findLast(p=>p.type==='pose' && p.from===actor);
      assert.equal(report.pose.x,x);
      return report;
    }
    await report(0,0);await report(750,90);
    const scope=boundary==='transfer'?'court/inside':'court';
    const start=boundary==='gap'?3000:1500;
    const origin=boundary==='relocation'?9000000:100;
    const fresh=createRoomPredictor({actor,horizon:90,rate:Math.ceil(WORLD_TOP_SPEED/48),limit:10000000});
    for(const [ms,x] of [[start,origin],[start+800,origin+96],[start+1590,origin+126]]){
      const {pose,sampledTick,motion}=await report(ms,x,500,scope);
      const receive=Math.floor((ms+500)*120/1000);
      fresh.observe(sampledTick,pose,motion,receive);
      const before=b.room.prediction(actor);
      assert.equal(before.fields.x.value,x);
      for(const extra of [0,125,375]){
        const seen=b.move(0,ms+500+extra,scope).peers.find(p=>p.name===a.user.name);
        const expected=fresh.at(sampledTick+extra*120/1000);
        assert.deepEqual([seen.x,seen.z],[expected.x,expected.z]);
      }
      assert.deepEqual(b.room.prediction(actor),before,'drawing never trains the track');
    }
  });
}

test('the room retires stale delivery offsets on irregular reports but keeps recent delay',async t=>{
  const {seats:[a,b],join}=await transitionSeats(t);
  await join(a,b);
  const times=[0,750,1525,2300,3100,3850,4750,5500,6310,7200,8050,8850,9730,10500];
  for(const [i,ms] of times.entries()){
    const receive=ms+(i?1000:0);
    b.move(0,receive);a.move(70*i,ms);await waitDelivery();
    const measured=b.room.prediction(a.user.id);
    const expected=projectStrawman(measured,measured.fields.x.tick+(i<12?90:0));
    assert.equal(b.move(0,receive).peers[0].x,expected.x,'observation '+i);
    assert.equal(measured.fields.x.value,70*i);
  }
});

for(const scope of ['court/annex',null]){
  test('a same-tick '+(scope?'transfer':'exit')+' after admission replaces the old scope even without further movement',async t=>{
    const {seats:[a,b,c],packets,join}=await transitionSeats(t,3);
    await join(a,b);
    const actor=a.user.id;
    a.move(0,0);a.move(22,750);await waitDelivery();
    await join(a,c);
    // Opening the channel makes the next report due immediately. It can
    // still share the 120 Hz timestamp of the original position.
    a.move(123,754,scope);a.move(123,1600,scope);a.move(123,2400,scope);
    await waitDelivery();
    const frames=packets.filter(p=>p.type==='pose' && p.from===actor);
    assert.deepEqual(frames.slice(-4).map(p=>[p.sampledTick,p.pose?.map??null]),
      [[90,'court'],[90,'court'],[90,scope],[90,scope]]);
    for(const seat of [b,c]){
      const seen=map=>seat.move(0,2500,map).peers?.find(p=>p.name===a.user.name);
      assert.equal(seen('court'),undefined);
      if(!scope){assert.equal(seat.room.prediction(actor),null);continue;}
      assert.equal(seen(scope).x,123);
      const measured=seat.room.prediction(actor);
      assert.equal(measured.fields.x.status,'unknown');
      assert.equal(measured.fields.x.value,123);
    }
    if(scope){
      const before=b.room.prediction(actor),last=frames.at(-1);
      // Same-space duplicates and older transfers still cannot mutate it.
      for(const [sampledTick,map] of [[90,scope],[89,'court']]){
        a.pcs[0].channel.send(JSON.stringify({...last,sampledTick,pose:{...last.pose,x:999,map}}));
      }
      await waitDelivery();
      assert.deepEqual(b.room.prediction(actor),before);
    }
  });
}
