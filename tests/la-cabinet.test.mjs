import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createLAPath,enterLACabinet,LA_CABINET} from '../plate/la-cabinet.js';
import {stationApproach} from '../plate/arcade-district.js';
import {cityView} from '../plate/la-map.js';

function gameFor(t){
  const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  return game;
}
const position=p=>[p.x,p.y,p.z];
function motion(tMs,xMm,yMm,segment=0,trip='A'){
  return Object.freeze({trip,segment,sample:Object.freeze({tMs,xMm,yMm,yawMrad:0,zMm:0})});
}

test('a verified parked car and the existing actor visit the LA approach without a street or a motion sample',t=>{
  const game=gameFor(t),d=game.driving,before=game.getState();
  const original=position(before.actor),devices=before.devices.map(d=>d.id);
  assert.equal(enterLACabinet(game),null);
  assert.ok(d.park(before));
  assert.deepEqual(position(game.getState().actor),original);
  assert.deepEqual(position(LA_CABINET),[260,430,-120]);
  const visit=enterLACabinet(game),state=game.getState();
  assert.ok(visit);
  assert.deepEqual(position(state.actor),[stationApproach(LA_CABINET).x,430,-60]);
  assert.equal(state.actor.grounded,true);
  assert.equal(state.map,before.map);
  assert.equal(state.mapId,'backup-strats');
  assert.deepEqual(position(d.pose),[308,430,-60]);
  assert.equal(d.fresh,false);assert.equal(d.reading,null);
  assert.ok(d.selectCamera('follow'));
  const shown=visit.display(d.view(state));
  assert.equal(shown.map.laCabinet,LA_CABINET);
  assert.equal(shown.map.space,state.map.space);
  assert.equal(shown.devices.at(-1),LA_CABINET);
  assert.deepEqual(game.getState().devices.map(d=>d.id),devices);
  assert.ok(d.accept(motion(0,2000,8000)));
  assert.deepEqual(position(d.pose),[308,430,-60]);
  assert.ok(d.accept(motion(120,3000,10000)));
  assert.deepEqual(position(d.pose),[366,430,-89]);
  d.selectCamera(null);
  assert.equal(visit.display(d.view(state)).mapId,'backup-strats');
  assert.deepEqual(position(game.getState().actor),[260,430,-60]);
});

test('an expired parked state cannot relocate the player',t=>{
  const game=gameFor(t),d=game.driving;
  const start=position(game.getState().actor);
  assert.ok(d.park(game.getState()));d.markStale();
  assert.equal(enterLACabinet(game),null);
  assert.deepEqual(position(game.getState().actor),start);
});

test('manual LA placement transforms existing and future metres without rewriting samples or inventing a connector',()=>{
  const path=createLAPath();
  assert.equal(path.start.source,'local');assert.deepEqual(path.position(),cityView);
  assert.equal(path.observe(null),false);assert.equal(path.points.length,0);
  assert.ok(path.place(810,125));
  assert.equal(path.start.source,'manual');
  const samples=[motion(0,2000,8000),motion(120,3000,10000),motion(240,4000,12000)];
  const raw=JSON.stringify(samples);
  assert.ok(path.observe(samples[0]));assert.deepEqual(path.position(),{x:810,y:125});
  assert.ok(path.observe(samples[1]));assert.deepEqual(path.position(),{x:812,y:124});
  assert.equal(path.observe(samples[1]),false);
  const prior=JSON.stringify(path.points);
  assert.ok(path.place(-400,28));assert.equal(JSON.stringify(path.points),prior);
  assert.deepEqual(path.position(),{x:-398,y:27});
  assert.ok(path.observe(samples[2]));assert.deepEqual(path.position(),{x:-396,y:26});
  assert.equal(JSON.stringify(samples),raw);
  assert.ok(path.observe(motion(300,0,0,1)));assert.ok(path.points.at(-1).move);
  assert.equal(path.observe(samples[2]),false);
  assert.deepEqual(path.points.map(p=>p.tMs),[0,120,240,300]);
  assert.ok(path.observe(motion(25,0,0,0,'B')));
  assert.deepEqual(path.position(),cityView);assert.equal(path.points.length,1);
  assert.equal(path.place(NaN,23),false);
});
