import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame, readStoryAbilities} from '../plate/plate-runtime.js';
import {PLATE_MAPS} from '../plate/plate-maps.js';

function play() {
  const game = createPlateGame(null,{maps:PLATE_MAPS});
  game.start({mode:'play'});
  return game;
}
function walkUntil(game, direction, reached) {
  game.press(direction);
  for (let i=0; i<800; i++) {
    game.step();
    if (reached(game.getState())) {
      game.press(direction,false);
      return;
    }
  }
  assert.fail('Destination unreachable on '+game.getState().mapId+' at '+JSON.stringify(game.getState().actor));
}
function usePassage(game, direction, destination) {
  walkUntil(game,direction,s=>s.passage?.to===destination);
  assert.ok(game.interact());
  assert.equal(game.getState().mapId,destination);
}
const jungle='safeside-jungle';
const locations={groundJump:jungle, groundDash:'doomland', airJump:'cartown', airDash:'golden-greens'};
function orders(keys) {
  return keys.length ? keys.flatMap(key=>orders(keys.filter(k=>k!==key)).map(rest=>[key,...rest])) : [[]];
}

test('courtyard and cabinet use the Gravy component and preserve the parked avatar',()=>{
  let used;
  const game=createPlateGame(null,{maps:PLATE_MAPS,onDevice:device=>{used=device.id;}});
  const start=game.start();
  assert.equal(start.movement,'gravy');
  game.step(120);
  assert.deepEqual(game.getState().actor,start.actor);
  game.takeControl();
  game.selectDevice('subgame-0');
  assert.ok(game.interact());
  assert.equal(used,'subgame-0');
  const parked=game.getState().actor;
  game.enterMap(jungle,{});
  const fresh=game.getState();
  for (const key of ['jump','dash','teleport']) {game.press(key); game.step(); game.press(key,false);}
  assert.deepEqual(game.getState().actor,fresh.actor);
  assert.equal(game.setMovement('runner'),false);
  walkUntil(game,'right',s=>!s.actor.grounded && s.actor.y>fresh.actor.y);
  game.enterMap('backup-strats');
  assert.deepEqual(game.getState().actor,parked);
});

test('every acquisition order is reachable on foot through story passages',()=>{
  for (const order of orders(Object.keys(locations))) {
    const game=play();
    game.enterMap(jungle,{});
    const earned=[];
    for (const ability of order) {
      const destination=locations[ability];
      if (destination!==jungle) {
        const direction=game.getState().actor.x>500 ? 'left' : 'right';
        usePassage(game,direction,destination);
      }
      walkUntil(game,'right',s=>s.abilities[ability]);
      earned.push(ability);
      assert.deepEqual(Object.keys(game.getState().abilities).filter(k=>game.getState().abilities[k]).sort(),[...earned].sort());
      if (destination!==jungle) usePassage(game,'left',jungle);
    }
    game.enterMap('backup-strats');
    assert.ok(game.getState().hasJump && game.getState().hasDash);
    game.enterMap('dev-spiral');
    assert.deepEqual(Object.values(game.getState().abilities),[true,true,true,true]);
  }
});

test('loading a file replaces its inventory and migrates the old earned Dash',()=>{
  const game=play();
  const blue={map:'doomland',hasDash:true};
  assert.deepEqual(readStoryAbilities(blue),{groundJump:false,airJump:false,groundDash:true,airDash:false});
  game.enterMap(blue.map,blue);
  assert.deepEqual(game.getState().abilities,readStoryAbilities(blue));
  game.enterMap('backup-strats');
  assert.equal(game.getState().hasDash,true);
  game.enterMap(jungle,{});
  assert.deepEqual(game.getState().abilities,readStoryAbilities());
  game.enterMap('backup-strats');
  assert.ok(game.setMovement({id:'guest',name:'Guest component',script:[['stride',26],['gravity',3]]}));
  game.enterMap('dev-spiral');
  assert.equal(game.getState().movement,'guest');
  assert.equal(game.getState().race.ranked,false);
});
