import assert from 'node:assert/strict';
import test from 'node:test';
import {ZERO_MAPS} from '../plate/zero-maps.js';
import {createPlateGame} from '../plate/plate-runtime.js';

function enterCartown() {
  const game=createPlateGame(null,{maps:ZERO_MAPS,requestFrame:()=>0,cancelFrame:()=>{}});
  game.start({mode:'play',mapId:'cartown'});
  return game;
}

function walk(game,points) {
  for(const [x,z] of points) {
    for(let tick=0;;tick++) {
      const {actor,mapId}=game.getState();
      assert.equal(mapId,'cartown');
      assert.ok(actor.grounded,'left the road at '+[actor.x,actor.y,actor.z]);
      const dx=x-actor.x,dz=z-actor.z;
      game.press('left',dx < -3);game.press('right',dx > 3);
      game.press('forward',dz < -3);game.press('backward',dz > 3);
      if(Math.abs(dx)<=3 && Math.abs(dz)<=3)break;
      assert.ok(tick<900,'unreachable waypoint '+[x,z]);
      game.step();
    }
  }
}

test('Cartown market, lower trail and station connect on foot without Jump',()=>{
  const game=enterCartown();
  assert.equal(game.getState().abilities.groundJump,false);
  walk(game,[[129,0],[129,96],[381,96],[381,0]]);
  assert.deepEqual(game.getState().map.magnetShield,[381,425]);
  assert.equal(game.getState().equipment.magnetShield,true);
  assert.equal(game.getState().actor.y,425);
  assert.equal(game.getState().abilities.airJump,false);

  walk(game,[[381,-100],[619,-100],[619,-169],[328,-169],[328,0]]);
  assert.equal(game.getState().actor.y,483);
  assert.equal(game.getState().abilities.airJump,true);
  assert.equal(game.getState().pickup,null);

  walk(game,[[328,-169],[906,-169],[906,108],[1523,108],[1523,33]]);
  game.press('forward');
  for(let tick=0;tick<120 && game.getState().mapId==='cartown';tick++)game.step();
  assert.equal(game.getState().mapId,'laughing-meadows');
  assert.equal(game.getState().equipment.magnetShield,true);
  assert.equal(game.getState().abilities.groundJump,false);
  assert.equal(game.getState().abilities.airJump,true);
});

test('the Song of Ages return and the lower Safeside Jungle gate remain usable',()=>{
  const game=enterCartown();
  walk(game,[[17,0]]);
  assert.equal(game.getState().passage?.to,'song-of-ages');
  assert.ok(game.interact());
  assert.equal(game.getState().mapId,'song-of-ages');
  game.enterMap('cartown');
  game.press('right');
  for(let tick=0;tick<400 && game.getState().passage?.to!=='safeside-jungle';tick++)game.step();
  assert.equal(game.getState().passage?.to,'safeside-jungle');
  assert.ok(game.interact());
  assert.equal(game.getState().mapId,'safeside-jungle');
});
