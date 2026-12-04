import test from 'node:test';
import assert from 'node:assert/strict';
import {courtPlate,sharedGameStart} from '../plate/arcade-court.js';
import {stationApproach} from '../plate/arcade-district.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {plateSurfaceAt} from '../plate/tectonic-plates.js';
import {WORLD_PLACES} from '../plate/world-landmarks.js';
import {TUTORIAL_GATE,atTutorialGate} from '../plate/tutorial-rooms.js';
import {axiomWorldArrival,nearbyAxiomWorld} from '../plate/axiom-world.js';
import {NEWSROOM_TABLE,newsroomArrival} from '../plate/starting-district.js';

test('the original landing opens onto connected east services and a west cabinet gallery',()=>{
  const game=createPlateGame(null);
  const {map,actor}=game.start({mode:'play'});
  const {radius,floor}=map.space;
  assert.deepEqual([actor.x,actor.y,actor.z],[sharedGameStart.x,sharedGameStart.y,sharedGameStart.z]);
  assert.deepEqual([courtPlate.minX,courtPlate.maxX,courtPlate.minZ,courtPlate.maxZ],[-24,806,-234,256]);
  function walk(points){
    for(let i=1;i<points.length;i++){
      const [ax,az]=points[i-1],[bx,bz]=points[i];
      const steps=Math.ceil(Math.hypot(bx-ax,bz-az)/4);
      for(let j=0;j<=steps;j++){
        const x=ax+(bx-ax)*j/steps,z=az+(bz-az)*j/steps;
        for(const dx of [-radius,radius])for(const dz of [-radius,radius]){
          assert.equal(plateSurfaceAt(map,x+dx,z+dz),floor,'floor under body at '+[x,z]);
        }
        assert.ok(!map.space.solids.some(s=>s.top<floor && (s.bottom??floor)>=floor-2*radius &&
          Math.abs(s.x-x)<s.halfWidth+radius && Math.abs(s.z-z)<s.halfDepth+radius),'clearance at '+[x,z]);
      }
    }
  }
  const spawn=[actor.x,actor.z],east=[[640,146],[1030,146],[1030,-48],[1180,-48]];
  walk([spawn,...east,[TUTORIAL_GATE.x,TUTORIAL_GATE.z+30]]);
  assert.ok(atTutorialGate({...TUTORIAL_GATE,z:TUTORIAL_GATE.z+30}));
  walk([east.at(-1),[1540,-48],[newsroomArrival.x,newsroomArrival.z]]);
  const desk=WORLD_PLACES.find(p=>p.id===NEWSROOM_TABLE.id);
  assert.deepEqual(desk.arrival,newsroomArrival);
  assert.ok(map.space.solids.some(s=>s.x===desk.x && s.z===desk.z));
  walk([[newsroomArrival.x,newsroomArrival.z],[1630,-118],[1975,-118],[axiomWorldArrival.x,axiomWorldArrival.z]]);
  assert.equal(nearbyAxiomWorld(axiomWorldArrival),'axiom-world/home');
  const moved=map.devices.filter(d=>['subgame-1','subgame-4','subgame-5','subgame-6','subgame-7','subgame-8'].includes(d.id));
  assert.equal(moved.length,6);
  for(const device of moved){
    const at=stationApproach(device);
    assert.ok(device.x<courtPlate.minX);
    walk([spawn,[180,65],[device.x,65],[at.x,at.z]]);
  }
  game.destroy();
});

test('Gravy can walk from spawn to the newsroom table and back without a jump or warp',()=>{
  const game=createPlateGame(null,{cameraBasis:()=>({rightX:1024,rightZ:0})});
  game.start({mode:'play'});
  function travel(legs){
    for(const [key,goal] of legs){
      const axis=key==='left'||key==='right'?'x':'z';
      const direction=key==='left'||key==='forward'?-1:1;
      game.press(key);
      let ticks=0;
      while((goal-game.getState().actor[axis])*direction>0 && ticks++<1200){
        game.step();
        assert.ok(game.getState().actor.grounded);
        assert.equal(game.getState().actor.y,courtPlate.floor);
      }
      game.press(key,false);
      assert.ok(ticks<1200,key+' to '+goal);
    }
    return game.getState().actor;
  }
  try{
    const arrived=travel([['backward',146],['right',1030],['forward',-48],
      ['right',newsroomArrival.x],['forward',newsroomArrival.z]]);
    assert.ok(Math.hypot(arrived.x-newsroomArrival.x,arrived.z-newsroomArrival.z)<16);
    const home=travel([['backward',-50],['left',1030],['backward',146],
      ['left',sharedGameStart.x],['forward',sharedGameStart.z]]);
    assert.ok(Math.hypot(home.x-sharedGameStart.x,home.z-sharedGameStart.z)<16);
  }finally{game.destroy();}
});
