import {startRunner} from './recorded-runner.mjs';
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
const jumps=[[36,19,50],[40,24,38],[39,19,50],[39,19,43],[40,24,45],
  [40,18,44],[40,19,50],[39,24,51],[40,18,57]];
function runner(t,records){
  const exits=[];
  const game=createPlateGame(null,{maps:PLATE_MAPS,raceRecords:records,onExit:(id,result)=>exits.push({id,...result})});
  t.after(()=>game.destroy());
  return (delay,best)=>{
    const splits=[];
    startRunner(game,race.id);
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
    game.press('right');advance(26);game.press('right',false);
    assert.deepEqual(splits,[[235,25],[557,50],[885,75]]);
    assert.equal(game.getState().mapId,'rat-002');
    assert.deepEqual(exits.splice(0),[{id:race.id,ticks:1000+delay,bestTicks:best,gateCount:3,ranked:true}]);
  };
}

test('Jungle Cliffside retains the previous best until a faster finish is confirmed on the device',t=>{
  const storage=device(),records=createRaceRecords(storage),finish=runner(t,records);
  finish(120,1120);
  assert.equal(records.retained(course),true);
  const write=storage.setItem;
  storage.setItem=()=>{};
  finish(0,1000);
  assert.equal(records.retained(course),false);
  assert.equal(createRaceRecords(storage).get(course),1120);
  storage.setItem=write;
  finish(60,1000);
  assert.equal(records.retained(course),true);
  assert.equal(createRaceRecords(storage).get(course),1000);
  assert.equal(storage.length,1);
});

test('a first Jungle Cliffside record missed by storage retries even when the next finish is slower',t=>{
  const storage=device(),records=createRaceRecords(storage),finish=runner(t,records);
  const write=storage.setItem;
  storage.setItem=()=>{};
  finish(0,1000);
  assert.equal(createRaceRecords(storage).get(course),undefined);
  storage.setItem=write;
  finish(30,1000);
  assert.equal(createRaceRecords(storage).get(course),1000);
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
    [2,31],[64,32],[2,37],[128,32],[2,14],[4,1],[0,62],[1,19],[2,33],[6,1],
    [2,24],[0,38],[2,9],[128,11],[64,11],[0,12],[2,15],[4,1],[0,58],[2,15],
    [6,1],[2,19],[0,50],[2,39],[6,1],[2,19],[0,43],[2,12],[128,11],[64,11],
    [0,12],[2,14],[4,1],[0,58],[2,14],[6,1],[2,24],[0,45],[2,12],[128,11],
    [64,11],[0,12],[2,12],[4,1],[0,58],[2,16],[6,1],[2,18],[0,44],[2,40],
    [6,1],[2,19],[0,50],[2,12],[128,11],[64,11],[0,12],[2,13],[4,1],[0,58],
    [2,14],[6,1],[2,24],[0,51],[2,12],[128,11],[64,11],[0,7],[2,12],[4,1],
    [0,62],[2,16],[6,1],[2,18],[0,57],[2,26]
  ];
  const keys=[['left',1],['right',2],['jump',4],['forward',64],['backward',128]];
  const exits=[],splits=[];
  const game=createPlateGame(null,{maps:PLATE_MAPS,onExit:(id,result)=>exits.push({id,...result})});
  t.after(()=>game.destroy());
  startRunner(game,race.id);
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
  assert.deepEqual(exits,[{id:race.id,ticks:1579,bestTicks:1579,gateCount:3,ranked:true}]);
  assert.equal(game.mapId,race.next);
});
