import {peaksFast,peaksSteps,peaksWalk,dashStory,competitive} from './start-race.mjs';
import {recordedRunner} from '../plate/archived-runner.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {jungleRace} from '../plate/shared-jungle.js';
import {RAT_MAPS} from '../plate/rat-maps.js';
import {cabinetExhibit,exhibitGate,setExhibitDestination} from '../plate/cabinet-exhibit.js';
import {jungleKey,peaksReceiptKey} from '../plate/jungle-device.js';
import {createLocalDemoSave,localPlayerKey} from '../plate/local-demo-save.js';
import {createWorldPlay} from '../plate/world-play.js';
import {parseSceneSnapshot} from '../world/scene-snapshots.js';
import {crossSection} from '../plate/survey-support.js';
import {captureNativeWindow,nativeGeometry} from '../plate/native-replay-geometry.js';
import {compileMovement,MOVEMENT_COMPONENTS,PLATE_SCALE,spawnPlateBody,stepPlateBody} from '../plate/plate-movement.js';

const previous='rat-001/super-s9-r6-1';
const interim='rat-001/super-s9-r7-1';
const opening='rat-001/super-s9-r8-1';
const chamberCourse='rat-001/super-s9-r9-1';
const ridgeCourse='rat-001/super-s9-r10-1';
const record='rat-001/super-s9-r11-1';
function start(t,storyFile){
  const raceRecords=new Map([['rat-001',45],[jungleRace.raceRecordId,65],[previous,2746],[interim,4976],[opening,18954],[chamberCourse,30113],[ridgeCourse,18954]]),finishes=[];
  const game=createPlateGame(null,{maps:[jungleRace,RAT_MAPS[1],RAT_MAPS[2]],raceRecords,
    sharedJungleGround:sharedJungleWorld,onExit:(id,result)=>finishes.push({id,...result}),
    onDevice(device){
      assert.equal(device.id,'subgame-2');
      const zone=cabinetExhibit(game.getState(),device,1,jungleRace);
      assert.ok(game.enterExhibit(zone));
      setExhibitDestination(zone,{map:game.courtyardMap.sharedJungle});
    }
  });
  t.after(()=>game.destroy());
  game.start({mode:'play',storyFile});
  return {game,raceRecords,finishes};
}
function walk(game,key,ticks){
  game.press(key);game.step(ticks);game.press(key,false);
}
async function cabinet(game){
  const home=game.getState().map,course=home.sharedJungle;
  assert.equal(home.id,'backup-strats');
  assert.equal(game.getState().race,null);
  assert.equal(await game.prepareMap('rat-001'),course);
  assert.ok(game.selectDevice('subgame-2'));
  assert.equal(game.getMovementSource(),'gravy');
  assert.ok(game.interact());
  const chamber=game.getState().map;
  assert.ok(chamber.cabinetExhibit);
  game.press('backward');
  for(let n=0;n<850 && !exhibitGate(chamber,game.getState().actor);n++)game.step();
  game.press('backward',false);
  assert.equal(exhibitGate(chamber,game.getState().actor),'enter');
  assert.ok(game.enterMap('rat-001'));
  const state=game.getState();
  assert.equal(state.map,home);
  assert.equal(state.mapId,home.id);
  assert.equal(state.ratRaceActive,true);
  assert.equal(state.race.bestTicks,null);
  assert.equal(state.race.pickups.length,27);
  assert.equal(state.actor.x,course.spawn[0]);
  assert.equal(state.actor.z,course.space.spawnZ);
  assert.equal(course.raceRecordId,record);
}
// Reconstructed digital controls from the registered T. Both routes reach
// the first starting block under native physics, without placing the actor.
const archivedApproach=[["as",15],["a",174],["ds",19],["s",164],["ds",12],["s",72],["ds",19],["s",89],["ds",38],["s",50],["ds",35],["s",76],["dsj",1],["ds",12],["s",58],["ds",21],["s",20],["",12]];
const approach=[['as',283],['s',538],['ds',122]];
const inputs={
  direct:[["ds",40],["as",820],["s",276],["as",888],["a",761],["as",516],["a",230],["sh",1],["s",984],["ds",183],["s",1127],["as",117],["a",553],["as",268],["s",834]],
  optional:[["ds",40],["as",820],["s",276],["as",888],["a",761],["as",516],["a",230],["",18],["s",2412],["",18],["d",645],["",18],["w",2419],["",18],["as",883],["",18],["s",2022],["",18],["a",243],["",18],["as",599],["",18],["s",2123],["",18],["dw",879],["",18],["w",1232],["",18],["s",1230],["",18],["ds",880],["",18],["s",5188],["",18],["aw",601],["",18],["a",2714],["",18],["ds",1159],["",18],["d",1035],["",18],["a",1628],["",18],["as",1301],["",18],["s",3802]]
};
for(const [name,commands] of Object.entries(inputs)){
  test('World cabinet to measured Jungle Cliffside and Peaks · '+name,async t=>{
    const {game,raceRecords,finishes}=start(t);
    await cabinet(game);
    const gates=[];
    let ticks=0;
    for(const [chord,count] of [...approach,['',18],...commands]){
      const keys=[...chord].map(c=>({w:'forward',a:'left',s:'backward',d:'right',j:'jump',h:'dash'})[c]);
      for(const key of keys)game.press(key);
      for(let i=0;i<count;i++){
        game.step();ticks++;
        if(!i && keys.includes('jump'))game.press('jump',false);
        const state=game.getState();
        if(state.mapId==='rat-002')break;
        assert.equal(state.ratRaceActive,true);
        if(state.race.gateIndex>gates.length){
          gates.push(state.race.coins);
          const {actor,race,map,arrival}=state;
          for(const visible of [false,true]){
            assert.ok(game.setRaceExteriorVisible(visible));
            const current=game.getState();
            assert.equal(current.raceExteriorVisible,visible);
            assert.equal(current.map,map);
            assert.equal(current.arrival,arrival);
            assert.deepEqual(current.actor,actor);
            assert.deepEqual(current.race,race);
          }
        }
      }
      for(const key of keys)game.press(key,false);
    }
    assert.deepEqual(gates,name==='direct'?[25,50,75]:[250,600,1000]);
    assert.equal(ticks,name==='direct'?8559:37845);
    assert.equal(game.getState().mapId,'rat-002');
    assert.equal(game.getState().ratRaceActive,false);
    assert.deepEqual(finishes,[{id:'rat-001',ticks,bestTicks:ticks,gateCount:3,ranked:true}]);
    assert.equal(raceRecords.get(record),ticks);
    assert.equal(raceRecords.get(previous),2746);
    assert.equal(raceRecords.get(interim),4976);
    assert.equal(raceRecords.get(opening),18954);
    assert.equal(raceRecords.get(chamberCourse),30113);
    assert.equal(raceRecords.get(ridgeCourse),18954);
    assert.equal(raceRecords.get('rat-001'),45);
    assert.equal(raceRecords.get(jungleRace.raceRecordId),65);
  });
}

test('a descending foot meets the higher measured strip with no snap across open gaps',t=>{
  const map=start(t).game.courtyardMap,scale=PLATE_SCALE;
  const b=spawnPlateBody(...map.spawn,map),limit=map.space.width*scale;
  const plan=recordedRunner;
  let frame=0;
  for(const [chord,count] of archivedApproach){
    for(let i=0;i<count;i++){
      const input={left:chord.includes('a'),right:chord.includes('d'),backward:chord.includes('s'),
        jump:i===0 && chord.includes('j')};
      const before=frame===411?structuredClone(b):null;
      stepPlateBody(b,input,plan,map,limit,false,null,frame++);
      const surfaces=crossSection(map.space,b.x/scale,b.z/scale);
      assert.equal(surfaces.some(h=>h.top*scale<b.y && h.bottom*scale>b.y-32*scale),false,'tick '+frame);
      if(frame===42 || frame===80)assert.equal(b.grounded,false);
      if(before){
        assert.equal(surfaces.find(h=>h.top*scale===b.y).id,'s9-basin-04-001');
        const layout=JSON.parse(captureNativeWindow(map,limit,before).layout);
        assert.equal(layout.surveyRevision,11);
        const replay=(data,reverse=false)=>{
          const scene=nativeGeometry(data,map.id).map,actor=structuredClone(before);
          if(reverse)scene.space.roundSolids.reverse();
          stepPlateBody(actor,input,plan,scene,limit,false,null,frame-1);
          return actor;
        };
        assert.deepEqual(replay(layout),b);
        assert.deepEqual(replay(layout,true),b);
        const legacy=structuredClone(layout);
        delete legacy.space.gravityFluid.chamber;
        legacy.surveyRevision=8;
        assert.deepEqual(replay(legacy),b);
        delete legacy.surveyRevision;
        assert.ok(replay(legacy).y>b.y);
        assert.throws(()=>nativeGeometry({...layout,surveyRevision:'8'},map.id),/geometry/);
      }
    }
  }
  assert.equal(frame,887);
  assert.deepEqual([b.x,b.y,b.z].map(n=>n/scale),[321.01171875,275.384765625,-4741.82421875]);
});
function drive(game,sequence){
  for(const [chord,count] of sequence){
    const keys=[...chord].map(c=>({w:'forward',a:'left',s:'backward',d:'right',j:'jump',h:'dash'})[c]);
    for(const key of keys)game.press(key);
    game.step();
    if(keys.includes('jump'))game.press('jump',false);
    if(count>1)game.step(count-1);
    for(const key of keys)game.press(key,false);
  }
}
test('one step before landing on Block 1, a World save keeps the exact go-frame result',t=>{
  const {game}=start(t),world=createWorldPlay(game,()=>null,()=>{});
  assert.equal(game.getMovementSource(),'gravy');
  assert.equal(world.jungle.request('race').number,1);
  assert.equal(world.jungle.request('race'),false);
  drive(game,[...approach,['',2586],['j',70]]);
  const before=game.getState();
  assert.equal(before.tick,3599);
  assert.equal(before.actor.vy,6.375);
  assert.equal(before.actor.grounded,false);
  const save=parseSceneSnapshot(world.capture({asText:true}));
  const b=start(t),after=createWorldPlay(b.game,()=>null,()=>{});
  const changed=structuredClone(save);
  changed.sharedPlate.registeredRace.body.y++;
  assert.equal(after.restore(changed),false);
  assert.ok(after.restore(save));
  assert.equal(b.game.getState().actor.vy,before.actor.vy);
  assert.equal(after.jungle.ticket.remaining,1);
  game.step();
  b.game.step();
  assert.equal(world.jungle.ticket.phase,'racing');
  assert.deepEqual(after.jungle.ticket,world.jungle.ticket);
  assert.equal(b.game.getState().actor.grounded,true);
  assert.equal(b.game.getState().actor.y,game.getState().actor.y);
  assert.equal(b.game.getState().race.elapsedTicks,0);
  assert.equal(b.game.getState().race.ranked,false);
  assert.equal(after.jungle.status.globs,0);
  const again=parseSceneSnapshot(after.capture({asText:true}));
  assert.ok(world.restore(again));
  assert.equal(world.jungle.ticket.phase,'racing');
});

test('disconnect on the last airborne frame, land at Go and rejoin the same paid clock',async t=>{
  const {game}=start(t),world=createWorldPlay(game,()=>null,()=>{});
  assert.equal(game.getMovementSource(),'gravy');
  await world.jungle.prepare();
  assert.equal(world.jungle.request('race').number,1);
  drive(game,[...approach,['',2586],['j',70]]);
  assert.equal(game.getState().tick,3599);
  assert.ok(game.setRatRaceActive(false));
  const b=start(t),after=createWorldPlay(b.game,()=>null,()=>{});
  await after.jungle.prepare();
  const snapshot=()=>parseSceneSnapshot(world.capture({portable:false,asText:true}));
  const saved=snapshot();
  assert.equal(saved.sharedPlate.registeredRace.connected,false);
  assert.ok(after.restore(saved));
  assert.equal(b.game.getState().actor.vy,6.375);
  for(const trial of [game,b.game]){
    trial.step(31);
    assert.equal(trial.getState().ratRaceActive,false);
    assert.equal(trial.captureRegisteredRace().ticket,1);
  }
  assert.equal(world.jungle.ticket.phase,'racing');
  assert.deepEqual(after.jungle.ticket,world.jungle.ticket);
  assert.equal(after.localRaceSample(true).racers.length,0);
  const detached=snapshot();
  assert.ok(after.restore(detached));
  assert.ok(b.game.setRatRaceActive(true));
  assert.equal(b.game.getState().race.elapsedTicks,30);
  assert.equal(b.game.getState().race.ranked,false);
  assert.equal(b.game.captureRegisteredRace().ticket,1);
  assert.equal(after.localRaceSample().racers.length,100);
  assert.ok(b.game.setRaceExteriorVisible(false));
  assert.equal(after.view(b.game.getState()).peers.length,99);
  assert.equal(after.jungle.status.globs,0);
});

// Stop short of the line and let the actual rivals cross. No scripted winner.
const delayed=[...competitive.slice(0,-1),['s',686],['',25000],['s',627]];
for(const [name,commands,ticks,place,extra,winner] of [
  ['earlier Dash',competitive,6420,1,0,'Local player'],
  ['five rivals ahead',delayed,31899,6,18,'jungle-92']
]){
  test('scheduled field from the T through the three paid gates · '+name,async t=>{
    const {game,raceRecords,finishes}=start(t);
    assert.equal(game.getMovementSource(),'gravy');
    const world=createWorldPlay(game,()=>null,()=>{});
    await world.jungle.prepare();
    assert.equal(world.jungle.request('race').remaining,3600);
    const rows=()=>world.view(game.getState()).peers.filter(p=>p.strawman);
    const seated=rows();
    assert.equal(seated.length,99);
    assert.equal(new Set(seated.map(p=>p.id)).size,99);
    assert.equal(world.peerCount,0);
    assert.ok(seated.every(p=>!p.name && !p.badge && !p.vehicle && p.kind==='strawman'));
    const {seats}=game.courtyardMap.sharedJungle.lineup;
    for(const [i,p] of seated.entries()){
      const seat=seats[i+1];
      assert.deepEqual([p.x,p.y,p.z],[seat.x,seat.y,seat.z]);
    }
    drive(game,[...approach,['',2657]]);
    assert.equal(world.jungle.ticket.phase,'racing');
    assert.deepEqual(rows(),seated);
    const watch=world.localRaceSample();
    assert.equal(watch.racers.length,100);
    assert.equal(watch.racers[1].id,'jungle-2');
    drive(game,commands.slice(0,1));
    assert.notDeepEqual(rows(),seated);
    drive(game,commands.slice(1));
    const {ticket,claims,holder,globs}=world.jungle.status;
    assert.equal(ticket.phase,'finished');
    assert.equal(ticket.ticks,ticks);
    assert.equal(ticket.place,place);
    assert.equal(ticket.coins,75);
    assert.equal(ticket.extra,extra);
    assert.equal(globs,75+extra);
    assert.equal(ticket.full,true);
    assert.equal(claims,place===1?1:0);
    assert.equal(holder,winner);
    assert.equal(game.mapId,'backup-strats');
    assert.equal(raceRecords.has(record),false);
    assert.deepEqual(finishes,[]);
    const save=parseSceneSnapshot(world.capture({asText:true}));
    assert.equal(save.app.houseOwner,holder);
    assert.equal(save.app.results.at(-1).outcome,'Place '+place);
    assert.ok(world.restore(save));
    assert.equal(world.jungle.status.holder,holder);
    assert.equal(world.jungle.status.globs,75+extra);
    if(place!==1){
      assert.equal(world.jungle.request('advance'),false);
      assert.equal(world.jungle.request('race').number,2);
      return;
    }
    await world.jungle.prepare('advance');
    assert.equal(world.jungle.request('advance').remaining,3600);
    game.step(3599);
    assert.equal(game.mapId,'backup-strats');
    game.step();
    assert.equal(game.mapId,'rat-002');
    assert.equal(game.getState().actor.grounded,true);
    assert.equal(world.jungle.status.banked,75);
    assert.equal(world.jungle.status.claims,0);
    assert.ok(game.getState().race);
  });
}

for(const [name,elapsed,coins,found] of [
  ['direct',7598,65,[2,3,4,9,10,11,12,13,18,19,20,21,22]],
  ['optional',36886,0,[]]
])test('prior paid line cannot reclaim a rival’s pickup or skip gate one · '+name,async t=>{
  const {game,raceRecords,finishes}=start(t);
  const world=createWorldPlay(game,()=>null,()=>{});
  await world.jungle.prepare();
  assert.equal(world.jungle.request('race').remaining,3600);
  drive(game,[...approach,['',2657],...inputs[name]]);
  const {race,notice}=game.getState(),{ticket,claims,holder,globs}=world.jungle.status;
  assert.deepEqual([race.elapsedTicks,race.coins,race.gateIndex],[elapsed,coins,0]);
  assert.deepEqual(game.captureRegisteredRace().found,found);
  assert.equal(notice,'Clear gate 1 before the finish');
  assert.deepEqual([ticket.phase,claims,holder,globs],['racing',0,null,0]);
  assert.equal(world.jungle.request('advance'),false);
  assert.equal(raceRecords.has(record),false);
  assert.deepEqual(finishes,[]);
});

function file(){
  const data=new Map([['max.local-demo.player-scene.v1','parked scene']]);
  return {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key),data};
}
function restoredCourt(t,storage,storyFile){
  const {game,raceRecords,finishes}=start(t,storyFile),alerts=[];
  assert.equal(game.getMovementSource(),'gravy');
  const world=createWorldPlay(game,()=>null,value=>alerts.push(value));
  world.openJungleDevice(storage);
  assert.ok(game.setRatRaceActive(true));
  return {game,world,alerts,raceRecords,finishes};
}

test('R11 rivals share real pickups, so the previous direct line misses gate one',async t=>{
  const {game,world}=restoredCourt(t,file()),j=world.jungle;
  await j.prepare();
  assert.equal(j.request('race').number,1);
  drive(game,[...approach,['',2657],...inputs.direct.slice(0,8),['s',570]]);
  const {race,notice}=game.getState();
  assert.deepEqual([race.elapsedTicks,race.coins,race.gateIndex],[4102,15,0]);
  assert.deepEqual(game.captureRegisteredRace().found,[2,3,4]);
  assert.equal(notice,'10 more coins for gate 1');
  assert.equal(j.ticket.phase,'racing');
  assert.equal(j.status.claims,0);
});

test('real R11 finish retains owner balances and a missed restart spends each entry once',async t=>{
  const storage=file(),{game,world}=restoredCourt(t,storage),j=world.jungle;
  await j.prepare();
  assert.equal(j.status.rivalGlobs,undefined);
  assert.equal(j.request('race').number,1);
  const opening=j.status.rivalGlobs;
  assert.equal(Object.keys(opening).length,99);
  assert.ok(Object.values(opening).every(n=>n===0));
  // Earlier Dash, with the registered T and actual Gravy controls (#93 comment 7802341782).
  drive(game,[...approach,['',2657],...competitive]);
  assert.deepEqual([j.ticket.phase,j.ticket.ticks,j.ticket.full,j.ticket.place,j.status.globs,j.status.claims],
    ['finished',6420,true,1,75,1]);
  const earned=j.status.rivalGlobs;
  assert.ok(Object.values(earned).some(n=>n>0));
  assert.deepEqual(JSON.parse(storage.getItem(jungleKey)).schedule,j.status);
  assert.ok(world.action('leaveRoom'));
  await cabinet(game);
  const second=j.request('race');
  assert.equal(second.id,2);
  const next=Object.fromEntries(Object.entries(earned).map(([id,n])=>[id,n?n-1:0]));
  assert.equal(j.request('race'),false);
  assert.deepEqual(j.status.rivalGlobs,next);
  const paid=storage.getItem(jungleKey),again=restoredCourt(t,storage),resumed=again.world.jungle;
  await resumed.prepare();
  assert.ok(resumed.resume());
  assert.equal(storage.getItem(jungleKey),paid);
  assert.deepEqual(resumed.status.rivalGlobs,next);
  again.game.step(second.remaining);
  assert.equal(resumed.ticket.phase,'forfeit');
  assert.equal(resumed.status.globs,74);
  assert.deepEqual(resumed.status.rivalGlobs,next);
  assert.deepEqual(JSON.parse(storage.getItem(jungleKey)).schedule,resumed.status);
});

test('a paid R11 retry competes for pickups, reopens and credits only the new coins',async t=>{
  // The unmodified #299 device writer after Folio's first finish, cabinet and
  // second booking (#93 comment 7802010419). No start, pickups or gates yet.
  const initial=readFileSync(new URL('./fixtures/jungle-r11-paid-retry.json',import.meta.url),'utf8');
  const open=async raw=>{
    const storage=file();
    storage.setItem(jungleKey,raw);
    const {game,world}=restoredCourt(t,storage),j=world.jungle;
    await j.prepare();
    assert.ok(j.pendingResume);
    assert.equal(j.request('race'),false);
    assert.ok(j.resume());
    assert.equal(storage.getItem(jungleKey),raw);
    const peers=()=>world.view(game.getState()).peers.filter(p=>p.strawman);
    return {storage,game,j,peers};
  };
  const {storage,game,j,peers}=await open(initial);
  assert.deepEqual([j.ticket.id,j.ticket.number,j.ticket.remaining,j.status.globs],[2,2,3600,74]);
  const keys={L:'left',R:'right',B:'backward',H:'dash'};
  let held='';
  function run(sequence){
    for(const token of sequence.split(' ')){
      const [,mask,ticks]=/^([-LRBH]+)(\d+)$/.exec(token);
      for(const k in keys)if(mask.includes(k)!==held.includes(k))game.press(keys[k],mask.includes(k));
      held=mask;
      game.step(Number(ticks));
    }
  }
  function observe(clock,balance,gate,visible){
    const r=game.getState().race;
    assert.deepEqual([r.elapsedTicks,r.coins,r.gateIndex,r.pickups.length],[clock,balance,gate,visible]);
    assert.equal(j.status.globs,74);
  }
  run('L220 -40 B615 -45 R114 -36 B258 -2272');
  assert.equal(j.ticket.phase,'racing');
  assert.equal(peers().length,99);
  observe(0,74,0,27);
  assert.deepEqual(game.captureRegisteredRace().pickups,[]);
  // Block 2 approach, then the existing direct controls with the shorter left turn.
  run('R11 RB49 LB820 B276 LB888 L761 LB516 L214 BH1 B586');
  observe(4122,89,1,20);
  run('B398 RB183 B625');
  observe(5328,114,2,13);
  assert.ok(j.persist());
  const raw=storage.getItem(jungleKey),saved=JSON.parse(raw).scene;
  const point=saved.sharedPlate.registeredRace,schedule=saved.sharedPlate.jungleSchedule;
  assert.deepEqual(point.pickups,[[3799,2],[3929,3],[4059,4],[4255,9],[4385,10],[4515,11],[4742,12],[5046,13]]);
  assert.deepEqual(point.found,point.pickups.map(([,index])=>index));
  const reject=(data,file=schedule)=>assert.throws(()=>game.readRegisteredRace({...point,...data},saved.session.tick,file),/Invalid/);
  reject({}, {...schedule,globs:9});
  reject({}, {...schedule,ticket:{...schedule.ticket,id:1}});
  reject({pickups:[]});
  reject({pickups:point.pickups.toReversed()});
  reject({pickups:point.pickups.with(1,[0,3])});
  reject({pickups:point.pickups.with(-1,[5329,13])});
  reject({elapsedTicks:0,pickups:point.found.map(i=>[0,i])});
  const reopened=await open(raw);
  assert.deepEqual(reopened.j.ticket,j.ticket);
  assert.deepEqual(reopened.game.getState().race,game.getState().race);
  assert.deepEqual(reopened.peers(),peers());
  assert.deepEqual(reopened.game.captureRegisteredRace().pickups,point.pickups);
  run('B502 LB117 L553 LB268 B416');
  observe(7184,129,3,8);
  run('B415');
  assert.deepEqual([j.ticket.id,j.ticket.phase,j.ticket.ticks,j.ticket.full,j.ticket.place,j.ticket.coins],
    [2,'finished',7599,true,1,55]);
  assert.deepEqual([j.status.globs,j.status.claims],[129,1]);
  const done=storage.getItem(jungleKey);
  game.step(12);
  assert.ok(j.persist());
  assert.equal(storage.getItem(jungleKey),done);
});

for(const [source,best] of [[opening,18954],[chamberCourse,30113],[ridgeCourse,18954]])
test(source+' local entry resumes on the R11 grid without changing the original ticket or best',t=>{
  const storage=file(),a=restoredCourt(t,storage);
  a.world.jungle.request('race');
  drive(a.game,[...approach,['',2586],['j',70]]);
  assert.ok(a.world.jungle.persist());
  const saved=JSON.parse(storage.getItem(jungleKey));
  function identify(key){
    saved.schedule.ticket.source=key;
    saved.scene.sharedPlate.jungleSchedule.ticket.source=key;
    saved.scene.sharedPlate.registeredRace.course=key;
    const text=JSON.stringify(saved);
    storage.setItem(jungleKey,text);
    const b=restoredCourt(t,storage);
    assert.equal(storage.getItem(jungleKey),text);
    return b;
  }
  for(const key of [previous,interim,'rat-001/super-s9-r12-1','rat-002']){
    const rejected=identify(key);
    assert.ok(rejected.world.jungle.blocked);
    assert.equal(rejected.world.jungle.resume(),false);
  }
  const b=identify(source);
  assert.ok(b.world.jungle.resume());
  assert.equal(b.world.jungle.ticket.remaining,1);
  assert.equal(b.world.jungle.ticket.source,source);
  assert.equal(b.game.getState().actor.vy,a.game.getState().actor.vy);
  b.game.step();
  assert.equal(b.world.jungle.ticket.phase,'racing');
  assert.equal(b.game.getState().race.ranked,false);
  assert.equal(b.raceRecords.get(source),best);
  assert.equal(b.raceRecords.has(record),false);
  assert.equal(JSON.parse(storage.getItem(jungleKey)).scene.sharedPlate.registeredRace.course,record);
  const c=restoredCourt(t,storage);
  assert.ok(c.world.jungle.resume());
  assert.deepEqual(c.world.jungle.status,b.world.jungle.status);
});

test('a paid local restart keeps the ticket and original file until explicit resume',async t=>{
  const storage=file(),a=restoredCourt(t,storage,dashStory);
  assert.equal(storage.data.size,1);
  await a.world.jungle.prepare();
  a.world.jungle.request('race');
  drive(a.game,[...approach,['',2586],['j',70]]);
  assert.equal(a.world.jungle.persist(),true);
  const b=restoredCourt(t,storage,dashStory);
  assert.equal(b.world.jungle.pendingResume,true);
  assert.equal(b.world.jungle.status.globs,0);
  b.game.step(140);
  assert.equal(b.world.jungle.status.ticket.remaining,1);
  assert.equal(b.game.getState().actor.z,b.game.courtyardMap.space.spawnZ);
  assert.equal(b.world.jungle.request('spectator'),false);
  await b.world.jungle.prepare();
  assert.ok(b.world.jungle.resume());
  assert.equal(b.world.jungle.pendingResume,false);
  assert.equal(b.game.getState().actor.vy,6.375);
  b.game.step();
  assert.equal(b.world.jungle.ticket.phase,'racing');
  assert.equal(b.game.getState().race.elapsedTicks,0);
  drive(b.game,competitive.slice(0,9));
  assert.equal(b.game.getState().race.gateIndex,1);
  assert.ok(b.world.jungle.persist());
  const c=restoredCourt(t,storage,dashStory);
  await c.world.jungle.prepare();
  assert.ok(c.world.jungle.resume());
  assert.deepEqual(c.game.getState().race,b.game.getState().race);
  let playerResult;
  c.world.jungle.afterPlayerSave(()=>{playerResult=c.world.capture({portable:false});});
  drive(c.game,competitive.slice(9));
  await new Promise(setImmediate);
  const win=c.world.jungle.status;
  assert.equal(win.ticket.ticks,6420);
  assert.equal(win.ticket.place,1);
  assert.deepEqual(playerResult?.sharedPlate.jungleSchedule,win);
  assert.equal(playerResult.sharedPlate.registeredRace,undefined);
  assert.equal(playerResult.app.results.filter(row=>row.outcome==='Place 1').length,1);
  const d=restoredCourt(t,storage,dashStory);
  assert.equal(d.world.jungle.pendingResume,false);
  assert.deepEqual(d.world.jungle.status,win);
  const current=d.world.capture({portable:false});
  assert.equal(current.app.houseOwner,'Local player');
  assert.deepEqual(current.app.housing.residents,['Local player']);
  assert.equal(storage.getItem('max.local-demo.player-scene.v1'),'parked scene');
  const final=storage.getItem(jungleKey);
  assert.equal(JSON.parse(final).scene,undefined);
  assert.equal(a.world.jungle.persist(),false);
  assert.equal(storage.getItem(jungleKey),final);

  // Keep one device from the win through both kinds of Level Two entry.
  const j=d.world.jungle;
  function crossAsSpectator(){
    const platforms=d.game.getState().map.platforms;
    assert.equal(platforms.length,10);
    for(let i=0;i<platforms.length;i++){
      if(i)drive(d.game,peaksSteps[i-1]);
      const {actor,race}=d.game.getState(),[left,top,width]=platforms[i];
      assert.ok(actor.grounded && actor.y===top && actor.x>=left && actor.x<=left+width);
      assert.equal(race,null);
    }
    walk(d.game,'right',peaksWalk);
  }
  await j.prepare('spectator');
  const watching=j.request('spectator');
  assert.equal(watching.id,win.issued+1);
  d.game.step(watching.remaining);
  assert.equal(d.game.mapId,'rat-002');
  assert.equal(j.watching,true);
  const visible=()=>d.world.view(d.game.getState()).peers.filter(p=>p.strawman);
  assert.equal(visible().length,100);
  assert.ok(visible().every(p=>p.x===49 && p.y===454 && p.z===0));
  const seated=storage.getItem(jungleKey);
  walk(d.game,'right',259); // Walk off the first shelf into the gap.
  assert.deepEqual([d.game.getState().actor.x,d.game.getState().actor.y],[49,454]);
  assert.equal(j.watching,true);
  assert.equal(d.game.getState().race,null);
  walk(d.game,'right',5);
  assert.ok(d.game.enterMap('rat-002'));
  assert.equal(j.watching,true);
  assert.equal(d.game.getState().race,null);
  assert.equal(storage.getItem(jungleKey),seated);
  assert.ok(visible().every(p=>p.x!==49));
  crossAsSpectator();
  assert.equal(d.game.getState().race,null);
  assert.equal(d.game.mapId,'rat-002');
  assert.equal(d.raceRecords.has('rat-002'),false);
  assert.deepEqual(d.finishes,[]);
  assert.deepEqual([j.status.globs,j.status.banked,j.status.claims],[75,0,1]);
  assert.ok(d.game.enterMap(d.game.courtyardMap.id));
  assert.equal(j.watching,false);
  await j.prepare('advance');
  const entry=j.request('advance');
  assert.equal(entry.id,watching.id+1);
  d.game.step(entry.remaining-1);
  assert.equal(d.game.mapId,'backup-strats');
  assert.equal(j.status.banked,0);
  d.game.step();
  assert.equal(d.game.mapId,'rat-002');
  assert.equal(j.watching,false);
  assert.equal(d.game.getState().race.elapsedTicks,0);
  assert.equal(visible().length,99);
  drive(d.game,peaksFast);
  assert.equal(d.game.mapId,'rat-003');
  assert.equal(d.raceRecords.get('rat-002'),408);
  assert.deepEqual(d.finishes,[{id:'rat-002',ticks:408,bestTicks:408,gateCount:0,ranked:true,place:1}]);
  assert.equal(j.status.peaks.holder,'Local player');
  assert.equal(j.status.peaks.winner,'Local player');
  assert.equal(j.ticket.phase,'finished');
  assert.equal(j.ticket.place,1);
  assert.equal(j.ticket.full,true);
  assert.deepEqual([j.status.globs,j.status.banked,j.status.claims],[0,75,0]);
  const e=restoredCourt(t,storage,dashStory);
  assert.deepEqual(e.world.jungle.status,j.status);
  assert.equal(e.world.jungle.status.holder,'Local player');
  assert.equal(e.world.jungle.request('advance'),false);
  assert.equal(e.world.jungle.request('race').free,true);
  assert.equal(e.world.jungle.status.banked,75);
  assert.equal(e.world.jungle.status.issued,4);
  assert.equal(storage.getItem('max.local-demo.player-scene.v1'),'parked scene');
});

test('no silent replacement of a malformed race, stale tab or refused write',t=>{
  const blocked=file();
  blocked.setItem(jungleKey,'unreadable');
  const a=restoredCourt(t,blocked);
  assert.equal(a.world.jungle.blocked,true);
  assert.equal(a.world.jungle.request('race'),false);
  assert.equal(blocked.getItem(jungleKey),'unreadable');
  const tiny=file();
  tiny.setItem=()=>{throw new DOMException('Full','QuotaExceededError');};
  const b=restoredCourt(t,tiny);
  assert.equal(b.world.jungle.request('race'),false);
  assert.equal(b.world.jungle.status.globs,1);
  assert.equal(b.world.jungle.ticket,null);
  assert.ok(b.alerts.some(text=>text.includes('space')));
  const both=file(),c=restoredCourt(t,both),d=restoredCourt(t,both);
  assert.equal(c.world.jungle.request('race').id,1);
  const used=both.getItem(jungleKey);
  assert.equal(d.world.jungle.request('spectator'),false);
  assert.equal(both.getItem(jungleKey),used);
  c.game.step(3600);
  const reopened=restoredCourt(t,both);
  assert.equal(reopened.world.jungle.status.globs,0);
  assert.equal(reopened.world.jungle.ticket.phase,'forfeit');
  const replacement=reopened.world.jungle.request('race');
  assert.equal(replacement.id,2);
  assert.equal(replacement.free,true);
  assert.equal(reopened.world.jungle.status.globs,0);
  assert.equal(reopened.world.jungle.status.claims,0);
  const again=restoredCourt(t,both);
  assert.ok(again.world.jungle.resume());
  assert.deepEqual(again.world.jungle.ticket,replacement);
  assert.equal(again.world.jungle.request('race'),false);
});

function playingWriter(t,storage){
  const {game,world}=restoredCourt(t,storage);
  const j=world.jungle;
  const browser={localStorage:storage,location:{origin:'http://127.0.0.1:3181'},
    setInterval(){return 1;},addEventListener(){},document:{addEventListener(){}}};
  const save=createLocalDemoSave(browser,()=>assert.fail('No database calls'));
  let timer,writes=0;
  save.start({housing:{canAdvance:true},onSavePlayer(fn){timer=fn;}},prior=>{
    const snapshot=world.capture({portable:false,asText:true});
    const refresh=save.retainPlayer(snapshot,prior);
    writes++;
    if(prior===undefined)j.afterPlayerSave(refresh);
  });
  return {game,world,j,save,timer,get writes(){return writes;}};
}
for(const interrupt of ['drop','quota','changed ticket'])test('a missed terminal player write after a forfeit · '+interrupt,t=>{
  const storage=file(),a=playingWriter(t,storage);
  const issued=a.j.request('race');
  a.game.step(issued.remaining-1);
  a.timer();
  const original=storage.getItem(localPlayerKey);
  const write=storage.setItem;
  let attempts=0;
  storage.setItem=(key,value)=>{
    if(key===localPlayerKey && ++attempts===1){
      if(interrupt==='quota')throw new DOMException('Full','QuotaExceededError');
      if(interrupt==='changed ticket'){
        const next=restoredCourt(t,storage);
        assert.equal(next.world.jungle.request('race').id,issued.id+1);
      }
      return;
    }
    write(key,value);
  };
  a.game.step();
  const saved=JSON.parse(storage.getItem(jungleKey)).schedule.ticket;
  if(interrupt==='changed ticket'){
    assert.equal(saved.id,issued.id+1);
    assert.equal(attempts,1);
    assert.equal(storage.getItem(localPlayerKey),original);
    return;
  }
  assert.equal(attempts,2);
  assert.equal(saved.phase,'forfeit');
  assert.equal(saved.id,issued.id);
  const player=parseSceneSnapshot(storage.getItem(localPlayerKey));
  assert.deepEqual(player.sharedPlate.jungleSchedule.ticket,saved);
  assert.equal(player.sharedPlate.registeredRace,undefined);
  const b=restoredCourt(t,storage);
  assert.ok(b.world.restore(player));
  b.game.step();
  assert.ok(!b.alerts.some(text=>text.includes('False start')));
});

test('automatic player position follows the confirmed forfeit before the next timer',async t=>{
  const storage=file(),a=playingWriter(t,storage);
  const ticket=a.j.request('race');
  a.game.step(ticket.remaining-1);
  a.timer();
  const player=()=>parseSceneSnapshot(storage.getItem(localPlayerKey));
  assert.equal(player().sharedPlate.jungleSchedule.ticket.remaining,1);
  assert.ok(a.j.persist());
  const both=new Map(storage.data);
  a.game.step();
  assert.equal(a.j.ticket.phase,'forfeit');
  await new Promise(setImmediate);
  const snapshot=player();
  assert.equal(snapshot.sharedPlate.jungleSchedule.ticket.phase,'forfeit');
  assert.equal(snapshot.sharedPlate.registeredRace,undefined);
  assert.equal(a.writes,2);
  const fresh=restoredCourt(t,storage);
  assert.ok(fresh.world.restore(snapshot));
  fresh.game.step();
  assert.deepEqual(fresh.world.jungle.ticket,a.j.ticket);
  assert.ok(!fresh.alerts.some(a=>a.includes('False start')));
  assert.ok(fresh.world.jungle.request('race').free);
  assert.equal(JSON.parse(storage.getItem(jungleKey)).schedule.ticket.id,2);
  // One tick until Go on a different launch. Only identical automatic
  // checkpoints can carry forward the recorded movement and the result.
  for(const kind of ['different','invalid','same','local']){
    const other=file();
    for(const [k,v] of both)other.setItem(k,v);
    const old=parseSceneSnapshot(other.getItem(localPlayerKey));
    if(kind==='different')old.camera.yawUnits=(old.camera.yawUnits+1)%1024;
    if(kind==='invalid')old.sharedPlate.nativeRecording={version:-1};
    const prior=JSON.stringify(old);
    other.setItem(localPlayerKey,prior);
    const b=playingWriter(t,other);
    if(kind==='local')assert.ok(b.j.resumePlayer(b.save.racePlayer));
    else assert.ok(b.j.resume(b.save.racePlayer));
    b.game.step();
    assert.equal(b.j.ticket.phase,'forfeit');
    if(kind==='invalid'||kind==='different'){
      await new Promise(setImmediate);
      assert.equal(b.writes,0);
      assert.equal(other.getItem(localPlayerKey),prior);
    }else{
      const current=parseSceneSnapshot(other.getItem(localPlayerKey));
      assert.equal(current.sharedPlate.jungleSchedule.ticket.phase,'forfeit');
      assert.equal(b.writes,1);
      assert.equal(current.session.tick,3600);
      assert.deepEqual(current.sharedPlate.nativeRecording.details.slice(0,-1),old.sharedPlate.nativeRecording.details);
    }
  }
});

for(const phase of ['forfeit','finished'])test('a refused Jungle result survives immediate restart · '+phase,async t=>{
  const storage=file(),set=storage.setItem;
  const {game,world}=restoredCourt(t,storage);
  const j=world.jungle;
  await j.prepare();
  const paid=j.request('race');
  if(phase==='finished')drive(game,[...approach,['',2657]]);
  const earlier=storage.getItem(jungleKey);
  const stale=restoredCourt(t,storage);
  storage.setItem=(key,value)=>{
    if(key!==jungleKey)return set(key,value);
    if(phase==='forfeit')throw new DOMException('Full','QuotaExceededError');
    // A silently dropped terminal write has the same recovery requirements.
  };
  if(phase==='finished')drive(game,competitive);
  else game.step(paid.remaining);
  const terminal=j.status;
  assert.equal(terminal.ticket.phase,phase);
  assert.equal(terminal.ticket.id,paid.id);
  assert.equal(storage.getItem(jungleKey),earlier);
  assert.equal(storage.getItem('max.local-demo.player-scene.v1'),'parked scene');
  storage.setItem=set;
  // No player save or pagehide callback before the next opening.
  const fresh=restoredCourt(t,storage);
  const copy=fresh.world.jungle;
  assert.equal(copy.blocked,false);
  assert.equal(copy.pendingResume,false);
  assert.deepEqual(copy.status,terminal);
  assert.equal(copy.resume(),false);
  const contents=[...storage.data];
  assert.equal(stale.world.jungle.resume(),false);
  assert.deepEqual([...storage.data],contents);
  if(phase==='finished'){
    assert.equal(copy.status.globs,75);
    assert.equal(copy.status.claims,1);
    assert.equal(copy.status.ticket.ticks,6420);
    assert.equal(fresh.world.capture({portable:false}).app.houseOwner,'Local player');
    await copy.prepare('advance');
    assert.equal(copy.request('advance').id,paid.id+1);
    fresh.game.step(3600);
    assert.equal(copy.status.banked,75);
    assert.equal(copy.status.claims,0);
  }else{
    const next=copy.request('race');
    assert.equal(next.id,paid.id+1);
    assert.equal(next.free,true);
    assert.equal(copy.status.globs,0);
  }
  assert.equal(storage.getItem(peaksReceiptKey),null);
  const again=restoredCourt(t,storage).world.jungle;
  assert.deepEqual(again.status,copy.status);
});

for(const interruption of ['once','ongoing','concurrent','concurrent with receipt'])test('confirmed World save after a refused forfeit · '+interruption,t=>{
  const storage=file(),set=storage.setItem;
  const {game,world,alerts}=restoredCourt(t,storage);
  const j=world.jungle;
  j.request('race');
  const booked=storage.getItem(jungleKey);
  let attempts=0;
  storage.setItem=(key,text)=>{
    // If both writes failed, the second window can still reach the old
    // reservation. A confirmed receipt closes that window of reuse.
    if(key===peaksReceiptKey && interruption==='concurrent')throw new DOMException('No room','QuotaExceededError');
    if(key===jungleKey && (++attempts===1 || interruption==='ongoing'))
      throw new DOMException('No room','QuotaExceededError');
    set(key,text);
  };
  game.step(3600);
  assert.equal(j.ticket.phase,'forfeit');
  assert.equal(storage.getItem(jungleKey),booked);
  const confirmed=world.capture({portable:false,asText:true});
  assert.equal(parseSceneSnapshot(confirmed).sharedPlate.jungleSchedule.ticket.phase,'forfeit');
  storage.setItem('max.local-demo.player-scene.v1',confirmed);
  if(interruption==='concurrent'){
    const b=restoredCourt(t,storage);
    assert.ok(b.world.jungle.resume());
    b.game.step(120);
    assert.ok(b.world.jungle.persist());
  }else if(interruption==='concurrent with receipt'){
    const b=restoredCourt(t,storage);
    assert.equal(b.world.jungle.resume(),false);
    assert.equal(b.world.jungle.ticket.phase,'forfeit');
    const next=b.world.jungle.request('race');
    assert.ok(next.free);
    assert.equal(next.id,2);
    assert.equal(storage.getItem(peaksReceiptKey),null);
  }
  const prior=storage.getItem(jungleKey);
  j.afterPlayerSave();
  if(interruption==='once'){
    assert.equal(attempts,2);
    j.afterPlayerSave();
    assert.equal(attempts,2);
    const b=restoredCourt(t,storage);
    assert.equal(b.world.jungle.pendingResume,false);
    assert.deepEqual(b.world.jungle.status,j.status);
    assert.equal(b.world.jungle.request('race').id,2);
    assert.equal(b.world.jungle.status.globs,0);
  }else if(interruption==='concurrent with receipt'){
    assert.equal(storage.getItem(jungleKey),prior);
    assert.equal(JSON.parse(prior).schedule.ticket.id,2);
    assert.equal(attempts,3);
  }else{
    assert.equal(storage.getItem(jungleKey),prior);
    assert.equal(JSON.parse(prior).schedule.ticket.remaining,interruption==='concurrent'?3480:3600);
    assert.equal(attempts,2);
    if(interruption==='ongoing'){
      assert.equal(alerts.filter(s=>s.includes('device space')).length,1);
      storage.setItem=set;
      j.afterPlayerSave();
      assert.deepEqual(JSON.parse(storage.getItem(jungleKey)).schedule,j.status);
    }
  }
  assert.equal(storage.getItem('max.local-demo.player-scene.v1'),confirmed);
});

test('a new ticket after a false start uses the same stage and an independent signal',async t=>{
  const storage=file(),{world,game}=restoredCourt(t,storage);
  await world.jungle.prepare();
  const original=world.jungle.request('race');
  game.step(original.remaining);
  assert.equal(world.jungle.ticket.phase,'forfeit');
  assert.equal(game.getState().race,null);
  const before=game.getState().actor;
  const next=world.jungle.request('race');
  assert.equal(next.id,original.id+1);
  assert.equal(next.free,true);
  assert.equal(next.remaining,3600);
  assert.deepEqual(game.getState().actor,before);
  assert.equal(world.jungle.status.globs,0);
  drive(game,[...approach,['',2657]]);
  assert.equal(world.jungle.ticket.phase,'racing');
  assert.equal(game.getState().race.elapsedTicks,0);
  const restarted=restoredCourt(t,storage);
  assert.ok(restarted.world.jungle.resume());
  assert.equal(restarted.world.jungle.ticket.id,next.id);
  assert.equal(restarted.world.jungle.ticket.free,true);
  assert.equal(restarted.world.jungle.status.globs,0);
  assert.equal(restarted.game.getState().race.elapsedTicks,0);
});

test('Free travel across the Spiral seam and in-place phase changes keep the body and ground',t=>{
  const {game}=start(t);
  const hub=game.courtyardMap,{jungleGround,sharedJungle}=hub;
  assert.equal(jungleGround.measured,sharedJungle.space);
  assert.ok(hub.space.plates.includes(jungleGround.plates[0]));
  assert.ok(hub.space.plates.includes(jungleGround.exterior.plates[0]));
  game.placeActor({x:540,y:430,z:320},{arrival:true});
  walk(game,'right',240);
  const before=game.getState();
  assert.ok(before.actor.grounded && before.actor.x>600 && before.actor.vx>0);
  for(const enabled of [true,false]){
    assert.ok(game.setRatRaceActive(enabled));
    const state=game.getState();
    assert.equal(state.ratRaceActive,enabled);
    assert.equal(!!state.race,enabled);
    assert.equal(state.map,hub);
    assert.equal(state.arrival,before.arrival);
    assert.equal(state.mapTick,before.mapTick);
    assert.deepEqual(state.actor,before.actor);
    if(enabled)assert.ok(game.setRaceExteriorVisible(false));
  }
  assert.equal(game.getState().raceExteriorVisible,true);
  assert.equal(game.setRaceExteriorVisible(false),false);
  game.step(70);
  walk(game,'left',285);
  assert.ok(game.getState().actor.x<600 && game.getState().actor.grounded);
});

test('World actions switch the local phase in place and cannot rank a midcourse connection',t=>{
  const {game}=start(t);
  const world=createWorldPlay(game,()=>null,()=>{});
  game.placeActor({x:540,y:430,z:320},{arrival:true});
  walk(game,'right',240);
  const before=game.getState();
  assert.ok(world.actions.some(([,cmd])=>cmd==='enterRace'));
  assert.ok(world.action('enterRace'));
  const racing=game.getState();
  assert.equal(racing.map,before.map);
  assert.deepEqual(racing.actor,before.actor);
  assert.equal(racing.race.ranked,false);
  assert.ok(world.actions.some(([name,cmd])=>name==='Disconnect from Rat Race' && cmd==='leaveRoom'));
  assert.ok(game.setRaceExteriorVisible(false));
  assert.equal(world.view(game.getState()).raceExteriorVisible,false);
  assert.ok(world.action('leaveRoom'));
  assert.deepEqual(game.getState().actor,before.actor);
  assert.equal(game.getState().race,null);
  assert.equal(game.getState().map,before.map);
});

test('Session receipts change the roster without a map transfer or pose replacement',async t=>{
  const {game}=start(t);
  let serial=0,time=0,pose,room='world';
  const timers=new Map(),requests=[];
  const reply=packet=>Response.json(JSON.stringify(packet));
  function frame(){
    const peer={id:'runner',name:'Runner',room,x:1000,y:500,z:-2000};
    return {app:{room},actor:room==='world'?pose:{x:0,y:0,z:0},tick:time,
      peers:[room==='rat'?peer:{...peer,parkedIn:'rat'}]};
  }
  const browser={location:new URL('http://127.0.0.1:3181'),document:{cookie:''},
    crypto:{randomUUID:()=>String(++serial)},performance:{now:()=>time},
    setTimeout(fn,ms){timers.set(fn,ms);return fn;},clearTimeout(fn){timers.delete(fn);},
    async fetch(url,{body}){
      const name=new URL(url).pathname.split('/').pop();
      requests.push(name);
      if(name==='identity')return Response.json({token:'fixture'});
      const [,argument,coordinates]=JSON.parse(body);
      if(name==='world_join'){
        pose=JSON.parse(coordinates);
        return reply({id:argument,courtyardPose:1,admissionPose:pose,frame:frame(),
          catalog:{version:0,linkPlates:[],support:{halo:3,gears:2}}});
      }
      if(name==='world_sync'){
        const command=JSON.parse(argument);
        if(command.action==='enterRace')room='rat';
        if(command.action==='leaveRoom')room='world';
        return reply({accepted:command.seq,frame:frame()});
      }
      assert.equal(name,'world_leave');
      return reply({ok:true});
    }
  };
  const world=createWorldPlay(game,()=>null,()=>{},browser);
  t.after(()=>world.disconnect());
  async function receive(){
    const [run,delay]=[...timers].find(([fn])=>fn.name==='sync');
    timers.delete(run);time+=delay+1;
    await run();
    assert.equal(world.status().connection,'connected');
  }
  await world.join('Tester');
  await receive();
  const before=game.getState();
  const runners=()=>world.view(game.getState()).peers?.filter(p=>p.id==='runner').length??0;
  assert.equal(runners(),0);
  assert.ok(world.action('enterRace'));
  await receive();
  if(room==='world')await receive();
  assert.equal(room,'rat');
  assert.equal(runners(),1);
  const count=requests.length;
  for(const visible of [false,true,false]){
    assert.ok(game.setRaceExteriorVisible(visible));
    const scene=world.view(game.getState());
    assert.equal(scene.map,before.map);
    assert.deepEqual(scene.actor,before.actor);
    assert.equal(scene.arrival,before.arrival);
    assert.equal(runners(),1);
    const runner=scene.peers.find(p=>p.id==='runner');
    assert.deepEqual([runner.x,runner.y,runner.z],
      [before.actor.x+29,before.actor.y-14.5,before.actor.z-58]);
    assert.equal(requests.length,count);
  }
  assert.ok(world.action('leaveRoom'));
  await receive();
  assert.equal(room,'world');
  assert.equal(runners(),0);
  assert.equal(game.getState().ratRaceActive,false);
  assert.deepEqual(game.getState().actor,before.actor);
  assert.equal(game.getState().map,before.map);
});
