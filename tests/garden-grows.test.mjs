import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {ZERO_MAPS} from '../plate/zero-maps.js';
import {airJumpBudget} from '../plate/zero-jumps.js';

function start(storyFile={}) {
  const game=createPlateGame(null,{maps:ZERO_MAPS,requestFrame:()=>0,cancelFrame:()=>{}});
  game.start({mode:'play',mapId:'garden-grows',storyFile});
  return game;
}

function walk(game,points) {
  for(const [x,z] of points) {
    for(let tick=0;;tick++){
      const {actor,mapId}=game.getState();
      assert.equal(mapId,'garden-grows');
      assert.ok(actor.grounded,'lost the terrace at '+[actor.x,actor.y,actor.z]);
      const dx=x-actor.x,dz=z-actor.z;
      game.press('left',dx < -3);game.press('right',dx > 3);
      game.press('forward',dz < -3);game.press('backward',dz > 3);
      if(Math.abs(dx)<=3 && Math.abs(dz)<=3)break;
      assert.ok(tick<900,'unreachable waypoint '+[x,z]);
      game.step();
    }
  }
}

const westBeds=[[129,0],[129,-98],[377,-98],[377,-145],[742,-145]];

function leaveForHardland(game) {
  walk(game,[[1166,112],[1166,169],[1560,169],[1560,32]]);
  game.press('forward');
  for(let i=0;i<120 && game.getState().mapId==='garden-grows';i++)game.step();
  assert.equal(game.getState().mapId,'hardland');
}

test('the garden terraces reach the second extra jump and Hardland without owning the first jump',()=>{
  const game=start();
  assert.deepEqual(game.getState().pickup.position,[934,382]);
  walk(game,[...westBeds,[934,-145],[934,0]]);
  const atPickup=game.getState();
  assert.equal(atPickup.pickup,null);
  assert.equal(atPickup.abilities.airJump,false);
  assert.equal(atPickup.abilities.groundJump,false);
  assert.equal(atPickup.abilities.extraJumps,1);
  assert.equal(airJumpBudget(atPickup.abilities),1);
  walk(game,[[934,112]]);
  leaveForHardland(game);
  assert.equal(game.getState().abilities.extraJumps,1);
});

test('the middle crossing bypasses the pickup, and the entry gate returns to Laughing Meadows',()=>{
  const game=start({abilities:{airJump:true}});
  walk(game,[[18,0]]);
  assert.equal(game.getState().passage?.to,'laughing-meadows');
  assert.ok(game.interact());
  const meadow=game.getState();
  assert.equal(meadow.mapId,'laughing-meadows');
  assert.deepEqual([meadow.actor.x,meadow.actor.y],[meadow.map.exit[0]-46,meadow.map.exit[1]]);
  game.press('right');
  for(let i=0;i<120 && game.getState().mapId==='laughing-meadows';i++)game.step();
  walk(game,[...westBeds,[742,104],[935,104]]);
  assert.ok(game.getState().pickup);
  leaveForHardland(game);
  const skills=game.getState().abilities;
  assert.equal(skills.airJump,true);
  assert.equal(skills.extraJumps??0,0);
  assert.equal(airJumpBudget(skills),1);
});
