import test from 'node:test';
import assert from 'node:assert/strict';
import {createCarControls,standardCarControl} from '../plate/car-controls.js';
import {sampleStandardGamepad} from '../plate/gamepad-input.js';
import {createPlateGame} from '../plate/plate-runtime.js';

const quiet={drive:0,brake:0,steer:0};
const event=(code,extras={})=>({code,...extras});

test('all eleven QWERTY steering levels combine with forward, brake and reverse',()=>{
  const c=createCarControls();
  const row=['KeyA','KeyS','KeyD','KeyF','KeyG','KeyH','KeyJ','KeyK','KeyL','Semicolon','Quote'];
  for (const [index,code] of row.entries()) {
    const steer=(index-5)*200;
    c.key(event(code),true,true);
    assert.deepEqual(c.read(),{drive:0,brake:0,steer});
    c.key(event('ArrowUp'),true,true);
    c.key(event('Space'),true,true);
    assert.deepEqual(c.read(),{drive:1000,brake:1000,steer});
    c.key(event('ArrowUp'),false,true);
    c.key(event('ArrowDown'),true,true);
    assert.deepEqual(c.read(),{drive:-1000,brake:1000,steer});
    c.clear();
  }
});

test('car keys respect focus, releases, repeat and opposed chords',()=>{
  const c=createCarControls();
  const input={closest:()=>true};
  for (const extra of [{altKey:true},{ctrlKey:true},{metaKey:true},{isComposing:true},{target:input}])
    assert.equal(c.key(event('Space',extra),true,true),false);
  assert.equal(c.key(event('ArrowUp'),true,false),false);
  assert.equal(c.key(event('KeyZ'),true,true),false);
  c.key(event('ArrowUp'),true,true);c.key(event('ArrowDown'),true,true);
  c.key(event('ArrowLeft'),true,true);c.key(event('ArrowRight'),true,true);
  assert.deepEqual(c.read(),quiet);
  c.key(event('ArrowDown',{target:input}),false,false);
  c.key(event('ArrowLeft'),false,true);
  assert.deepEqual(c.read(),{drive:1000,brake:0,steer:1000});
  c.clear();c.key(event('ArrowUp',{repeat:true}),true,true);
  assert.deepEqual(c.read(),quiet);
});

test('standard gamepad retains trigger pressure, steer and independent brake; held axes rearm after a menu',()=>{
  const pad={mapping:'standard',axes:[.59,0,0,0],buttons:[]};
  pad.buttons[7]={value:.634};pad.buttons[6]={value:.238};
  const nav={getGamepads:()=>[pad]}, c=createCarControls();
  assert.deepEqual(standardCarControl(pad),{drive:634,steer:500,brake:238});
  assert.equal(sampleStandardGamepad(nav).carDrive,undefined);
  pad.buttons[4]={pressed:true};
  const sample=()=>sampleStandardGamepad(nav,true);
  c.gamepad(sample(),true);
  assert.deepEqual(c.read(),{drive:-634,brake:238,steer:500});
  c.key(event('KeyH'),true,true);
  assert.equal(c.read().steer,0);
  c.clear();c.gamepad(sample(),false);c.gamepad(sample(),true);
  assert.deepEqual(c.read(),quiet);
  pad.axes[0]=.18;pad.buttons=[];c.gamepad(sample(),true);
  pad.axes=[-.59,-1];c.gamepad(sample(),true);
  assert.deepEqual(c.read(),{drive:1000,brake:0,steer:-500});
  c.gamepad(null,true);
  assert.deepEqual(c.read(),quiet);
});

test('the normal plate simulation accepts car controls only on the selected local car',()=>{
  const game=createPlateGame(null);
  game.start({mode:'play'});
  assert.equal(game.setCarControl({drive:1000,brake:0,steer:0}),false);
  assert.equal(game.setMovement('car'),true);
  assert.equal(game.manualCar,true);
  assert.equal(game.setCarControl({drive:4096,brake:0,steer:0}),false);
  assert.equal(game.setCarControl({drive:900,brake:-1,steer:0}),false);
  const frames=[];
  game.onMovementSample((_tick,_actor,input)=>frames.push(input.carControl));
  const c=createCarControls();
  c.key(event('ArrowUp'),true,true);c.key(event('KeyK'),true,true);
  const pad={axes:[.18+.82*.4,0],buttons:[]};
  pad.buttons[7]={value:1};
  assert.deepEqual(c.read(),standardCarControl(pad));
  assert.equal(game.setCarControl(c.read()),true);
  game.step(2);
  assert.deepEqual(frames,[{drive:1000,brake:0,steer:400},{drive:1000,brake:0,steer:400}]);
  game.clearInput();game.step(1);
  assert.equal(frames.at(-1),undefined);
  assert.equal(game.setMovement('gravy'),true);
  assert.equal(game.manualCar,false);
  game.destroy();
});

test('simulated driving and a newly connected comma own separate bodies; leaving restores the earlier follow preference',()=>{
  const game=createPlateGame(null);
  const start=game.start({mode:'play'}).actor;
  const original=game.driving.preferences();
  game.setMovement('car');
  game.acceptVehicleInput({trip:'f'.repeat(32),segment:0,sample:{tMs:0,xMm:0,yMm:0,zMm:0,yawMrad:0}});
  const bodies=game.driving.view(game.getState()).drivingBodies;
  assert.equal(bodies.manual.x,start.x);
  assert.equal(bodies.car.x,start.x+48);
  assert.deepEqual(game.driving.preferences(),original);
  game.setMovement('gravy');
  assert.equal(game.driving.manual,false);
  assert.equal(game.driving.view(game.getState()).actor.id,'local-comma-car');
  game.destroy();
});
