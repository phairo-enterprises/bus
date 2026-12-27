import test from 'node:test';
import assert from 'node:assert/strict';
import {cabinetExhibit,setExhibitDestination,exhibitGate} from '../plate/cabinet-exhibit.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {ZERO_MAPS} from '../plate/zero-maps.js';

const xyz=({x,y,z},s=1)=>({x:x/s,y:y/s,z:z/s});
test('041 · Subgame Zero keeps the World rider through cancellation and two entries',t=>{
  let rider,scale;
  const game=createPlateGame(null,{
    maps:ZERO_MAPS,sharedJungleGround:sharedJungleWorld,
    stepSandbox(_,body,s){if(body){rider=body;scale=s;}},
    onDevice(d){
      assert.equal(d.id,device.id);
      const zone=cabinetExhibit(game.getState(),d,1,target);
      assert.ok(game.enterExhibit(zone));
      setExhibitDestination(zone,{map:target});
    }
  });
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  const device=game.getState().devices.find(d=>d.id==='subgame-0');
  const target=ZERO_MAPS.find(m=>m.id==='safeside-jungle');
  assert.ok(game.selectDevice(device.id));
  game.step(1);
  const original=rider,home=game.getState().map,approach=xyz(game.getState().actor);
  const tracked=label=>assert.deepEqual(xyz(original,scale),xyz(game.getState().actor),label);
  tracked('approach');
  for(const cancel of [true,false,false]){
    assert.ok(game.interact());
    assert.equal(game.getState().map.cabinetExhibit.device,device.id);
    game.press('backward');game.step(12);game.press('backward',false);
    assert.notDeepEqual(xyz(game.getState().actor),approach);
    tracked('walking through cabinet');
    assert.deepEqual(game.parkedCourtyardPose,approach);
    if(!cancel){
      // The central approach meets the raised arrival shelf. Walk around
      // its right edge and turn back toward the existing green gate.
      const gate=()=>exhibitGate(game.getState().map,game.getState().actor);
      for(const [action,ticks] of [['right',190],['backward',921]]){
        game.press(action);game.step(ticks);game.press(action,false);game.step(60);
        assert.equal(gate(),null);
        assert.deepEqual(game.parkedCourtyardPose,approach);
        tracked('alongside the shelf');
      }
      game.press('left');
      for(let n=0;n<240&&!gate();n++)game.step();
      game.press('left',false);
      assert.equal(gate(),'enter');
      tracked('green gate');
      assert.ok(game.enterMap(target.id));
      assert.equal(game.getState().map,target);
      tracked('Safeside Jungle');
      game.press('right');game.step(7);game.press('right',false);
      tracked('course movement');
      assert.deepEqual(game.parkedCourtyardPose,approach);
    }
    assert.ok(game.enterMap(home.id));
    assert.equal(game.getState().map,home);
    assert.deepEqual(xyz(game.getState().actor),approach);
    assert.equal(game.parkedCourtyardPose,null);
    tracked('cancel or return');
    rider=null;game.step(1);
    assert.equal(rider,original);
  }
  t.diagnostic('Same body · cancel, enter twice, return · '+JSON.stringify(approach));
});
