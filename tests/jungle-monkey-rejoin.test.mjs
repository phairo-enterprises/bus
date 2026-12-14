import {startRunner} from './recorded-runner.mjs';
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
  startRunner(game,race.id);
  const state=()=>game.getState();
  function move(chord,n=1){
    for(const key of chord)game.press(keys[key]);
    game.step(n);
    for(const key of chord)game.press(keys[key],false);
  }
  function burst(){
    assert.ok(game.interact());
    move('F',52);move('',5);move('J',40);move('B',35);
    assert.ok(state().monkey.equipped && state().monkey.boosted && state().monkey.canUse);
  }
  return {game,state,move,burst,records,exits,unlocks};
}

test('switching back to Plate Runner retires an active Monkey Ball burst',t=>{
  const {game,state,move,burst}=runner(t,true);
  move('R',30);move('F',22);burst();
  const z=state().actor.z;
  assert.ok(game.interact());
  assert.equal(state().monkey.equipped,false);
  assert.equal(state().monkey.boosted,false);
  assert.equal(state().race.ranked,false);
  move('B');
  assert.equal(state().actor.z-z,2.75);
  assert.ok(game.interact());
  assert.equal(state().monkey.boosted,false);
});

test('a paused descent keeps gate one and the ranked unlock run survives a faster unranked rejoin',t=>{
  const {game,state,move,burst,records,exits,unlocks}=runner(t);
  // The direct Jungle line, split at gate one so the runner can turn back.
  const jumps=[[36,19,50],[40,24,38],[39,19,50],[39,19,43],[40,24,45],
    [40,18,44],[40,19,50],[39,24,51],[40,18,57]];
  function jump([approach,travel,wait]){
    move('R',approach);move('RJ');move('R',travel);move('',wait);
  }
  function rejoin(){
    move('B',22);jump([6,19,50]);
    for(const leg of jumps.slice(1))jump(leg);
    move('R',26);
  }
  jump(jumps[0]);jump(jumps[1]);move('R',26);
  const first=state().race;
  assert.deepEqual([first.gateIndex,first.coins,first.pickups.length],[1,25,22]);
  move('L',26);move('LJ');move('L',24);move('',57);
  move('L',40);move('LJ');move('L',19);move('',50);move('L',6);move('F',22);
  assert.ok(game.interact());
  move('F',32);move('J');move('',70);
  for(const [key,n] of [['F',23],['F',13],['B',14]]){move('J');move(key,n);move('',70);}
  assert.equal(state().monkey.phase,'return');
  move('B',15);
  const midair=state();
  assert.equal(midair.actor.grounded,false);
  game.setPaused(true);game.step(180);game.setPaused(false);
  assert.equal(state().tick,midair.tick);
  assert.equal(game.interact(),false);
  assert.equal(unlocks.length,0);
  move('',45);move('B',39);move('',45);assert.ok(game.interact());
  const back=state().race;
  assert.deepEqual([back.gateIndex,back.coins,back.pickups,back.ranked],[1,25,first.pickups,true]);
  rejoin();
  assert.deepEqual(exits,[{id:race.id,ticks:1983,bestTicks:1983,gateCount:3,ranked:true}]);
  assert.ok(game.enterMap(race.id));
  move('R',30);move('F',22);burst();assert.ok(game.interact());
  rejoin();
  assert.deepEqual(exits.slice(1),[{id:race.id,ticks:1176,bestTicks:null,gateCount:3,ranked:false}]);
  assert.equal(records.get(race.raceRecordId),1983);
  assert.ok(game.enterMap(race.id));
  const fresh=state();
  assert.deepEqual([fresh.race.bestTicks,fresh.race.ranked,fresh.race.gateIndex,fresh.race.coins],[1983,true,0,0]);
  assert.deepEqual(fresh.race.pickups,race.coins);
  assert.deepEqual([fresh.monkey.phase,fresh.monkey.equipped,fresh.monkey.boosted],['owned',false,false]);
  assert.deepEqual(unlocks,[991]);
});
