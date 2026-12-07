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
function directNetwork(){
  const connections=new Map();
  class Channel{
    constructor(label){this.label=label;this.readyState='connecting';this.bufferedAmount=0;}
    send(data){queueMicrotask(()=>this.other.onmessage?.({data}));}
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
