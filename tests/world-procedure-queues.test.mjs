import assert from 'node:assert/strict';
import test from 'node:test';
import {setImmediate as settle} from 'node:timers/promises';
import {createWorldOnline} from '../plate/world-online.js';

const position={x:-6800,y:0,z:1200};
const level='lost-heartway';
const proof={physicsRevision:3,startTick:0,abilities:{},runs:[[2,1,971]]};
const reply=data=>Response.json(JSON.stringify(data));
const finished=runId=>({complete:true,runId,levelId:level,completionId:'fixture/'+runId,status:'awaiting_human_proof'});
const failed=()=>new Response('Unavailable',{status:503});

function fixture(t,respond) {
  let time=0,serial=0;
  const timers=new Map(),requests=[];
  const frame={tick:1,actor:position,app:{room:'world'}};
  const browser=Object.assign(new EventTarget(),{
    location:new URL('http://127.0.0.1:3181'),document:{cookie:''},performance:{now:()=>time},
    crypto:{randomUUID:()=>String(++serial)},
    setTimeout(fn,ms){timers.set(++serial,{fn,at:time+ms});return serial;},
    clearTimeout(id){timers.delete(id);},
    async fetch(url,init){
      const name=new URL(url).pathname.split('/').pop();
      if(name==='identity')return Response.json({token:'fixture'});
      const [seat,param,text]=JSON.parse(init.body);
      if(name==='world_join')return reply({id:param,courtyardPose:1,admissionPose:position,frame});
      if(name==='world_leave')return reply({ok:true});
      if(name==='world_sync')return reply({accepted:JSON.parse(param).seq,frame});
      const request={name,seat,id:param,text};
      requests.push(request);
      return respond(request,requests);
    }
  });
  const client=createWorldOnline({browser,readPose:()=>position});
  t.after(()=>client.leave());
  async function advance(ms=0){
    const end=time+ms;
    for(;;){
      const next=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
      if(!next||next[1].at>end)break;
      const [id,event]=next;
      timers.delete(id);time=event.at;event.fn();await settle();
    }
    time=end;
  }
  async function join(name='Indigo'){
    await client.join(name,position);
    await advance();
    assert.equal(client.state().connection,'connected');
  }
  return {client,requests,advance,join};
}

for (const pending of [false,true]){
  test('a finished replay precedes the next start with '+(pending?'pending':'acknowledged')+' admission',async t=>{
    const gate=Promise.withResolvers();
    const {client,join,requests}=fixture(t,({name,id,text})=>{
      if(name==='world_glob_begin')return pending&&id==='one'?gate.promise:reply({runId:id,accepted:0});
      return reply(JSON.parse(text).offset?finished(id):{runId:id,accepted:960});
    });
    await join();client.beginGlobRun('one',level);await settle();
    const result=client.completeGlobRun('one',proof);
    client.beginGlobRun('two',level);gate.resolve(reply({accepted:0}));await settle();
    assert.deepEqual(await result,finished('one'));
    assert.deepEqual(requests.map(r=>r.id),['one','one','one','two']);
    assert.deepEqual(requests.slice(1,3).map(r=>JSON.parse(r.text).offset),[0,960]);
  });
}

for(const kind of ['queued','sleeping','late failure']){
  test('departure drops a '+kind+' Glob start without blocking the next player',async t=>{
    const gate=Promise.withResolvers();
    const {client,join,requests,advance}=fixture(t,({id},all)=>{
      if(all.length===1)return kind==='sleeping'?failed():gate.promise;
      return reply({runId:id,accepted:0});
    });
    await join();client.beginGlobRun('old',level);await settle();
    if(kind==='queued')client.beginGlobRun('queued',level);
    client.continueLocally();await join('Violet');client.beginGlobRun('new',level);await settle();
    gate.resolve(kind==='late failure'?failed():reply({accepted:0}));
    await settle();await advance(1000);
    assert.deepEqual(requests.map(r=>r.id),['old','new']);
    assert.equal(client.state().name,'Violet');
  });
}

for(const outcome of ['partial','proof_sequence','unavailable','denied','complete']){
  test('after seat replacement the old upload returns only a durable completion under '+outcome,async t=>{
    const gate=Promise.withResolvers();
    const {client,join,requests,advance}=fixture(t,({name,id},all)=>{
      if(name==='world_glob_begin')return reply({runId:id,accepted:0});
      return all.length===2?gate.promise:reply(finished(id));
    });
    await join();client.beginGlobRun('old',level);
    const result=client.completeGlobRun('old',proof).catch(error=>error.message);await settle();
    assert.equal(requests.length,2);
    client.leave();await join('Violet');client.beginGlobRun('new',level);await settle();
    const responses={
      partial:reply({runId:'old',accepted:960}),
      proof_sequence:reply({status:409,error:'Already stored',code:'proof_sequence',expected:960}),
      unavailable:failed(),denied:reply({status:409,error:'Old run denied'}),complete:reply(finished('old'))
    };
    gate.resolve(responses[outcome]);await settle();await advance(1000);
    assert.deepEqual(await result,outcome==='complete'?finished('old'):null);
    assert.deepEqual(requests.map(r=>r.id),['old','old','new']);
    assert.deepEqual(await client.completeGlobRun('new',proof),finished('new'));
  });
}

test('a released proof-clock wait settles before the former host deadline',async t=>{
  const {client,requests,join,advance}=fixture(t,({name})=>name==='world_glob_begin'?reply({accepted:0}):
    reply({status:425,code:'proof_clock',error:'Ahead of server time',retryAfterMs:14000}));
  await join();client.beginGlobRun('one',level);
  let status='waiting';
  const result=client.completeGlobRun('one',proof).then(value=>{status=value;},()=>{status='failed';});
  await settle();assert.equal(requests.length,2);
  client.continueLocally();await settle();
  assert.equal(status,null);
  await advance(15000);await result;
  assert.equal(requests.length,2);
});

test('a confirmed retry of a finished run does not need a second upload',async t=>{
  const {client,requests,join}=fixture(t,({name,id})=>name==='world_glob_begin'?
    reply(finished(id)):reply({status:409,error:'Duplicate upload'}));
  await join();client.beginGlobRun('one',level);
  assert.deepEqual(await client.completeGlobRun('one',proof),finished('one'));
  assert.equal(requests.length,1);
});

test('same-seat recovery retains bytes across transport and clock retries, then resumes at the next offset',async t=>{
  const packets=[];
  const {client,join,advance}=fixture(t,({name,id,text})=>{
    if(name==='world_glob_begin')return reply({accepted:0});
    packets.push(text);
    if(packets.length===1)return failed();
    if(packets.length===2)return reply({status:425,error:'Replay ahead',code:'proof_clock',retryAfterMs:390});
    if(packets.length===3)return reply({status:409,error:'Already stored',code:'proof_sequence',expected:960});
    return reply(finished(id));
  });
  await join();client.beginGlobRun('same',level);
  const result=client.completeGlobRun('same',proof);
  await settle();await advance(199);assert.equal(packets.length,1);
  await advance(400);assert.equal(packets.length,2);
  await advance(1);assert.deepEqual(await result,finished('same'));
  assert.deepEqual(packets.slice(0,3),Array(3).fill(packets[0]));
  assert.deepEqual(packets.map(text=>JSON.parse(text).offset),[0,0,0,960]);
  assert.deepEqual(JSON.parse(packets[3]).runs,[[2,1,11]]);
});

test('a denied start rejects its own upload while the next level can still finish',async t=>{
  const {client,requests,join}=fixture(t,({name,id})=>{
    if(id==='bad')return reply({status:409,error:'Run conflict',code:'run_conflict'});
    return reply(name==='world_glob_begin'?{accepted:0}:finished(id));
  });
  await join();client.beginGlobRun('bad',level);
  const denied=assert.rejects(client.completeGlobRun('bad',proof),{code:'run_conflict'});
  client.beginGlobRun('next',level);
  const next=client.completeGlobRun('next',proof);
  await denied;
  assert.deepEqual(await next,finished('next'));
  assert.deepEqual(requests.map(r=>r.id),['bad','next','next']);
});
