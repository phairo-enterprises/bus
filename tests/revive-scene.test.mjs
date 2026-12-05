import assert from 'node:assert/strict';
import test from 'node:test';
import {createReviveScene} from '../plate/revive-scene.js';
import {createEquipmentPractice,equipmentStations} from '../plate/revive/equipment-practice.js';
import {reviveUfo,reviveLandingPads,reviveFlightTicks} from '../plate/revive/arena-layout.js';
import {S} from '../plate/revive/combat.js';

test('Revive projects the fixed arena, spheres and live markers into one MAX scene', () => {
  const scene = createReviveScene();
  const start = scene.start('Cabinet player');
  const {map} = start.plate;
  const time = step => step * 1000 / 30;
  assert.deepEqual([map.room.width, map.room.depth], [640, 400]);
  assert.equal(start.plate.actor.name, 'Cabinet player');
  assert.deepEqual([start.plate.actor.x, start.plate.actor.z], [320, 220]);
  assert.equal(start.plate.actor.y, map.room.floor-reviveUfo.height);
  assert.equal(start.plate.actor.grounded,false);
  assert.equal(map.room.floorMesh.id,'revive-ufo-field');
  assert.deepEqual(start.plate.peers.map(({id,kind}) => [id,kind]), [
    ['revive:2', 'bot'], ['revive:3', 'bot']
  ]);

  scene.advance(0);
  for (let step = 1; step <= reviveFlightTicks/2; step++) scene.advance(time(step));
  assert.equal(scene.getState().plate.actor.y,map.room.floor-reviveUfo.height/2);
  for (let step = reviveFlightTicks/2+1; step <= reviveFlightTicks; step++) scene.advance(time(step));
  const landed = scene.getState();
  assert.equal(landed.plate.map, map);
  assert.equal(landed.plate.tick, 96);
  assert.deepEqual([landed.plate.actor.x, landed.plate.actor.z], [130, 100]);
  assert.equal(landed.plate.actor.y,map.room.floor);
  assert.equal(landed.plate.actor.grounded,true);
  assert.deepEqual([landed.plate.actor,...landed.plate.peers].map(({x,z})=>[x,z]),reviveLandingPads.map(({x,z})=>[x,z]));
  assert.equal(scene.advance(time(24.5), {x:1}), landed);
  for (let step = 25; step <= 28; step++) scene.advance(time(step), {x:1});
  const equipped = scene.getState();
  assert.equal(equipped.plate.actor.x, 146);
  assert.equal(equipped.plate.markers.some(marker => marker.id === 'loot:1'), false);

  assert.equal(scene.pulse('fire'), true);
  assert.equal(scene.advance(time(28.5)), equipped);
  const fired = scene.advance(time(29), {dx:1});
  assert.equal(fired.plate.markers.filter(marker => marker.kind === 'shot').length, 1);
  for (let step = 30; step <= 45; step++) scene.advance(time(step));
  assert.match(scene.getState().status, /1 ammo$/);
  assert.equal(scene.getState().plate.markers.filter(marker => marker.kind === 'shot').length, 1);

  const beforePause = scene.getState();
  scene.pulse('fire');
  scene.pause();
  assert.equal(scene.advance(time(900)), beforePause);
  assert.match(scene.advance(time(901)).status, /1 ammo$/);
  const restarted = scene.restart();
  assert.equal(restarted.plate.map, map);
  assert.equal(restarted.plate.actor.name, 'Cabinet player');
  assert.equal(restarted.plate.tick, 0);
  assert.equal(scene.stop().plate, null);
  assert.equal(scene.pulse('grab'), false);
});

test('equipment practice opens on its own floor and runs on the normal scene controls',()=>{
  const scene=createReviveScene('equipment');
  const opening=scene.start('Player');
  assert.equal(opening.plate.mapId,'revive:equipment');
  assert.deepEqual(opening.plate.map.room.landmarks.map(({label})=>label),['Light pistol','Heavy sniper']);
  assert.equal(opening.plate.peers.every(p=>p.kind==='bot'),true);
  assert.equal(opening.plate.devices.length,0);
  scene.advance(0);
  scene.pulse('grab');
  scene.pulse('fire');
  const fired=scene.advance(1000/30,{dx:1});
  assert.match(fired.status,/Light pistol · 8\/9/);
  assert.equal(fired.plate.markers.filter(marker=>marker.kind==='shot').length,1);
  assert.equal(scene.stop().visible,false);
});

test('the equipment sheet governs clips and damage; each hit owns its recovery clock',()=>{
  const practice=createEquipmentPractice(), {state,step}=practice;
  step({grab:1,fire:1,dx:1});
  assert.equal(state.equipment.ammo,8);
  // Move to the other lane and swap weapons while the first round is still in flight.
  for(let i=0;i<16;i++)step({y:1});
  step({grab:1});
  assert.equal(state.equipment.ammo,4);
  for(let i=0;i<20 && !state.equipment.lastHit;i++)step();
  assert.deepEqual(state.equipment.lastHit,{id:'2',hp:92});
  step();step();
  assert.equal(state.players['2'].hp,92);
  step();
  assert.equal(state.players['2'].hp,93);
  const heavy=equipmentStations[1];
  while(state.players['1'].y<(heavy.z-1)*S)step({y:1});
  step({fire:1,dx:1});
  for(let i=0;i<25 && state.equipment.lastHit.id!=='3';i++)step();
  assert.deepEqual(state.equipment.lastHit,{id:'3',hp:1});
  for(let i=0;i<3;i++)step();
  assert.equal(state.players['3'].hp,2);
  step({fire:1,dx:1});
  for(let i=0;i<25 && state.players['3'].hp>0;i++)step();
  assert.equal(state.players['3'].hp,0);
  for(let i=0;i<29;i++)step();
  assert.equal(state.players['3'].hp,0);
  step();
  assert.equal(state.players['3'].hp,100);
  for(let i=0;i<3;i++){step({fire:1});for(let j=0;j<12;j++)step();}
  assert.equal(state.equipment.ammo,0);
  const next=state.nextShot;
  step({fire:1});assert.equal(state.nextShot,next);
  step({grab:1});assert.equal(state.equipment.ammo,4);
});
