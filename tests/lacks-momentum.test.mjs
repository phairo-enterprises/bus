import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {ZERO_MAPS} from '../plate/zero-maps.js';

function start(groundJump=false){
  const game=createPlateGame(null,{maps:ZERO_MAPS,requestFrame:()=>0,cancelFrame:()=>{}});
  game.start({mode:'play',mapId:'lacks-momentum',storyFile:{abilities:{groundJump}}});
  return game;
}

function walk(game,points){
  for(const [x,z] of points){
    for(let tick=0;;tick++){
      const {actor,mapId}=game.getState();
      assert.equal(mapId,'lacks-momentum');
      assert.ok(actor.grounded,'left the trail at '+[actor.x,actor.y,actor.z]);
      const dx=x-actor.x,dz=z-actor.z;
      game.press('left',dx < -3);game.press('right',dx > 3);
      game.press('forward',dz < -3);game.press('backward',dz > 3);
      if(Math.abs(dx)<=3 && Math.abs(dz)<=3)break;
      assert.ok(tick<900,'waypoint out of reach '+[x,z]);
      game.step();
    }
  }
}

const approach=[[122,0],[122,-96],[345,-96],[345,-161],[534,-161],[534,98]];
const highLip=[[783,98],[802,98]];

function crossBreak(game,targetX,jump){
  game.press('right');
  if(jump)game.press('jump');
  let airborne=false;
  for(let tick=0;tick<300;tick++){
    game.step();
    game.press('jump',false);
    const actor=game.getState().actor;
    if(!actor.grounded)airborne=true;
    const aim=targetX-actor.x;
    game.press('right',jump ? aim>0 : aim>actor.vx*9+1);
    game.press('left',!jump && aim<actor.vx*9-1);
    if(airborne && actor.grounded)return actor;
  }
  assert.fail('crossing never landed');
}

function enterPass(game){
  walk(game,[[1268,126],[1468,126],[1468,36]]);
  game.press('forward');
  for(let i=0;i<100 && game.getState().mapId==='lacks-momentum';i++)game.step();
  assert.equal(game.getState().mapId,'alrend-pass');
}

test('Hardland entry, lower shelf and Alrend Pass work without movement upgrades',()=>{
  const game=start();
  walk(game,[[18,0]]);
  assert.ok(game.interact());
  assert.equal(game.getState().mapId,'hardland');
  game.press('right');
  for(let i=0;i<100 && game.getState().mapId==='hardland';i++)game.step();
  walk(game,[...approach,[534,162],[615,162],[615,191],[1035,191]]);
  assert.equal(game.getState().actor.y,516);
  walk(game,[[1268,191]]);
  enterPass(game);
});

test('both open spans clear with the ground jump and a missed launch reaches the lower shelf',()=>{
  for(const jump of [true,false]){
    const game=start(true);
    walk(game,[...approach,...highLip]);
    const first=crossBreak(game,jump?954:826,jump);
    if(jump){
      assert.equal(first.y,382);
      walk(game,[[971,99]]);
      const second=crossBreak(game,1035,true);
      assert.equal(second.y,382);
      walk(game,[[1268,107]]);
    }else{
      assert.equal(first.y,516);
      walk(game,[[first.x,209],[1268,209]]);
    }
    enterPass(game);
  }
});
