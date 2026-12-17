import {startRace} from './start-race.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createPlateGame} from '../plate/plate-runtime.js';
import {jungleRace} from '../plate/shared-jungle.js';

const ui=readFileSync(new URL('../plate/plate-ui.js',import.meta.url),'utf8').replace(/\r\n/g,'\n');
function section(start,end){
  const a=ui.indexOf(start),b=ui.indexOf(end,a+1);
  assert.ok(a>=0 && b>a,start);
  return ui.slice(a,b);
}

// The default board owns WASD. Unassigned arrows and Right Shift reach the
// plate's alternate-key handler, including its real hold and release logic.
function runner(t,groundDash,commandBoard=true){
  const game=createPlateGame(null,{maps:[jungleRace]}),inputs=[],touchDemo={active:false};
  let blocked=false;
  t.after(()=>game.destroy());
  const start=startRace(game,jungleRace.id,{abilities:{groundDash}});
  assert.equal(start.hasDash,groundDash);
  const keyboard=runInNewContext([
    section('const bindings = new Map','function clearMovementInputs('),
    section('function keyboard(event, down)',"window.addEventListener('keydown', e => keyboard"),
    'keyboard'
  ].join('\n'),{
    game,hubId:'backup-strats',world:{input:(id,down)=>inputs.push([id,down])},
    integrated:true,commandBoard,touchDemo,touchDeck:{ownsCode:()=>false},panel:{open:false},program:false,
    shellActive:()=>true,controlsBlocked:()=>blocked,freeFlight:()=>false,
    isHollowSoul:()=>false,reviveActive:()=>false,enterMovementView(){}
  });
  const key=(code,down=true,repeat=false)=>keyboard({code,repeat,preventDefault(){}},down);
  const x=()=>game.getState().actor.x;
  return {key,inputs,x,touchDemo,block:value=>{blocked=value;},step:(n=1)=>game.step(n)};
}

test('stale Demo flags cannot intercept arrows, WASD or an earned dash, while a real input block still works',t=>{
  const clean=runner(t,true,false),stale=runner(t,true,false);
  stale.touchDemo.active=true;
  const start=stale.x();
  stale.block(true);
  for(const code of ['ArrowLeft','KeyW','KeyA','KeyS','KeyD','ShiftRight']){
    stale.key(code);stale.key(code,true,true);stale.key(code,false);
  }
  assert.deepEqual(stale.inputs,[]);
  assert.equal(stale.x(),start);
  stale.block(false);
  for(const code of ['ArrowLeft','KeyW','KeyA','KeyS','KeyD','ShiftRight']){
    for(const f of [clean,stale]){
      f.key(code);f.key(code,true,true);f.step();f.key(code,false);
    }
    assert.deepEqual(stale.inputs,clean.inputs,code);
    assert.equal(stale.x(),clean.x(),code);
  }
  assert.ok(stale.inputs.some(([action,down])=>action==='left'&&down));
  assert.deepEqual(stale.inputs.slice(-2),[['dash',true],['dash',false]]);
  const before=stale.x();
  for(const f of [clean,stale]){
    f.key('ArrowRight');f.step(6);f.key('ArrowRight',false);
  }
  assert.ok(stale.x()>before);assert.equal(stale.x(),clean.x());
  assert.deepEqual(stale.inputs,clean.inputs);
});

test('Jungle Cliffside ignores unavailable Right Shift when reversing before the next tick',t=>{
  const {key,inputs,x,step}=runner(t,false);
  const start=x();
  key('ArrowRight');step(6);
  assert.equal(x(),start+.1875);
  key('ShiftRight');key('ArrowRight',false);key('ArrowLeft');step(18);
  assert.equal(x(),start-.35400390625);
  key('ArrowLeft',false);key('ShiftRight',false);step(15);
  assert.equal(x(),start-.75);
  assert.deepEqual(inputs,[['right',true],['right',false],['left',true],['left',false]]);
});

test('Jungle Cliffside still accepts an earned Right Shift dash and releases it once',t=>{
  const {key,inputs,x,step}=runner(t,true);
  const start=x();
  key('ArrowRight');step();
  const pivot=x();
  key('ShiftRight');key('ShiftRight',true,true);step();
  assert.ok(x()-pivot>pivot-start);
  key('ShiftRight',false);key('ArrowRight',false);
  assert.deepEqual(inputs,[['right',true],['dash',true],['dash',false],['right',false]]);
});

test('direct Rat Race controls also ignore both Shift bindings until Dash is available',t=>{
  for(const code of ['ShiftLeft','ShiftRight']){
    const {key,x,step}=runner(t,false,false);
    const start=x();
    key('KeyD');step();key(code);key('KeyD',false);key('KeyA');step();
    assert.equal(x(),start,code);
    key('KeyA',false);key(code,false);
  }
});
