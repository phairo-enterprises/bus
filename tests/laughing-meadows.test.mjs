import assert from 'node:assert/strict';
import test from 'node:test';
import {ZERO_MAPS} from '../plate/zero-maps.js';
import {createPlateGame} from '../plate/plate-runtime.js';

function start(mapId,storyFile={}) {
  const game=createPlateGame(null,{maps:ZERO_MAPS,requestFrame:()=>0,cancelFrame:()=>{}});
  game.start({mode:'play',mapId,storyFile});
  return game;
}

function walk(game,points) {
  for(const [x,z] of points) {
    for(let tick=0;;tick++){
      const {actor,mapId}=game.getState();
      assert.equal(mapId,'laughing-meadows');
      assert.ok(actor.grounded,'lost the footpath at '+[actor.x,actor.y,actor.z]);
      const dx=x-actor.x,dz=z-actor.z;
      game.press('left',dx < -3);game.press('right',dx > 3);
      game.press('forward',dz < -3);game.press('backward',dz > 3);
      if(Math.abs(dx)<=3 && Math.abs(dz)<=3)break;
      assert.ok(tick<900,'unreachable waypoint '+[x,z]);
      game.step();
    }
  }
}

const knoll=[[125,0],[125,129],[695,129]];

test('a real fall from Deadly Skywalk lands on the meadow; Garden Grows is reachable without Jump',()=>{
  const game=start('deadly-skywalk',{equipment:{gravy:{magnetShield:true}}});
  game.press('right');
  for(let i=0;i<350 && game.getState().actor.x<224;i++)game.step();
  game.press('right',false);
  for(let i=0;i<300 && game.getState().mapId==='deadly-skywalk';i++)game.step();
  const arrival=game.getState();
  assert.equal(arrival.mapId,'laughing-meadows');
  assert.deepEqual([arrival.actor.x,arrival.actor.y],arrival.map.spawn);
  assert.equal(arrival.equipment.magnetShield,true);
  assert.equal(arrival.abilities.groundJump,false);
  walk(game,[...knoll,[695,-115],[1533,-115],[1533,-34]]);
  game.press('backward');
  for(let i=0;i<120 && game.getState().mapId==='laughing-meadows';i++)game.step();
  assert.equal(game.getState().mapId,'garden-grows');
  assert.equal(game.getState().equipment.magnetShield,true);
});

test('the meadow entrance returns to Cartown; jumping the outer bank reaches Carton Expeller',()=>{
  const game=start('laughing-meadows',{abilities:{groundJump:true}});
  walk(game,[[18,0]]);
  assert.equal(game.getState().passage?.to,'cartown');
  assert.ok(game.interact());
  const cartown=game.getState();
  assert.equal(cartown.mapId,'cartown');
  assert.deepEqual([cartown.actor.x,cartown.actor.y],[cartown.map.exit[0]-46,cartown.map.exit[1]]);
  game.press('right');
  for(let i=0;i<120 && game.getState().mapId==='cartown';i++)game.step();
  assert.equal(game.getState().mapId,'laughing-meadows');

  walk(game,[...knoll,[1031,129]]);
  game.press('right');game.press('jump');game.step();game.press('jump',false);
  let airborne=false;
  for(let i=0;i<150;i++){
    const a=game.getState().actor;
    if(!a.grounded)airborne=true;
    if(a.x>=1138)game.press('right',false);
    if(airborne && a.grounded)break;
    game.step();
  }
  assert.ok(airborne);
  assert.ok(game.getState().actor.x>=1092 && game.getState().actor.grounded,
    'did not land on the far bank '+JSON.stringify(game.getState().actor));
  walk(game,[[1320,130],[1320,0]]);
  assert.equal(game.getState().passage?.to,'carton-expeller');
  assert.ok(game.interact());
  assert.equal(game.getState().mapId,'carton-expeller');
});
