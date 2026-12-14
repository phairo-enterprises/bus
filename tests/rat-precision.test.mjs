import {startRace} from './start-race.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {RAT_MAPS} from '../plate/rat-maps.js';
import {createPlateGame} from '../plate/plate-runtime.js';

const course=RAT_MAPS.find(map=>map.name==='Hard to Believe');
function start() {
  const game=createPlateGame(null,{maps:RAT_MAPS,requestFrame:()=>0,cancelFrame:()=>{}});
  startRace(game,course.id);
  return game;
}

function until(game,predicate) {
  for(let tick=0;tick<600;tick++){
    const state=game.getState();
    if(predicate(state))return state;
    assert.equal(state.mapId,course.id);
    game.step();
  }
  assert.fail('Waypoint was unreachable');
}

test('seven ordinary jumps land on each shrinking target and finish at Exactly',()=>{
  const game=start();
  const targets=course.platforms.slice(0,8);
  const hops=[[226,115,27],[171,126,27],[177,117,27],[145,122,27],
    [149,94,27],[183,99,27],[126,75,27]];
  for(let i=1;i<targets.length;i++){
    const [left,,width]=targets[i-1], [next,top,nextWidth]=targets[i];
    assert.ok(nextWidth<width);
    const [walk,flight,coast]=hops[i-1];
    game.press('right');game.step(walk);
    const launch=game.getState().actor;
    assert.ok(launch.grounded && launch.x>=left && launch.x<=left+width);
    game.press('jump');game.step();game.press('jump',false);
    assert.equal(game.getState().actor.grounded,false);
    game.step(flight-1);
    game.press('right',false);game.step(coast);
    const {actor}=game.getState();
    assert.ok(actor.grounded);
    assert.equal(actor.y,top);
    assert.ok(actor.x>=next && actor.x<=next+nextWidth);
  }
  game.press('right');
  until(game,state=>state.mapId==='rat-029');
});

test('missing a jump reaches the catch deck and the side ramp returns to the same finish',()=>{
  const game=start();
  game.press('right');
  until(game,({actor})=>actor.x>=198);
  game.press('right',false);
  until(game,({actor})=>actor.grounded && actor.y===520);
  game.press('right');
  until(game,({actor})=>actor.x>=560);
  game.press('right',false);game.press('backward');
  until(game,({actor})=>actor.z>=126);
  game.press('backward',false);game.press('right');
  const crest=until(game,({actor})=>actor.x>=1175);
  assert.equal(crest.actor.y,course.exit[1]);
  assert.ok(crest.actor.grounded);
  game.press('right',false);game.press('forward');
  until(game,state=>state.mapId==='rat-029');
});
