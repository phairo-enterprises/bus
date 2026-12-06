import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {ZERO_MAPS} from '../plate/zero-maps.js';
import {createStoryEquipment,equipmentSite} from '../plate/zero-equipment.js';

test('the optional gun gates units, charges collected Globs, fires and reloads its slot',()=>{
  let saved;
  const game=createPlateGame(null,{maps:ZERO_MAPS,onEquipment:value=>{saved=value;}});
  const state=()=>game.getState();
  function contact(x,y) {
    game.placeActor({x,y,z:0,lookX:1,lookZ:0});
    game.step();
  }
  function find(mapId){
    game.enterMap(mapId);
    const p=equipmentSite(state().map);
    assert.ok(p);
    contact(p.x,p.y);
  }
  game.start({mode:'play',mapId:'lost-heartway'});
  assert.equal(state().equipment.item,null);
  find('lost-heartway');
  assert.equal(state().equipment.units,0);
  find('good-luck-empire');
  assert.equal(state().equipment.gun,true);
  find('lost-heartway');find('dupeland');find('open-maze');find('right-over');
  assert.equal(state().equipment.units,4);
  game.enterMap('safeside-jungle');
  const glob=state().globRun.remaining[0];
  const before=state().equipment.ammo;
  contact(glob.x,glob.y+8);
  assert.equal(state().globRun.found,1);
  assert.equal(state().equipment.ammo,before+4);
  game.step();
  assert.equal(state().equipment.ammo,before+4);
  game.press('shoot');game.step();game.press('shoot',false);
  assert.equal(state().equipment.ammo,before+3);
  assert.equal(state().equipment.shots.length,1);
  assert.ok(state().equipment.shots[0].x>glob.x);
  game.step(90);
  assert.equal(state().equipment.shots.length,0);
  find('almond-cliff');
  assert.equal(state().equipment.mode,'Shotgun Nozzle');
  game.press('shoot');game.step();game.press('shoot',false);
  assert.equal(state().equipment.shots.length,3);
  game.press('switchMode');game.step();game.press('switchMode',false);
  assert.equal(state().equipment.mode,'Gun');
  const restored=createPlateGame(null,{maps:ZERO_MAPS});
  restored.start({mode:'play',mapId:'lost-heartway',storyFile:{equipment:saved}});
  assert.equal(restored.getState().equipment.ammo,state().equipment.ammo);
  assert.equal(restored.getState().equipment.units,4);
  assert.equal(restored.getState().equipment.item,null);
  assert.equal(restored.getState().equipment.shots.length,0);
});

test('equipment and projectiles respect the occupied depth of the authored ledge',()=>{
  const kit=createStoryEquipment();
  const empire=ZERO_MAPS.find(m=>m.id==='good-luck-empire');
  const point=equipmentSite(empire);
  kit.tick(empire,'gravy',point.x,point.y,1,1,{},0,21);
  assert.equal(kit.view(empire,'gravy').gun,false);
  kit.tick(empire,'gravy',point.x,point.y,1,2,{},0,20);
  assert.equal(kit.view(empire,'gravy').gun,true);
  const unitMap=ZERO_MAPS.find(m=>m.id==='dupeland'),unit=equipmentSite(unitMap);
  kit.tick(unitMap,'gravy',unit.x,unit.y,1,3,{},2,0);
  const jungle=ZERO_MAPS.find(m=>m.id==='safeside-jungle');
  // Both shots pass x=260 at y=457. Only the northern path has the
  // uphill Fern Incline crossing this height.
  function shotsAt(z){
    kit.enter();
    kit.tick(jungle,'gravy',250,473,1,1,{shoot:true},0,z);
    kit.tick(jungle,'gravy',250,473,1,2,{},0,z);
    return kit.view(jungle,'gravy').shots;
  }
  assert.deepEqual(shotsAt(-75),[]);
  const clear=shotsAt(100.5);
  assert.equal(clear.length,1);
  assert.equal(clear[0].z,100.5);
});

test('each virtual weapon exposes its actual launch point to the local camera',()=>{
  const map={id:'barrel-test',campaign:'Subgame Zero',platforms:[]};
  for(const mode of ['standard','shotgun','sniper','minigun','smg','combat']){
    for(const facing of [-1,1]){
      const kit=createStoryEquipment();
      kit.restore({gravy:{gun:true,units:['dupeland'],ammo:2,modes:[mode],mode}});
      const {barrel}=kit.view(map,'gravy',facing);
      kit.tick(map,'gravy',100,90,facing,1,{shoot:true},0,40);
      for(const shot of kit.view(map,'gravy',facing).shots){
        assert.deepEqual([shot.x-shot.dx,shot.y-shot.dy,shot.z],[100+barrel.x,90-barrel.height,40+barrel.z]);
      }
      assert.ok(kit.view(map,'gravy',facing).shots.length>0);
    }
  }
});
