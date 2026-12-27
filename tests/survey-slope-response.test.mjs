import assert from 'node:assert/strict';
import {test} from 'node:test';
import {signedWorldDrive,PLATE_SCALE as S,stepPlateBody,spawnPlateBody,
  setPlateClutchForced,gravyReplayPlan} from '../plate/plate-movement.js';
import {filmedSurvey} from '../plate/rat-course/adaptation.js';
import {standingOn} from '../plate/survey-support.js';
import {triangleCollider} from '../plate/editor-face-contact.js';

// Exercise the signed program, separate from the unversioned v14 routes.
const plan=signedWorldDrive;
const skills={groundJump:true,airJump:false};
const {space,revision}=filmedSurvey();
const map={id:'backup-strats',space,surveyRevision:revision,platforms:[]};
const boards=[['s9-basin-04-003',166,-4544],['s9-basin-04-002',121,-4040]];
function at(m,id,x,z,vx=0,vz=0){
  const [,y]=standingOn(m.space,x,z,id);
  const b=spawnPlateBody(x,y,{...m,space:{...m.space,spawnZ:z}});
  assert.ok(b.grounded);
  return Object.assign(b,{vx,vz});
}
function tick(m,b,input={},program=plan){
  stepPlateBody(b,input,program,m,m.space.width*S,skills);
  return b;
}

// Isolate the diagonal, open edge and flat controls with the native collider.
function ramp(rise=0){
  const a=[0,100,0],b=[0,100,128],c=[128,100+rise,128],d=[128,100+rise,0];
  const roundSolids=[[a,b,c],[a,c,d]].map(v=>Object.assign(triangleCollider(v),{owner:'ramp'}));
  return {...map,space:{minX:-100,width:400,minZ:-100,maxZ:300,radius:1,floor:430,
    plates:[],solids:[],roundSolids,gravityFluid:{bottom:500,traction:1024}}};
}

// Fixed-point values for the first contacted cap at the two atlas probes.
// Y grows down. The diagonal case also exercises the across-board rise.
for(const [i,board] of boards.entries()){
  const [up,across]=[[-588,92],[-877,532]][i];
  test(board[0]+' uses its actual face for speed and launch',()=>{
    for(const sign of [1,-1]){
      const b=at(map,...board,0,sign*S);
      const z=b.z;
      tick(map,b,{clutch:true});
      assert.equal(b.z-z,sign*S);
      assert.equal(b.vz,sign*(S+sign*up));
      assert.ok(b.grounded);
      const j=at(map,...board,0,sign*S);
      tick(map,j,{clutch:true,jump:true});
      assert.equal(j.vy,-plan.leap+plan.gravity+Math.min(0,sign*up));
      assert.equal(j.vz,sign*S);
    }
    const j=at(map,...board,S,S);
    tick(map,j,{jump:true,clutch:true});
    assert.equal(j.vy,-plan.leap+plan.gravity+up+across);
    assert.ok(j.pendingLip && !j.lipJump);
  });
}

test('running changes once per supported tick after the ordinary input blend',()=>{
  for(const rise of [-32,0,32]){
    const m=ramp(rise),b=at(m,'ramp',40,64);
    for(let i=0;i<3;i++)assert.equal(tick(m,b,{right:true}).vx,0);
    const x=b.x;
    tick(m,b,{right:true});
    assert.equal(b.x-x,512);
    assert.equal(b.vx,512+4*rise);
    const next=b.x;
    tick(m,b,{right:true});
    const travel=b.x-next;
    assert.equal(Math.sign(travel-512),Math.sign(rise));
    assert.equal(b.vx,travel+Math.round(travel*rise/128));
  }
});

test('neutral Clutch starts on grades, flat carry is exact',()=>{
  for(const rise of [-32,0,32]){
    const m=ramp(rise),still=at(m,'ramp',40,64);
    const b=at(m,'ramp',40,64,S);
    let speed=S;
    for(let i=0;i<4;i++){
      tick(m,still,{clutch:true});
      assert.equal(Math.sign(still.vx),Math.sign(rise));
      const x=b.x;
      tick(m,b,{clutch:true});
      assert.equal(b.x-x,speed);
      speed+=Math.round(speed*rise/128);
      assert.equal(b.vx,speed);
    }
  }
});

test('held and forced Clutch preserve carry, steering admission and thrust cap',()=>{
  const m=ramp(),b=at(m,'ramp',40,64,S);
  setPlateClutchForced(b,true);
  for(let i=0;i<4;i++)tick(m,b,{right:true});
  assert.ok(b.clutchActive && b.motion.steering);
  assert.equal(b.vx,S); // Already faster than the target. Do not brake.
  setPlateClutchForced(b,false);
  tick(m,b,{clutch:true});
  assert.ok(b.clutchActive);
  assert.equal(b.vx,S);
  const turn=at(m,'ramp',40,64,S);
  for(let i=0;i<3;i++)assert.equal(tick(m,turn,{clutch:true,forward:true}).vz,0);
  tick(m,turn,{clutch:true,forward:true});
  assert.equal(turn.vx,S);
  assert.equal(turn.vz,-Math.ceil(plan.stride*(S/16)/3));
  tick(m,b);
  assert.equal(b.clutchActive,false);
});

test('an open uphill rim launches and grants the next crossing exactly one jump',()=>{
  const m=ramp(-32);
  const automatic=at(m,'ramp',128,64,2*S);
  tick(m,automatic,{clutch:true});
  assert.ok(automatic.lipJump && !automatic.flatLaunch);
  assert.equal(automatic.vy,-plan.leap+plan.gravity-S/2);
  const early=at(m,'ramp',126,64,2*S);
  tick(m,early,{clutch:true,jump:true});
  assert.ok(early.pendingLip && !early.lipJump);
  const b=JSON.parse(JSON.stringify(early));
  tick(m,b,{clutch:true});
  assert.ok(b.lipJump && !b.pendingLip);
  const vy=b.vy;
  tick(m,b,{clutch:true,jump:true});
  assert.equal(b.vy,vy-plan.leap+plan.gravity);
  assert.ok(!b.lipJump && !b.coyote);
  const spent=b.vy;
  tick(m,b,{clutch:true,jump:true});
  assert.equal(b.vy,spent+plan.gravity);
});

test('no renewal at the internal diagonal, on reversal or two ticks early',()=>{
  const m=ramp(-32);
  for(const x of [62,126,124]){
    const b=at(m,'ramp',x,64,2*S);
    tick(m,b,{clutch:true,jump:true});
    if(x===126)b.vx=-b.vx;
    tick(m,b,{clutch:true});
    assert.ok(!b.lipJump && !b.pendingLip);
    tick(m,b,{clutch:true});
    assert.ok(!b.lipJump);
  }
});

test('a lower overlapping deck, a gap and an archived replay earn no speed',()=>{
  const m=ramp();
  m.space.roundSolids.push(...ramp(32).space.roundSolids.map(f=>
    triangleCollider(f.vertices.map(([x,y,z])=>[x,y+80,z]))));
  const b=at(m,'ramp',40,64,S);
  tick(m,b,{clutch:true});
  assert.equal(b.vx,S);
  const gap=at(m,'ramp',128,64,2*S);
  tick(m,gap,{clutch:true});
  assert.ok(!gap.grounded && gap.flatLaunch);
  assert.equal(gap.vx,2*S);
  const old=at(map,...boards[0],0,S);
  tick(map,old,{clutch:true},gravyReplayPlan(14));
  assert.equal(old.vz,S);
});

test('a supported diagonal crossing spends one step and a wall spends none',()=>{
  const m=ramp(-32),b=at(m,'ramp',63,64,2*S);
  tick(m,b,{clutch:true});
  assert.equal(b.x,65*S);
  assert.ok(b.grounded && !b.lipJump);
  assert.equal(b.vx,2*S-S/2);
  const down=ramp(32),blocked=at(down,'ramp',40,64,S);
  down.space.solids=[{x:44,halfWidth:3,z:64,halfDepth:10,top:0,bottom:300}];
  tick(down,blocked,{clutch:true});
  assert.equal(blocked.x,40*S);
  assert.equal(blocked.vx,0);
});

test('airborne bodies ignore slopes and stationary bodies with brakes stay parked',()=>{
  for(const board of boards){
    const b=at(map,...board,0,-S);
    b.y-=2*S;
    b.grounded=false;
    tick(map,b,{clutch:true});
    assert.ok(!b.grounded);
    assert.equal(b.vz,-S);
    const stopped=at(map,...board);
    tick(map,stopped);
    assert.equal(stopped.vz,0);
  }
});

test('an admitted turn below existing rolling speed supplies no powered gain or brake',()=>{
  const m=ramp(),b=at(m,'ramp',20,64,4*S);
  for(let n=0;n<4;n++)tick(m,b,{clutch:true,right:true});
  assert.equal(b.motion.dirZ,0);
  for(let n=0;n<4;n++)tick(m,b,{clutch:true,right:true,forward:true});
  assert.ok(b.motion.steering && b.motion.dirZ<0);
  assert.deepEqual([b.vx,b.vz],[4*S,0]);
});

for(const mode of [1,2,3]){
  const program={...plan,handling:{...plan.handling,clutchMode:mode}};
  const roll=(m,b,input={})=>tick(m,b,{clutch:true,...input},program);
  test('Clutch '+mode+' powered admission, steering, coast, opposition and release',()=>{
    const m=ramp();
    const start=at(m,'ramp',40,64);
    for(let i=0;i<4;i++)roll(m,start,{right:true});
    assert.equal(start.vx>0,mode===1);
    if(mode!==1){
      roll(m,start,{right:true});
      for(let i=0;i<5;i++)assert.equal(tick(m,start,{},program).vx,0);
    }
    const b=at(m,'ramp',40,64,S);
    for(let i=0;i<3;i++)roll(m,b,{forward:true});
    assert.deepEqual([b.vx,b.vz],[S,0]);
    roll(m,b,{forward:true});
    assert.equal(b.vz<0,mode!==3);
    const speed=()=>Math.floor(Math.hypot(b.vx,b.vz));
    if(mode===1)assert.ok(speed()>S);
    else assert.equal(speed(),S);
    const carried=[b.vx,b.vz];
    roll(m,b);
    assert.deepEqual([b.vx,b.vz],carried);
    const opposite=at(m,'ramp',40,64,S);
    setPlateClutchForced(opposite,true);
    for(let i=0;i<4;i++){
      tick(m,opposite,{left:true},program);
      assert.ok(Math.hypot(opposite.vx,opposite.vz)>=S);
    }
    setPlateClutchForced(opposite,false);
    tick(m,opposite,{},program);
    assert.equal(opposite.clutchActive,false);
    const released=at(m,'ramp',40,64);
    for(let i=0;i<4;i++)tick(m,released,{right:true},program);
    assert.ok(released.vx>0);
  });
  test('Clutch '+mode+' one contact term from rest and one signed step in motion',()=>{
    for(const [i,board] of boards.entries()){
      const b=at(map,...board),{x,z}=b;
      roll(map,b);
      assert.ok(b.grounded);
      assert.deepEqual([b.vx,b.vz],[[12,-77],[67,-110]][i]);
      assert.deepEqual([b.x-x,b.z-z],[b.vx,b.vz]);
      const first=[b.vx,b.vz];
      roll(map,b);
      assert.deepEqual([b.x-x,b.z-z],first.map(n=>2*n));
      assert.deepEqual([b.vx,b.vz],[[14,-88],[84,-137]][i]);
      for(const sign of [-1,1]){
        const moving=at(map,...board,0,sign*S);
        roll(map,moving);
        assert.equal(moving.vz,sign*S-[588,877][i]);
      }
    }
  });
}

test('Exercise 21.1 | World → Engine tutorial → 6 → 21 → World',async()=>{
  const {EngineLessons}=await import('../tutorial-catalog.js');
  const {createTutorialMap,tutorialRoomAt}=await import('../plate/tutorial-rooms.js');
  const {createPlateGame}=await import('../plate/plate-runtime.js');
  const tutorial=createTutorialMap(EngineLessons),game=createPlateGame(null,{maps:[tutorial]});
  try{
    game.start({mode:'play'});
    const hub=game.getState().mapId;
    assert.equal(hub,'backup-strats');
    game.enterMap(tutorial.id);
    for(const [number,id] of [[6,'move-brake'],[21,'move-lip']]){
      const room=tutorial.tutorial.rooms[number-1];
      assert.equal(room.id,id);
      game.placeActor({x:room.x,y:room.y,z:room.z+26,lookX:0,lookZ:-1024},{arrival:true});
      game.step();
      const state=game.getState();
      assert.ok(state.actor.grounded);
      assert.equal(tutorialRoomAt(state.map,state.actor)?.id,id);
      console.log(number,id,room.x,room.y,room.z+26);
    }
    game.enterMap(hub);
    assert.equal(game.getState().mapId,hub);
  }finally{game.destroy?.();}
});

test('Exercise 21.1 | adjust MODE, BOARD and VZ to predict one coast tick',()=>{
  const mode=Number(process.env.MODE??2),i=['003','002'].indexOf(process.env.BOARD??'003');
  const vz=Number(process.env.VZ??4096);
  assert.ok([1,2,3].includes(mode) && i>=0 && [4096,-4096,0].includes(vz));
  const b=at(map,...boards[i],0,vz);
  tick(map,b,{clutch:true},{...plan,handling:{...plan.handling,clutchMode:mode}});
  const expected=vz?vz-[588,877][i]:[-77,-110][i];
  console.log({mode,board:boards[i][0],vz,expected,observed:b.vz});
  assert.equal(b.vz,expected);
});
