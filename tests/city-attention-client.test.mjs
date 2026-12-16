import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory} from 'fake-indexeddb';
import {cityReceiptId,createCityAttention} from '../plate/city-attention.js';

const ids=()=>crypto.randomUUID();
const browser=()=>({indexedDB:new IDBFactory(),crypto});
test('an older host omitting a new work preserves recognized counts on the same page',async()=>{
  const ledger=createCityAttention({getScope:()=>true,callShared:async()=>({scope:'shared',rows:[
    {id:'halo',subscribers:1,usage:4,subscribed:true}
  ]})});
  const rows=await ledger.read(['one-piece','halo']);
  assert.equal(rows.get('one-piece').scope,'unavailable');
  assert.equal(rows.get('one-piece').subscribers,null);
  assert.equal(rows.get('halo').scope,'shared');assert.equal(rows.get('halo').usage,4);
  ledger.close();
});
test('direct HTTP phone sessions issue valid distinct city receipts',()=>{
  const insecure={crypto:{getRandomValues:array=>crypto.getRandomValues(array)}};
  const id=cityReceiptId(insecure);
  assert.match(id,/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/);
  assert.notEqual(cityReceiptId(insecure),id);
});
test('device compilation receipts survive reopen and concurrent retries; two scopes remain independent',async()=>{
  const device=browser(), a=createCityAttention({browser:device}),b=createCityAttention({browser:device});
  const key='gauge-movement',visit=ids(),sub=ids();
  await Promise.all([a.visit(key,'native-dock-crosswell',visit),b.visit(key,'native-dock-crosswell',visit),b.subscribe(key,true,sub)]);
  await a.subscribe(key,true);
  assert.deepEqual((await a.read([key])).get(key),{id:key,subscribers:1,usage:1,subscribed:true,scope:'device'});
  await a.subscribe(key,false);
  await a.subscribe(key,true,sub);
  await assert.rejects(a.visit(key,'museum-halo',visit),/different/);
  a.close();b.close();
  const reopened=createCityAttention({browser:device});
  assert.deepEqual((await reopened.read([key])).get(key),{id:key,subscribers:0,usage:1,subscribed:false,scope:'device'});
  await reopened.visit(key,'native-dock-crosswell',ids());
  assert.equal((await reopened.read([key])).get(key).usage,2);
  reopened.close();
});
test('shared visits retry the same receipt and never replay across a seat change',async()=>{
  const device=browser(), scope={}, visit=ids();
  let active=scope, dropped=true, retries=0;
  const packetIds=[];
  const a=createCityAttention({browser:device,getScope:()=>active,callShared:async p=>{
    packetIds.push(p.id);retries++;
    if(dropped){dropped=false;throw Error('Lost acknowledgement');}
    return {ok:true,scope:'shared',rows:[{id:p.compilationId,subscribed:false,subscribers:5,usage:8}]};
  }});
  assert.equal((await a.visit('halo','museum-halo',visit)).scope,'shared');
  assert.deepEqual(packetIds,[visit,visit]);
  assert.equal(retries,2);
  active=null;
  assert.equal((await a.read(['halo'])).get('halo').usage,0);
  active=scope;
  const switching=createCityAttention({browser:device,getScope:()=>active,callShared:async()=>{
    active=null;throw Error('Lost seat');
  }});
  await assert.rejects(switching.visit('halo','museum-halo',ids()),/session changed/);
  assert.equal((await switching.read(['halo'])).get('halo').usage,0);
  switching.close();a.close();
});
test('read caps packets at 32, distinguishes unknown support from known zero, and does not merge authorities',async()=>{
  const requests=[], selected=Array.from({length:78},(_,i)=>'gauge-'+i);
  const a=createCityAttention({getScope:()=>true,callShared:async packet=>{
    requests.push(packet.compilationIds);
    if(requests.length===2)return {scope:'shared',error:'Older server'};
    return {scope:'shared',rows:packet.compilationIds.map(id=>({id,subscribers:0,usage:0,subscribed:false}))};
  }});
  const rows=await a.read(selected);
  assert.deepEqual(requests.map(ids=>ids.length),[32,32,14]);
  assert.equal(rows.get('gauge-0').scope,'shared');
  assert.equal(rows.get('gauge-32').subscribers,null);
  assert.equal(rows.get('gauge-32').scope,'unavailable');
  a.close();
});
