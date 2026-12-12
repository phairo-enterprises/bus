import assert from 'node:assert/strict';
import test from 'node:test';
import {cabinetExhibit,setExhibitDestination} from '../plate/cabinet-exhibit.js';
import {createPlateGame,PLATE_DEVICES} from '../plate/plate-runtime.js';
import {RAT_MAPS} from '../plate/rat-maps.js';

test('the selected cabinet keeps its name through preparation and yields to the course at entry',async t=>{
  const course=RAT_MAPS[0],device=PLATE_DEVICES.find(d=>d.id==='subgame-2');
  const game=createPlateGame(null,{maps:[course]});
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  game.selectDevice(device.id);
  const zone=cabinetExhibit(game.getState(),device,1);
  assert.equal(game.enterExhibit(zone),true);
  function checkZone(){
    const {map,notice}=game.getState();
    assert.equal(map.id,'cabinet-exhibit');
    assert.equal(map.name,device.name);
    assert.equal(notice,device.name);
  }
  checkZone();
  setExhibitDestination(zone,{map:await game.prepareMap(course.id)});
  checkZone();
  assert.equal(game.enterMap(course.id),true);
  assert.equal(game.getState().map.name,course.name);
});
