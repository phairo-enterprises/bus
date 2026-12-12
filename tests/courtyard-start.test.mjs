import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {createCourtyardStream} from '../plate/courtyard-stream.js';
import {TERRAIN_CHUNKS} from '../plate/courtyard-catalog.js';
import {courtPlate,sharedGameStart} from '../plate/arcade-court.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {peerTint} from '../plate/gravy-avatar.js';
import {createMarbleMotion} from '../plate/marble-motion.js';
import {worldSpace,WORLD_PLACES} from '../plate/world-landmarks.js';

const tiles=new Map(await Promise.all(Object.entries(TERRAIN_CHUNKS).map(async([id,chunk])=>
  [id,JSON.parse(await readFile(new URL('..'+chunk.url,import.meta.url)))])));
const base={places:WORLD_PLACES,space:worldSpace,signature:'court'};

test('every starting edge is ready before play and the entrance survives a distant excursion',async()=>{
  const reads=[],changes=[];
  const stream=createCourtyardStream(()=>changes.push(stream.layout(base)),async id=>{reads.push(id);return tiles.get(id);});
  assert.ok(await stream.prepareCourt(courtPlate,960));
  assert.ok(stream.courtReady && !stream.loading);
  const initial=reads.slice(),entrance=changes[0].space.installedTerrainOwners;
  assert.ok(initial.length>0);
  for(const x of [courtPlate.minX,sharedGameStart.x,courtPlate.maxX]){
    for(const z of [courtPlate.minZ,sharedGameStart.z,courtPlate.maxZ]){
      assert.ok(stream.around(x,z,960));
      assert.ok(stream.courtReady && !stream.loading);
    }
  }
  assert.deepEqual(reads,initial);
  assert.equal(changes.length,1);
  assert.equal(stream.around(-5057,6730,960),false);
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(stream.around(-5057,6730,960));
  assert.equal(stream.courtReady,false);
  assert.notDeepEqual(changes.at(-1).space.installedTerrainOwners,entrance);
  const before=reads.length;
  stream.warm(sharedGameStart);
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(stream.around(sharedGameStart.x,sharedGameStart.z,960));
  assert.ok(stream.courtReady && !stream.loading);
  assert.equal(reads.length,before);
  assert.deepEqual(changes.at(-1).space.installedTerrainOwners,entrance);
});

test('manual movement on a prepared deck survives costly paints, off-deck recovery remains available',async t=>{
  let frame;
  const game=createPlateGame(null,{readTerrainTile:async id=>tiles.get(id),
    requestFrame:callback=>{frame=callback;return 1;},cancelFrame(){}});
  t.after(()=>game.destroy());
  assert.ok(await game.prepareCourt());
  game.start({mode:'play',mapId:'backup-strats'});
  frame(0);
  game.press('right');
  const start=game.getState().actor.x;
  for(let time=75;time<=600;time+=75){
    game.notePaint(time-10,60,75,false,true,'backup-strats');
    frame(time);
    assert.equal(game.playTurn,null);
  }
  assert.ok(game.getState().actor.x>start);
  game.placeActor({x:900,y:430,z:0},{arrival:true});
  game.notePaint(650,65,75,false,true,'backup-strats');frame(675);
  game.notePaint(730,65,75,false,true,'backup-strats');frame(750);
  assert.equal(game.playTurn?.source,'rendering');
});

test('resident colors remain stable across distance and saved glass or crystal takes precedence',t=>{
  const palette=Array.from({length:7},(_,ordinal)=>peerTint({ordinal,approximate:true}));
  assert.equal(new Set(palette).size,7);
  assert.equal(peerTint({ordinal:7,approximate:true}),palette[0]);
  assert.equal(peerTint({ordinal:2,approximate:true,color:0xff588c}),0xff588c);
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  t.after(()=>descriptor?Object.defineProperty(globalThis,'localStorage',descriptor):delete globalThis.localStorage);
  for(const [slot,finish] of [['999','spiral'],['0','crystal'],['81','glass']]){
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>slot}});
    assert.equal(createMarbleMotion()({x:1},{},1).marbleFinish,finish);
  }
});
