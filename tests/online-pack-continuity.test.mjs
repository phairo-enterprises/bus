import test from 'node:test';
import assert from 'node:assert/strict';
import {applyPackDelta,displayPack} from '../plate/online-pack.js';
import {applyPackDelta as referenceDelta,packDeltaFields} from '../spacetimedb/src/world/pack-delta-client.mjs';
import {PACK_TICKS_PER_SLOT,packPrediction} from '../spacetimedb/src/world/pack-pose.mjs';

function reconcile(previous,wire) {
  const result=applyPackDelta(previous,wire);
  assert.deepEqual(result,referenceDelta(previous,wire));
  return result;
}

const cursor=n=>String(n).padStart(32,'0');
function full(size) {
  const rank=n=>({rank:n,projectedRank:size+1-n});
  const member=n=>({id:'seat-'+n,name:'Runner '+n,...rank(n)});
  const racers=[],strawmen=[];
  for (let i=2;i<=size;i++) {
    if(i%3===1)racers.push({...member(i),band:'front',x:i,y:0,z:0});
    else strawmen.push({...member(i),band:i%3===2?'middle':'back',count:1,
      x:i,y:20,z:-i,dx:13,dy:-6,dz:9,sampledTick:200,untilTick:212});
  }
  return {population:size,...rank(1),band:'front',tick:211,racers,strawmen,delta:{v:1,reset:true,cursor:cursor(1)}};
}

test('client predictions follow published slots, input expiry and the six-slot cap without changing the received pack',()=>{
  const packet=full(4);
  const first=packet.strawmen[0];
  Object.assign(first,{slot:-5,until:5,untilTick:240});
  for(const proxy of packet.strawmen)Object.freeze(proxy);
  Object.freeze(packet.strawmen);
  for(const tick of [192,199,200,203,204,211,212,216,224,260]) {
    const input=Object.freeze({...packet,tick}),view=displayPack(input);
    assert.notEqual(view,input);
    for(const [i,proxy] of packet.strawmen.entries()) {
      const sample={...proxy,slot:proxy.sampledTick/PACK_TICKS_PER_SLOT,until:proxy.untilTick/PACK_TICKS_PER_SLOT};
      const pose=packPrediction(sample,Math.floor(tick/PACK_TICKS_PER_SLOT));
      assert.deepEqual(view.strawmen[i],{...proxy,pose});
      assert.notEqual(view.strawmen[i],proxy);
    }
  }
});

test('full and incremental packets require separate unique physical and projected ranks across all bands',()=>{
  for(const n of [1,4,100]) {
    const fullView=full(n);
    assert.equal(reconcile(null,fullView),fullView);
  }
  const previous=full(100),original=structuredClone(previous);
  const {strawmen,...header}=previous;
  for(const field of ['rank','projectedRank']) {
    const mask=1<<packDeltaFields.indexOf(field);
    for(const value of [0,-1,101,1.5,'2',null,NaN,Infinity,previous[field],previous.racers[0][field],strawmen[1][field]]) {
      const invalid=structuredClone(previous);
      invalid.strawmen[0][field]=value;
      assert.equal(reconcile(null,invalid),null);
      const delta={v:1,reset:false,base:cursor(1),cursor:cursor(2),patches:[[0,mask,value]]};
      assert.equal(reconcile(previous,{...header,delta}),null);
    }
  }
  const projected=1<<packDeltaFields.indexOf('projectedRank');
  const swap={v:1,reset:false,base:cursor(1),cursor:cursor(2),patches:[[0,projected,98],[1,projected,99]]};
  const next=reconcile(previous,{...header,delta:swap});
  assert.deepEqual(next.strawmen.slice(0,2).map(p=>p.projectedRank),[98,99]);
  assert.equal(reconcile(next,{...header,delta:swap}),next);
  assert.equal(reconcile(previous,{...header,delta:{...swap,base:cursor(3)}}),null);
  assert.deepEqual(previous,original);
});
