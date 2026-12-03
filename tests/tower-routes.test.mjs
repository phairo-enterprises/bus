import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlateGame} from '../plate/plate-runtime.js';
import {BASIS_SCALE,PLATE_SCALE} from '../plate/plate-movement.js';
import {plateFloorAtFixed,platesAtFixed,supportBelow} from '../plate/tectonic-plates.js';
import {worldToPlate,plateToWorld} from '../plate/world-coordinates.js';

const scale=PLATE_SCALE;
const cameraBasis=()=>({rightX:BASIS_SCALE,rightZ:0});

// Coordinates use metres in (x, z, elevation) order, matching the map designer's survey.
// The actual starting contact comes from the full public courtyard, including its bowl,
// spiral, existing structures, and any overhanging floor at the same horizontal point.
function startAt(game,[x,z,elevation]){
  const {map}=game.start({mode:'play'});
  const pose=worldToPlate(x,elevation,z);
  const floors=Array.from(platesAtFixed(map,pose.x*scale,pose.z*scale,scale),
    plate=>plateFloorAtFixed(plate,pose.x*scale,pose.z*scale,scale)/scale);
  floors.sort((a,b)=>Math.abs(a-pose.y)-Math.abs(b-pose.y));
  assert(Math.abs(floors[0]-pose.y)<1,`no starting contact at ${x}, ${z}, ${elevation}`);
  assert(game.placeActor({...pose,y:floors[0]},{arrival:true}));
  assert(game.getState().actor.grounded);
}

function travel(game,axis,destination){
  const start=game.getState().actor;
  const increasing=destination>start[axis];
  const direction=(axis==='x'?(increasing?'right':'left'):(increasing?'backward':'forward'));
  game.press(direction);
  let actor=start;
  for(let tick=0;tick<12000 && (increasing?actor[axis]<destination:actor[axis]>destination);tick++){
    game.step();
    actor=game.getState().actor;
    assert(actor.grounded,`left the surface at ${JSON.stringify(plateToWorld(actor.x,actor.y,actor.z))}`);
  }
  game.press(direction,false);
  assert(increasing?actor[axis]>=destination:actor[axis]<=destination,
    `blocked at ${JSON.stringify(plateToWorld(actor.x,actor.y,actor.z))}`);
  return actor;
}

const runs=[
  {name:'east',axis:'x',summit:[466,142,140],crown:[462,142,140-4*2/26],apron:[55,142,-18],runout:'east-tower-runout'},
  {name:'west',axis:'z',summit:[-212,-358,134],crown:[-212,-353,133.5],apron:[-212,50,4],runout:'headland-fork'}
];

for(const {name,axis,summit,crown,apron,runout} of runs){
  test(`holding the clutch alone carries Gravy from the exact ${name} summit onto its runout`,()=>{
    const game=createPlateGame(null,{cameraBasis});
    startAt(game,summit);
    const start=game.getState().actor,cross=axis==='x'?'z':'x';
    assert.equal(plateToWorld(start.x,start.y,start.z).y,summit[2]);
    assert.deepEqual([start.vx,start.vy,start.vz],[0,0,0]);
    const [x,z,elevation]=apron;
    const target=worldToPlate(x,elevation,z)[axis],direction=Math.sign(target-start[axis]);
    game.press('clutch',true);
    let actor=start;
    for(let tick=0;tick<2400 && direction*(target-actor[axis])>0;tick++){
      game.step();
      actor=game.getState().actor;
      assert(actor.clutch && actor.grounded,`lost rolling contact on tick ${tick}`);
      assert.equal(actor[cross],start[cross]);
    }
    assert(direction*(actor[axis]-target)>=0);
    assert.equal(supportBelow(game.getState().map,actor)?.id,runout);
    assert.equal(plateToWorld(actor.x,actor.y,actor.z).y,elevation);
    game.destroy();
  });

  test(`${name} tower ride remains grounded from the crown to the runout and back`,()=>{
    for(const [start,finish] of [[crown,apron],[apron,crown]]){
      const game=createPlateGame(null,{cameraBasis});
      startAt(game,start);
      const [x,z,elevation]=finish;
      const actor=travel(game,axis,worldToPlate(x,elevation,z)[axis]);
      assert(Math.abs(plateToWorld(actor.x,actor.y,actor.z).y-elevation)<0.15);
      game.destroy();
    }
  });
}

const approaches=[
  {name:'east tower from the viaduct',origin:[44,114,4],turns:[
    ['z',128],['x',160],['z',80],['x',294],['z',127],['x',455],['z',142]
  ],height:139},
  {name:'west tower from the mountain terrace',origin:[-120,-175,34],turns:[
    ['x',-180],['z',-253],['x',-254],['z',-380],['x',-212],['z',-358]
  ],height:134},
  {name:'west tower from the city spine via the quarry',origin:[0,31,0],turns:[
    ['x',-84],['z',59],['x',-212],['z',-353]
  ],height:133.5}
];

for(const {name,origin,turns,height} of approaches){
  test(`an ordinary courtyard runner can reach the ${name}`,()=>{
    const game=createPlateGame(null,{cameraBasis});
    startAt(game,origin);
    for(const [axis,metres] of turns){
      travel(game,axis,worldToPlate(metres,0,metres)[axis]);
      game.step(80);
      assert(game.getState().actor.grounded);
    }
    const {x,y,z}=game.getState().actor;
    assert(Math.abs(plateToWorld(x,y,z).y-height)<1);
    game.destroy();
  });
}

test('fall lanes between the towers reach the original bowl and stay open beneath it',()=>{
  for(const [x,z] of [[201,157],[-200,-100]]){
    const game=createPlateGame(),{map}=game.start({mode:'play'});
    const pose=worldToPlate(x,55,z),catchPlate=supportBelow(map,pose);
    assert.equal(catchPlate?.region,'basin-skin');
    const floor=plateFloorAtFixed(catchPlate,pose.x*scale,pose.z*scale,scale)/scale;
    assert(game.placeActor(pose,{arrival:true}));
    let actor=game.getState().actor;
    for(let tick=0;tick<1600 && !actor.grounded;tick++){
      game.step();
      actor=game.getState().actor;
    }
    assert(actor.grounded);
    assert.equal(actor.y,floor);
    assert.equal(supportBelow(map,{...pose,y:floor+catchPlate.thickness+1}),null);
    game.destroy();
  }
});

test('the quarry street takes a grounded runner under the west tower chute',()=>{
  const game=createPlateGame(null,{cameraBasis});
  startAt(game,[-155,50,0]);
  travel(game,'z',worldToPlate(0,0,0).z);
  game.step(80);
  const actor=travel(game,'x',worldToPlate(-212,0,0).x);
  const heights=Array.from(platesAtFixed(game.getState().map,actor.x*scale,actor.z*scale,scale),
    p=>plateToWorld(actor.x,plateFloorAtFixed(p,actor.x*scale,actor.z*scale,scale)/scale,actor.z).y);
  assert(heights.some(h=>h>15));
  assert(plateToWorld(actor.x,actor.y,actor.z).y<-7);
  game.destroy();
});

test('stepping sideways off the east chute drops Gravy onto the street below',()=>{
  const game=createPlateGame(null,{cameraBasis});
  startAt(game,[230,142,48]);
  game.press('backward');
  const release=worldToPlate(230,0,150).z;
  let airborne=false,actor;
  for(let tick=0;tick<1200;tick++){
    game.step();
    actor=game.getState().actor;
    if(actor.z>=release)game.press('backward',false);
    if(!actor.grounded)airborne=true;
    if(airborne && actor.grounded)break;
  }
  assert(airborne && actor.grounded);
  assert.equal(plateToWorld(actor.x,actor.y,actor.z).y,-8);
  assert.equal(supportBelow(game.getState().map,actor).id,'east-service-underpass');
  game.destroy();
});
