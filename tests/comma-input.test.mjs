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
  assert.throws(()=>latestCommaInput(burst.chunk));
  assert.throws(()=>latestCommaInput({...burst,next:123}));
  assert.throws(()=>latestCommaInput(packet(0,33)));
  assert.deepEqual(latestCommaInput({schema:'wf.comma.live.v1',state:'waiting'}),{waiting:true});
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
