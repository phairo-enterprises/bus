import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createWorldPlay} from '../plate/world-play.js';
import {RAT_MAPS} from '../plate/rat-maps.js';

test('a confirmed spectator reservation reaches the ordinary World view before the first Peaks draw',async t=>{
  const game=createPlateGame(null,{maps:RAT_MAPS,sharedJungleGround:sharedJungleWorld});
  t.after(()=>game.destroy());
  const world=createWorldPlay(game,()=>null,()=>{});
  game.start({mode:'play'});
  const view=()=>world.view(game.getState());
  assert.equal(game.getState().ratRaceActive,false);
  await world.jungle.prepare('spectator');
  assert.equal(view().peaksReservation,undefined);
  const ticket=world.jungle.request('spectator');
  assert.equal(ticket.phase,'reserved');
  assert.equal(ticket.destination,'rat-002');
  assert.deepEqual(view().peaksReservation,ticket);
  assert.equal(game.getState().peaksReservation,undefined);
  assert.equal(game.getState().ratRaceActive,false);
  game.step(ticket.remaining-1);
  assert.equal(game.mapId,'backup-strats');
  assert.equal(view().peaksReservation.remaining,1);
  game.step();
  assert.equal(game.mapId,'rat-002');
  assert.equal(view().peaksReservation,undefined);
});

test('a refused reservation, a Level One clock and Demo do not prepare Peaks',async t=>{
  const game=createPlateGame(null,{maps:RAT_MAPS,sharedJungleGround:sharedJungleWorld});
  t.after(()=>game.destroy());
  const world=createWorldPlay(game,()=>null,()=>{});
  game.start({mode:'play'});
  const view=()=>world.view(game.getState());
  const j=world.jungle;
  assert.equal(j.request('advance'),false);
  assert.equal(view().peaksReservation,undefined);
  await j.prepare('race');
  assert.equal(j.request('race').destination,'rat-001');
  assert.equal(view().peaksReservation,undefined);
  assert.equal(j.request('spectator'),false);
  assert.equal(view().peaksReservation,undefined);
  world.beginDemo();
  assert.equal(view().peaksReservation,undefined);
});

test('only a confirmed local ticket arms the view after restart or Demo takeover',async t=>{
  const data=new Map(),storage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,String(value))};
  let game,world;
  t.after(()=>game?.destroy());
  async function enter(){
    game?.destroy();
    game=createPlateGame(null,{maps:RAT_MAPS,sharedJungleGround:sharedJungleWorld});
    world=createWorldPlay(game,()=>null,()=>{});
    game.start({mode:'play'});
    await world.jungle.prepare('spectator');
    world.openJungleDevice(storage);
    assert.equal(world.jungle.blocked,false);
    return world.jungle;
  }
  const view=()=>world.view(game.getState()).peaksReservation;
  const original=await enter();
  const ticket=original.request('spectator');
  assert.deepEqual(view(),ticket);
  game.step(23);
  original.beforeLeave();
  const resumed=await enter();
  assert.ok(resumed.pendingResume);
  assert.equal(view(),undefined);
  assert.ok(resumed.resume());
  const expected={...ticket,remaining:ticket.remaining-23};
  assert.deepEqual(view(),expected);
  view().phase='cancelled';
  assert.deepEqual(resumed.ticket,expected);
  world.beginDemo();
  assert.equal(view(),undefined);
  assert.deepEqual(resumed.ticket,expected);
});
