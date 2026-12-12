import assert from 'node:assert/strict';
import test from 'node:test';
import {createRaceRecords} from '../plate/race-records.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {RAT_MAPS} from '../plate/rat-maps.js';

function sharedStorage() {
  const data=new Map();
  return {get length(){return data.size;},key:index=>[...data.keys()][index],
    getItem:key=>data.get(key)??null,setItem(key,value){data.set(key,value);},removeItem:key=>data.delete(key)};
}

test('overlapping course finishes retain the faster run across stale tabs, legacy saves and reload',()=>{
  const storage=sharedStorage(),fast=createRaceRecords(storage),slow=createRaceRecords(storage);
  const save=storage.setItem.bind(storage),course='rat-028';
  // The faster tab commits between the slower tab reading and writing its result.
  storage.setItem=(key,value)=>{
    storage.setItem=save;
    fast.set(course,1080);
    save(key,value);
  };
  slow.set(course,1200);
  slow.receive(storage.key(0));
  assert.equal(slow.get(course),1080);
  storage.setItem('max-level-madness.plate.v1',JSON.stringify({records:{[course]:1440}}));
  const restored=createRaceRecords(storage);
  const game=createPlateGame(null,{maps:RAT_MAPS,raceRecords:restored,requestFrame:()=>0,cancelFrame:()=>{}});
  game.start({mode:'play',mapId:course,records:{[course]:1440,'rat-029':1800}});
  assert.equal(game.getState().race.bestTicks,1080);
  assert.equal(createRaceRecords(storage).get('rat-029'),1800);
  fast.set(course,960);
  // A second finisher reads the faster result before receiving the event.
  slow.set(course,1000);
  assert.equal(slow.get(course),960);
  game.destroy();
});

test('a later finish retries the faster session time when storage recovers',()=>{
  const storage=sharedStorage(),records=createRaceRecords(storage);
  const write=storage.setItem;
  records.set('rat-028',1200);
  storage.setItem=()=>{throw Error('Storage is full');};
  records.set('rat-028',900);
  assert.equal(records.get('rat-028'),900);
  assert.equal(createRaceRecords(storage).get('rat-028'),1200);
  storage.setItem=write;
  records.set('rat-028',1080);
  assert.equal(createRaceRecords(storage).get('rat-028'),900);
  assert.equal(storage.length,1);
});
