import {startRace,cliffHops} from './start-race.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {PLATE_MAPS} from '../plate/plate-maps.js';

const race=PLATE_MAPS.find(m=>m.id==='rat-001');
const keys={R:'right',L:'left',F:'forward',B:'backward',J:'jump'};
function runner(t,owned=false){
  const records=new Map(),exits=[],unlocks=[];
  const game=createPlateGame(null,{maps:PLATE_MAPS,raceRecords:records,monkeyUnlocked:owned,
    onMonkeyUnlock:()=>unlocks.push(game.getState().tick),onExit:(id,result)=>exits.push({id,...result})});
  t.after(()=>game.destroy());
  startRace(game,race.id);
  const state=()=>game.getState();
  function move(chord,n=1){
    for(const key of chord)game.press(keys[key]);
    game.step(n);
    for(const key of chord)game.press(keys[key],false);
  }
  function burst(){
    assert.ok(game.interact());
    move('F',261);move('',45);move('J',40);move('B',35);
    assert.ok(state().monkey.equipped && state().monkey.boosted && state().monkey.canUse);
  }
  return {game,state,move,burst,records,exits,unlocks};
}

test('switching back to Gravy Guy retires an active Monkey Ball burst',t=>{
  const {game,state,move,burst}=runner(t,true);
  move('R',195);move('',30);move('F',162);move('',30);burst();
  const z=state().actor.z;
  assert.ok(game.interact());
  assert.equal(state().monkey.equipped,false);
  assert.equal(state().monkey.boosted,false);
  assert.equal(state().race.ranked,false);
  move('B',6);
  assert.equal(state().actor.z-z,.1875);
  assert.ok(game.interact());
  assert.equal(state().monkey.boosted,false);
});

test('a paused descent keeps gate one and the ranked unlock run survives a faster unranked rejoin',t=>{
  const {game,state,move,burst,records,exits,unlocks}=runner(t);
  // The direct Jungle line, split at gate one so the runner can turn back.
  const jumps=cliffHops.map(([walk,flight,coast])=>[walk,flight-1,coast]);
  function jump([approach,travel,wait]){
    move('R',approach);move('RJ');move('R',travel);move('',wait);
  }
  function rejoin(){
    move('B',165);move('',30);jump([95,120,29]);
    for(const leg of jumps.slice(1))jump(leg);
    move('R',201);
  }
  jump(jumps[0]);jump(jumps[1]);move('R',168);move('',30);
  const first=state().race;
  assert.deepEqual([first.gateIndex,first.coins,first.pickups.length],[1,25,22]);
  move('L',208);move('LJ');move('L',126);move('',27);
  move('L',136);move('LJ');move('L',103);move('',27);
  move('F',162);move('',30);
  assert.ok(game.interact());
  move('F',207);move('',30);move('J');move('',90);
  for(const [key,walk,flight] of [['F',60,92],['F',11,126],['B',40,97]]){
    move(key,walk);move(key+'J');move(key,flight);move('',27);
  }
  assert.equal(state().monkey.phase,'return');
  move('B',115);
  const midair=state();
  assert.equal(midair.actor.grounded,false);
  game.setPaused(true);game.step(180);game.setPaused(false);
  assert.equal(state().tick,midair.tick);
  assert.equal(game.interact(),false);
  assert.equal(unlocks.length,0);
  move('B',151);move('',46);assert.ok(game.interact());
  const back=state().race;
  assert.deepEqual([back.gateIndex,back.coins,back.pickups,back.ranked],[1,25,first.pickups,true]);
  rejoin();
  assert.deepEqual(exits,[{id:race.id,ticks:5953,bestTicks:5953,gateCount:3,ranked:true}]);
  assert.ok(game.enterMap(race.id));
  move('R',195);move('',30);move('F',162);move('',30);burst();assert.ok(game.interact());
  rejoin();
  assert.deepEqual(exits.slice(1),[{id:race.id,ticks:3930,bestTicks:null,gateCount:3,ranked:false}]);
  assert.equal(records.get(race.raceRecordId),5953);
  assert.ok(game.enterMap(race.id));
  const fresh=state();
  assert.deepEqual([fresh.race.bestTicks,fresh.race.ranked,fresh.race.gateIndex,fresh.race.coins],[5953,true,0,0]);
  assert.deepEqual(fresh.race.pickups,race.coins);
  assert.deepEqual([fresh.monkey.phase,fresh.monkey.equipped,fresh.monkey.boosted],['owned',false,false]);
  assert.deepEqual(unlocks,[2820]);
});
