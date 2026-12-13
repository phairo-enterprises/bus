import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createWorldPlay} from '../plate/world-play.js';
import {RAT_MAPS} from '../plate/rat-maps.js';
import {createJungleSchedule,junglePlayer} from '../plate/jungle-schedule.js';
import {jungleKey} from '../plate/jungle-device.js';

const quick=[['dj',63],['dj',54],['dj',55],['',8],['d',70],['dj',63],['dj',54],['d',75],['',2],['d',8]];
const allJumps=[...Array.from({length:9},()=>[['dj',1],['d',47],['',33]]).flat(),['d',10]];
function drive(game,plan){
  for(const [chord,n] of plan){
    if(chord.includes('d'))game.press('right');
    if(chord.includes('j'))game.press('jump');
    game.step();
    game.press('jump',false);
    if(n>1)game.step(n-1);
    game.press('right',false);
  }
}
function fixture(t,fromDisk=null,options={}){
  const exits=[],messages=[];
  const game=createPlateGame(null,{maps:RAT_MAPS,sharedJungleGround:sharedJungleWorld,
    onExit:(id,result)=>exits.push({id,...result}),...options});
  t.after(()=>game.destroy());
  const world=createWorldPlay(game,()=>null,m=>messages.push(m));
  game.start({mode:'play'});
  game.setRatRaceActive(true);
  const hub=game.courtyardMap,c=hub.sharedJungle;
  const earned=createJungleSchedule(c);
  const issued=earned.request('race');
  for(let i=0;i<issued.remaining;i++)earned.advance(hub.space,{...c.lineup.seats[0],grounded:true});
  assert.equal(earned.finish({ticks:18067,gateIndex:3,coins:75,order:[junglePlayer],entries:100}).place,1);
  const files=fromDisk??new Map([[jungleKey,JSON.stringify({version:1,schedule:earned.snapshot()})]]);
  world.openJungleDevice({getItem:key=>files.get(key)??null,setItem:(k,v)=>files.set(k,v)});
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

test('a slower crossing places once without granting Level Three or a second Jungle windfall',async t=>{
  const {game,j,files,exits,enter,world}=fixture(t);
  const entry=await enter();
  drive(game,allJumps);
  assert.equal(game.mapId,'rat-002');
  assert.deepEqual(exits,[{id:'rat-002',ticks:739,bestTicks:739,gateCount:0,ranked:true,place:100}]);
  assert.deepEqual([j.ticket.id,j.ticket.phase,j.ticket.ticks,j.ticket.place],[entry.id,'finished',739,100]);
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

test('a Demo handoff can reach the finish but cannot settle a paid ticket or record a best',async t=>{
  const {game,j,world,enter,files,exits,messages}=fixture(t);
  await enter();
  const before=files.get(jungleKey),start=j.peaksStart;
  world.beginDemo();
  world.takeOver();
  assert.equal(game.getState().race.ranked,false);
  drive(game,quick);
  assert.equal(game.mapId,'rat-002');
  assert.equal(game.getState().race.bestTicks,null);
  assert.equal(game.getState().race.elapsedTicks,452);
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
  assert.equal(j.ticket.ticks,914);
  assert.equal(j.ticket.place,100);
  assert.equal(exits.length,1);
  assert.equal(game.mapId,'rat-002');
});

test('restarting after a fall preserves the signal and opponent positions',async t=>{
  const {game,j,peers,exits,enter}=fixture(t);
  await enter();
  const start=j.peaksStart;
  assert.equal(peers().length,99);
  drive(game,[['d',76]]);
  assert.equal(game.getState().actor.x,49);
  assert.equal(game.getState().race.elapsedTicks,76);
  const previous=peers();
  assert.ok(previous.every(row=>row.x>49));
  assert.ok(game.enterMap('rat-002'));
  assert.deepEqual(peers(),previous);
  assert.equal(j.peaksStart,start);
  assert.equal(game.getState().race.elapsedTicks,76);
  drive(game,quick);
  assert.equal(j.ticket.ticks,528);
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
  world.beginDemo();
  game.step(3);
  assert.equal(game.mapId,'rat-002');
  world.takeOver();
  assert.ok(j.watching);
  game.enterMap(game.courtyardMap.id);
  game.enterMap('rat-002');
  assert.equal(peers().length,0);
  drive(game,allJumps);
  assert.equal(game.mapId,'rat-003');
  assert.equal(exits.length,1);
  assert.equal(exits[0].place,undefined);
  assert.equal(files.get(jungleKey),original);
});
