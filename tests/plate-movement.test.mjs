import test from 'node:test';
import assert from 'node:assert/strict';
import {BASIS_SCALE, MOVEMENT_COMPONENTS, PLATE_HZ, PLATE_SCALE, compileMovement, resetPlateMotion,
  gravyReplayPlan, restsOnSurface, spawnPlateBody, stepPlateBody} from '../plate/plate-movement.js';
import {createPlateGame,PLATE_DEVICES} from '../plate/plate-runtime.js';
import {cabinetExhibit,exhibitGate} from '../plate/cabinet-exhibit.js';
import {gravyGlobs,startGravyRun} from '../plate/gravy-run.js';
import {recordTutorialMacro} from '../plate/tutorial-macro.js';
import {ZERO_MAPS} from '../plate/zero-maps.js';
import {worldToPlate,plateToWorld} from '../plate/world-landmarks.js';
import {plateFloorAtFixed} from '../plate/tectonic-plates.js';

const scale = PLATE_SCALE;
const floor = {platforms:[[0,200,4000]]};
const court = {...floor, space:{spawnZ:0,minZ:-1000,maxZ:1000,radius:16,solids:[]}};
const plan = compileMovement(MOVEMENT_COMPONENTS.gravy);
const cap = 4000*scale;

test('local world flight carries the physical body, hovers, lands and restores its movement component',()=>{
  const game=createPlateGame(null,{cameraBasis:()=>({rightX:BASIS_SCALE,rightZ:0})});
  game.start({mode:'play'});
  game.setMovement('spring');
  const start=game.getState().actor;
  assert.equal(game.setWorldFlight(true),true);
  assert.equal(game.getMovementSource().id,'world-flight');
  game.press('jump');game.step(40);game.press('jump',false);
  const raised=game.getState().actor;
  assert.ok(raised.y<start.y && !raised.grounded);
  game.press('forward');game.step(24);game.press('forward',false);
  const flown=game.getState().actor;
  assert.ok(flown.z<raised.z);
  assert.equal(flown.y,raised.y);
  game.step(30);
  assert.deepEqual(game.getState().actor,{...flown,vz:0});
  game.press('dive');game.step(180);game.press('dive',false);
  const landed=game.getState().actor;
  assert.equal(landed.grounded,true);
  assert.equal(landed.y,start.y);
  assert.equal(game.setWorldFlight(false),true);
  assert.equal(game.getState().movement,'spring');
  game.destroy();
});

test('courtyard Gravy runs an uninterrupted grade and launches at a detached uphill lip',()=>{
  const game=createPlateGame(null,{cameraBasis:()=>({rightX:BASIS_SCALE,rightZ:0})});
  const {map}=game.start({mode:'play'});
  const climb=map.space.plates.find(p=>p.id==='north-climb');
  game.placeActor(worldToPlate(-7,0,-34),{arrival:true});
  game.press('forward');
  for(let i=0;i<1200 && game.getState().actor.z>=climb.minZ;i++){
    game.step();
    const a=game.getState().actor;
    assert.ok(a.grounded && !a.inVoid);
    assert.equal(a.y*scale,plateFloorAtFixed(climb,a.x*scale,a.z*scale,scale));
  }
  assert.ok(game.getState().actor.z<climb.minZ);
  assert.equal(game.getState().gear,4);
  const launch=map.space.plates.find(p=>p.id==='north-launch');
  const start=worldToPlate(23,0,-83);
  start.y=plateFloorAtFixed(launch,start.x*scale,start.z*scale,scale)/scale;
  game.placeActor(start,{arrival:true});
  game.press('right');
  for(let i=0;i<520 && game.getState().actor.grounded;i++)game.step();
  const lip=game.getState().actor;
  assert.ok(lip.x>launch.maxX && !lip.inVoid && lip.vy<0);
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
  assert.ok(first<0 && game.getState().actor.inVoid);
  game.press('jump');game.step();game.press('jump',false);
  assert.equal(game.getState().actor.vy,first);
  while(game.getState().actor.inVoid)game.step();
  game.press('jump');game.step();game.press('jump',false);
  assert.ok(game.getState().actor.vy<first);
  const roof=map.space.plates.find(p=>p.id==='quarry-overlook');
  const clearance=roof.floor+roof.thickness+32;
  let hit=false;
  for(let i=0;i<220;i++){
    game.step();
    const a=game.getState().actor;
    assert.ok(a.y>=clearance);
    assert.equal(a.inVoid,!a.grounded && a.y>map.space.gravityFluid.bottom);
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
    assert.ok(!game.getState().actor.inVoid && !game.getState().actor.grounded);
    game.placeActor({...pose,inVoid:true},{wireMillimetres:true});
    assert.ok(!game.getState().actor.inVoid && !game.getState().actor.grounded);
  }
  assert.ok(exactMisses>0);
});

// Grounded lattice positions from the courtyard, before conversion to the
// signed millimetre coordinates used by a local scene or a room handoff.
for(const [id,x,z] of [
  ['spiral',2167080,1077248],
  ['rat',2623361,2265088],
  ['north-landing',6201344,-8389157],
  ['course-safeside-jungle-landing-2',7329137,8493302],
  ['course-safeside-jungle-ravine-turn',6682983,8835727],
  ['nook-peer-1-0',3584000,2444024],
  ['nook-backup-strats-1-1',57651,2966984],
  ['basin-panel-1-1',-41561669,-58343347],
  ['course-safeside-jungle-fern-incline',6487853,8351744],
  ['nook-rim-north-peak-3-6',31229556,-39894210],
  ['nook-house-1-fork-1',6136728,6145963],
  ['nook-ai-district-1-2',24393294,12389684]
]){
  test('a rounded contact stays supported and re-encodes exactly on '+id,()=>{
    const game=createPlateGame(null),{map}=game.start({mode:'play'});
    try{
      const board=map.space.plates.find(p=>p.id===id);
      const y=plateFloorAtFixed(board,x,z,scale);
      assert.ok(restsOnSurface(map,{x,y,z}));
      const encode=(x,y,z)=>Object.values(plateToWorld(x,y,z)).map(n=>Math.round(n*1000)||0);
      const mm=encode(x/scale,y/scale,z/scale);
      const pose=worldToPlate(...mm.map(n=>n/1000));
      assert.ok(game.placeActor(pose,{arrival:true,wireMillimetres:true}));
      const {actor}=game.getState();
      assert.equal(actor.grounded,true);
      assert.deepEqual(encode(actor.x,actor.y,actor.z),mm);
      assert.ok(game.placeActor({...pose,grounded:false},{arrival:true,wireMillimetres:true}));
      assert.equal(game.getState().actor.grounded,false);
    }finally{game.destroy();}
  });
}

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
  let atCap;
  for (let i = 0; i < 600; i++) {
    run(body,{right:true},1);
    gears.add(body.motion.gear);
    if(body.motion.speed===108)atCap??=i+1;
  }
  assert.ok(atCap>=PLATE_HZ*3 && atCap<=PLATE_HZ*4);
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
  for(let i=0;i<300 && a.grounded;i++)run(a,{right:true},1,gap);
  run(a,{right:true},6,gap);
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
  run(a,{right:true,dash:true},1,floor,{groundDash:true});
  assert.ok(a.x>x);
  run(a,{},20);
  run(a,{jump:true},1,floor,{groundJump:true});
  const before = a.x;
  run(a,{dash:true},1,floor,{groundDash:true});
  assert.equal(a.x,before);
  run(a,{right:true,dash:true},1,floor,{airDash:true});
  assert.equal(a.vy,0);
  const y = a.y;
  run(a,{},11,floor,{airDash:true});
  assert.ok(a.x > before && a.y < y);
  assert.equal(a.airDashSpent,true);
  run(a,{right:true,dash:true},1,floor,{airDash:true});
  assert.equal(a.dashTicks,0);
});

test('neutral and opposed dash inputs preserve the whole body, and held movement chooses the burst',()=>{
  const skills={groundDash:true,airDash:true};
  for(const airborne of [false,true])for(const direction of [{},{left:true,right:true},{forward:true,backward:true},
    {stick:{x:0,z:0,strength:0}}]){
    const body=fresh(court);
    body.vx=256;body.vz=-128;
    if(airborne){body.grounded=false;body.y-=80*scale;body.vy=scale;}
    const control=structuredClone(body);
    run(body,{...direction,dash:true},1,court,skills);
    run(control,direction,1,court,skills);
    assert.deepEqual(body,control);
  }
  const basis={rightX:0,rightZ:BASIS_SCALE};
  for(const [direction,dx,dz] of [[{forward:true},1,0],[{backward:true},-1,0],[{left:true},0,-1],
    [{right:true},0,1],[{forward:true,left:true},1,-1],[{stick:{x:-724,z:724,strength:550}},-1,-1]]){
    const body=fresh(court);run(body,{...direction,dash:true},1,court,skills,plan,basis);
    assert.deepEqual([Math.sign(body.dashX)||0,Math.sign(body.dashZ)||0],[dx,dz]);
    assert.deepEqual([body.lookX,body.lookZ],[BASIS_SCALE,0]);
  }
});

test('archived facing dashes replay at their original revisions and new neutral tapes reproduce idle input',()=>{
  const skills={groundDash:true};
  for(const rev of [1,12,13,14]){
    const body=fresh();run(body,{dash:true},1,floor,skills,gravyReplayPlan(rev));
    assert.equal(body.dashTicks,rev<14?11:0);
  }
  const map=ZERO_MAPS.find(m=>gravyGlobs(m).length);
  let proof;
  const ledger=startGravyRun(map,null,(_id,_map,data)=>proof=data);
  ledger.sample({dash:true,left:true,right:true},skills,0,1);
  for(const glob of gravyGlobs(map))ledger.contact(glob.x,glob.y);
  assert.equal(proof.physicsRevision,14);
});

test('tutorial dash recordings distinguish a neutral press from a movement chord',()=>{
  const at=action=>recordTutorialMacro([{action,ticks:12}]).frames.at(-1);
  assert.equal(at('dash').x,0);assert.equal(at('dash').z,0);
  assert.ok(at('dash-left').x<at('left').x);
  assert.ok(at('dash-backward').z>at('backward').z);
});

test('side routes track a joined uphill seam in either direction and launch across a real gap',()=>{
  function cross(id,plateId,z,direction){
    const map=ZERO_MAPS.find(m=>m.id===id),p=map.depthCourse.plates.find(p=>p.id===plateId);
    const edge=direction>0?p.maxX:p.minX, start=edge-20*direction;
    const top=p.floor*scale+Math.round((start-p.minX)*scale*p.gradeX/(p.maxX-p.minX));
    const actor=spawnPlateBody(start,top/scale,map);
    actor.z=z*scale;actor.grounded=restsOnSurface(map,actor);assert.ok(actor.grounded);
    let lost=0,first;
    for(let i=0;i<500 && (actor.x/scale-edge)*direction<14;i++){
      run(actor,{right:direction>0,left:direction<0},1,map,{groundJump:true,airJump:true});
      if(!actor.grounded)lost++;
      if(!first && (actor.x/scale-edge)*direction>0)first={y:actor.y/scale,vy:actor.vy,lip:actor.lipJump};
    }
    assert.ok(first);return {first,lost};
  }
  const uphill=cross('doomland','doom-far-bank-ascent',140,1);
  assert.equal(uphill.lost,0);assert.equal(uphill.first.y,468);assert.ok(!uphill.first.lip);
  assert.equal(cross('doomland','doom-far-bank',140,-1).lost,0);
  const detached=cross('safeside-jungle','upper-root-ramp',-200,1);
  assert.ok(detached.lost && detached.first.lip && detached.first.vy<0);
});

test('the chamber walls stop a run and a Warp, while both gate openings admit Gravy',()=>{
  const state=createPlateGame(null).start({mode:'play'}),device=PLATE_DEVICES[0];
  const m=cabinetExhibit(state,device,1),base=m.space.floor,center=m.cabinetExhibit;
  function place(x,z,y=base){
    const a=spawnPlateBody(center.x+x,y,m);
    a.z=(center.z+z)*scale;a.grounded=restsOnSurface(m,a);return a;
  }
  for(const z of [0,380,470,625,780]){
    const a=place(360,z);
    run(a,{right:true},620,m);
    const stopped=a.x;
    run(a,{right:true,teleport:true},1,m);
    assert.equal(a.x,stopped);
    assert.ok(a.x/scale<center.x+555 && a.grounded);
  }
  for(const [sign,key,goal] of [[1,'backward','enter'],[-1,'forward','return']]){
    const a=place(0,sign*700);
    let gate;
    for(let i=0;i<620 && !gate;i++){
      run(a,{[key]:true},1,m);
      gate=exhibitGate(m,{x:a.x/scale,y:a.y/scale,z:a.z/scale});
    }
    assert.equal(gate,goal);
  }
  const cap=place(555,0,base-200);
  run(cap,{},160,m);assert.ok(cap.grounded);assert.equal(cap.y/scale,base-146.5);
  const lintel=place(0,870);
  run(lintel,{jump:true},1,m,{groundJump:true});
  let contact=false;
  for(let i=0;i<240;i++){run(lintel,{},1,m);contact ||= lintel.y/scale===base-84+32 && lintel.vy===0;}
  assert.ok(contact && lintel.grounded);
});

test('the starting elevation separates gravity and void across multiple flights in open space',()=>{
  const g=createPlateGame(null),{map}=g.start({mode:'play'});
  const boundary=map.space.gravityFluid.bottom;
  g.placeActor({x:60000,z:60000,y:boundary+45},{arrival:true});
  const state=()=>g.getState().actor;
  const press=key=>{g.press(key);g.step();g.press(key,false);return state();};
  for(let flight=0;flight<3;flight++){
    assert.ok(state().inVoid);
    const initial=press('jump').vy;
    assert.ok(initial<0);
    if(state().inVoid)assert.equal(press('jump').vy,initial);
    let ticks=0;
    while(state().inVoid && ticks++<80)g.step();
    assert.ok(!state().inVoid && state().vy<0);
    const rising=press('jump').vy;
    assert.ok(rising<initial);
    assert.equal(press('jump').vy,rising+plan.gravity/scale);
    while(!state().inVoid && ticks++<520)g.step();
    assert.ok(state().inVoid && state().vy>0);
    const descent=state().vy;
    g.step(6);
    assert.equal(state().vy,descent);
  }
  press('teleport');
  assert.deepEqual([state().vx,state().vy,state().vz],[0,0,0]);
});

test('a held turn carries velocity across both axes and a falling dash keeps descending',()=>{
  const body=fresh(court);
  run(body,{right:true},490,court);
  let slide=0;
  for(let n=0;n<72;n++){
    run(body,{forward:true},1,court);
    if(body.vx>0 && body.vz<0)slide++;
  }
  assert.ok(slide>=2 && slide<plan.handling.turnTicks+1);
  assert.ok(body.vx===0 && body.vz<0);
  const drop=fresh();
  drop.grounded=false;drop.y-=80*scale;drop.vy=2*scale;
  run(drop,{right:true,dash:true},1,floor,{airDash:true});
  assert.equal(drop.vy,2*scale+plan.gravity);
  const height=drop.y;
  run(drop,{},11,floor,{airDash:true});
  assert.ok(drop.y>height && drop.airDashSpent);
  assert.equal(drop.vy,2*scale+12*plan.gravity);
});

test('courtyard contact supplies traction while a removed fluid leaves the airborne sphere inertial',()=>{
  const game=createPlateGame(null,{cameraBasis:()=>({rightX:BASIS_SCALE,rightZ:0})});
  const {map}=game.start({mode:'play'});
  const pose=()=>game.getState().actor;
  const tap=name=>{game.press(name);game.step();game.press(name,false);};
  game.setCourtyardGravity(false);
  game.press('right');game.step(30);
  assert.ok(pose().grounded && pose().vx>0);
  tap('jump');
  const launch=pose();
  assert.ok(launch.inVoid && launch.vy<0);
  game.press('right',false);game.press('forward');game.step(30);
  game.press('forward',false);game.setAnalog(-1,0);game.step(30);
  tap('dash');
  assert.deepEqual([pose().vx,pose().vy,pose().vz],[launch.vx,launch.vy,launch.vz]);
  assert.equal(pose().z,launch.z);
  tap('dive');const descent=pose().vy;
  game.step(5);assert.ok(descent>0 && pose().vy===descent);
  const anchor=pose();
  tap('teleport');game.step(40);
  assert.deepEqual([pose().x,pose().y,pose().z],[anchor.x,anchor.y,anchor.z]);
  assert.deepEqual([pose().vx,pose().vy,pose().vz],[0,0,0]);
  game.refreshWorldLayout();
  assert.equal(game.getState().map.space.gravityFluid,null);
  game.setCourtyardGravity(true);
  assert.equal(game.getState().map.space.gravityFluid.bottom,map.space.gravityFluid.bottom);
  game.step();assert.ok(pose().vy>0);
});

test('the same stride request gives distinct integer reactions in vacuum, a thin fluid and full traction',()=>{
  const bodyPlan=compileMovement(MOVEMENT_COMPONENTS.runner);
  for(const traction of [0,BASIS_SCALE/4,BASIS_SCALE]) {
    const map={platforms:[],space:{...court.space,plates:[],gravityFluid:{bottom:300,traction}}};
    const actor=spawnPlateBody(100,100,map);
    actor.vz=4*scale;
    stepPlateBody(actor,{right:true},bodyPlan,map,cap);
    assert.equal(actor.vx,bodyPlan.stride*scale/16*traction/BASIS_SCALE);
    assert.equal(actor.vz,4*scale*(BASIS_SCALE-traction)/BASIS_SCALE);
  }
});

test('a flat ledge launches with running speed, preserves the rising jump, and leaves archived tapes unchanged',()=>{
  const map={id:'edge',campaign:'Subgame Zero',platforms:[[0,200,110],[160,200,80]],exit:[220,200]};
  const skills={groundJump:true,airJump:true};
  const depart=script=>{
    const b=spawnPlateBody(30,200,map);
    for(let i=0;i<240 && b.grounded;i++)stepPlateBody(b,{right:true},script,map,cap,skills);
    assert.ok(!b.grounded);
    return b;
  };
  const a=depart(plan),prior=depart(gravyReplayPlan(8));
  assert.ok(a.flatLaunch && a.vy===-a.vx && a.vy<0);
  assert.ok(!prior.flatLaunch && prior.vy>0);
  const rising=a.vy;
  stepPlateBody(a,{right:true,jump:true},plan,map,cap,skills);
  assert.ok(a.vy<rising);
  const creep=spawnPlateBody(114-1/scale,200,map);creep.grounded=true;
  for(let t=0;t<30 && creep.grounded;t++)stepPlateBody(creep,{right:true},plan,map,cap,skills);
  assert.ok(!creep.grounded && !creep.flatLaunch && creep.vy>0);
  for(const launched of [false,true]){
    let proof;
    const run=startGravyRun(map,null,(_id,_level,data)=>{proof=data;});
    run.sample({},skills,0,1);run.contact(0,0,0,false,launched);
    for(const glob of gravyGlobs(map))run.contact(glob.x,glob.y);
    assert.equal(proof.physicsRevision,launched?9:3);
  }
});

test('the original Safeside input tape collects the same nine Globs at its original tick',()=>{
  const map=ZERO_MAPS.find(m=>m.id==='safeside-jungle'),actor=spawnPlateBody(...map.spawn,map);
  const original=gravyReplayPlan(1), layout=gravyGlobs(map), hits=new Set();
  const skills={groundJump:false,airJump:false,groundDash:false,airDash:false};
  const runs=[[2,303],[5,1],[1,220],[2,116],[6,1],[2,91],[6,1],[2,81],[6,1],[2,101],[6,1],[2,77],
    [6,1],[2,89],[6,1],[2,65],[6,1],[2,73]];
  const near=(x,y)=>Math.abs(actor.x-x*scale)<=18*scale && Math.abs(actor.y-y*scale)<=20*scale;
  let tick=0,complete;
  for(const [mask,count] of runs)for(let i=0;i<count;i++){
    stepPlateBody(actor,{left:!!(mask&1),right:!!(mask&2),jump:!!(mask&4)},original,map,cap,skills);
    tick++;
    if(near(...map.pickup.position))skills.groundJump=true;
    for(const glob of layout)if(near(glob.x,glob.y))hits.add(glob.id);
    if(hits.size===layout.length)complete??=tick;
  }
  assert.equal(hits.size,9);
  assert.equal(complete,1224);
});

test('legacy stride, portable gear files and teleport-only movement retain their entry points', () => {
  const legacy = compileMovement(MOVEMENT_COMPONENTS.runner);
  const a = fresh();
  run(a,{right:true,jump:true},1,floor,false,legacy);
  assert.equal(a.vx/scale,44/16);
  assert.ok(a.vy<0);
  const from = a.x;
  run(a,{dash:true},1,floor,true,legacy);
  assert.equal(a.x,from);
  run(a,{left:true,dash:true},1,floor,true,legacy);
  assert.equal(from-a.x,132*scale+44*scale/16);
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

test('equipped World files retain authored operands and sphere color across a physical cabinet return',()=>{
  const game=createPlateGame(null,{maps:ZERO_MAPS});
  game.start({mode:'play'});
  const source={name:'Custom runner',speed:9,jump:81,gravity:6,color:'#A3b15C',units:'authored',
    script:[['gears',[{at:0,add:1,limit:10},{at:10,add:2,limit:18}]],['retain',{maxSpeed:10,holdTicks:9}]]};
  assert.ok(game.setMovement(source));
  assert.equal(game.getState().actor.color,0xa3b15c);
  const saved=JSON.parse(JSON.stringify(game.getMovementSource()));
  assert.deepEqual(saved,source);
  assert.equal(compileMovement(saved).gears[0].coast,2);
  saved.script[0][1][0].add=3;
  assert.deepEqual(game.getMovementSource(),source);
  game.enterMap('safeside-jungle',{});
  assert.equal(game.getState().actor.color,undefined);
  game.enterMap('backup-strats');
  assert.deepEqual(game.getMovementSource(),source);
  assert.equal(game.getState().actor.color,0xa3b15c);
  const imported=JSON.parse(JSON.stringify(source));
  assert.ok(game.setMovement(imported));
  assert.deepEqual(game.getMovementSource(),source);
  assert.ok(game.setMovement({...source,color:'#000000'}));
  assert.equal(game.getState().actor.color,0);
  assert.ok(game.setMovement('spring'));
  assert.equal(game.getState().actor.color,undefined);
  game.destroy();
});
