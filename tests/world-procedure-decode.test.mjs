import assert from 'node:assert/strict';
import {setImmediate as settle} from 'node:timers/promises';
import test from 'node:test';
import {createSpacetimeWorld} from '../plate/spacetime-world.js';
import {readNetworkReceipts} from '../plate/network-receipts.js';

const tariff={id:'fixture',unit:'test',decimals:0,
  rates:{spacetimedb:{fixed:'1',requestBytes:'2',responseBytes:'3',executionUs:'4',energy:'5'}}};
const position={x:1,y:2,z:3};
function fixture(replies){
  const sent=[];
  let id=0,time=0;
  const browser={
    location:new URL('http://127.0.0.1:3181'),performance:{now:()=>time},crypto:{randomUUID:()=>String(++id)},
    setTimeout:()=>0,clearTimeout(){},
    async fetch(url,init){
      const operation=new URL(url).pathname.split('/').pop();
      if(operation==='identity')return Response.json({token:'fixture'});
      if(operation==='world_join')return Response.json(JSON.stringify({networkTariff:tariff,peerProtocol:2}));
      sent.push({operation,init});
      return replies.shift();
    }
  };
  return {client:createSpacetimeWorld(browser),sent,advance:ms=>{time+=ms;},rows:async()=>{
    await settle();return (await readNetworkReceipts(browser)).rows;
  }};
}

for(const op of ['world_sync','world_spectate']){
  test(op+' decodes a procedure packet once and bills the original wire bytes',async t=>{
    const reply={accepted:5,frame:{actor:position,peers:[{id:'north',name:'Météore',x:4,y:5,z:6}]},networkTariff:tariff};
    const packet=JSON.stringify(reply),wire=JSON.stringify(packet);
    const f=fixture([new Response(wire,{headers:{'spacetime-energy-used':'7','spacetime-execution-duration-micros':'11'}})]);
    const seat=op==='world_sync'?await f.client.join('Indigo',position):null;
    const parse=t.mock.method(JSON,'parse');
    const result=seat?await f.client.sync(seat.token,{seq:5,x:1,z:0},'p','r',4):await f.client.spectate();
    assert.deepEqual(result,reply);
    for(const body of [wire,packet])assert.equal(parse.mock.calls.filter(c=>c.arguments[0]===body).length,1);
    assert.equal(f.sent.length,1);
    const [{operation,init}]=f.sent;
    assert.equal(operation,op);
    assert.equal(init.headers.Authorization,seat?'Bearer fixture':undefined);
    const rows=(await f.rows()).filter(row=>row.operation===op);
    assert.equal(rows.length,1);
    const row=rows[0],requestBytes=Buffer.byteLength(init.body),responseBytes=Buffer.byteLength(wire);
    assert.deepEqual([row.outcome,row.requestBytes,row.responseBytes,row.tariff],['ok',requestBytes,responseBytes,tariff.id]);
    assert.equal(row.estimate.subunits,String(1+2*requestBytes+3*responseBytes+4*11+5*7));
  });
}

test('malformed and extra-wrapped procedure bodies never become accepted movement',async()=>{
  const f=fixture([new Response('{'),Response.json('{'),Response.json(JSON.stringify('{"accepted":1}')),
    Response.json({accepted:1})]);
  const {token}=await f.client.join('Indigo',position);
  const sync=()=>f.client.sync(token,{seq:1});
  await assert.rejects(sync,SyntaxError);
  await assert.rejects(sync,SyntaxError);
  await assert.rejects(sync,{protocol:true});
  assert.deepEqual(await sync(),{accepted:1});
  assert.equal((await f.rows()).filter(row=>row.operation==='world_sync').length,4);
});

test('an encoded rejection keeps the endpoint retry deadline and one terminal receipt',async()=>{
  const f=fixture([Response.json(JSON.stringify({status:429,error:'Busy',retryAfterMs:75})),
    Response.json(JSON.stringify({accepted:1}))]);
  const {token}=await f.client.join('Indigo',position);
  const sync=()=>f.client.sync(token,{seq:1});
  await assert.rejects(sync,{status:429,retryAfterMs:75});
  f.advance(74);await assert.rejects(sync,{status:429,retryAfterMs:1});
  assert.equal(f.sent.length,1);
  f.advance(1);assert.deepEqual(await sync(),{accepted:1});
  assert.equal(f.sent[0].init.body,f.sent[1].init.body);
  const outcomes=(await f.rows()).filter(r=>r.operation==='world_sync').map(r=>r.outcome);
  assert.deepEqual(outcomes.sort(),['ok','rejected']);
});
