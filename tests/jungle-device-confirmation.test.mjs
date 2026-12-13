import test from 'node:test';
import assert from 'node:assert/strict';
import {jungleDevice,jungleKey,peaksReceiptKey} from '../plate/jungle-device.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createWorldPlay} from '../plate/world-play.js';
import {createJungleSchedule,lineupTicks} from '../plate/jungle-schedule.js';

function files(){
  const data=new Map(),writes=[];
  let attempt,denied=0,unavailable;
  function mutate(key,value){
    writes.push([key,value]);
    if(value===null)data.delete(key);
    else data.set(key,value);
    if(attempt?.key===key){
      denied=attempt.count;
      unavailable=attempt.readKey;
      attempt=null;
    }
  }
  const storage={
    getItem(key){
      if(denied>0 && key===unavailable){denied--;throw Error('Temporarily unavailable');}
      return data.get(key)??null;
    },
    setItem:mutate,removeItem:key=>mutate(key,null)
  };
  return {storage,data,writes,interrupt(key,count=1,readKey=key){attempt={key,count,readKey};},recover(){denied=0;}};
}

function play(t,f){
  const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  const notices=[];
  const world=createWorldPlay(game,()=>null,s=>notices.push(s));
  world.openJungleDevice(f.storage);
  game.setRatRaceActive(true);
  return {game,session:world.jungle,notices};
}

for(const kind of ['race','spectator','advance'])test('one failed read after booking · '+kind,t=>{
  const f=files();
  if(kind==='advance'){
    const a=play(t,f);
    a.session.request('race');
    const file=JSON.parse(f.data.get(jungleKey));
    const s=file.schedule;
    Object.assign(s,{claims:1,globs:75,holder:s.ticket.owner,residents:[s.ticket.owner],winner:s.ticket.owner});
    Object.assign(s.ticket,{phase:'finished',remaining:0,place:1,ticks:18067,coins:75,extra:0,full:true});
    f.data.set(jungleKey,JSON.stringify({version:1,schedule:s}));
    f.writes.length=0;
  }
  const {session,notices}=play(t,f);
  f.interrupt(jungleKey);
  const booked=session.request(kind);
  const stored=JSON.parse(f.data.get(jungleKey)).schedule;
  assert.deepEqual(booked,stored.ticket);
  assert.deepEqual(session.status,stored);
  assert.equal(stored.globs,kind==='race'?0:kind==='advance'?75:1);
  assert.equal(stored.claims,0);
  assert.equal(session.request('race'),false);
  assert.equal(session.countdown,30);
  assert.equal(f.writes.length,1);
  assert.ok(!notices.some(s=>s.includes('could not be confirmed')));
  const cold=play(t,f).session;
  assert.ok(cold.pendingResume && cold.resume());
  assert.deepEqual(cold.ticket,booked);
});

test('a reservation awaiting verification cannot start or spend again',t=>{
  const f=files(),{session,game,notices}=play(t,f);
  f.interrupt(jungleKey,Infinity);
  assert.equal(session.request('race'),false);
  const first=f.data.get(jungleKey);
  assert.ok(notices.some(s=>s.includes('could not be confirmed')));
  assert.equal(session.ticket,null);
  assert.equal(session.pendingResume,true);
  assert.equal(session.countdown,null);
  assert.equal(session.resume(),false);
  assert.equal(session.resumePlayer(()=>assert.fail('Unverified race')),false);
  game.step(7);
  f.recover();
  assert.equal(session.request('spectator'),false);
  assert.equal(f.data.get(jungleKey),first);
  assert.ok(session.resume());
  assert.deepEqual(session.status,JSON.parse(first).schedule);
  assert.equal(session.ticket.remaining,lineupTicks);
  assert.equal(f.writes.length,1);
  game.step();
  assert.equal(session.ticket.remaining,lineupTicks-1);
});

for(const changed of [jungleKey,peaksReceiptKey])test('changed bytes after a delayed confirmation · '+changed,t=>{
  const f=files(),{session}=play(t,f);
  f.interrupt(jungleKey,Infinity);
  assert.equal(session.request('race'),false);
  f.recover();
  const replacement=JSON.parse(f.data.get(jungleKey));
  replacement.scene.session.tick++;
  f.data.set(changed,JSON.stringify(replacement));
  const before=[...f.data];
  assert.equal(session.resume(),false);
  assert.equal(session.persist(),false);
  assert.equal(session.request('race'),false);
  assert.equal(session.ticket,null);
  assert.deepEqual([...f.data],before);
  assert.equal(f.writes.length,1);
});

test('a silent refusal retains the starter and cannot issue a receipt',t=>{
  const f=files(),{session}=play(t,f);
  const write=f.storage.setItem;
  f.storage.setItem=()=>{};
  assert.equal(session.request('race'),false);
  assert.equal(session.pendingResume,false);
  assert.equal(session.status.globs,1);
  assert.equal(f.data.size,0);
  f.storage.setItem=write;
  assert.equal(session.request('race').id,1);
  assert.equal(session.status.globs,0);
});

test('a second key changing between confirmation reads prevents another write',t=>{
  const f=files(),{session}=play(t,f);
  const get=f.storage.getItem;
  f.interrupt(jungleKey,1,peaksReceiptKey);
  f.storage.getItem=key=>{
    try{return get(key);}
    catch(error){
      f.data.set(peaksReceiptKey,'a different result');
      throw error;
    }
  };
  assert.equal(session.request('race'),false);
  assert.equal(session.request('spectator'),false);
  assert.equal(f.writes.length,1);
  assert.equal(f.data.get(peaksReceiptKey),'a different result');
  assert.equal(session.ticket,null);
});

function forfeit(f){
  const course={id:'rat-001',next:'rat-002',lineup:{seats:Array.from({length:100},(_,i)=>({number:i+1}))},
    raceRecordId:'rat-001/super-s9-r11-1'};
  const s=createJungleSchedule(course),d=jungleDevice(f.storage);
  s.request('race');
  d.write(s.snapshot(),{session:{tick:123}});
  for(let i=0;i<lineupTicks;i++)s.advance(null,null);
  assert.equal(s.ticket.phase,'forfeit');
  return {d,closed:s.snapshot()};
}

test('the exact deferred result can be confirmed while the main file remains full',()=>{
  const f=files(),{d,closed}=forfeit(f);
  const set=f.storage.setItem;
  let denied=0;
  f.storage.setItem=(key,value)=>{
    if(key===jungleKey){denied++;throw new DOMException('No space','QuotaExceededError');}
    set(key,value);
  };
  f.interrupt(peaksReceiptKey,Infinity);
  assert.throws(()=>d.write(closed),/Temporarily unavailable/);
  f.recover();
  d.write(closed);
  assert.equal(d.pendingResult,true);
  assert.equal(denied,1);
  assert.equal(f.writes.length,2);
  assert.deepEqual(jungleDevice(f.storage).saved.schedule,closed);
  f.storage.setItem=set;
  d.write(closed);
  assert.equal(d.pendingResult,false);
});

for(const phase of ['result','receipt','promotion','removal']){
  for(const count of [1,Infinity])test('interrupted '+phase+' confirmation · '+count,()=>{
    const f=files(),{d,closed}=forfeit(f);
    const set=f.storage.setItem;
    if(phase!=='result')f.storage.setItem=(key,value)=>{
      if(key===jungleKey)throw new DOMException('No space','QuotaExceededError');
      set(key,value);
    };
    if(phase==='promotion' || phase==='removal'){
      d.write(closed);
      f.storage.setItem=set;
    }
    const key=phase==='result' || phase==='promotion'?jungleKey:peaksReceiptKey;
    f.interrupt(key,count);
    if(count===1)d.write(closed);
    else{
      assert.throws(()=>d.write(closed));
      assert.throws(()=>d.current());
      f.recover();
      d.current();
    }
    assert.deepEqual(jungleDevice(f.storage).saved.schedule,closed);
    f.storage.setItem=set;
    d.write(closed);
    assert.equal(d.pendingResult,false);
    assert.equal(f.data.has(peaksReceiptKey),false);
    assert.deepEqual(jungleDevice(f.storage).saved.schedule,closed);
    assert.equal(f.writes.filter(([k,v])=>k===jungleKey && JSON.parse(v).schedule.ticket.phase==='forfeit').length,1);
    assert.equal(f.writes.filter(([k])=>k===peaksReceiptKey).length,phase==='result'?0:2);
  });
}
