import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto as crypto} from 'node:crypto';
import {createNearbyPeers} from '../plate/nearby-peers.js';

// This fixture leaves the real nearby state machine and its poll scheduling
// intact. It controls only the signaling responses, RTC events and clock.
function fixture(t,{initiator=true,request=async()=>({ok:true})}={}){
  const signals=[],pcs=[],packets=[];
  let now=0,tick;
  const anchor=[0,300].map(x=>({pose:{x,y:0,z:0,vy:0,steps:0},component:{speed:24,jump:30,gravity:5}}));
  const base={id:crypto.randomUUID(),peer:'seat-B',name:'B',kind:'race',turns:true,rtcEpoch:0,initiator,anchor};
  class Transport{
    constructor(){this.iceGatheringState='complete';this.connectionState='new';pcs.push(this);}
    createDataChannel(label){
      return this.channel={label,readyState:'connecting',bufferedAmount:0,
        send(data){packets.push(JSON.parse(data));},close(){this.readyState='closed';}};
    }
    async createOffer(){return {type:'offer',sdp:'offer-'+pcs.length};}
    async createAnswer(){return {type:'answer',sdp:'answer-'+pcs.length};}
    async setLocalDescription(description){this.localDescription=description;}
    async setRemoteDescription(description){
      if(description.type==='offer')return;
      this.connectionState='connected';this.channel.readyState='open';this.channel.onopen();
    }
    close(){this.connectionState='closed';}
  }
  const browser={crypto,performance:{now:()=>now},RTCPeerConnection:Transport,
    setTimeout,clearTimeout,setInterval(fn){tick=fn;return 1;},clearInterval(){tick=undefined;}};
  const peer=createNearbyPeers(browser,async message=>{signals.push({...message});return request(message);});
  t.after(()=>peer.reset());
  const flush=()=>new Promise(setImmediate);
  async function poll(phase,rtcEpoch=0){
    peer.observe({peers:[],links:[{...base,phase,rtcEpoch,description:phase}]});
    await flush();
  }
  async function open(){
    await poll('accepted');await poll('answer');
    assert.ok(peer.position());
  }
  return {peer,pcs,open,signals,packets,poll,flush,
    time(value){now=value;},step(value){now=value;tick();},
    receive(data){pcs.at(-1).channel.onmessage({data:JSON.stringify(data)});}};
}

for(const op of ['offer','answer','open']){
  test('a transient '+op+' failure retries the same race signal once on later polls',async t=>{
    let attempts=0;
    const f=fixture(t,{initiator:op!=='answer',request:async m=>{
      if(m.op===op && ++attempts===1)throw Object.assign(Error('temporary'),{status:503});
      return {ok:true};
    }});
    const phase=op==='offer'?'accepted':op==='answer'?'offer':'answer';
    if(op==='open')await f.open();
    else await f.poll(phase);
    f.time(300);await f.poll(phase);
    assert.equal(attempts,1);
    assert.equal(f.signals.some(m=>m.op==='close'),false);
    f.time(760);await f.poll(phase);
    f.time(2400);await f.poll(phase);
    assert.equal(f.pcs.length,1);
    assert.equal(attempts,2);
    const sent=f.signals.filter(m=>m.op===op);
    assert.deepEqual(sent[0],sent[1]);
    if(op==='open')assert.equal(f.peer.turns.active,false);
  });
}

test('a stale poll cannot restart an old handshake on a replacement channel',async t=>{
  const f=fixture(t);
  await f.open();await f.poll('open');
  await f.poll('accepted',1);await f.poll('answer',1);await f.poll('open',1);
  const before=f.signals.length;
  await f.poll('accepted',0);await f.poll('answer',0);
  await f.poll('accepted',1);await f.poll('answer',1);
  assert.equal(f.signals.length,before);
  assert.equal(f.pcs.length,2);
  assert.ok(f.peer.state().open);
});

test('a slow reply proves liveness without qualifying for immediate direct play',async t=>{
  const f=fixture(t);
  await f.open();await f.poll('open');
  f.peer.turns.begin('network');
  for(let n=0;n<25;n++){
    f.step(n*640);
    if(n)f.receive({t:'turn-pong',time:(n-1)*640});
    await f.flush();
  }
  assert.ok(f.peer.turns.active);
  assert.equal(f.signals.filter(m=>m.op==='reconnectRace').length,0);
});

test('a silent open channel requests a new route and unsolicited replies cannot prevent it',async t=>{
  const f=fixture(t);
  await f.open();await f.poll('open');
  f.peer.turns.begin('network');
  f.step(0);await f.flush();
  f.step(11990);f.receive({t:'turn-pong',time:11980});
  f.step(12000);f.step(12001);await f.flush();
  assert.deepEqual(f.signals.filter(m=>m.op==='reconnectRace').map(m=>m.rtcEpoch),[0]);
  assert.ok(f.peer.turns.active);
});
test('an observed open supersedes a lost response and another offer never bypasses retry-after',async t=>{
  let rateLimited=true;
  const f=fixture(t,{request:async m=>{
    if(m.op==='offer' && rateLimited){rateLimited=false;throw Object.assign(Error('busy'),{status:429,retryAfterMs:5000});}
    if(m.op==='open')throw Error('reply lost');
    return {ok:true};
  }});
  await f.poll('accepted');
  f.time(4800);await f.poll('accepted');
  assert.equal(f.signals.length,1);
  f.time(5100);await f.poll('accepted');await f.poll('answer');await f.poll('open');
  f.time(7100);await f.poll('open');
  assert.deepEqual(f.signals.map(m=>m.op),['offer','offer','open']);
});

test('an expired invitation never retries an open request',async t=>{
  const f=fixture(t,{request:async m=>{
    if(m.op==='open')throw Object.assign(Error('expired'),{status:410});
    return {ok:true};
  }});
  await f.poll('accepted');await f.poll('answer');
  assert.equal(f.peer.position(),null);
  assert.equal(f.pcs[0].connectionState,'closed');
  assert.deepEqual(f.signals.map(m=>m.op),['offer','open']);
});

test('busy speech links keep active channels through reordering, withdrawal and permission changes',t=>{
  const closed=[],opened=[];
  class Peer {
    constructor(){this.index=opened.length;opened.push(this);}
    close(){closed.push(this.index);}
  }
  const browser={crypto,RTCPeerConnection:Peer,setTimeout:()=>1,clearTimeout(){},clearInterval(){}};
  const session=createNearbyPeers(browser,async()=>{throw Error('Unexpected signal');});
  t.after(()=>session.reset());
  const order=Array.from({length:99},(_,i)=>i);
  function observe(indices,spatialWhisper=1) {
    let lookups=0;
    const links=indices.map(i=>({kind:'hearing',phase:'open',peer:'seat-'+i,
      get id(){lookups++;return 'channel-'+i;}}));
    session.observe({peers:[],links,spatialWhisper});
    return lookups;
  }
  observe(order);
  assert.equal(opened.length,99);
  assert.ok(observe(order)<5*order.length);
  assert.ok(observe([...order].reverse())<5*order.length);
  assert.deepEqual(closed,[]);
  observe(order.filter(i=>i!==0 && i!==49 && i!==98));
  assert.deepEqual(closed,[0,49,98]);
  observe(order);
  assert.equal(opened.length,102);
  observe(order,0);
  assert.equal(closed.length,102);
  assert.equal(new Set(closed).size,102);
});
