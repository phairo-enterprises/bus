import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {jungleRace} from '../plate/shared-jungle.js';
import {RAT_MAPS} from '../plate/rat-maps.js';
import {occupiesStartingBlock} from '../plate/jungle-lineup.js';
import {raceDriver} from '../plate/rat-race-steering.js';
import {raceWindow} from '../plate/rat-race-window.js';
import {BASIS_SCALE as K} from '../plate/plate-movement.js';
import {parseSceneSnapshot} from '../world/scene-snapshots.js';

// Separate from the old input tape. The rider supplies position to the
// existing approach helper. This controller can only send stick and Crawl.
function visit(t){
  let rider;
  const game=createPlateGame(null,{
    maps:[jungleRace,RAT_MAPS[1],RAT_MAPS[2]],sharedJungleGround:sharedJungleWorld,
    stepSandbox(_,body){if(body)rider=body;}
  });
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  return {game,world:createWorldPlay(game,()=>null,()=>{}),readBody:()=>rider};
}
const save=world=>parseSceneSnapshot(world.capture({asText:true}));
test('089 · use corrected steering before GO and reopen on the last airborne frame',t=>{
  const {game,world,readBody}=visit(t);
  assert.equal(world.jungle.request('race').number,1);
  const map=game.getState().map,seat=map.sharedJungle.lineup.seats[0];
  const driver=raceDriver(map,raceWindow(map));
  // Start with the first two T chords. Let the native helper steer the final leg.
  for(const [keys,count] of [[['left','backward'],283],[['backward'],538]]){
    for(const key of keys)game.press(key);
    game.step(count);
    for(const key of keys)game.press(key,false);
  }
  const parked=()=>occupiesStartingBlock(map.space,seat,game.getState().actor);
  assert.equal(game.getState().tick,821);assert.equal(parked(),false);
  let corrected=0;
  while(game.getState().tick<3529){
    const {stick,crawl}=driver.approachSeat(readBody(),seat);
    if(!stick)break;
    const power=stick.strength/(K*K);
    game.setAnalog(stick.x*power,stick.z*power);
    game.press('crawl',!!crawl);
    game.step();corrected++;
  }
  game.setAnalog(0,0);game.press('crawl',false);
  assert.ok(corrected>0 && game.getState().tick<3529);
  game.step(3529-game.getState().tick);
  assert.ok(parked());
  game.press('jump');game.step();game.press('jump',false);game.step(69);
  const state=game.getState();
  assert.equal(state.tick,3599);assert.equal(state.actor.vy,6.375);
  assert.equal(state.actor.grounded,false);
  const saved=save(world),second=visit(t),other=second.world;
  const invalid=structuredClone(saved);invalid.sharedPlate.registeredRace.body.y++;
  assert.equal(other.restore(invalid),false);
  assert.ok(other.restore(saved));
  assert.equal(other.jungle.ticket.remaining,1);
  game.step();second.game.step();
  assert.ok(parked());
  assert.equal(world.jungle.ticket.phase,'racing');
  assert.deepEqual(other.jungle.ticket,world.jungle.ticket);
  const {actor,race}=second.game.getState();
  assert.ok(occupiesStartingBlock(second.game.courtyardMap.space,seat,actor));
  for(const k of ['x','y','z','vx','vy','vz'])assert.equal(actor[k],game.getState().actor[k]);
  assert.equal(race.elapsedTicks,0);assert.equal(race.ranked,false);
  assert.equal(other.jungle.status.globs,0);
  assert.ok(world.restore(save(other)));
  assert.equal(world.jungle.ticket.phase,'racing');
  t.diagnostic(JSON.stringify({corrected,atGo:[actor.x,actor.y,actor.z],phase:world.jungle.ticket.phase,
    matchedClock:race.elapsedTicks,ranked:race.ranked,globs:other.jungle.status.globs}));
});
