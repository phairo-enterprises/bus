import test from 'node:test';
import assert from 'node:assert/strict';
import {BASIS_SCALE, MOVEMENT_COMPONENTS, PLATE_HZ, PLATE_SCALE, compileMovement, resetPlateMotion,
  spawnPlateBody, stepPlateBody} from '../plate/plate-movement.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {ZERO_MAPS} from '../plate/zero-maps.js';
import {worldToPlate,plateToWorld} from '../plate/world-landmarks.js';
import {plateFloorAtFixed} from '../plate/tectonic-plates.js';

const scale = PLATE_SCALE;
const floor = {platforms:[[0,200,4000]]};
const court = {...floor, space:{spawnZ:0,minZ:-1000,maxZ:1000,radius:16,solids:[]}};
const plan = compileMovement(MOVEMENT_COMPONENTS.gravy);
const cap = 4000*scale;

test('courtyard Gravy runs an uninterrupted grade and launches at a detached uphill lip',()=>{
  const game=createPlateGame(null,{cameraBasis:()=>({rightX:BASIS_SCALE,rightZ:0})});
  const {map}=game.start({mode:'play'});
  const climb=map.space.plates.find(p=>p.id==='north-climb');
  game.placeActor(worldToPlate(-7,0,-34),{arrival:true});
  game.press('forward');
  for(let i=0;i<680;i++){
    game.step();
    const a=game.getState().actor;
    assert.ok(a.grounded && !a.inVoid);
    assert.equal(a.y*scale,plateFloorAtFixed(climb,a.x*scale,a.z*scale,scale));
  }
  assert.ok(game.getState().actor.z<climb.minZ);
  assert.equal(game.getState().gear,3);
  const launch=map.space.plates.find(p=>p.id==='north-launch');
  const start=worldToPlate(23,0,-83);
  start.y=plateFloorAtFixed(launch,start.x*scale,start.z*scale,scale)/scale;
  game.placeActor(start,{arrival:true});
  game.press('right');
  for(let i=0;i<220 && game.getState().actor.grounded;i++)game.step();
  const lip=game.getState().actor;
  assert.ok(lip.x>launch.maxX && lip.inVoid && lip.vy<0);
  game.press('jump');game.step();game.press('jump',false);
  const renewed=game.getState().actor.vy;
  game.press('jump');game.step();
  assert.ok(renewed<lip.vy && game.getState().actor.vy<renewed);
});

test('a fresh courtyard Gravy jumps beneath the Quarry Overlook and keeps story unlocks separate',()=>{
  const game=createPlateGame(null,{maps:ZERO_MAPS});
  const {map,abilities}=game.start({mode:'play'});
  assert.deepEqual(abilities,{groundJump:true,airJump:true,groundDash:true,airDash:true});
  const below=worldToPlate(-85,-6,20);
  game.placeActor(below,{arrival:true});
  assert.ok(game.getState().actor.grounded);
  game.press('jump');game.step();game.press('jump',false);
  const first=game.getState().actor.vy;
  game.press('jump');game.step();game.press('jump',false);
  assert.ok(game.getState().actor.vy<first && first<0);
  const roof=map.space.plates.find(p=>p.id==='quarry-overlook');
  const clearance=roof.floor+roof.thickness+32;
  let hit=false;
  for(let i=0;i<220;i++){
    game.step();
    const a=game.getState().actor;
    assert.ok(a.y>=clearance && !a.inVoid);
    hit ||= a.y===clearance && a.vy===0;
  }
  assert.ok(hit && game.getState().actor.grounded);
  assert.equal(game.getState().actor.y,below.y);
  game.enterMap('safeside-jungle',{});
  assert.ok(Object.values(game.getState().abilities).every(value=>!value));
  assert.equal(game.getState().hasJump,false);
});

test('restored millimetre poses stay in their signed wire cell on a grade, with exact local and flying poses preserved',()=>{
  const game=createPlateGame(null),{map}=game.start({mode:'play'});
  const plate=map.space.plates.find(p=>p.id==='north-climb');
  const encode=pose=>{
    const w=plateToWorld(pose.x,pose.y,pose.z);
    return [w.x,w.y,w.z].map(value=>Math.round(value*1000));
  };
  let exactMisses=0;
  for(let i=1;i<100;i++){
    const x=400*scale,z=Math.round((plate.minZ+i*.057)*scale);
    const mm=encode({x:x/scale,y:plateFloorAtFixed(plate,x,z,scale)/scale,z:z/scale});
    const pose=worldToPlate(...mm.map(n=>n/1000));
    game.placeActor(pose);
    if(!game.getState().actor.grounded)exactMisses++;
    game.placeActor(pose,{wireMillimetres:true});
    assert.ok(game.getState().actor.grounded);
    assert.deepEqual(encode(game.getState().actor),mm);
    game.placeActor({...pose,y:pose.y-1},{wireMillimetres:true});
    assert.ok(game.getState().actor.inVoid && !game.getState().actor.grounded);
    game.placeActor({...pose,inVoid:true},{wireMillimetres:true});
    assert.ok(game.getState().actor.inVoid && !game.getState().actor.grounded);
  }
  assert.ok(exactMisses>0);
});

test('Safeside uphill lip restores one ground jump on the next admitted crossing',()=>{
  const map=ZERO_MAPS.find(course=>course.id==='safeside-jungle');
  const [left,,width]=map.slopes[0], edge=(left+width)*scale;
  const skills={groundJump:false,groundDash:false,airJump:false,airDash:false};
  const walk=spawnPlateBody(...map.spawn,map), approach=[];
  for(let tick=0;tick<1000 && walk.x<=edge;tick++){
    approach.push(structuredClone(walk));
    stepPlateBody(walk,{right:true},plan,map,cap,skills);
    if(Math.abs(walk.x/scale-map.pickup.position[0])<=18 &&
       Math.abs(walk.y/scale-map.pickup.position[1])<=20)skills.groundJump=true;
  }
  assert.ok(walk.x>edge && skills.groundJump && walk.lipJump);
  function cross(offsets){
    const actor=structuredClone(approach.at(-3)), states=[];
    for(let step=-2;step<=5;step++){
      stepPlateBody(actor,{right:true,jump:offsets.includes(step)},plan,map,cap,skills);
      states.push({vy:actor.vy,credit:Boolean(actor.lipJump),eligible:actor.coyote>0});
    }
    return states;
  }
  const automatic=cross([]), early=cross([-1]), second=cross([-1,1,2]);
  assert.equal(cross([-2])[2].credit,false);
  assert.equal(early[1].credit,false);
  assert.equal(early[2].credit,true);
  assert.deepEqual(cross([0]),automatic);
  assert.ok(second[3].vy<early[3].vy);
  assert.equal(second[3].eligible,false);
  assert.equal(second[4].vy,second[3].vy+plan.gravity);
  assert.deepEqual(cross([-1,5]),early);
});
const fresh = (map = floor) => spawnPlateBody(500,200,map);
function run(body, input, count, map = floor, abilities = {}, component = plan, basis = null) {
  for (let i = 0; i < count; i++) stepPlateBody(body,input,component,map,cap,abilities,basis);
  return body;
}

test('a tap moves less than one pixel; sustained input advances through all three gears', () => {
  const tap = fresh();
  run(tap,{right:true},1);
  run(tap,{},20);
  assert.ok(tap.x > 500*scale && tap.x < 501*scale);
  assert.equal(tap.motion.speed,0);
  const body = fresh(), gears = new Set();
  for (let i = 0; i < 180; i++) {
    run(body,{right:true},1);
    gears.add(body.motion.gear);
  }
  assert.deepEqual([...gears],[1,2,3]);
  assert.equal(body.motion.speed,108);
  const start = body.x;
  run(body,{right:true},120);
  assert.equal(body.x-start,270*scale);
});

test('input release coasts to rest and reversal skids a bounded distance before changing direction', () => {
  const coast = fresh();
  run(coast,{right:true},24);
  const start = coast.x;
  run(coast,{},1);
  assert.ok(coast.x > start);
  run(coast,{},40);
  assert.ok(coast.x-start < 5*scale);
  assert.equal(coast.motion.speed,0);
  const stopped = coast.x;
  run(coast,{},100);
  assert.equal(coast.x,stopped);
  const reverse = fresh();
  run(reverse,{right:true},30);
  const pivot = reverse.x;
  run(reverse,{left:true},1);
  assert.ok(reverse.x > pivot);
  assert.equal(reverse.facing,-1);
  assert.equal(reverse.lookX,-1);
  run(reverse,{left:true},50);
  assert.ok(reverse.x < pivot);
});

test('short-pause corner resumes at the bounded pace; long-pause corner starts in first', () => {
  // At phase zero 70, 78 and 180 scans release below, exactly at and above
  // the authored carry ceiling. Thirty scans still belongs to first gear.
  for (const hold of [30,70,78,180]) {
    const original = fresh(court);
    run(original,{right:true},hold,court);
    for (const wait of [12,60]) {
      const body = structuredClone(original);
      let releaseSpeed = 0;
      for (let i=0; i<wait; i++) {
        const last = body.motion.activeCode, speed = body.motion.speed;
        run(body,{},1,court);
        if (last && !body.motion.activeCode) releaseSpeed = speed;
      }
      const carry = body.motion.retainedSpeed;
      // Observe the very first admitted step after the buffered scans.
      for (let i=0; i<7 && !body.motion.activeCode; i++) run(body,{forward:true},1,court);
      assert.ok(body.vz < 0);
      if (wait === 12 && releaseSpeed >= plan.gears[1].at) {
        assert.equal(carry,Math.min(releaseSpeed,plan.retain.maxSpeed));
        assert.equal(body.motion.speed,carry);
        assert.equal(body.vx,0);
      } else if (wait === 60) {
        assert.equal(body.motion.speed,plan.stride);
        assert.equal(body.motion.gear,1);
      }
    }
  }
});

test('returning a parked body discards pending commands and resumes at the global input phase', () => {
  const body = fresh(court);
  run(body,{right:true},65,court);
  const oldX = body.x;
  stepPlateBody(body,{forward:true},plan,court,cap,{},null,501);
  assert.equal(body.x,oldX);
  assert.equal(body.motion.speed,0);
  run(body,{forward:true},12,court);
  assert.equal(body.x,oldX);
  assert.ok(body.z < 0);
  assert.equal(body.logicTick,514);
});

test('every restart phase uses the four scans and two legal follow-up blends on the 120-tick clock', () => {
  let alignments = 0;
  for (let phase = 0; phase < PLATE_HZ; phase++) {
    const body = fresh();
    body.logicTick = phase;
    const startX = body.x;
    run(body,{right:true},3);
    assert.equal(body.x,startX);
    const effectStart = body.logicTick;
    const untilBoundary = PLATE_HZ - effectStart % PLATE_HZ;
    const pair = untilBoundary === 8 ? [2,2] : untilBoundary === 9 ? [2,3] : [3,3];
    for (const length of [4,...pair]) {
      run(body,{right:true},1);
      assert.equal(body.motion.blendLength,length);
      assert.equal(body.motion.nextAdmission,body.logicTick-1+length);
      run(body,{right:true},length-1);
    }
    if (body.logicTick%PLATE_HZ === 0) alignments++;
    assert.equal(body.logicTick%PLATE_HZ === 0,untilBoundary>=8 && untilBoundary<=10);
  }
  assert.equal(alignments,3);
});

test('camera-relative diagonals keep their subpixel remainder and replay produces identical state', () => {
  const tape = [[{right:true,backward:true},100],[{},11],[{forward:true},20],[{backward:true},40],[{},90]];
  const basis = {rightX:0,rightZ:BASIS_SCALE};
  const a = fresh(court);
  run(a,tape[0][0],tape[0][1],court,{},plan,basis);
  assert.ok(a.x < 500*scale && a.z > 0);
  assert.ok(Math.abs((500*scale-a.x)-a.z) <= 1);
  const snapshot = structuredClone(a);
  for (const [keys,n] of tape.slice(1)) run(a,keys,n,court,{},plan,basis);
  for (const [keys,n] of tape.slice(1)) run(snapshot,keys,n,court,{},plan,basis);
  assert.deepEqual(a,snapshot);
});

test('backpedal and strafes keep the avatar facing the camera heading', () => {
  const basis={rightX:0,rightZ:BASIS_SCALE};
  const runner=compileMovement(MOVEMENT_COMPONENTS.runner);
  for (const [action,dx,dz] of [['forward',1,0],['backward',-1,0],['left',0,-1],['right',0,1]]) {
    for (const component of [plan,runner]) {
      const body=fresh(court);
      run(body,{[action]:true},24,court,{},component,basis);
      assert.equal(Math.sign(body.x-500*scale),dx,action);
      assert.equal(Math.sign(body.z),dz,action);
      assert.deepEqual([body.lookX,body.lookZ],[BASIS_SCALE,0],action);
    }
  }
  const body=fresh(court);
  run(body,{},1,court,{},plan,basis);
  assert.equal(body.lookX,BASIS_SCALE);
});

test('detached camera input follows the cabinet-facing avatar and uses proportional stick movement', () => {
  const runFromCabinet=(x,y,key) => {
    const game=createPlateGame(null);
    const start=game.start({mode:'play',deviceId:'subgame-3'}).actor;
    game.setAnalog(x,y);
    if (key) game.press(key);
    game.step(100);
    return [start,game.getState().actor];
  };
  const [start,slow]=runFromCabinet(.25,0);
  const [,fast]=runFromCabinet(.75,0);
  assert.equal(slow.x,start.x);
  assert.ok(start.z > slow.z && slow.z > fast.z);
  assert.equal(fast.lookX,-BASIS_SCALE);
  assert.ok(fast.lookZ===0);
  const [,back]=runFromCabinet(.75,0,'backward');
  assert.ok(back.x>start.x);
  assert.equal(back.z,start.z);
});

test('cabinet collision cannot bank speed; Warp respects the same solid', () => {
  const m = {...court,space:{...court.space,solids:[{x:550,z:0,halfWidth:10,halfDepth:30,top:100}]}};
  const a = fresh(m);
  run(a,{right:true},240,m);
  assert.equal(a.x,524*scale);
  assert.ok((a.motion?.speed ?? 0) < plan.gears[1].at);
  run(a,{teleport:true},1,m);
  assert.equal(a.x,524*scale);
  assert.equal(a.motion,null);
  run(a,{forward:true},20,m);
  assert.ok(a.z<0);
  resetPlateMotion(a);
  assert.equal(a.motion,null);
  assert.equal(a.vz,0);
});

test('separate ground and air jump grants work after a fall, with one air charge per landing', () => {
  const gap = {platforms:[[0,200,525],[530,330,300]]};
  const a = fresh(gap);
  run(a,{jump:true},1,gap);
  assert.equal(a.grounded,true);
  run(a,{right:true},75,gap);
  assert.equal(a.grounded,false);
  const before = a.vy;
  run(a,{jump:true},1,gap,{groundJump:true});
  assert.ok(a.vy >= before);
  run(a,{jump:true},1,gap,{airJump:true});
  assert.equal(a.vy,-plan.leap+plan.gravity);
  assert.equal(a.airJumpSpent,true);
  run(a,{jump:true},1,gap,{airJump:true});
  assert.equal(a.vy,-plan.leap+2*plan.gravity);
  run(a,{},180,gap);
  assert.equal(a.grounded,true);
  assert.equal(a.airJumpSpent,false);
  run(a,{jump:true},1,gap,{airJump:true});
  assert.equal(a.grounded,true);
  run(a,{jump:true},1,gap,{groundJump:true});
  assert.equal(a.grounded,false);
});

test('ground and air dash are independent; air dash advances then curls upward once per airtime', () => {
  const a = fresh(), x = a.x;
  run(a,{dash:true},1,floor,{airDash:true});
  assert.equal(a.x,x);
  run(a,{dash:true},1,floor,{groundDash:true});
  assert.ok(a.x>x);
  run(a,{},20);
  run(a,{jump:true},1,floor,{groundJump:true});
  const before = a.x;
  run(a,{dash:true},1,floor,{groundDash:true});
  assert.equal(a.x,before);
  run(a,{dash:true},1,floor,{airDash:true});
  assert.equal(a.vy,0);
  const y = a.y;
  run(a,{},11,floor,{airDash:true});
  assert.ok(a.x > before && a.y < y);
  assert.equal(a.airDashSpent,true);
  run(a,{dash:true},1,floor,{airDash:true});
  assert.equal(a.dashTicks,0);
});

test('legacy stride, portable gear files and teleport-only movement retain their entry points', () => {
  const legacy = compileMovement(MOVEMENT_COMPONENTS.runner);
  const a = fresh();
  run(a,{right:true,jump:true},1,floor,false,legacy);
  assert.equal(a.vx/scale,44/16);
  assert.ok(a.vy<0);
  const from = a.x;
  run(a,{dash:true},1,floor,true,legacy);
  assert.equal(a.x-from,132*scale);
  const portable = {name:'Portable',speed:4,jump:45,gravity:3,script:[
    ['gears',[{at:0,add:2,limit:12},{at:12,add:3,limit:25}]],['retain',{maxSpeed:12,holdTicks:9}]]};
  assert.equal(compileMovement(portable).gears[0].coast,4);
  assert.throws(()=>compileMovement({...portable,script:[['retain',{maxSpeed:12,holdTicks:9}]]}));
  assert.throws(()=>compileMovement({...portable,script:[['gears',[{at:1,add:2,limit:12}]]]}));
  const b = fresh(), teleport = compileMovement(MOVEMENT_COMPONENTS.teleport);
  run(b,{right:true},60,floor,false,teleport);
  assert.equal(b.x,500*scale);
  run(b,{teleport:true},1,floor,false,teleport);
  assert.ok(b.x>500*scale);
  run(b,{left:true},1,floor,false,teleport);
  run(b,{teleport:true},1,floor,false,teleport);
  assert.equal(b.x,500*scale);
});
