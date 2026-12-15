import assert from 'node:assert/strict';
import test from 'node:test';
import {attachCommaInput, COMMA_DIRECT_ORIGIN, isCommaLocalOrigin, latestCommaInput} from '../plate/comma-input.js';

const trip='abcd'.repeat(8), sample=n=>({tMs:n*250,xMm:n*1200,yMm:0,zMm:0,yawMrad:0});
const packet=(start, count, segment=0)=>({schema:'wf.comma.live.v1',state:'live',next:start+count,
  chunk:{schema:'wf.comma.trail.v1',trip,segment,start,samples:Array.from({length:count},(_,i)=>sample(start+i))}});

test('only current comma samples advance an avatar, even after a suspended tab',()=>{
  const burst=packet(9000,25), result=latestCommaInput(burst);
  assert.deepEqual(result.input.sample,sample(9024));
  assert.deepEqual(latestCommaInput(burst,result.cursor),{});
  assert.equal(latestCommaInput(packet(0,1,1),result.cursor).input.segment,1);
  assert.deepEqual(latestCommaInput(burst,latestCommaInput(packet(0,1,1)).cursor),{});
  assert.throws(()=>latestCommaInput(burst.chunk));
  assert.throws(()=>latestCommaInput({...burst,next:123}));
  assert.throws(()=>latestCommaInput(packet(0,33)));
  assert.deepEqual(latestCommaInput({schema:'wf.comma.live.v1',state:'waiting'}),{waiting:true});
});

test('the direct game spends the request delay and recorder age once, retaining the cursor on signal loss',async()=>{
  let now=30000,seq=0;
  const doc=new EventTarget(),browser=new EventTarget(),timers=new Map(),requests=[],inputs=[],losses=[];
  Object.assign(browser,{document:doc,location:{origin:COMMA_DIRECT_ORIGIN},Date:{now:()=>now},
    setTimeout:(run,delay)=>{timers.set(++seq,{run,delay});return seq;},clearTimeout:key=>timers.delete(key),
    fetch:path=>new Promise(resolve=>requests.push({resolve,path}))});
  doc.addEventListener('wf-comma-input',e=>inputs.push(e.detail));
  doc.addEventListener('wf-comma-stale',e=>losses.push(e.detail.reason));
  attachCommaInput(browser);
  async function respond(index,ageMs){
    const req=requests.at(-1);
    now+=310;
    req.resolve({ok:true,json:async()=>({...packet(index,1),ageMs})});
    await new Promise(resolve=>setImmediate(resolve));
  }
  function poll(){
    const [key,task]=[...timers].find(([,t])=>t.delay===250);
    timers.delete(key);now+=task.delay;task.run();
  }
  await respond(0,1189);
  assert.equal(inputs[0].observedAtMs,now-1499);
  poll();await respond(1,1190);
  assert.equal(inputs.length,1);assert.deepEqual(losses,['stale']);
  poll();assert.match(requests.at(-1).path,/next=2/);
  await respond(2,0);
  assert.equal(inputs[1].observedAtMs,now-310);
  browser.dispatchEvent(new Event('pagehide'));
  assert.equal(timers.size,0);
});

test('the public site never probes a local network and the direct game suspends motion reads when disabled',async()=>{
  let calls=0;
  attachCommaInput({location:{origin:'https://backupstrats.com'},fetch:()=>{calls++;}});
  assert.equal(calls,0);
  assert.equal(isCommaLocalOrigin({origin:COMMA_DIRECT_ORIGIN}),true);
  const doc=new EventTarget(), browser=new EventTarget(), pending=[], timers=new Map();
  let timer=0;
  Object.assign(browser,{document:doc,location:{origin:COMMA_DIRECT_ORIGIN},setTimeout:cb=>{timers.set(++timer,cb);return timer;},
    clearTimeout:id=>timers.delete(id),fetch:(path,options)=>new Promise(resolve=>pending.push({path,options,resolve}))});
  const motions=[];
  doc.addEventListener('wf-comma-input',e=>motions.push(e.detail));
  attachCommaInput(browser);
  assert.equal(pending[0].path,'/wf-trails/live');
  const switchMode=(enabled,details)=>doc.dispatchEvent(new CustomEvent('wf-comma-config',{detail:{enabled,details}}));
  switchMode(false,false);
  assert.equal(pending[0].options.signal.aborted,true);
  pending[0].resolve({ok:true,json:async()=>packet(0,1)});
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(motions,[]);
  assert.equal(timers.size,0);
  switchMode(true,true);
  assert.equal(pending[1].path,'/wf-trails/live?details=1');
  pending[1].resolve({ok:true,json:async()=>packet(100,1)});
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(motions[0].sample,sample(100));
  switchMode(false,false);
  assert.equal(timers.size,0);
});
