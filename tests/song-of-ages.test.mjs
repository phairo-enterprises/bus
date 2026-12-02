import assert from 'node:assert/strict';
import test from 'node:test';
import {ZERO_MAPS} from '../plate/zero-maps.js';
import {createPlateGame} from '../plate/plate-runtime.js';

const stage='song-of-ages';

function start() {
  const game=createPlateGame(null,{maps:ZERO_MAPS,requestFrame:()=>0,cancelFrame:()=>{}});
  game.start({mode:'play',mapId:stage});
  return game;
}

function walk(game,points) {
  for(const [x,z] of points){
    let arrived=false;
    for(let tick=0;tick<900;tick++){
      const {actor,mapId}=game.getState();
      assert.equal(mapId,stage);
      const dx=x-actor.x,dz=z-actor.z;
      game.press('left',dx < -3);game.press('right',dx > 3);
      game.press('forward',dz < -3);game.press('backward',dz > 3);
      if(Math.abs(dx)<=3 && Math.abs(dz)<=3){arrived=true;break;}
      game.step();
    }
    assert.ok(arrived,'unreachable waypoint '+[x,z]);
  }
}

test('practice restarts the Sweeper Slide climb; the ordinary return still reaches its summit',()=>{
  const game=start();
  walk(game,[[128,0],[128,80],[345,80],[345,0]]);
  assert.equal(game.getState().passage?.label,'Sweeper Slide practice');
  assert.ok(game.interact());
  let {mapId,actor,map}=game.getState();
  assert.equal(mapId,'sweeper-slide');
  assert.deepEqual([actor.x,actor.y],map.spawn);
  game.enterMap(stage);
  walk(game,[[19,0]]);
  assert.equal(game.getState().passage?.label,'Sweeper Slide');
  assert.ok(game.interact());
  ({mapId,actor,map}=game.getState());
  assert.equal(mapId,'sweeper-slide');
  assert.deepEqual([actor.x,actor.y],[map.exit[0]-46,map.exit[1]]);
});

test('a player can leave the practice gate unused and follow both galleries to Cartown without Jump',()=>{
  const game=start();
  assert.equal(game.getState().abilities.groundJump,false);
  walk(game,[[128,0],[128,80],[345,80],[345,145],[754,145],[754,-80],
    [1030,-80],[1030,-140],[1530,-140],[1530,-32]]);
  assert.equal(game.getState().actor.y,game.getState().map.exit[1]);
  game.press('backward');
  for(let tick=0;tick<100 && game.getState().mapId===stage;tick++)game.step();
  assert.equal(game.getState().mapId,'cartown');
  assert.equal(game.getState().abilities.groundJump,false);
});
