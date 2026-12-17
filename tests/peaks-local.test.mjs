import {peaksFast as quick,peaksSteps,peaksWalk,dashStory} from './start-race.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createWorldPlay} from '../plate/world-play.js';
import {RAT_MAPS} from '../plate/rat-maps.js';
import {createJungleSchedule,junglePlayer} from '../plate/jungle-schedule.js';
import {jungleKey,peaksReceiptKey} from '../plate/jungle-device.js';
import {createRaceRecords} from '../plate/race-records.js';

const allJumps=[...peaksSteps.flat(),['d',peaksWalk]];
function drive(game,plan){
  for(const [chord,n] of plan){
    if(chord.includes('d'))game.press('right');
    if(chord.includes('j'))game.press('jump');
    if(chord.includes('h'))game.press('dash');
    game.step();
    game.press('dash',false);
    game.press('jump',false);
    if(n>1)game.step(n-1);
    game.press('right',false);
  }
}
function fixture(t,fromDisk=null,options={},storage,storyFile=dashStory){
  const exits=[],messages=[];
  const game=createPlateGame(null,{maps:RAT_MAPS,sharedJungleGround:sharedJungleWorld,
    onExit:(id,result)=>exits.push({id,...result}),...options});
  t.after(()=>game.destroy());
  const world=createWorldPlay(game,()=>null,m=>messages.push(m));
  game.start({mode:'play',storyFile});
  assert.equal(game.getMovementSource(),'gravy');
  game.setRatRaceActive(true);
  const hub=game.courtyardMap,c=hub.sharedJungle;
  const earned=createJungleSchedule(c);
  const issued=earned.request('race');
  for(let i=0;i<issued.remaining;i++)earned.advance(hub.space,{...c.lineup.seats[0],grounded:true});
  assert.equal(earned.finish({ticks:18067,gateIndex:3,coins:75,order:[junglePlayer],entries:100}).place,1);
  const files=fromDisk??new Map([[jungleKey,JSON.stringify({version:1,schedule:earned.snapshot()})]]);
  world.openJungleDevice(storage??{getItem:key=>files.get(key)??null,setItem:(k,v)=>files.set(k,v),removeItem:k=>files.delete(k)},options.raceRecords);
  const j=world.jungle;
  const peers=()=>world.view(game.getState()).peers?.filter(row=>row.strawman)??[];
  async function enter(kind='advance'){
    await j.prepare(kind);
    const ticket=j.request(kind);
    assert.equal(ticket.number,0);
    game.step(ticket.remaining);
    assert.equal(game.mapId,'rat-002');
    return ticket;
  }
  return {game,world,j,peers,files,messages,exits,enter};
}

test('base Gravy Guy completes a paid Peaks run with no dash or movement swap',async t=>{
  const {game,j,exits,enter}=fixture(t,null,{},undefined,null);
  const ticket=await enter();
  assert.equal(game.getMovementSource(),'gravy');
  assert.equal(game.getState().hasDash,false);
  const jumps=[202,336,423,538,656,714];
  drive(game,[['d',jumps[0]],...jumps.map((tick,i)=>['dj',(jumps[i+1]??808)-tick])]);
  assert.equal(game.getMovementSource(),'gravy');
  assert.deepEqual(exits,[{id:'rat-002',ticks:808,bestTicks:808,gateCount:0,ranked:true,place:100}]);
  assert.deepEqual([j.ticket.id,j.ticket.phase,j.ticket.ticks,j.ticket.place],[ticket.id,'finished',808,100]);
  assert.equal(j.status.claims,0);
});

test('a slower crossing places once without granting Level Three or a second Jungle windfall',async t=>{
  const {game,j,files,exits,enter,world}=fixture(t);
  const entry=await enter();
  drive(game,allJumps);
  assert.equal(game.mapId,'rat-002');
  assert.deepEqual(exits,[{id:'rat-002',ticks:2645,bestTicks:2645,gateCount:0,ranked:true,place:100}]);
  assert.deepEqual([j.ticket.id,j.ticket.phase,j.ticket.ticks,j.ticket.place],[entry.id,'finished',2645,100]);
  const end=j.status;
  assert.equal(end.peaks.winner,'jungle-2');
  assert.equal(end.peaks.holder,end.peaks.winner);
  assert.equal(end.holder,junglePlayer);
  assert.equal(end.winner,junglePlayer);
  assert.deepEqual([end.claims,end.globs,end.banked],[0,0,75]);
  const saved=files.get(jungleKey);
  assert.ok(game.enterMap('rat-002'));
  drive(game,quick);
  assert.equal(exits.length,1);
  assert.equal(game.mapId,'rat-002');
  assert.equal(game.getState().race,null);
  assert.equal(files.get(jungleKey),saved);
  assert.ok(game.enterMap(game.courtyardMap.id));
  assert.equal(j.peaksStart,undefined);
  const result=world.capture({portable:false}).app.results.at(-1);
  assert.equal(result.outcome,'Peaks · Place 100');
  const opened=fixture(t,files);
  assert.deepEqual(opened.j.status,end);
  assert.equal(opened.j.request('advance'),false);
  assert.equal(opened.j.request('race').number,1);
});

test('pause and return keep a paid Peaks run ranked and settle its original ticket once',async t=>{
  const {game,j,world,enter,files,exits,peers}=fixture(t);
  const entry=await enter();
  drive(game,quick.slice(0,2));
  const frame=game.getState(),field=peers(),saved=files.get(jungleKey),signal=j.peaksStart;
  assert.equal(world.beginDemo,undefined);
  assert.equal(frame.race.ranked,true);
  assert.equal(field.length,99);
  game.setPaused(true);
  game.step(120);
  game.setPaused(false);
  world.takeOver();
  assert.equal(game.getState().tick,frame.tick);
  assert.deepEqual(game.getState().actor,frame.actor);
  assert.deepEqual(game.getState().race,frame.race);
  assert.deepEqual(peers(),field);
  assert.equal(j.peaksStart,signal);
  assert.equal(files.get(jungleKey),saved);
  drive(game,quick.slice(2));
  assert.deepEqual([j.ticket.id,j.ticket.phase,j.ticket.ticks,j.ticket.place],[entry.id,'finished',408,1]);
  assert.equal(exits.length,1);
  assert.equal(exits[0].ranked,true);
  assert.equal(game.mapId,'rat-003');
});

test('a movement component change can reach the finish but cannot settle a paid ticket or record a best',async t=>{
  const {game,j,world,enter,files,exits,messages}=fixture(t);
  await enter();
  const before=files.get(jungleKey),start=j.peaksStart;
  assert.equal(world.beginDemo,undefined);
  const paid=j.ticket;
  world.takeOver();
  assert.equal(game.getState().race.ranked,true);
  assert.deepEqual(j.ticket,paid);
  // Use the normal Movement choice, then return to Gravy before the first step.
  assert.ok(game.setMovement('spring'));
  assert.equal(game.getState().race.ranked,false);
  assert.ok(game.setMovement('gravy'));
  assert.equal(game.getState().race.ranked,false);
  drive(game,quick);
  assert.equal(game.mapId,'rat-002');
  assert.equal(game.getState().race.bestTicks,null);
  assert.equal(game.getState().race.elapsedTicks,408);
  game.interact();
  game.step(10);
  assert.equal(messages.filter(m=>m==='Peaks · Unranked finish').length,1);
  assert.equal(j.ticket.phase,'admitted');
  assert.equal(files.get(jungleKey),before);
  assert.equal(exits.length,0);
  // Re-entering at the actual start leaves the match and the signal intact.
  assert.ok(game.enterMap('rat-002'));
  assert.equal(j.peaksStart,start);
  assert.equal(game.getState().race.ranked,true);
  drive(game,quick);
  assert.equal(j.ticket.ticks,826);
  assert.equal(j.ticket.place,100);
  assert.equal(exits.length,1);
  assert.equal(game.mapId,'rat-002');
});

test('a failed Level Three load retries from the paid finish without replaying the result',async t=>{
  const next=RAT_MAPS.find(m=>m.id==='rat-003');
  const maps=RAT_MAPS.map(m=>m===next?{id:m.id,name:m.name,campaign:m.campaign,chunk:6}:m);
  let now=10000,attempts=0,request=Promise.withResolvers();
  t.mock.method(Date,'now',()=>now);
  const {game,j,enter,exits,world,files}=fixture(t,null,{maps,canPrefetchCourse:()=>false,
    loadMap(target){assert.equal(target.id,next.id);attempts++;return request.promise;}});
  await enter();
  drive(game,quick);
  assert.equal(game.mapId,'rat-002');
  assert.ok(game.getState().courseLoading);
  assert.equal(attempts,1);
  const paid=files.get(jungleKey);
  const finish=structuredClone(j.ticket);
  assert.equal(finish.ticks,408);
  assert.equal(finish.place,1);
  assert.equal(exits.length,1);
  request.reject(Error('unavailable'));
  await new Promise(setImmediate);
  assert.equal(game.getState().courseLoading,false);
  assert.equal(game.getState().race,null);
  request=Promise.withResolvers();
  now+=2999;
  game.step(5);
  assert.equal(attempts,1);
  now++;
  game.step();
  assert.equal(attempts,2);
  assert.ok(game.getState().courseLoading);
  request.resolve(next);
  await new Promise(setImmediate);
  assert.equal(game.mapId,next.id);
  assert.equal(j.peaksStart,undefined);
  assert.deepEqual(j.ticket,finish);
  assert.equal(files.get(jungleKey),paid);
  assert.equal(exits.length,1);
  assert.ok(game.enterMap('backup-strats'));
  assert.equal(world.capture({portable:false}).app.results.filter(r=>r.outcome==='Peaks · Place 1').length,1);
});

test('restarting after a fall preserves the signal and opponent positions',async t=>{
  const {game,j,peers,exits,enter}=fixture(t);
  await enter();
  const start=j.peaksStart;
  assert.equal(peers().length,99);
  drive(game,[['d',259]]);
  assert.equal(game.getState().actor.x,49);
  assert.equal(game.getState().race.elapsedTicks,259);
  const previous=peers();
  assert.ok(previous.every(row=>row.x>49));
  assert.ok(game.enterMap('rat-002'));
  assert.deepEqual(peers(),previous);
  assert.equal(j.peaksStart,start);
  assert.equal(game.getState().race.elapsedTicks,259);
  drive(game,quick);
  assert.equal(j.ticket.ticks,667);
  assert.ok(j.ticket.place>1);
  assert.equal(exits.length,1);
  assert.equal(game.mapId,'rat-002');
});

for(const kind of ['advance','spectator'])test('direct '+kind+' waits for the checked field once before banking',async t=>{
  const {game,j,peers,messages}=fixture(t);
  const ticket=j.request(kind);
  game.step(ticket.remaining);
  assert.equal(game.mapId,'backup-strats');
  assert.equal(j.ticket.remaining,1);
  assert.equal(j.status.banked,0);
  // No menu preflight. Let the asynchronous local field decode complete.
  for(let attempt=0;attempt<200 && game.mapId==='backup-strats';attempt++){
    await new Promise(resolve=>setTimeout(resolve,5));
    game.step();
  }
  assert.equal(game.mapId,'rat-002');
  assert.equal(j.ticket.id,ticket.id);
  assert.equal(j.ticket.phase,'admitted');
  assert.equal(j.status.banked,kind==='advance'?75:0);
  assert.equal(j.status.claims,kind==='advance'?0:1);
  assert.equal(peers().length,kind==='advance'?99:100);
  assert.equal(messages.filter(m=>m.startsWith('Level Two ·')).length,1);
  game.step(20);
  assert.equal(messages.filter(m=>m.startsWith('Level Two ·')).length,1);
});

test('a spectator finish and an ordinary Peaks visit never share match results',async t=>{
  const {game,world,j,files,exits,enter,peers}=fixture(t);
  await enter('spectator');
  const original=files.get(jungleKey);
  drive(game,quick);
  assert.equal(game.mapId,'rat-002');
  assert.equal(game.getState().race,null);
  assert.equal(exits.length,0);
  assert.equal(files.get(jungleKey),original);
  assert.equal(world.beginDemo,undefined);
  const frame=game.getState();
  game.setPaused(true);
  game.step(3);
  assert.equal(game.mapId,'rat-002');
  assert.equal(game.getState().tick,frame.tick);
  assert.deepEqual(game.getState().actor,frame.actor);
  game.setPaused(false);
  world.takeOver();
  assert.ok(j.watching);
  assert.equal(game.getState().race,null);
  assert.equal(files.get(jungleKey),original);
  game.enterMap(game.courtyardMap.id);
  game.enterMap('rat-002');
  assert.equal(peers().length,0);
  drive(game,allJumps);
  assert.equal(game.mapId,'rat-003');
  assert.equal(exits.length,1);
  assert.equal(exits[0].place,undefined);
  assert.equal(files.get(jungleKey),original);
});

// All processes use fresh games. Only the disposable device survives a close.
test('an unwritable device cannot publish conflicting wins from the same ticket',async t=>{
  const {game,j,world,files,exits,messages}=fixture(t);
  await j.prepare('advance');
  const ticket=j.request('advance');
  game.step(ticket.remaining-1);
  assert.ok(j.persist());
  const reserved=files.get(jungleKey),write=files.set;
  let writes=0;
  files.set=()=>{writes++;throw new DOMException('Full','QuotaExceededError');};
  game.step();
  drive(game,quick);
  game.step(240);
  assert.equal(game.mapId,'rat-002');
  assert.equal(exits.length,0);
  assert.equal(j.status.peaks,undefined);
  assert.equal(game.getState().race.bestTicks,null);
  assert.equal(files.get(jungleKey),reserved);
  assert.equal(messages.filter(m=>m.includes('device space')).length,1);
  assert.ok(writes<12);
  files.set=write;
  // The same device accepts a real save again after the finish frame.
  // A later save cannot change the crossing time or computed order.
  assert.ok(j.persist());
  game.step();
  assert.equal(j.ticket.ticks,408);
  assert.equal(j.ticket.place,1);
  assert.equal(exits.length,1);
  assert.equal(exits[0].ticks,408);
  assert.equal(exits[0].bestTicks,408);
  assert.equal(game.mapId,'rat-003');
  assert.ok(game.enterMap(game.courtyardMap.id));
  const results=world.capture({portable:false}).app.results.filter(r=>r.outcome==='Peaks · Place 1');
  assert.equal(results.length,1);
  assert.equal(results[0].elapsedMs,Math.round(408*1000/120));
  const next=fixture(t,files);
  assert.equal(next.j.resume(),false);
  assert.deepEqual(next.j.status,j.status);
});

for(const phase of ['both','result','discard'])test('interrupted Peaks save · '+phase+' · recover independently of World saves',async t=>{
  const files=new Map();
  let deny=false;
  const write=files.set.bind(files);
  files.set=(key,value)=>{
    if(key===jungleKey && deny && (phase==='both' || JSON.parse(value).schedule.ticket.phase==='finished')){
      if(phase==='discard')return files;
      throw new DOMException('No space','QuotaExceededError');
    }
    return write(key,value);
  };
  const initial=fixture(t);
  write(jungleKey,initial.files.get(jungleKey));
  const a=fixture(t,files);
  await a.j.prepare('advance');
  const paid=a.j.request('advance');
  a.game.step(paid.remaining-1);
  assert.ok(a.j.persist());
  const stale=fixture(t,files);
  assert.equal(stale.j.pendingResume,true);
  deny=true;
  a.game.step();
  assert.equal(a.game.mapId,'rat-002');
  drive(a.game,quick);
  assert.equal(a.exits.length,1);
  assert.equal(a.exits[0].place,1);
  assert.equal(a.game.mapId,'rat-003');
  const won=a.j.status;
  assert.deepEqual([won.ticket.id,won.ticket.place,won.banked,won.claims],[paid.id,1,75,0]);
  const before=Array.from(files);
  assert.equal(stale.j.resume(),false);
  assert.deepEqual(Array.from(files),before);
  const b=fixture(t,files);
  assert.equal(b.j.pendingResume,false);
  assert.deepEqual(b.j.status,won);
  assert.equal(b.j.resume(),false);
  assert.equal(b.j.request('advance'),false);
  deny=false;
  assert.ok(b.j.persist());
  assert.deepEqual(JSON.parse(files.get(jungleKey)),{version:1,schedule:won});
  assert.equal(b.j.request('race').id,paid.id+1);
  const c=fixture(t,files);
  assert.equal(c.j.status.ticket.id,paid.id+1);
  assert.equal(c.j.status.peaks.holder,junglePlayer);
  assert.equal(c.j.status.banked,75);
  assert.equal(c.j.status.claims,0);
});

// The runtime and the World share the same personal records on normal Play.
// Only the files survive a cold start. The driver never injects a Peaks time.
function timingDevice(){
  const files=new Map(),writes=[];
  let denied,unreadable=false,refuseBest=false,full=false;
  const storage={
    get length(){return files.size;},key:i=>[...files.keys()][i],
    getItem(k){
      if(unreadable && (k===jungleKey || k===peaksReceiptKey))throw Error('cannot confirm');
      return files.get(k)??null;
    },
    setItem(k,v){
      if((full && k===jungleKey) || (refuseBest && k.startsWith('max.plate.race-best.')))
        throw new DOMException('Full','QuotaExceededError');
      files.set(k,v);
      writes.push(k);
      if(k===denied)unreadable=true;
    },
    removeItem:k=>files.delete(k)
  };
  return {files,writes,storage,interrupt(receipt=false){full=receipt;denied=receipt?peaksReceiptKey:jungleKey;},
    refuseBest(){refuseBest=true;},recover(){denied=null;unreadable=false;refuseBest=false;full=false;}};
}
function playTimed(t,device){
  const records=createRaceRecords(device.storage);
  return {...fixture(t,device.files,{raceRecords:records},device.storage),records};
}
const peaksKey=ticks=>'max.plate.race-best.v1/rat-002/'+ticks;
async function paidVisit(t,device){
  device.files.set(jungleKey,fixture(t).files.get(jungleKey));
  const a=playTimed(t,device);
  await a.enter();
  assert.equal(a.j.status.ticket.phase,'admitted');
  return a;
}

for(const [plan,ticks,place] of [[quick,408,1],[allJumps,2645,100]]){
  for(const receipt of [false,true])for(const hide of [false,true]){
    test('Peaks timing · '+ticks+' · '+(receipt?'receipt':'main')+' · '+(hide?'hide without a frame':'cold before retry'),async t=>{
      const device=timingDevice(),a=await paidVisit(t,device);
      device.interrupt(receipt);
      drive(a.game,plan);
      const end=a.game.getState().tick;
      assert.equal(a.j.ticket.phase,'admitted');
      assert.equal(a.records.get('rat-002'),undefined);
      assert.equal(device.files.has(peaksKey(ticks)),false);
      const bytes=device.files.get(receipt?peaksReceiptKey:jungleKey);
      const finished=JSON.parse(receipt?JSON.parse(bytes).after:bytes).schedule;
      assert.deepEqual([finished.ticket.ticks,finished.ticket.place],[ticks,place]);
      device.recover();
      if(hide){
        assert.ok(a.j.persist());
        assert.equal(a.game.getState().tick,end);
        assert.equal(a.records.get('rat-002'),ticks);
        assert.equal(a.exits.length,0);
      }
      for(let i=0;i<2;i++){
        const b=playTimed(t,device);
        assert.deepEqual(b.j.status,finished);
        assert.equal(b.records.get('rat-002'),ticks);
        assert.ok(b.records.retained('rat-002'));
        assert.deepEqual(b.exits,[]);
        assert.equal(b.j.resume(),false);
      }
      assert.equal(device.writes.filter(k=>k===peaksKey(ticks)).length,1);
      assert.equal(device.files.get(receipt?peaksReceiptKey:jungleKey),bytes);
    });
  }
}
test('a stored Peaks result without the observed crossing never supplies a personal time',async t=>{
  const device=timingDevice(),a=await paidVisit(t,device);
  const simulated=createJungleSchedule(a.game.courtyardMap.sharedJungle,a.j.status);
  simulated.finishPeaks({ticks:408,entries:100,order:[junglePlayer]});
  device.files.set(jungleKey,JSON.stringify({version:1,schedule:simulated.snapshot()}));
  const b=playTimed(t,device);
  assert.equal(b.j.ticket.ticks,408);
  assert.ok(b.j.persist());
  assert.equal(b.records.get('rat-002'),undefined);
  assert.equal(device.files.has(peaksKey(408)),false);
});
test('lost confirmation and a changed device with the same time and ticket do not record a finish',async t=>{
  const device=timingDevice(),a=await paidVisit(t,device);
  device.interrupt();
  drive(a.game,quick);
  device.recover();
  const changed=JSON.parse(device.files.get(jungleKey));
  changed.schedule.banked++;
  device.files.set(jungleKey,JSON.stringify(changed));
  assert.equal(a.j.persist(),false);
  const b=playTimed(t,device);
  assert.deepEqual(b.j.status,changed.schedule);
  assert.equal(b.records.get('rat-002'),undefined);
  assert.equal(device.files.has(peaksKey(408)),false);
});
test('a faster Peaks best survives an interrupted 100th place result',async t=>{
  const device=timingDevice();
  device.files.set(peaksKey(408),'1');
  const a=await paidVisit(t,device);
  device.interrupt();
  drive(a.game,allJumps);
  device.recover();
  const b=playTimed(t,device);
  assert.equal(b.j.ticket.ticks,2645);
  assert.equal(b.records.get('rat-002'),408);
  assert.equal(device.files.has(peaksKey(2645)),false);
  assert.equal(device.files.get(peaksKey(408)),'1');
});

test('page hide retries the denied personal time and keeps the earlier best until confirmation',async t=>{
  const d=timingDevice();
  d.files.set(peaksKey(2645),'1');
  const a=await paidVisit(t,d);
  d.refuseBest();
  drive(a.game,quick);
  assert.equal(a.j.ticket.phase,'finished');
  assert.equal(a.exits.length,1);
  const tick=a.game.getState().tick;
  const original=d.files.get(jungleKey);
  assert.equal(a.records.get('rat-002'),408);
  assert.equal(a.records.retained('rat-002'),false);
  assert.ok(a.j.persist());
  assert.equal(createRaceRecords(d.storage).get('rat-002'),2645);
  d.recover();
  assert.ok(a.j.persist());
  assert.equal(a.game.getState().tick,tick);
  assert.equal(a.exits.length,1);
  assert.equal(d.files.get(jungleKey),original);
  assert.equal(d.files.has(peaksKey(2645)),false);
  assert.equal(createRaceRecords(d.storage).get('rat-002'),408);
});

test('a late write from an older session cannot replace a later interrupted finish',async t=>{
  const d=timingDevice(),a=await paidVisit(t,d);
  d.interrupt();
  drive(a.game,quick);
  d.recover();
  // A different finish can have the same ticket number on a replaced device.
  const later=timingDevice(),b=await paidVisit(t,later);
  later.interrupt();
  drive(b.game,allJumps);
  later.recover();
  d.files.clear();
  for(const [key,value] of later.files)d.files.set(key,value);
  const before=[...d.files];
  assert.equal(a.j.persist(),false);
  assert.deepEqual([...d.files],before);
  const cold=playTimed(t,d);
  assert.equal(cold.j.ticket.ticks,2645);
  assert.equal(cold.records.get('rat-002'),2645);
  assert.equal(d.files.has(peaksKey(408)),false);
});

test('leaving Peaks during a write refusal cannot lose the eventual confirmed time',async t=>{
  const d=timingDevice(),a=await paidVisit(t,d);
  const write=d.storage.setItem;
  d.storage.setItem=()=>{throw new DOMException('Full','QuotaExceededError');};
  drive(a.game,quick);
  assert.equal(a.j.ticket.phase,'admitted');
  assert.equal(a.records.get('rat-002'),undefined);
  assert.ok(a.game.enterMap(a.game.courtyardMap.id));
  assert.equal(a.j.peaksStart,undefined);
  assert.equal(a.records.get('rat-002'),undefined);
  d.storage.setItem=write;
  assert.ok(a.j.persist());
  assert.equal(a.j.ticket.ticks,408);
  assert.equal(a.records.get('rat-002'),408);
  assert.equal(a.exits.length,0);
  assert.equal(playTimed(t,d).records.get('rat-002'),408);
});

for(const blocked of ['retry read','time write'])test('receipt promotion during a blocked '+blocked+' keeps the time recoverable',async t=>{
  const d=timingDevice(),a=await paidVisit(t,d);
  d.interrupt(true);
  drive(a.game,quick);
  d.recover();
  const saved=JSON.parse(d.files.get(peaksReceiptKey)).after;
  const get=d.storage.getItem;
  if(blocked==='retry read')d.storage.getItem=k=>{
    if(k==='max.local-demo.peaks-time-retry.v1')throw Error('Read denied');
    return get(k);
  };
  else d.refuseBest();
  const b=playTimed(t,d);
  assert.equal(b.j.ticket.phase,'finished');
  assert.equal(b.records.retained('rat-002'),false);
  assert.ok(b.j.persist());
  assert.equal(d.files.has(peaksReceiptKey),false);
  assert.equal(d.files.get(jungleKey),saved);
  d.storage.getItem=get;
  d.recover();
  const c=playTimed(t,d);
  assert.equal(c.records.get('rat-002'),408);
  assert.equal(c.records.retained('rat-002'),true);
  assert.deepEqual([...d.files.keys()].sort(),[jungleKey,peaksKey(408)].sort());
  assert.deepEqual(c.exits,[]);
});

for(const block of ['read','best'])for(const receipt of [false,true])
  test('a new booking after a blocked '+block+' preserves the observed '+(receipt?'receipt':'main')+' time',async t=>{
    const d=timingDevice(),a=await paidVisit(t,d);
    d.interrupt(receipt);
    drive(a.game,quick);
    d.recover();
    const key='max.local-demo.peaks-time-retry.v1',read=d.storage.getItem;
    if(block==='read')d.storage.getItem=k=>{
      if(k===key)throw Error('Retry unavailable');
      return read(k);
    };
    else d.refuseBest();
    const b=playTimed(t,d);
    assert.equal(b.j.ticket.phase,'finished');
    assert.equal(b.records.retained('rat-002'),false);
    d.storage.getItem=read;
    d.recover();
    const booked=b.j.request('race');
    assert.equal(booked.id,a.j.ticket.id+1);
    assert.deepEqual(b.exits,[]);
    const c=playTimed(t,d);
    assert.equal(c.j.pendingResume,true);
    assert.equal(c.records.get('rat-002'),408);
    assert.equal(d.writes.filter(k=>k===peaksKey(408)).length,1);
    assert.equal(d.files.has(key),false);
  });

test('booking after a confirmed Peaks finish also retries the pending personal time',async t=>{
  const d=timingDevice(),a=await paidVisit(t,d);
  d.refuseBest();
  drive(a.game,quick);
  assert.equal(a.records.retained('rat-002'),false);
  assert.equal(a.j.ticket.phase,'finished');
  assert.ok(a.game.enterMap(a.game.courtyardMap.id));
  d.recover();
  const before=a.j.ticket.id;
  assert.equal(a.j.request('race').id,before+1);
  assert.equal(a.exits.length,1);
  assert.equal(createRaceRecords(d.storage).get('rat-002'),408);
  assert.equal(d.writes.filter(k=>k===peaksKey(408)).length,1);
});

test('a blocked retry followed by a different device result never applies the old crossing',async t=>{
  const d=timingDevice(),a=await paidVisit(t,d);
  d.interrupt(true);
  drive(a.game,quick);
  d.recover();
  const read=d.storage.getItem;
  d.storage.getItem=k=>{
    if(k==='max.local-demo.peaks-time-retry.v1')throw Error('Retry unavailable');
    return read(k);
  };
  const b=playTimed(t,d);
  assert.equal(b.j.ticket.phase,'finished');
  d.storage.getItem=read;
  const next=JSON.parse(JSON.parse(d.files.get(peaksReceiptKey)).after);
  next.schedule.banked++;
  d.files.set(jungleKey,JSON.stringify(next));
  d.files.delete(peaksReceiptKey);
  const before=[...d.files];
  assert.equal(b.j.request('race'),false);
  assert.equal(b.records.get('rat-002'),undefined);
  assert.deepEqual([...d.files],before);
});

for(const action of ['booking','page hide'])test('a stale '+action+' cannot publish a pending Peaks best over a replacement file',async t=>{
  const d=timingDevice(),a=await paidVisit(t,d);
  d.interrupt();
  drive(a.game,quick);
  d.recover();
  d.refuseBest();
  const stale=playTimed(t,d);
  assert.equal(stale.records.get('rat-002'),408);
  assert.equal(stale.records.retained('rat-002'),false);
  d.recover();
  const newer=timingDevice(),b=await paidVisit(t,newer);
  drive(b.game,allJumps);
  assert.equal(b.records.get('rat-002'),2645);
  assert.ok(b.game.enterMap(b.game.courtyardMap.id));
  assert.equal(b.j.request('spectator').phase,'reserved');
  d.files.clear();
  for(const [key,value] of newer.files)d.files.set(key,value);
  const start=d.writes.length;
  assert.equal(action==='booking'?stale.j.request('race'):stale.j.persist(),false);
  assert.deepEqual(d.writes.slice(start),[]);
  assert.deepEqual([...d.files],[...newer.files]);
  assert.equal(playTimed(t,d).records.get('rat-002'),2645);
});

for(const denied of ['timing evidence','personal time'])test('recovery after a new booking retries the unavailable '+denied,async t=>{
  const d=timingDevice(),a=await paidVisit(t,d);
  d.interrupt(true);
  drive(a.game,quick);
  d.recover();
  const read=d.storage.getItem;
  if(denied==='timing evidence')d.storage.getItem=k=>{
    if(k==='max.local-demo.peaks-time-retry.v1')throw Error('Blocked read');
    return read(k);
  };
  else d.refuseBest();
  const b=playTimed(t,d);
  const next=b.j.request('spectator');
  assert.equal(next.id,a.j.ticket.id+1);
  assert.equal(b.records.retained('rat-002'),false);
  d.recover();
  d.storage.getItem=read;
  assert.ok(b.j.persist());
  assert.equal(d.files.has('max.local-demo.peaks-time-retry.v1'),false);
  const reopened=playTimed(t,d);
  assert.equal(reopened.j.pendingResume,true);
  assert.equal(reopened.records.get('rat-002'),408);
  assert.equal(d.writes.filter(key=>key===peaksKey(408)).length,1);
});

for(const receipt of [false,true])test('a second personal-time attempt retires the '+(receipt?'receipt':'main')+' retry before a new booking',async t=>{
  const d=timingDevice(),a=await paidVisit(t,d);
  d.interrupt(receipt);
  drive(a.game,quick);
  d.recover();
  d.refuseBest();
  assert.ok(a.j.persist());
  const key='max.local-demo.peaks-time-retry.v1';
  assert.ok(d.files.has(key));
  assert.equal(a.records.retained('rat-002'),false);
  assert.ok(a.game.enterMap(a.game.courtyardMap.id));
  d.recover();
  const write=d.storage.setItem;
  let attempts=0;
  d.storage.setItem=(k,v)=>{
    if(k===peaksKey(408) && ++attempts===1)throw Error('Transient refusal');
    write(k,v);
  };
  const booked=a.j.request('spectator');
  assert.equal(booked.phase,'reserved');
  assert.equal(attempts,2);
  assert.equal(d.files.get(peaksKey(408)),'1');
  assert.equal(d.files.has(key),false);
  assert.equal(a.exits.length,0);
  const reopened=playTimed(t,d);
  assert.equal(reopened.j.pendingResume,true);
  assert.equal(reopened.records.get('rat-002'),408);
  assert.equal(d.writes.filter(k=>k===peaksKey(408)).length,1);
});
