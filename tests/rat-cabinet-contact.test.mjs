import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlateGame} from '../plate/plate-runtime.js';
import {cabinetExhibit,exhibitGate,setExhibitDestination} from '../plate/cabinet-exhibit.js';
import {jungleRace} from '../plate/shared-jungle.js';
import {PLATE_SCALE as scale,restsOnSurface,teleportBody} from '../plate/plate-movement.js';

function chamber(t) {
  const game=createPlateGame(null,{maps:[jungleRace],cameraBasis:()=>game.eyeBasis(),onDevice(device){
    assert.equal(device.id,'subgame-2');
    const zone=cabinetExhibit(game.getState(),device,1,jungleRace);
    assert.ok(game.enterExhibit(zone));
    setExhibitDestination(zone,{map:jungleRace});
  }});
  t.after(()=>game.destroy());
  game.start({mode:'demo'});
  game.takeControl();
  game.selectDevice('subgame-2');
  assert.ok(game.interact());
  const {map}=game.getState();
  const gate=()=>exhibitGate(map,game.getState().actor);
  assert.equal(gate(),null);

  function walk(...segments) {
    for(const [key,count] of segments){
      game.press(key);
      try {
        for(let i=0;i<count;i++){
          game.step();
          const {actor,tick}=game.getState();
          for(const field of ['x','y','z','vx','vy','vz']){
            assert.ok(Number.isSafeInteger(actor[field]*scale),field+' left the lattice at tick '+tick);
          }
        }
      } finally {
        game.press(key,false);
      }
    }
    return game.getState().actor;
  }

  function contact(axis,position) {
    const {actor}=game.getState();
    assert.equal(actor[axis]*scale,Math.round(position*scale));
    assert.ok(actor.grounded);
    assert.ok(restsOnSurface(map,{x:actor.x*scale,y:actor.y*scale,z:actor.z*scale}));
    assert.equal(gate(),null);
  }
  return {walk,contact,gate};
}

// The rotated arrival-13 terrace starts at (389.2,661.2) with a 16-pixel body radius.
test('Rat Race near rim stops over the sloping arrival and permits the entrance detour',t=>{
  const {walk,contact,gate}=chamber(t);
  walk(['left',206],['backward',415]);
  contact('z',645.2);
  assert.equal(walk(['backward',8]).vz,0);
  contact('z',645.2);
  assert.ok(walk(['forward',16]).z<645);
  walk(['right',183],['backward',122]);
  assert.equal(gate(),'enter');
});

test('Rat Race side rim holds the body outside and permits a walking return',t=>{
  const {walk,contact,gate}=chamber(t);
  walk(['left',355],['backward',350],['right',60]);
  contact('x',373.2);
  assert.equal(walk(['right',8]).vx,0);
  contact('x',373.2);
  assert.ok(walk(['left',16]).x<373);
  walk(['forward',189],['left',175],['forward',620],['right',175],['forward',129]);
  assert.equal(gate(),'return');
});

test('Rat Race far rim keeps negative travel on the lattice even without a sloping floor',t=>{
  const {walk,contact}=chamber(t);
  walk(['left',355],['backward',373],['right',74],['forward',19]);
  contact('z',725.2);
  assert.equal(walk(['forward',8]).vz,0);
  contact('z',725.2);
  assert.ok(walk(['backward',16]).z>725.5);
});

test('a tangent to arrival-2 slides past the aligned edge of arrival-3',t=>{
  const {walk,contact}=chamber(t);
  walk(['left',183],['backward',341],['right',55]);
  contact('x',498.8);
  assert.ok(walk(['forward',236]).z<366.8);
  contact('x',498.8);
});

test('fractional fixed-point teleports still fail at the pose boundary',()=>{
  assert.throws(()=>teleportBody({},1528627.2,1974272),/Pose must be integer/);
});
