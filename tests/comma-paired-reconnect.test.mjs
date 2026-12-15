import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import {listTrailSegments} from '../plate/comma-trail-store.js';
import {readDriveObservations} from '../plate/pass-app-observations.js';
import {watchLiveCar} from '../plate/live-car.js';

const origin='http://192.168.44.12:12783',pair='7a'.repeat(16),trip='a5'.repeat(16);
const capture=(start,count=1)=>({schema:'wf.comma.trail.v1',trip,segment:0,start,
  samples:Array.from({length:count},(_,i)=>({tMs:300+(start+i)*250,xMm:150*(start+i),yMm:0,zMm:4,yawMrad:0}))});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function harness(t){
  const {discoverPairedCar,openPassConnection}=await import('../plate/pass-app-connection.js?'+t.name);
  const sent=[],doc=new EventTarget(),browser=new EventTarget(),address=new URL('https://backupstrats.com/?open=comma');
  address.hash=new URLSearchParams({source:origin,pair});
  const opener={closed:false,postMessage:(m,target)=>{assert.equal(target,origin);sent.push(m);}};
  doc.createElement=()=>Object.assign(new EventTarget(),{removeAttribute(name){delete this[name];}});
  Object.assign(browser,{top:browser,parent:browser,location:address,opener,document:doc,setTimeout:()=>0,clearTimeout:()=>{}});
  for(const [key,value] of Object.entries({document:doc,location:address,window:browser})){
    const before=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>{if(before)Object.defineProperty(globalThis,key,before);else delete globalThis[key];});
  }
  let connect,page;
  const feed=watchLiveCar(browser);
  const message=data=>browser.dispatchEvent(Object.assign(new Event('message'),{origin,source:opener,data:{...data,pair}}));
  discoverPairedCar(browser,start=>{connect=start;});
  message({type:'wf.comma.capabilities',capabilities:{schema:'wf.comma.capabilities.v1',transport:'bridge',
    chunk:{schema:'wf.comma.trail.v1',ack:true,maxSamples:512,liveHintMs:1500}}});
  const ctx={show:data=>{page=data;}};
  const post=(chunk,live=false)=>message({type:'wf.comma.chunk',chunk,live,observedAtMs:Date.now()});
  const end=()=>{openPassConnection(ctx,()=>{});page.items.find(i=>i.id==='pair').run();};
  const replies=()=>sent.filter(m=>m.type==='wf.comma.ack'||m.type==='wf.comma.error');
  async function wait(count){
    for(let i=0;i<1000&&replies().length<count;i++)await tick();
    assert.equal(replies().length,count,'missing reply for the current visit');
    return replies().at(-1);
  }
  return {connect,post,end,replies,opener,wait,feed,sent};
}

test('a reconnect accepts the first resent packet while the prior visit still has a write in flight',async t=>{
  const h=await harness(t);
  assert.equal(typeof h.connect,'function');
  h.post(capture(0),true);
  assert.equal(h.feed.current,null);
  assert.deepEqual(h.sent.map(m=>m.type),['wf.comma.discover']);
  h.connect();
  h.post(capture(0,3),true);
  assert.equal(h.feed.current.sample.tMs,800);
  h.end();assert.equal(h.feed.state,'disconnected');
  h.connect();h.post(capture(0,4),true);
  assert.equal(h.feed.current?.sample.tMs,1050);
  const saved=await h.wait(1);
  assert.deepEqual(saved,{type:'wf.comma.ack',pair,trip,segment:0,next:4});
  assert.equal((await listTrailSegments()).find(r=>r.trip===trip).replayNext,4);
  const raw=await readDriveObservations(trip,0,0,4);
  assert.deepEqual(raw.map(r=>r.index),[0,1,2,3]);
  assert.ok(!JSON.stringify(raw).includes(pair));
  assert.equal(h.replies().length,1);
});

test('disconnect at commit preserves a recording and sends no stale acknowledgement into a later visit',async t=>{
  const h=await harness(t),chunk={...capture(0,6),trip:'a6'.repeat(16)};
  h.connect();h.post(chunk);h.end();
  let saved;
  for(let i=0;i<100&&!saved;i++)saved=(await listTrailSegments()).find(r=>r.trip===chunk.trip);
  assert.equal(saved?.replayNext,6);
  assert.equal(h.replies().length,0);
  h.connect();h.post(chunk);
  assert.equal((await h.wait(1)).next,6);
  assert.equal((await listTrailSegments()).find(r=>r.trip===chunk.trip).replayHash,saved.replayHash);
  assert.equal(h.feed.current,null);
  h.opener.closed=true;
  h.post({...capture(6),trip:chunk.trip},true);
  await tick();assert.equal(h.feed.current,null);
});
