import test from 'node:test';
import assert from 'node:assert/strict';
import {BASIS_SCALE} from '../plate/plate-movement.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {MUSEUM_PLATES} from '../plate/museum-anchors.js';

function walkExcerpt(id,t) {
  const spawn={...MUSEUM_PLATES.find(plate=>plate.gameId===id),y:430};
  const game=createPlateGame(null,{cameraBasis:()=>({rightX:BASIS_SCALE,rightZ:0})});
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  assert.ok(game.placeActor(spawn,{arrival:true}));
  let peak=0,airborne=false;
  const actor=()=>game.getState().actor;
  function step() {
    game.step();
    const {x,y,z,grounded,inVoid}=actor();
    peak=Math.max(peak,spawn.y-y);
    airborne ||= !grounded;
    assert.ok(!inVoid,'walked off the exhibit into the void at '+[x,y,z]);
  }
  function walk(key,target) {
    const axis=key==='right'||key==='left'?'x':'z';
    const sign=key==='forward'||key==='left'?-1:1;
    const reached=()=>sign*(actor()[axis]-spawn[axis]-target)>=0;
    game.press(key);
    for(let tick=0;tick<1000 && !reached();tick++)step();
    game.press(key,false);
    assert.ok(reached(),'could not reach '+key+' '+target);
    // Use an opposed direction to brake at the next narrow crossing.
    const brake={left:'right',right:'left',forward:'backward',backward:'forward'}[key];
    game.press(brake);
    for(let tick=0;tick<150;tick++) {
      const {vx,vz,grounded}=actor();
      if(!vx && !vz)game.press(brake,false);
      if(!vx && !vz && grounded)break;
      step();
    }
    game.press(brake,false);
    assert.ok(!actor().vx && !actor().vz);
    assert.ok(actor().grounded);
  }
  return {walk,actor,spawn,peak:()=>peak,airborne:()=>airborne};
}

test('Parish ascent reaches the high church and drops back to the same shrine on foot',t=>{
  const trip=walkExcerpt('dark-souls',t);
  trip.walk('left',-160);
  trip.walk('forward',-327);
  trip.walk('right',85);
  assert.equal(trip.actor().y,trip.spawn.y-140);
  assert.equal(trip.airborne(),false);
  trip.walk('backward',-66);
  assert.equal(trip.actor().y,trip.spawn.y);
  assert.equal(trip.airborne(),true);
});

test('two Silent Cartographer approaches reach the same entrance at different elevations',t=>{
  for(const inland of [false,true]) {
    const trip=walkExcerpt('halo',t);
    trip.walk(inland?'right':'left',inland?133:-135);
    trip.walk('forward',-383);
    trip.walk(inland?'left':'right',inland?6:-5);
    trip.walk('forward',-451);
    assert.ok(Math.abs(trip.actor().x-trip.spawn.x)<38);
    assert.ok(trip.actor().z<=trip.spawn.z-451 && trip.actor().z>=trip.spawn.z-480);
    assert.equal(trip.actor().y,trip.spawn.y);
    assert.equal(trip.peak(),inland?42:0);
    assert.equal(trip.airborne(),false);
  }
});
