import assert from 'node:assert/strict';
import test from 'node:test';
import {globPersonalBest} from '../plate/gravy-history.js';
import {globTimeClass} from '../plate/gravy-run.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {ZERO_MAPS} from '../plate/zero-maps.js';
import {runJungle} from './fixtures/jungle-run.mjs';

const jungle='safeside-jungle';

test('a complete set stops the timer and retry preserves the earned Jump and comparable best',async()=>{
  const trials=[];
  const game=createPlateGame(null,{maps:ZERO_MAPS,onGlobTrial:trial=>trials.push(trial)});
  game.start({mapId:jungle,mode:'play'});
  runJungle(game);
  assert.equal(trials[0].ticks,2182);
  assert.equal(trials[0].count,9);
  game.press('right',false);
  game.step(1);
  assert.equal(game.getState().globRun.elapsedTicks,2182);
  const cast=game.storyCast();
  assert.equal(cast.members.gravy.groundJump,true);
  for(const idle of [60,0,120]){
    game.enterMap(jungle);
    assert.equal(game.getState().globRun.found,0);
    assert.deepEqual(game.storyCast(),cast);
    game.setPaused(true);game.step(700);game.setPaused(false);
    game.step(idle);runJungle(game);
    assert.equal(trials.at(-1).ticks,2182+idle);
  }
  assert.notEqual(trials[0].timeClass,trials[1].timeClass);
  assert.equal(trials[1].timeClass,trials[2].timeClass);
  assert.equal(trials[2].timeClass,trials[3].timeClass);
  const best=[];
  for(const {timeClass,ticks} of trials.slice(1))best.push(await globPersonalBest(timeClass,ticks));
  assert.deepEqual(best,[2242,2182,2182]);
  assert.equal(await globPersonalBest(trials[1].timeClass),2182);
  assert.equal(await globPersonalBest(trials[0].timeClass),null);
  game.destroy();
});

test('different characters, gear and terrain are separate, and a repositioned run stays practice',()=>{
  const trials=[];
  const game=createPlateGame(null,{maps:ZERO_MAPS,onGlobTrial:trial=>trials.push(trial)});
  game.start({mapId:jungle,mode:'play'});
  const {map,actor,abilities,globRun}=game.getState();
  for(const key of [
    globTimeClass(map,'tangy',abilities,false),
    globTimeClass(map,'gravy',abilities,true),
    globTimeClass(map,'gravy',{...abilities,extraJumps:4},false),
    globTimeClass({...map,depthCourse:null},'gravy',abilities,false)
  ])assert.notEqual(key,globRun.timeClass);
  game.placeActor(actor);
  runJungle(game);
  assert.equal(trials.length,1);
  assert.equal(trials[0].ticks,2182);
  assert.equal(trials[0].timeClass,null);
  game.destroy();
});
