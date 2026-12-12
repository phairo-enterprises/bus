import test from 'node:test';
import assert from 'node:assert/strict';
import {createQStarPeer} from '../plate/qstar-peer.js';
import {createQStarLinks} from '../plate/qstar-links.js';

function venue(){
  const venueId=crypto.randomUUID(),clock={time:10000};
  return {clock,make:(name,options)=>createQStarPeer({venueId,name,now:()=>clock.time,...options})};
}
const ids=peer=>peer.snapshot().map(entry=>entry.body.id).sort();
async function wire(a,b){
  const queue=[],sent=[];
  function push(from,to,packet){
    if(packet.kind==='inventory')assert(packet.ids.length<=32);
    if(packet.kind==='batch'){
      assert(packet.entries.length<=32);
      assert(Buffer.byteLength(JSON.stringify(packet))<=32768);
    }
    const message={from,to,packet:structuredClone(packet)};
    sent.push(message);
    queue.push(message);
  }
  await a.connect(b.id,packet=>push(a,b,packet));
  await b.connect(a.id,packet=>push(b,a,packet));
  assert.deepEqual(queue.map(m=>m.packet.kind),['presence','presence']);
  async function deliver(){
    const {from,to,packet}=queue.shift();
    await to.receive(from.id,packet);
  }
  async function drain(){
    while(queue.length){
      assert(sent.length<3000,'synchronization failed to settle');
      await deliver();
    }
  }
  const payloads=from=>sent.filter(m=>m.from===from && m.packet.kind==='batch')
    .flatMap(m=>m.packet.entries.map(entry=>entry.body.id));
  return {queue,sent,deliver,drain,payloads};
}

test('large interrupted journal resumes from committed, noncontiguous IDs with one page in flight',async()=>{
  const {make}=venue(),source=await make('港'.repeat(64));
  for(let i=0;i<400;i++)await source.create(String(i).padEnd(120,'茶'));
  const original=source.snapshot(),saved=original.filter((_,i)=>i%4===0);
  let durable=saved;
  const receiver=await make('Ari',{journal:saved,persist:async journal=>{durable=journal;}});
  const first=await wire(source,receiver);
  while(durable.length<saved.length+48){
    assert(first.queue.filter(m=>m.from===source && m.packet.kind==='batch').length<=1);
    await first.deliver();
  }
  assert(first.payloads(source).every(id=>!saved.some(entry=>entry.body.id===id)));
  assert(durable.length<original.length);
  await source.disconnect(receiver.id);
  await receiver.close();
  const restored=await make('Ari',{journal:durable,identity:receiver.identity});
  const second=await wire(source,restored);
  await second.drain();
  const already=new Set(durable.map(entry=>entry.body.id));
  assert.deepEqual(second.payloads(source),original.map(entry=>entry.body.id).filter(id=>!already.has(id)));
  assert.deepEqual(second.payloads(restored),[]);
  assert.deepEqual(ids(source),ids(restored));
  assert.deepEqual(source.state().tasks,restored.state().tasks);
});

test('equal heads with different signed events converge in both directions during live appends',async()=>{
  const {make}=venue(),a=await make('Rosa');
  for(let i=0;i<80;i++)await a.create('Shared '+i);
  const b=await make('Ari',{journal:a.snapshot()});
  const one=await a.create('First fork'),two=await b.create('Second fork');
  const link=await wire(a,b);
  await link.deliver();
  await link.deliver();
  const three=await a.create('During exchange');
  await link.drain();
  assert.deepEqual(link.payloads(a),[one,three]);
  assert.deepEqual(link.payloads(b),[two]);
  assert.deepEqual(ids(a),ids(b));
  const old=link.sent.find(m=>m.packet.kind==='batch');
  await old.to.receive(old.from.id,old.packet);
  assert.equal(ids(a).length,83);
  assert.deepEqual(ids(a),ids(b));
  assert.equal(link.queue.length,0);
});

test('equal digests with reversed storage order advance the local cursor and exchange only new entries',async()=>{
  const {make}=venue(),a=await make('Rosa');
  for(let i=0;i<40;i++)await a.create('Shared '+i);
  const b=await make('Ari',{journal:a.snapshot().reverse()});
  const link=await wire(a,b);
  await link.drain();
  assert(link.sent.every(m=>m.packet.kind==='presence'));
  const left=await a.create('Left'),right=await b.create('Right');
  await link.drain();
  assert.deepEqual(link.payloads(a),[left]);
  assert.deepEqual(link.payloads(b),[right]);
  assert.deepEqual(ids(a),ids(b));
});

test('a retried inventory and a delayed receipt cannot release a newer, incomplete history',async()=>{
  const {make,clock}=venue(),a=await make('Rosa'),b=await make('Ari');
  const task=await b.create('Collect');
  const link=await wire(a,b);
  await link.drain();
  await a.create('First');
  while(!link.queue.some(m=>m.from===b && m.packet.kind==='missing' && !m.packet.ids.length))
    await link.deliver();
  const ack=link.queue.shift();
  assert.equal(ack.packet.kind,'missing');
  await a.create('Second');
  clock.time+=4001;
  const heartbeat=peer=>({kind:'presence',name:peer.name,head:ids(peer).length,journal:1});
  await b.receive(a.id,heartbeat(a));
  await a.receive(b.id,heartbeat(b));
  const retry=link.queue.find(m=>m.from===a && m.packet.kind==='inventory');
  assert.equal(retry.packet.head,2);
  while(link.queue.includes(retry))await link.deliver();
  await assert.rejects(b.cancel(task),/synchronizing/);
  await a.receive(b.id,ack.packet);
  await link.drain();
  assert.deepEqual(ids(a),ids(b));
  await b.cancel(task);
  await link.drain();
  assert.equal(a.state().tasks.find(t=>t.id===task).status,'cancelled');
});

test('signature or retention failure leaves a page unacknowledged and retries only missing entries',async()=>{
  for(const fault of ['signature','storage']){
    const {make,clock}=venue(),a=await make('Rosa');
    for(let i=0;i<10;i++)await a.create('Delivery '+i);
    let fail=fault==='storage';
    const b=await make('Robin',{persist:async journal=>{
      if(fail && journal.length===2){fail=false;throw Error('Device unavailable');}
    }});
    const link=await wire(a,b);
    while(link.queue[0].packet.kind!=='batch')await link.deliver();
    const first=link.queue[0].packet;
    if(fault==='signature'){
      first.entries[1].body.title='Changed after signature';
      await link.deliver();
    }else await assert.rejects(link.deliver(),/Device unavailable/);
    assert.equal(b.snapshot().length,1);
    assert(!link.queue.some(m=>m.from===b && m.packet.kind==='missing' && !m.packet.ids.length));
    clock.time+=4001;
    await b.tick();
    await link.drain();
    assert.deepEqual(ids(b),ids(a));
    assert.deepEqual(link.payloads(a).slice(10),a.snapshot().slice(1).map(entry=>entry.body.id));
  }
});

test('an incomplete assignment page cannot trigger a competing offer or replace the confirmed driver',async()=>{
  const {make}=venue(),a=await make('Rosa'),b=await make('Ari');
  const link=await wire(a,b);
  await link.drain();
  const leader=a.id<b.id?a:b;
  await leader.tick();await link.drain();
  const task=await a.create('Delivery');
  await link.drain();await leader.tick();await link.drain();
  await b.accept(task);await link.drain();
  // The confirmed assignment belongs to a later page.
  for(let i=0;i<40;i++)await a.create('Subsequent order '+i);
  await link.drain();
  await a.confirm(task);await link.drain();
  await b.tick();await link.drain();
  assert.equal(a.state().tasks.find(t=>t.id===task).owner,b.id);
  await a.disconnect(b.id);
  const copy=await make('Ari',{identity:b.identity});
  const replay=await wire(a,copy);
  while(!copy.snapshot().length)await replay.deliver();
  const prefix=ids(copy);
  await copy.tick();
  assert.deepEqual(ids(copy),prefix);
  await assert.rejects(copy.accept(task),/synchronizing/);
  await replay.drain();
  assert.equal(copy.state().tasks.find(t=>t.id===task).owner,b.id);
  await assert.rejects(copy.confirm(task),/requester/);
  await copy.complete(task,'Delivered');await replay.drain();
  assert.equal(a.state().tasks.find(t=>t.id===task).status,'complete');
});

test('an earlier requester copy cannot cancel a confirmed assignment before handshake or during a stalled batch',async()=>{
  for(const stalled of [false,true]){
    const {make,clock}=venue(),requester=await make('Rosa'),driver=await make('Ari');
    const initial=await wire(requester,driver);
    const leader=requester.id<driver.id?requester:driver;
    await initial.drain();await leader.tick();await initial.drain();
    const task=await requester.create('Delivery'),prefix=requester.snapshot();
    await initial.drain();await leader.tick();await initial.drain();
    await driver.accept(task);await initial.drain();
    await requester.confirm(task);await initial.drain();
    await driver.tick();await initial.drain();
    assert.equal(driver.state().tasks[0].owner,driver.id);
    await driver.disconnect(requester.id);await requester.close();
    const old=await make('Rosa',{identity:requester.identity,journal:prefix});
    const replay=await wire(old,driver);
    if(stalled){
      while(!replay.queue.some(m=>m.to===old && m.packet.kind==='batch'))await replay.deliver();
      clock.time+=9000;
    }
    await old.tick();
    assert.deepEqual(old.snapshot(),prefix);
    await assert.rejects(old.cancel(task),/synchronizing/);
    await replay.drain();
    assert.equal(old.state().tasks[0].owner,driver.id);
    await assert.rejects(old.cancel(task),/Only the requester/);
    await driver.complete(task,'Delivered');await replay.drain();
    assert.equal(old.state().tasks[0].status,'complete');
  }
});

test('disconnect releases an unnegotiated link without changing the local task',async()=>{
  const {make}=venue(),a=await make('Rosa'),b=await make('Ari');
  const task=await a.create('Local order');
  await a.connect(b.id,()=>{});
  await assert.rejects(a.cancel(task),/synchronizing/);
  await a.disconnect(b.id);
  await a.cancel(task);
  assert.equal(a.state().tasks[0].status,'cancelled');
});

test('a silent channel cannot indefinitely block edits or clear another journal awaiting a page',async()=>{
  const {make,clock}=venue(),a=await make('Rosa'),b=await make('Ari'),c=await make('Eli');
  const task=await a.create('Local order');
  await a.connect(b.id,()=>{});
  await assert.rejects(a.cancel(task),/synchronizing/);
  await a.connect(c.id,()=>{});
  await a.receive(c.id,{kind:'presence',name:c.name,head:2,journal:1});
  clock.time+=9000;
  await a.tick();
  await assert.rejects(a.cancel(task),/synchronizing/);
  await a.disconnect(c.id);
  await a.cancel(task);
  assert.equal(a.state().tasks[0].status,'cancelled');
});

test('a later page cannot advance the journal past an uncommitted batch',async()=>{
  const {make}=venue(),a=await make('Rosa'),b=await make('Ari');
  const task=await a.create('Local order');
  await a.connect(b.id,()=>{});
  await a.receive(b.id,{kind:'presence',name:b.name,head:2,journal:1});
  await a.receive(b.id,{kind:'inventory',start:0,head:2,ids:[await b.create('Remote order')]});
  await a.receive(b.id,{kind:'inventory',start:1,head:2,ids:[task]});
  await assert.rejects(a.cancel(task),/synchronizing/);
  await a.receive(b.id,{kind:'batch',start:0,entries:b.snapshot()});
  await a.receive(b.id,{kind:'inventory',start:1,head:2,ids:[task]});
  await a.cancel(task);
  assert.equal(a.state().tasks.find(row=>row.id===task).status,'cancelled');
});

test('a new append between the two initial heartbeats preserves a one-sided digest match',async()=>{
  const {make}=venue(),a=await make('Rosa');
  const task=await a.create('Shared');
  const b=await make('Ari',{journal:a.snapshot()});
  const link=await wire(a,b);
  await link.deliver();
  const left=await a.create('Left'),right=await b.create('Right');
  await link.drain();
  assert.deepEqual(link.payloads(a),[left]);
  assert.deepEqual(link.payloads(b),[right]);
  assert.deepEqual(ids(a),ids(b));
  await a.cancel(task);
  await link.drain();
  assert.equal(b.state().tasks.find(row=>row.id===task).status,'cancelled');
});

test('legacy links receive at most one bounded event window per heartbeat',async()=>{
  const {make}=venue(),a=await make('Rosa'),b=await make('Ari'),sent=[];
  for(let i=0;i<75;i++)await a.create('Delivery '+i);
  await a.connect(b.id,packet=>sent.push(packet));
  for(const head of [0,32,64]){
    await a.receive(b.id,{kind:'presence',name:b.name,head});
    assert.equal(sent.filter(p=>p.kind==='event').length,Math.min(75,head+32));
  }
  assert.deepEqual(sent.filter(p=>p.kind==='event').map(p=>p.entry),a.snapshot());
});

test('an RTC channel pauses at high water and drains on bufferedamountlow without dropping the link',async t=>{
  const {make}=venue(),a=await make('Rosa'),b=await make('Ari'),sent=[];
  const channel={ordered:true,bufferedAmount:3*1024*1024,readyState:'open',
    send:data=>sent.push(JSON.parse(data)),close(){this.readyState='closed';}};
  const description={sdp:'v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n'};
  const rtc={crypto,setTimeout,clearTimeout,RTCPeerConnection:class{
    iceGatheringState='complete';
    createDataChannel(label){channel.label=label;return channel;}
    createOffer(){return description;}
    createAnswer(){return description;}
    setLocalDescription(value){this.localDescription=value;}
    setRemoteDescription(){}
    close(){}
  }};
  const host=createQStarLinks(a,rtc),guest=createQStarLinks(b,rtc);
  t.after(()=>{host.close();guest.close();});
  await host.finish(await guest.answer(await host.offer()));
  channel.onopen();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(host.connected,1);
  assert.equal(sent.length,0);
  assert.equal(channel.bufferedAmountLowThreshold,65536);
  channel.bufferedAmount=0;
  channel.onbufferedamountlow();
  assert.equal(sent[0].kind,'presence');
  channel.onmessage({data:JSON.stringify({kind:'presence',name:'Ari',head:0,journal:1})});
  await new Promise(resolve=>setImmediate(resolve));
  channel.bufferedAmount=256*1024;
  const id=await a.create('En route');
  assert(!sent.some(p=>p.kind==='inventory'));
  channel.bufferedAmount=0;channel.onbufferedamountlow();
  assert.deepEqual(sent.at(-1).ids,[id]);
  channel.bufferedAmount=256*1024;
  channel.onmessage({data:JSON.stringify({kind:'missing',start:0,ids:[id]})});
  await new Promise(resolve=>setImmediate(resolve));
  assert(!sent.some(p=>p.kind==='batch'));
  channel.bufferedAmount=0;channel.onbufferedamountlow();
  assert.deepEqual(sent.at(-1).entries,a.snapshot());
  assert.equal(host.connected,1);
  host.close();
  assert.equal(channel.onbufferedamountlow,null);
});
