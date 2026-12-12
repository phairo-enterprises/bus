import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createWorldPlay} from '../plate/world-play.js';
import {parseSceneSnapshot} from '../world/scene-snapshots.js';

function scene(t){
  const records=new Map(),messages=[];
  const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld,raceRecords:records});
  game.start({mode:'play'});
  const world=createWorldPlay(game,()=>null,text=>messages.push(text));
  t.after(()=>game.destroy());
  return {game,world,records,messages};
}
function gateOne(game){
  assert.ok(game.enterMap('rat-001'));
  const map=game.courtyardMap.sharedJungle;
  for(const point of [...map.coins.slice(0,5),map.checkpoints[0]]){
    assert.ok(game.placeActor(point,{arrival:true}));
    game.step();
  }
  assert.equal(game.getState().race.gateIndex,1);
  assert.ok(game.setRaceExteriorVisible(false));
}
function read(world,asText=true){
  const saved=world.capture({portable:false,asText});
  return parseSceneSnapshot(asText?saved:JSON.stringify(saved));
}
for(const asText of [true,false])test('reopen an active race on the resident World with the same pickups, clock and exterior · '+(asText?'text':'object'),t=>{
  const a=scene(t);
  gateOne(a.game);
  const before=a.game.getState(),saved=read(a.world,asText);
  assert.equal(saved.app.room,'world');
  const b=scene(t);
  assert.ok(b.world.restore(saved),b.messages.join(' '));
  const after=b.game.getState();
  assert.equal(after.ratRaceActive,true);
  assert.equal(after.raceExteriorVisible,false);
  assert.deepEqual(after.race,before.race);
  for(const key of ['x','y','z'])assert.equal(after.actor[key],before.actor[key]);
  assert.equal(after.movement,before.movement);
  assert.equal(b.records.size,0);
  b.game.step(2);
  assert.equal(b.game.getState().race.elapsedTicks,before.race.elapsedTicks+2);
  assert.equal(b.game.getState().race.coins,before.race.coins);
  assert.ok(b.world.action('leaveRoom'));
  assert.equal(b.game.getState().movement,'gravy');
  const outside=read(b.world,asText);
  assert.equal(Object.hasOwn(outside.sharedPlate,'registeredRace'),false);
  assert.ok(a.world.restore(outside));
  assert.equal(a.game.getState().ratRaceActive,false);
  assert.equal(a.game.getState().race,null);
});

test('a restored trial cannot convert a local snapshot into a ranked time',t=>{
  const a=scene(t),b=scene(t);
  assert.ok(a.game.enterMap('rat-001'));
  a.game.step(4);
  assert.equal(a.game.getState().race.ranked,true);
  assert.ok(b.world.restore(read(a.world)));
  assert.equal(b.game.getState().race.ranked,false);
  assert.equal(b.records.size,0);
});
test('invalid checkpoint data and mismatched terrain never replace the active scene',t=>{
  const a=scene(t),b=scene(t);
  gateOne(a.game);
  const original=read(a.world);
  for(const change of [
    v=>v.found.push(v.found[0]),v=>v.found.push(99),v=>v.gateIndex=3,
    v=>v.elapsedTicks=-1,v=>v.course='other',v=>v.position[0]+=4096,v=>v.exterior='yes'
  ]){
    const next=structuredClone(original),before=b.game.getState();
    change(next.sharedPlate.registeredRace);
    assert.equal(b.world.restore(next),false);
    const after=b.game.getState();
    assert.equal(after.map,before.map);
    assert.deepEqual(after.actor,before.actor);
    assert.equal(after.ratRaceActive,false);
  }
});
