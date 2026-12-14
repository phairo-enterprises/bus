import {startRace,cliffHops} from './start-race.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {PLATE_MAPS} from '../plate/plate-maps.js';
import {createRaceRecords} from '../plate/race-records.js';

const race=PLATE_MAPS.find(map=>map.id==='rat-001'),course=race.raceRecordId;

function device(){
  const rows=new Map();
  return {get length(){return rows.size;},key:i=>[...rows.keys()][i]??null,
    getItem:key=>rows.get(key)??null,setItem:(key,value)=>rows.set(key,value),removeItem:key=>rows.delete(key)};
}

// Fixed steps from the shared cliffside spawn. Each row is the rightward
// approach, rightward travel after a one-tick jump press, then the landing wait.
const jumps=cliffHops.map(([walk,flight,coast])=>[walk,flight-1,coast]);
function runner(t,records){
  const exits=[];
  const game=createPlateGame(null,{maps:PLATE_MAPS,raceRecords:records,onExit:(id,result)=>exits.push({id,...result})});
  t.after(()=>game.destroy());
  return (delay,best)=>{
    const splits=[];
    startRace(game,race.id);
    game.step(delay);
    function advance(count){
      for(let i=0;i<count;i++){
        game.step();
        const {mapId,race:progress}=game.getState();
        if(mapId===race.id && progress.gateIndex>splits.length)
          splits.push([progress.elapsedTicks-delay,progress.coins]);
      }
    }
    for(const [approach,travel,wait] of jumps){
      game.press('right');advance(approach);
      game.press('jump');advance(1);game.press('jump',false);
      advance(travel);game.press('right',false);advance(wait);
    }
    game.press('right');advance(201);game.press('right',false);
    assert.deepEqual(splits,[[801,25],[1750,50],[2700,75]]);
    assert.equal(game.getState().mapId,'rat-002');
    assert.deepEqual(exits.splice(0),[{id:race.id,ticks:3018+delay,bestTicks:best,gateCount:3,ranked:true}]);
  };
}

test('Jungle Cliffside retains the previous best until a faster finish is confirmed on the device',t=>{
  const storage=device(),records=createRaceRecords(storage),finish=runner(t,records);
  finish(120,3138);
  assert.equal(records.retained(course),true);
  const write=storage.setItem;
  storage.setItem=()=>{};
  finish(0,3018);
  assert.equal(records.retained(course),false);
  assert.equal(createRaceRecords(storage).get(course),3138);
  storage.setItem=write;
  finish(60,3018);
  assert.equal(records.retained(course),true);
  assert.equal(createRaceRecords(storage).get(course),3018);
  assert.equal(storage.length,1);
});

test('a first Jungle Cliffside record missed by storage retries even when the next finish is slower',t=>{
  const storage=device(),records=createRaceRecords(storage),finish=runner(t,records);
  const write=storage.setItem;
  storage.setItem=()=>{};
  finish(0,3018);
  assert.equal(createRaceRecords(storage).get(course),undefined);
  storage.setItem=write;
  finish(30,3018);
  assert.equal(createRaceRecords(storage).get(course),3018);
});

test('a silently dropped result also keeps the previous best on Peaks and the adjoining jungle courses',()=>{
  for(const id of ['rat-002','rat-023','rat-024','rat-025']){
    const storage=device(),records=createRaceRecords(storage);
    records.set(id,1300);
    const write=storage.setItem;
    storage.setItem=()=>{};
    records.set(id,1100);
    assert.equal(records.get(id),1100,id);
    assert.equal(createRaceRecords(storage).get(id),1300,id);
    storage.setItem=write;
    records.set(id,1250);
    assert.equal(createRaceRecords(storage).get(id),1100,id);
    assert.equal(storage.length,1);
  }
});

test('one ranked Jungle run can collect all 27 pickups and climb back from six lower shelves',t=>{
  const tape=[
    [2,198],[6,1],[2,98],[0,27],[128,102],[64,108],[0,36],[2,171],[0,30],[4,1],
    [0,88],[2,128],[6,1],[2,105],[0,27],[128,99],[0,4],[64,105],[0,36],[2,174],
    [0,30],[4,1],[0,88],[2,95],[6,1],[2,117],[0,27],[2,190],[6,1],[2,94],
    [0,27],[128,99],[0,9],[64,102],[0,36],[2,174],[0,30],[4,1],[0,88],[2,117],
    [6,1],[2,111],[0,27],[128,99],[0,9],[64,102],[0,36],[2,177],[0,30],[4,1],
    [0,88],[2,101],[6,1],[2,111],[0,27],[2,183],[6,1],[2,101],[0,27],[128,99],
    [0,10],[64,102],[0,36],[2,171],[0,30],[4,1],[0,88],[2,116],[6,1],[2,117],
    [0,27],[128,99],[0,9],[64,102],[0,36],[2,174],[0,30],[4,1],[0,88],[2,91],
    [6,1],[2,121],[0,27],[2,154]
  ];
  const keys=[['left',1],['right',2],['jump',4],['forward',64],['backward',128]];
  const exits=[],splits=[];
  const game=createPlateGame(null,{maps:PLATE_MAPS,onExit:(id,result)=>exits.push({id,...result})});
  t.after(()=>game.destroy());
  startRace(game,race.id);
  assert.equal(game.getState().race.pickups.length,27);
  for(const [mask,count] of tape){
    for(const [action,bit] of keys)game.press(action,Boolean(mask&bit));
    game.step(count);
    const state=game.getState();
    if(state.mapId!==race.id)continue;
    if(state.race.gateIndex>splits.length)splits.push(state.race.coins);
    if(state.race.gateIndex===3)assert.equal(state.race.pickups.length,0);
  }
  assert.deepEqual(splits,[250,600,1000]);
  assert.deepEqual(exits,[{id:race.id,ticks:5830,bestTicks:5830,gateCount:3,ranked:true}]);
  assert.equal(game.mapId,race.next);
});
