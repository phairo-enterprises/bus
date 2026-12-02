import assert from 'node:assert/strict';
import test from 'node:test';
import {ZERO_MAPS} from '../plate/zero-maps.js';
import {createPlateGame} from '../plate/plate-runtime.js';

const stage='sweeper-slide';

function start(maps=ZERO_MAPS) {
  const game=createPlateGame(null,{maps,requestFrame:()=>0,cancelFrame:()=>{}});
  game.start({mode:'play',mapId:stage,storyFile:{abilities:{groundJump:true}}});
  return game;
}

function steer(game,x,z) {
  game.press('right',x>0);
  game.press('left',x<0);
  game.press('forward',z<0);
  game.press('backward',z>0);
}

function walk(game,x,z) {
  for(let tick=0;tick<900;tick++){
    const state=game.getState();
    assert.equal(state.mapId,stage,'left the course before the waypoint at '+[x,z]);
    const dx=x-state.actor.x,dz=z-state.actor.z;
    if(Math.abs(dx)<4 && Math.abs(dz)<4){
      steer(game,0,0);
      return;
    }
    steer(game,Math.abs(dx)>3?dx:0,Math.abs(dz)>3?dz:0);
    game.step();
  }
  assert.fail('unreachable waypoint '+[x,z]);
}

function approach(game) {
  for(const [x,z] of [[118,0],[118,-77],[360,-77],[360,-167],[554,-167]])
    walk(game,x,z);
}

test('the two switchbacks meet on the moving sweeper stair and lead to Song of Ages',()=>{
  const game=start();
  approach(game);
  walk(game,637,-166);
  walk(game,637,-31);
  // Cross onto the stair while the sweeper is on its far half.
  for(let tick=0;tick<180 && game.getState().sweeper.x<693;tick++)game.step();
  assert.ok(game.getState().sweeper.x>=693);
  walk(game,637,0);
  game.press('jump');game.step();game.press('jump',false);
  walk(game,712,0);
  walk(game,713,67);
  for(const [x,z] of [[946,73],[946,155],[1174,155],[1512,155],[1512,32]])
    walk(game,x,z);
  assert.equal(game.getState().actor.y,game.getState().map.exit[1]);
  steer(game,0,-1);
  for(let tick=0;tick<90 && game.getState().mapId===stage;tick++)game.step();
  assert.equal(game.getState().mapId,'song-of-ages');
});

test('the outside chute catches the fall and its open lip drops to Doomland',()=>{
  const game=start();
  approach(game);
  walk(game,554,-222);
  game.step(60);
  assert.equal(game.getState().actor.y,434);
  assert.ok(game.getState().actor.grounded);
  walk(game,290,-222);
  assert.equal(game.getState().actor.y,534);
  steer(game,-1,0);
  for(let tick=0;tick<250 && game.getState().mapId===stage;tick++)game.step();
  assert.equal(game.getState().mapId,'doomland');
});

test('the original centerline approach and sweeper hit preserve their simulation ticks',()=>{
  const oldMaps=ZERO_MAPS.map(map=>map.id===stage?{...map,depthCourse:null}:map);
  const oldGame=start(oldMaps),game=start();
  // Use the same arrival and held input on both versions of the patrolled stair.
  for(const simulation of [oldGame,game]){
    simulation.placeActor({x:695,y:382,z:0},{arrival:true});
    simulation.press('left');
  }
  for(let tick=0;tick<100;tick++){
    game.step();oldGame.step();
    const next=game.getState(),old=oldGame.getState();
    assert.equal(next.mapId,old.mapId);
    for(const key of ['x','y','z','grounded'])assert.equal(next.actor[key],old.actor[key]);
    if(next.mapId==='doomland')return;
  }
  assert.fail('the centerline sweep never hit');
});
