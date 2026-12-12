import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto as crypto} from 'node:crypto';
import {createStrawmanRoom,verifiedPost} from '../plate/strawman-room.js';
import {encodeSignal,verifySignal} from '../plate/strawman-identity.js';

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
