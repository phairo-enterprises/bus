import test from 'node:test';
import assert from 'node:assert/strict';
import {cabinetExhibit,exhibitGate,setExhibitDestination} from '../plate/cabinet-exhibit.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {jungleRace} from '../plate/shared-jungle.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';

const vector=(v,scale=1)=>['x','y','z','vx','vy','vz'].map(k=>v[k]/scale);
function fixture(t,guest){
  let rider,scale;
  const game=createPlateGame(null,{
    maps:[jungleRace],sharedJungleGround:sharedJungleWorld,
    stepSandbox(_,body,s){if(body){rider=body;scale=s;}},
    onDevice(device){
      assert.equal(device.id,'subgame-2');
      const zone=cabinetExhibit(game.getState(),device,1,guest??jungleRace);
      assert.ok(game.enterExhibit(zone));
      setExhibitDestination(zone,{map:game.courtyardMap.sharedJungle});
    }
  });
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  assert.ok(game.selectDevice('subgame-2'));
  game.step(1);
  const original=rider;
  return {game,original,rider:()=>rider,body:()=>vector(original,scale),view:()=>vector(game.getState().actor)};
}

test('001 · the selected Rat Race cabinet carries the existing World body through cancel, launch and first jump',async t=>{
  const {game,original,rider,body,view}=fixture(t);
  const home=game.getState().map,course=home.sharedJungle,start=view(),motion=game.getMovementSource();
  assert.equal(course,await game.prepareMap('rat-001'));
  const track=where=>{
    const values=view();
    t.diagnostic(where+' '+JSON.stringify(values));
    assert.deepEqual(body(),values,where);
    assert.deepEqual(game.getMovementSource(),motion);
  };
  track('approach');
  for(const cancel of [true,false]){
    assert.ok(game.interact());
    const room=game.getState().map;
    assert.equal(room.cabinetExhibit.destinationCampaign,'Rat Race');
    const gate=()=>exhibitGate(room,game.getState().actor);
    game.press('backward');game.step(12);
    assert.notDeepEqual(view(),start);
    track(cancel?'cancel path':'forward path');
    assert.deepEqual(Object.values(game.parkedCourtyardPose),start.slice(0,3));
    if(cancel){
      game.press('backward',false);
      assert.ok(game.enterMap(home.id));
      assert.deepEqual(view(),start);
      assert.equal(game.parkedCourtyardPose,null);
      track('World after cancel');
      game.step(1);
      assert.equal(rider(),original);
      continue;
    }
    for(let n=12;n<850&&!gate();n++)game.step();
    game.press('backward',false);
    assert.equal(gate(),'enter');
    track('entry gate');
    assert.ok(game.enterMap('rat-001'));
  }
  assert.equal(game.getState().map,home);
  assert.equal(game.getState().ratRaceActive,true);
  assert.equal(game.parkedCourtyardPose,null);
  assert.deepEqual(view(),[...course.spawn,course.space.spawnZ,0,0,0]);
  track('registered start');
  game.step(1);assert.equal(rider(),original);
  game.press('jump');game.step(1);game.press('jump',false);
  assert.ok(game.getState().actor.vy<0);
  track('first jump');
  const midair=view();
  assert.ok(game.enterMap(home.id));
  assert.equal(game.getState().ratRaceActive,false);
  assert.deepEqual(view(),midair);
  track('same World phase');
  game.step(1);assert.equal(rider(),original);
});

test('001 · a device with a different destination does not borrow the race rider',t=>{
  const {game,body,view}=fixture(t,{campaign:'Other'});
  const before=body();
  assert.ok(game.interact());
  game.press('backward');game.step(12);game.press('backward',false);
  assert.notDeepEqual(view(),before);
  assert.deepEqual(body(),before);
});
