import assert from 'node:assert/strict';
import test from 'node:test';

async function clocks(t){
  for(const key of ['clients','document','performance','BroadcastChannel']){
    const descriptor=Object.getOwnPropertyDescriptor(globalThis,key);
    t.after(()=>descriptor?Object.defineProperty(globalThis,key,descriptor):delete globalThis[key]);
  }
  const messages=[];
  let receiver,time=0;
  globalThis.BroadcastChannel=class {
    constructor(name){
      assert.equal(name,'max.world.asset-traffic.v1');
      if(globalThis.document)receiver=this;
    }
    postMessage(data){messages.push(data);}
  };
  const clock={now:()=>time,timeOrigin:1800000000123};
  Object.defineProperty(globalThis,'performance',{configurable:true,value:clock});
  globalThis.clients={};
  const worker=await import('../plate/play-budget.js?worker='+encodeURIComponent(t.name));
  const bytes=784461;
  worker.chargePayload(bytes,2305.3);
  assert.deepEqual(messages,[{bytes,at:clock.timeOrigin+2305.3}]);
  assert.equal(worker.playBudget(2306).bytes,bytes);
  delete globalThis.clients;
  globalThis.document={};
  clock.timeOrigin-=123;
  const page=await import('../plate/play-budget.js?document='+encodeURIComponent(t.name));
  function receive(data,now){time=now;receiver.onmessage({data});}
  return {page,messages,receive,origin:clock.timeOrigin,bytes};
}

test('a cold delivery delayed by first paint counts only at the original receipt time',async t=>{
  const {page,messages,receive}=await clocks(t);
  receive(messages[0],3927.6);
  assert.equal(page.playBudget(3928).bytes,0);
  assert.equal(page.budgetPressure(3928),null);
  assert.equal(messages.length,1);
});
test('the worker and game have different time origins, and fresh transfers still trigger planning',async t=>{
  const {page,messages,receive,bytes}=await clocks(t);
  receive(messages[0],3012);
  assert.equal(page.playBudget(3012).bytes,bytes);
  assert.equal(page.budgetPressure(3012).source,'network');
  assert.equal(page.playBudget(3399).bytes,bytes);
  assert.equal(page.playBudget(3400).bytes,0);
  assert.equal(messages.length,1);
});
test('late receipts never erase fresher traffic, and pinned integer broadcasts remain readable',async t=>{
  const {page,origin,receive}=await clocks(t);
  receive(94,4401);
  receive({bytes:12,at:origin+4399},4402);
  receive({bytes:900000,at:origin+3408},4403);
  page.chargePayload(9910,3408);
  for(const data of [null,NaN,[],{},-48,0,{bytes:1,at:NaN},{bytes:2.5,at:origin+4400}])receive(data,4404);
  assert.equal(page.playBudget(4404).bytes,106);
  assert.equal(page.playBudget(5300).bytes,94);
  assert.equal(page.playBudget(5400).bytes,0);
});
