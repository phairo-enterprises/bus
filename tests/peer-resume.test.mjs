import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto as crypto} from 'node:crypto';
import {IDBFactory,forceCloseDatabase} from 'fake-indexeddb';
import {createNearbyPeers} from '../plate/nearby-peers.js';
import {rationalizePeerEpoch,replayPeerEpoch} from '../plate/peer-race.js';
import {advanceRaceTurn,raceTurnView} from '../spacetimedb/src/world/race-turn.mjs';

const flush=()=>new Promise(setImmediate);
const read=request=>new Promise((resolve,reject)=>{
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
});
async function journal(store){
  const db=await read(store.open('backup-strats-peer-replays',1));
  const rows=await read(db.transaction('epochs').objectStore('epochs').getAll());
  db.close();
  return rows.map(({localIndex,peerSeat,...entry})=>entry);
}

// Run both production clients and the sealed-turn reducer. Replace only
// the transport and time. Each seat has its own replay database.
async function pair(t,intercept=()=>{}){
  let now=0;
  const pcs=[],channels=[],clocks=[],wire=[],votes=[],errors=[];
  const stores=[new IDBFactory(),new IDBFactory()];
  const anchor=[0,300].map(x=>({pose:{x,y:0,z:0,vy:0,steps:0},component:{speed:24,jump:30,gravity:5}}));
  const link={id:crypto.randomUUID(),kind:'race',phase:'open',turns:true,anchor,rtcEpoch:0};
  const seats=stores.map((indexedDB,i)=>{
    class Transport{
      constructor(){this.iceGatheringState='complete';this.connectionState='connected';pcs[i]=this;}
      createDataChannel(label){
        return channels[i]={label,readyState:'open',bufferedAmount:0,close(){this.readyState='closed';},
          send(data){
            const packet={to:1-i,at:now,m:JSON.parse(data)};
            wire.push(structuredClone(packet));
            if(intercept(packet,link))return;
            queueMicrotask(()=>channels[1-i].onmessage({data:JSON.stringify(packet.m)}));
          }};
      }
      async createOffer(){return {type:'offer',sdp:'offer'};}
      async createAnswer(){return {type:'answer',sdp:'answer'};}
      async setLocalDescription(d){this.localDescription=d;}
      async setRemoteDescription(d){
        if(d.type!=='answer')return;
        pcs[1].ondatachannel({channel:pcs[1].createDataChannel('world-race')});
        channels.forEach(c=>c.onopen());
      }
      close(){this.connectionState='closed';}
    }
    const client={crypto,indexedDB,performance:{now:()=>now},RTCPeerConnection:Transport,
      setTimeout,clearTimeout,setInterval(fn){clocks[i]=fn;return 1;},clearInterval(){clocks[i]=null;}};
    return createNearbyPeers(client,async m=>{
      if(!m.op.startsWith('turn'))return {ok:true};
      const reply=advanceRaceTurn(link,i,structuredClone(m));
      if(!reply.ok)errors.push(reply.error);
      if(m.op==='turnDone')votes.push({seat:i,at:now,complete:reply.turn.complete,...m});
      return structuredClone(reply);
    });
  });
  t.after(()=>seats.forEach(s=>s.reset()));
  function poll(i,phase='open'){
    seats[i].observe({peers:[],links:[{...link,peer:'seat-'+(1-i),name:'B',initiator:!i,
      phase,description:phase,turn:structuredClone(raceTurnView(link,i))}]});
  }
  async function connect(){
    poll(0,'accepted');await flush();poll(1,'offer');await flush();poll(0,'answer');await flush();
    seats.forEach((s,i)=>{poll(i);assert.ok(s.position());s.input({x:i?-1:1,z:0,jump:false});});
  }
  await connect();
  async function frame(observe=[0,1]){
    now+=34;
    observe.forEach(i=>poll(i));
    for(const [i,fn] of clocks.entries()){assert.ok(fn,seats[i].state().note);fn();}
    await flush();
    assert.deepEqual(errors,[]);
  }
  async function advance(n,observe){for(let k=0;k<n;k++)await frame(observe);}
  async function until(done,observe,limit=180){
    for(let k=0;k<limit;k++){if(done())return;await frame(observe);}
    assert.fail('Pressure turns failed to make progress');
  }
  const state=()=>seats.map(s=>s.position());
  const journals=()=>Promise.all(stores.map(journal));
  function sync(){poll(0);poll(1);}
  async function settle(){
    sync();
    await until(()=>seats.every(s=>!s.turns.active));
  }
  async function manual(initiator,wait=0){
    const n=(link.turn?.id??0)+1;
    assert.ok(seats[initiator].turns.begin('network'));
    await until(()=>seats.every(s=>s.turns.state?.phase==='planning'));
    await advance(wait);
    for(const seat of seats)assert.ok(seat.turns.submit({size:500,choice:'continue',ability:'input',reaction:'continue',landing:'continue'}));
    await flush();
    await until(()=>link.turn?.id===n && link.turn.complete);
    sync();
  }
  return {link,seats,wire,votes,frame,advance,until,state,journals,poll,manual,settle,stores,connect,
    deliver:({to,m})=>channels[to].onmessage({data:JSON.stringify(m)})};
}

async function verify(f,starts,contacts){
  const rows=await f.journals(),states=f.state();
  assert.deepEqual(states.map(s=>s.hits),[contacts,contacts],'only complete replay batches earn contact credit');
  assert.equal(rows[0].reduce((n,r)=>n+r.proof.contacts.length,0),contacts);
  assert.deepEqual(rows[0].map(r=>r.first),starts);
  assert.deepEqual(rows[0],rows[1],'matching journals including all commands and proofs');
  for(const row of rows[0]){
    assert.equal(row.status,'agreed');
    assert.deepEqual(replayPeerEpoch(row),row.proof);
  }
  assert.deepEqual(states[0].local,states[1].remote);
  assert.deepEqual(states[0].remote,states[1].local);
}

// Intercept just the writer's first open. The metering database and all
// journal reads and transactions still run through the real test factory.
function nextReplayOpen(store,setup){
  const open=store.open.bind(store);
  store.open=(name,...args)=>{
    const request=open(name,...args);
    if(name==='backup-strats-peer-replays'){
      store.open=open;
      setup(request);
    }
    return request;
  };
}

test('the replay journal reopens for a new race after an aborted first open',async t=>{
  const f=await pair(t),first=f.link.id;
  nextReplayOpen(f.stores[0],request=>{
    request.addEventListener('upgradeneeded',()=>queueMicrotask(()=>request.transaction.abort()));
  });
  await f.advance(30);
  for(let i=0;i<30 && f.seats[0].position();i++)await flush();
  assert.equal(f.seats[0].position(),null);
  assert.match(f.seats[0].state().note,/Local replay storage failed/);
  for(const seat of f.seats)seat.reset();
  f.link.id=crypto.randomUUID();
  await f.connect();

  await f.advance(10);
  const draft={choice:'continue',size:500,ability:'input',reaction:'continue'};
  const forecast=f.seats[0].predictions(draft);
  assert.equal(forecast.next().value.x,0,'opposing inputs predict continued contact');
  f.seats[1].input({x:1,z:0,jump:false});
  await f.advance(1);
  assert.equal(forecast.next().done,true,'new measurements retire the stale forecast');
  assert.equal(f.seats[0].predictions(draft).next().value.x,144);
  await f.advance(19);
  assert.ok(f.seats[0].position(),f.seats[0].state().note);
  const [left,right]=await f.journals();
  assert.deepEqual(left.map(row=>row.id),[f.link.id]);
  assert.deepEqual(right.filter(row=>row.id===f.link.id),left);
  assert.equal(right.filter(row=>row.id===first).length,1);
  const [row]=left;
  assert.equal(row.status,'agreed');
  assert.equal(row.proof.contacts.length,10);
  assert.equal(rationalizePeerEpoch(row,row.proof).status,'verified');
  const copy=structuredClone(row);
  copy.commands.at(-1)[1]=null;
  assert.deepEqual(rationalizePeerEpoch(copy,row.proof),{status:'compatible',
    inferred:[{slot:30,seat:1,input:{x:1,z:0,jump:false}}]});
  assert.deepEqual((await f.journals())[0],left,'sparse review cannot change retained evidence');
});

test('the replay journal reopens after a forced close before ordered repair',async t=>{
  const f=await pair(t,({to,m})=>to===1 && m.t==='proof' && m.slot===60);
  let writer;
  nextReplayOpen(f.stores[1],request=>request.addEventListener('success',()=>{writer=request.result;}));
  await f.advance(30);
  await verify(f,[1],30);
  const closed=new Promise(resolve=>writer.addEventListener('close',resolve));
  forceCloseDatabase(writer);
  await closed;
  await f.advance(30);
  assert.equal(f.state()[1].confirmed,30);
  await f.advance(31);
  assert.ok(f.seats[1].position(),f.seats[1].state().note);
  assert.equal(f.state()[1].confirmed,90);
  assert.ok(f.wire.some(p=>p.to===1 && p.m.t==='turn-pong' && p.m.proofs?.[0].slot===60));
  await verify(f,[1,31,61],90);
});

for(const [target,loss] of [[0,'payload'],[1,'response']]){
  test('a quick link survives one lost repair '+loss+' at the resume vote',async t=>{
    let lost;
    const f=await pair(t,packet=>{
      const {m,to}=packet;
      if(to!==target)return;
      if(m.t==='proof' && m.slot===45)return true;
      if(m.t==='turn-pong' && m.proofs?.length && !lost){
        lost=structuredClone(packet);
        if(loss==='response')return true;
        delete m.proofs;
      }
    });
    // Use the prior ordinary pong as a fresh heartbeat. Only one repair
    // probe then fits before the two short manual plans finish.
    await f.manual(target,4);
    await f.advance(30);
    assert.equal(f.state()[target].confirmed,15);
    await f.manual(target);
    assert.equal(lost.m.proofs[0].generation,1);
    const signed=f.votes.filter(v=>v.round===2);
    assert.equal(signed.length,2);
    assert.deepEqual(signed[0].end,signed[1].end);
    assert.ok(f.wire.some(p=>p.to===target && p.m.t==='turn-pong' && !p.m.proofs &&
      p.at<lost.at && signed[0].at-p.at<1800));
    await f.settle();
    await f.advance(30);
    await verify(f,[1,16,46,61,76],105);
    assert.deepEqual(f.state().map(s=>s.confirmed),[105,105]);
    assert.deepEqual(signed.map(v=>v.healthy),[target!==0,target!==1]);
    assert.ok(f.votes.filter(v=>v.round===3).every(v=>v.healthy));
    const after=f.state();
    f.deliver(lost);
    f.deliver({to:target,m:lost.m.proofs[0]});
    assert.deepEqual(f.state(),after);
    assert.ok(f.wire.some(p=>p.m.t==='input' && p.m.generation===3 && p.m.slot===76));
    assert.ok(!f.wire.some(p=>p.m.t==='input' && p.m.generation===2));
  });
}

test('both seats lose repair data through the first turn and resume with the full prefix',async t=>{
  const lost=[];
  const f=await pair(t,({m,to},link)=>{
    if(m.t==='proof' && m.slot===30)return true;
    if(m.t==='turn-pong' && m.proofs?.length && !link.turn?.complete && link.turn?.id===1){
      lost.push(to);
      delete m.proofs;
    }
  });
  await f.advance(30);
  f.seats[0].turns.begin('network');
  await f.until(()=>f.link.turn?.complete);
  assert.deepEqual(new Set(lost),new Set([0,1]));
  await f.settle();
  await f.advance(30);
  await verify(f,[1,31,46,61],90);
  assert.deepEqual(f.votes.map(v=>v.healthy),[false,false,true,true]);
});

test('a legacy pong without repairs cannot hold both seats forever or grant unproved credit',async t=>{
  let stale;
  const f=await pair(t,packet=>{
    const {m,to}=packet;
    if(to===0 && m.t==='proof' && m.slot===30){stale=packet;return true;}
    if(to===0 && m.t==='turn-pong')delete m.proofs;
  });
  await f.advance(30);
  f.seats[0].turns.begin('network');
  await f.settle();
  const before=f.state();
  f.deliver(stale);
  assert.deepEqual(f.state(),before);
  await f.advance(30);
  assert.equal(f.link.turn.id,2);
  assert.deepEqual(f.votes.map(v=>v.healthy),[false,true,true,true]);
  assert.deepEqual(f.state().map(s=>s.confirmed),[90,90]);
  assert.deepEqual(f.state().map(s=>s.hits),[60,90]);
  assert.deepEqual((await f.journals()).map(rows=>rows.map(e=>e.first)),[[31,46,61],[1,31,46,61]]);
});

for(const skipped of [5,9]){
  test('one seat resumes '+skipped+' frames early and the next hold stays in its generation',async t=>{
    const f=await pair(t);
    await f.advance(30);
    f.seats[0].turns.begin('network');
    await f.until(()=>f.link.turn?.complete);
    assert.deepEqual(f.seats.map(s=>s.turns.active),[true,false]);
    await f.advance(skipped,[1]);
    assert.equal(f.state()[1].backlog,Math.min(8,skipped));
    if(skipped===9){
      // The early seat has reached the backlog limit. The other seat sees
      // round two directly, without observing completion of round one.
      assert.equal(f.link.turn.id,2);
      assert.equal(f.link.turn.previousResume,true);
    }else{
      f.poll(0);
      await f.advance(2);
      assert.equal(f.state()[0].slot,47);
      assert.ok(f.seats[0].turns.begin('network'));
    }
    await f.settle();
    await f.advance(30);
    const first=skipped===9?46:48;
    await verify(f,[1,31,first,first+15],90);
    assert.deepEqual(f.state().map(s=>s.confirmed),[first+44,first+44]);
    assert.ok(f.wire.some(p=>p.m.t==='proof' && p.m.generation===2 && p.m.slot===first+44));
  });
}

test('an immediate manual retry can finish before the normal probe interval',async t=>{
  let block=true;
  const f=await pair(t,({to,m})=>{
    if(to!==1)return;
    if(m.t==='proof' && m.slot===30)return true;
    if(block && m.t==='turn-pong')delete m.proofs;
  });
  await f.advance(30);
  await f.manual(1,1);
  block=false;
  await f.until(()=>f.seats.every(s=>s.turns.state?.phase==='planning'));
  for(const seat of f.seats)assert.ok(seat.turns.submit({size:500,choice:'continue',ability:'input',reaction:'continue',landing:'continue'}));
  await flush();
  await f.until(()=>f.link.turn?.id===2 && f.link.turn.complete);
  await f.settle();await f.advance(30);
  const [first,second]=f.votes.filter(v=>v.seat===1);
  assert.ok(second.at-first.at<600);
  assert.ok(f.wire.some(p=>p.to===1 && p.at>first.at && p.at<second.at && p.m.proofs?.length));
  await verify(f,[1,31,46,61],90);
});

test('a rewind removes the last proof gap before either seat votes to resume',async t=>{
  let lastInput;
  const f=await pair(t,packet=>{
    if(packet.to===1 && packet.m.t==='input' && packet.m.slot===30){
      lastInput=packet;return true;
    }
  });
  await f.advance(30);
  assert.deepEqual(f.state().map(s=>s.slot),[30,29]);
  f.seats[0].turns.begin('network');
  await f.settle();
  assert.ok(f.wire.some(p=>p.m.missingProofs?.[0].slot===30));
  assert.deepEqual(f.votes.map(v=>v.healthy),[true,true]);
  const after=f.state();
  f.deliver(lastInput);
  assert.deepEqual(f.state(),after);
  await f.advance(30);
  await verify(f,[30,45],45);
  assert.deepEqual(f.state().map(s=>s.confirmed),[74,74]);
});

test('a delayed repair response after the retry expires cannot credit an abandoned generation',async t=>{
  let reply;
  const f=await pair(t,packet=>{
    const {to,m}=packet;
    if(to!==1)return;
    if(m.t==='proof' && [30,90].includes(m.slot))return true;
    if(m.t==='turn-pong' && m.proofs?.[0].slot===30){
      if(!reply){reply=packet;return true;}
      delete m.proofs;
    }
  });
  await f.advance(30);
  f.seats[1].turns.begin('network');
  await f.settle();
  await f.until(()=>f.state().every(s=>s.slot===90));
  assert.equal(f.link.turn.id,2);
  assert.equal(f.state()[1].hits,30);
  const before=f.state();
  f.deliver(reply);
  assert.deepEqual(f.state(),before);
  f.seats[1].turns.begin('network');
  await f.settle();
  assert.equal(f.link.turn.id,3);
  assert.deepEqual(f.state().map(s=>s.hits),[105,75]);
  const [left,right]=await f.journals();
  assert.deepEqual(left.map(e=>e.first),[1,31,46,61,91]);
  assert.deepEqual(right,left.slice(1));
});
