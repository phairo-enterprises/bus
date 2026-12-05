import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlateGame} from '../plate/plate-runtime.js';
import {PLATE_MAPS} from '../plate/plate-maps.js';
import {SPY_WEB} from '../plate/spicy-web.js';

const level='carton-expeller';
const kit={groundJump:true,groundDash:true,airJump:true,airDash:true};
function story(member='spicy',inventory=kit){
  const game=createPlateGame(null,{maps:PLATE_MAPS});
  game.start({mode:'play'});
  game.enterMap(level,{cast:{active:member,members:{[member]:inventory}}});
  return game;
}
function place(game,x,y){game.placeActor({x,y,z:0,lookX:1024,lookZ:0},{arrival:true});}

test('Spicy shares the earned ground dash and jump; an airborne miss cannot become a Gravy dash',()=>{
  const gravy=story('gravy'),spy=story();
  for(const game of [gravy,spy]){
    place(game,115,468);game.press('right');game.press('dash');game.step(12);game.press('dash',false);game.press('right',false);
    game.press('jump');game.step();game.press('jump',false);game.step();
  }
  for(const key of ['x','y','z','vx','vy','vz'])assert.equal(spy.getState().actor[key],gravy.getState().actor[key]);
  for(const game of [gravy,spy]){place(game,450,-400);game.press('dash');game.step();}
  assert.equal(spy.getState().web,null);
  assert.equal(spy.getState().actor.x,450);
  assert.equal(gravy.getState().actor.x,450);
  for(const game of [gravy,spy]){game.press('dash',false);game.press('right');game.press('dash');game.step();}
  assert.ok(gravy.getState().actor.x-spy.getState().actor.x>=8);
});

test('a planned swing stays inside the finite rope, releases with tangent speed and grants one rising jump',()=>{
  const game=story('spicy',{});place(game,225,500);
  game.press('dash');game.step();
  const web=game.getState().web;
  assert.equal(web.mode,'swing');assert.ok(web.length<=SPY_WEB.swingRange);
  assert.ok(Math.abs(web.anchor.y-437)<.001); // underside of [272,425,166]
  let rising;
  for(let tick=0;tick<140;tick++){
    const state=game.getState(),a=state.actor;
    assert.ok(Math.hypot(a.x-web.anchor.x,a.y-16-web.anchor.y,a.z-web.anchor.z)<=web.length+.001);
    if(a.vy<-.5 && Math.abs(a.vx)>1){rising=a;break;}
    game.step();
  }
  assert.ok(rising);
  game.press('dash',false);game.step();
  assert.equal(game.getState().web,null);assert.equal(game.getState().actor.vx,rising.vx);
  const before=game.getState().actor.vy;
  game.press('jump');game.step();
  assert.ok(game.getState().actor.vy<before);
  game.press('jump',false);game.step();
  const spent=game.getState().actor.vy;
  game.press('jump');game.step();assert.ok(game.getState().actor.vy>spent);
});

test('a zip can stick to an upright wall or ceiling, release from either, or rebound on a tap',()=>{
  for(const [x,y,axis] of [[1125,425,'x'],[225,500,'y']]){
    const game=story('spicy',{});place(game,x,y);
    game.press('dive');game.step();
    assert.equal(game.getState().web.mode,'zip');
    for(let i=0;i<80 && game.getState().web.mode==='zip';i++)game.step();
    assert.equal(game.getState().web.mode,'cling');
    const stuck=game.getState().actor;
    game.step(30);assert.deepEqual(game.getState().actor,stuck);
    game.press('jump');game.step();assert.equal(game.getState().web,null);
    assert.notEqual(game.getState().actor[axis],stuck[axis]);
  }
  const game=story();place(game,1125,425);
  game.press('dive');game.step();game.press('dive',false);
  for(let i=0;i<80 && game.getState().web;i++)game.step();
  const rebound=game.getState().actor;
  assert.equal(game.getState().web,null);assert.ok(rebound.vx<0);
  game.step();assert.ok(game.getState().actor.x<rebound.x);
});

test('ordinary 89-degree support and Spicy’s direct wall and ceiling contacts use the course geometry',()=>{
  const course={...PLATE_MAPS.find(m=>m.id===level),id:'wall-contact',depthCourse:null,
    platforms:[[0,468,700],[100,426,64],[250,420,72]],slopes:[[400,468,1024,468-58665]],
    spawn:[50,468],exit:[680,468],passages:[],telepads:[],tagPad:[50,468],recruit:null};
  for(const member of ['gravy','tangy','spicy','dicey','janky']){
    const game=createPlateGame(null,{maps:[course]});
    game.start({mode:'play'});
    game.enterMap(course.id,{cast:{active:member,members:{[member]:kit}}});
    place(game,401,468-Math.round(58665*4096/1024)/4096);
    game.step(6);assert.ok(game.getState().actor.grounded,member+' on 89 degree incline');
    place(game,60,468);game.press('right');game.step(110);game.press('right',false);
    assert.equal(game.getState().web?.mode,member==='spicy'?'cling':undefined);
    place(game,285,468);game.press('jump');game.step();
    assert.equal(game.getState().web?.mode,member==='spicy'?'cling':undefined);
  }
});
