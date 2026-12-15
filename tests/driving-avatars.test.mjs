import test from 'node:test';
import assert from 'node:assert/strict';
import {createCameraViewState} from '../plate/plate-camera.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {forEachDrivingBody,createCarVisit,createDrivingAvatars,createCarDirector,cockpitSeatHeight,drivingLens,besideCar,followDrivingTarget} from '../plate/driving-avatars.js';
import {createCanvasEyeOcclusion} from '../plate/canvas-eye-occlusion.js';
import {clearCameraSight,cinematicFov} from '../plate/cinematic-camera.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createVisionVolume} from '../plate/vision-volume.js';
import {createRequire} from 'node:module';
const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
import {PLATE_DEVICES} from '../plate/plate-runtime.js';

const input=(tMs,forward=0,right=0,up=0,segment=0)=>({trip:'3'.repeat(32),segment,
  sample:{tMs,xMm:forward,yMm:right,zMm:up,yawMrad:0}});
const positions=({x,y,z})=>[x,y,z];
test('a measured World car leaves the avatar, movement, identity and cabinet interactions intact',t=>{
  let cabinet;
  const game=createPlateGame(null,{onDevice:d=>{cabinet=d.id;},drivingPreferences:{manual:false}});
  t.after(()=>game.destroy());
  const spawn=game.start({mode:'play'}).actor;
  const view=()=>game.driving.view(game.getState());
  assert.equal(view().drivingBodies,undefined);
  game.acceptVehicleInput(input(100));
  const first=game.driving.pose;
  assert.notDeepEqual(positions(first),positions(spawn));
  game.acceptVehicleInput(input(600,3000,1000,500));
  const expected=[first.x+29,first.y-14.5,first.z-87];
  assert.deepEqual(positions(game.driving.pose),expected);
  const local=game.getState();
  assert.equal(game.driving.view(local).actor,local.actor);
  assert.equal(game.driving.manual,true);
  assert.equal(game.driving.camera,null);
  assert.equal(view().drivingBodies.car.id,'local-comma-car');
  assert.equal(view().drivingBodies.car.kind,'vehicle');
  assert.equal(view().drivingBodies.manual.name,spawn.name);
  assert.equal(game.driving.selectCamera('director'),true);
  assert.equal(drivingLens(view(),{}).target,game.driving.pose);
  game.press('right');game.step(24);game.clearInput();
  const walked=game.getState().actor;
  assert.notDeepEqual(positions(walked),positions(spawn));
  assert.deepEqual(positions(game.driving.pose),expected);
  game.acceptVehicleInput(input(800,4000,-2000,200));
  assert.deepEqual(positions(view().actor),positions(walked));
  assert.notDeepEqual(positions(view().drivingBodies.car),expected);
  game.driving.selectCamera(null);
  assert.deepEqual(positions(view().actor),positions(walked));
  const nearest=PLATE_DEVICES.find(d=>d.id==='subgame-0');
  game.selectDevice(nearest.id,true);
  assert.equal(game.interact(nearest.id),true);assert.equal(cabinet,nearest.id);
  game.driving.configure({car:false});
  assert.equal(game.acceptVehicleInput(input(1100,100000)),false);
  assert.equal(view().drivingBodies,undefined);
  assert.equal(game.driving.pose,null);
  game.driving.configure({car:true});
  assert.equal(game.driving.pose,null);
  game.acceptVehicleInput(input(1300,110000));
  const reconnected=game.driving.pose;
  game.acceptVehicleInput(input(1350,111000));
  assert.equal(game.driving.pose.z,reconnected.z-29);
});

test('live detail is discretionary; stale data, duplicates and an older segment cannot move or revive the vehicle',()=>{
  const game=createPlateGame(null);game.start({mode:'play'});
  const cohort={peers:[{id:'real-guest'}],...game.getState()};
  const detail={...input(100),preview:{lanes:[],path:[[0,0,0],[1,0,0]]}};
  assert.equal(game.acceptVehicleInput(detail),true);
  assert.equal(game.driving.view(cohort).peers,cohort.peers);
  assert.equal(game.driving.view(cohort).commaRoad,null);
  game.driving.configure({details:true});
  game.acceptVehicleInput({...detail,...input(120,50)});
  assert.ok(game.driving.view(cohort).commaRoad);
  game.driving.markStale();
  assert.equal(game.driving.selectCamera('director'),false);
  assert.equal(game.driving.view(cohort).commaRoad,null);
  assert.equal(game.acceptVehicleInput(input(120,99999)),false);
  const last=positions(game.driving.pose);
  game.acceptVehicleInput(input(3000,0,0,0,1));
  assert.deepEqual(positions(game.driving.pose),last);
  assert.equal(game.acceptVehicleInput(input(9000,20000,0,0,0)),false);
  const other={...cohort,mapId:'subgame-0'};
  assert.equal(game.driving.view(other),other);
  game.destroy();
});

function registered(t,options={}){
  const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld,...options});
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  const visit=createCarVisit(game,({map})=>!options.externalDriver?.(map));
  return Object.assign(game,{visitCar:visit.visit,canBoardCar:visit.canBoard});
}

test('a connected parked body shares the World with the resident before any observation',t=>{
  const game=registered(t),d=game.driving,initial=game.getState();
  assert.equal(d.park(initial),true);
  const parked=d.pose,point=positions(parked),revision=d.revision;
  assert.equal(d.fresh,false);assert.equal(d.available,true);assert.equal(d.reading,null);
  assert.equal(parked.grounded,true);assert.equal(parked.id,'local-comma-car');
  assert.notDeepEqual(point,positions(initial.actor));
  for(const key of ['lookX','lookZ','facing','trip','tMs','yawMrad','telemetry','cabin'])assert.equal(key in parked,false);
  assert.ok(d.park(initial));assert.equal(d.revision,revision);
  for(const mode of ['director','follow',null]){
    assert.equal(d.selectCamera(mode),true);
    const state=d.view(game.getState()),visible=[];
    assert.equal(state.drivingBodies.manual,state.actor);
    assert.deepEqual(positions(state.actor),positions(initial.actor));
    assert.equal(state.commaRoad,null);
    forEachDrivingBody(state,false,p=>visible.push(p));
    assert.deepEqual(visible,[parked]);
    assert.equal(drivingLens(state,{})?.target,mode?parked:undefined);
  }
  assert.equal(game.visitCar('teleport'),true);assert.equal(game.canBoardCar(),true);
  const manual=game.getState().actor;
  assert.equal(game.visitCar('ride'),true);
  const passenger=d.view(game.getState()).actor;
  assert.deepEqual(positions(passenger),[parked.x,parked.y-cockpitSeatHeight,parked.z]);
  assert.equal(passenger.lookX,manual.lookX);assert.equal(passenger.lookZ,manual.lookZ);
  assert.deepEqual(positions(game.getState().actor),positions(manual));
  assert.equal(d.accept(input(100,910,62,30),manual),true);
  assert.equal(d.fresh,true);assert.deepEqual(positions(d.pose),point);
  assert.equal(d.accept(input(200,1910,62,30),manual),true);
  assert.equal(d.pose.id,parked.id);assert.equal(d.pose.z,parked.z-29);
  assert.equal(d.park(initial),false);assert.equal(game.visitCar('dismount'),true);
  d.markStale();assert.equal(d.available,false);assert.equal(d.fresh,false);
  assert.equal(game.visitCar('ride'),false);assert.equal(game.visitCar('teleport'),false);
  d.configure({car:false});assert.equal(d.pose,null);assert.equal(d.park(initial),false);
});

test('losing authorization before a measurement withdraws the parked body without moving the player',t=>{
  const game=registered(t),d=game.driving;
  for(const seat of [false,true]){
    assert.equal(d.park(game.getState()),true);
    assert.equal(d.selectCamera('director'),true);
    if(seat){
      assert.equal(game.visitCar('teleport'),true);
      assert.equal(game.visitCar('ride'),true);
    }
    const before=game.getState(),resident=positions(before.actor);
    assert.ok(d.view(before).drivingBodies.car);
    d.markStale();
    assert.equal(d.pose,null);assert.equal(d.camera,null);assert.equal(d.mounted,false);
    assert.equal(d.view(game.getState()).drivingBodies,undefined);
    assert.equal(d.view(game.getState()).actor.name,before.actor.name);
    assert.deepEqual(positions(game.getState().actor),resident);
    assert.equal(game.visitCar('ride'),false);
    assert.equal(game.visitCar('teleport'),false);
  }
  assert.ok(d.park(game.getState()));
  assert.equal(d.accept(input(200),game.getState().actor),true);
  const measured=d.pose;
  d.markStale();
  assert.equal(d.pose,measured);assert.equal(d.available,false);
});

test('the mounted renderer lends its actual zoom stop to both car lenses, then resumes the avatar stop',t=>{
  const game=registered(t),d=game.driving,s=game.getState();
  const actor=structuredClone(s.actor),prefs=d.preferences();
  const camera=createCameraViewState('close',assert.fail);
  camera.setZoom(.74);
  d.bindCamera(()=>camera);
  assert.equal(d.park(s),true);
  assert.equal(d.selectCamera('follow'),true);
  assert.equal(camera.view,'follow');
  assert.equal(drivingLens(d.view(s),{}).zoom,.74);
  camera.setZoom(1.61);
  assert.equal(d.cameraZoom,1.61);
  d.selectCamera('director');assert.equal(camera.view,'director');
  assert.equal(drivingLens(d.view(s),{}).zoom,1.61);
  d.zoomCamera(2);assert.equal(camera.zoom,2);
  d.selectCamera('follow');assert.equal(camera.zoom,2);
  d.selectCamera(null);
  assert.equal(camera.view,'close');assert.equal(camera.zoom,.74);
  assert.equal(camera.vehicle,undefined);
  d.selectCamera('director');camera.setZoom(.25);d.markStale();
  assert.equal(d.pose,null);assert.equal(camera.view,'close');assert.equal(camera.zoom,.74);
  assert.deepEqual(d.preferences(),prefs);assert.deepEqual(s.actor,actor);
});

test('follow uses the measured heading and independent orbit and zoom without steering the player or the car',t=>{
  const game=registered(t),d=game.driving,prior=d.preferences();
  const initial=game.getState(),person=structuredClone(initial.actor);
  const lens=()=>drivingLens(d.view(game.getState()),{});
  assert.equal(d.park(initial),true);
  assert.equal(d.selectCamera('follow'),true);
  assert.ok(Number.isFinite(lens().yaw));
  assert.equal('lookX' in d.pose,false);
  const next=input(10);next.sample.yawMrad=1571;
  d.accept(next,initial.actor);
  assert.equal(lens().yaw,-1.571);
  assert.equal(lens().zoom,1);
  const point=structuredClone(d.pose);
  assert.equal(d.orbitCamera(25,-10),true);
  d.zoomCamera(1.25);
  assert.equal(lens().yaw,-1.571-.2);
  assert.equal(lens().pitch,-.06);
  assert.equal(lens().zoom,1.25);
  assert.deepEqual(d.pose,point);
  const turn=input(60,500,800);turn.sample.yawMrad=-2830;
  d.accept(turn,initial.actor);
  assert.equal(lens().yaw,2.83-.2);
  assert.equal(lens().zoom,1.25);
  assert.equal(lens().pitch,-.06);
  d.markStale();
  assert.equal(lens().yaw,2.83-.2);
  assert.equal(d.selectCamera('director'),true);
  assert.equal(lens().zoom,1);assert.equal(lens().yaw,0);
  d.orbitCamera(50,10);d.zoomCamera(2);
  assert.equal(lens().yaw,-.4);assert.equal(lens().pitch,.06);assert.equal(lens().zoom,2);
  d.selectCamera(null);
  assert.equal(d.orbitCamera(15,40),false);assert.equal(d.zoomCamera(3),false);
  assert.equal(lens(),null);
  assert.deepEqual(game.getState().actor,person);
  assert.deepEqual(d.preferences(),prior);
  assert.equal(next.sample.yawMrad,1571);
});

test('normal registered Start preserves movement and avatar visibility origin in both car lenses',t=>{
  const game=registered(t),control=registered(t),d=game.driving;
  const before=game.getState();
  assert.equal(before.map.worldFoundation,true);
  game.acceptVehicleInput(input(0));
  game.acceptVehicleInput(input(250,1000,800));
  const volume=createVisionVolume(T),camera=new T.PerspectiveCamera(),center=new T.Vector3();
  for(const mode of ['director','follow',null]){
    d.selectCamera(mode);
    for(const g of [game,control]){g.press('right');g.step(25);g.clearInput();}
    const raw=game.getState(),s=d.view(raw);
    assert.deepEqual(raw.actor,control.getState().actor);
    assert.equal(s.actor,raw.actor);
    assert.equal(s.arrival,raw.arrival);
    assert.ok(!raw.drivingBodies && !raw.commaRoad);
    const lens=drivingLens(s,{});
    for(const key of ['scoped','newsroomExpanded','program','opticalEye']){
      assert.equal(drivingLens(s,{[key]:true}),null);
    }
    if(mode)assert.equal(lens.target,d.pose);
    else assert.equal(lens,null);
    volume.update(s.actor,s.map);
    assert.deepEqual(volume.origin.toArray(),[s.actor.x,16-s.actor.y,s.actor.z]);
    // The point immediately behind the player remains obscured regardless of the car lens.
    const behind=volume.origin.clone().addScaledVector(volume.planes[0].normal,-80);
    assert.equal(volume.containsField(behind),false);
    center.set(s.actor.x,-s.actor.y,s.actor.z);
    camera.position.copy(center).add(new T.Vector3(10,20,30));
    followDrivingTarget(lens,camera,center,s.actor);
    const target=mode==='follow'?d.pose:s.actor;
    assert.deepEqual(center.toArray(),[target.x,-target.y,target.z]);
    assert.deepEqual(camera.position.clone().sub(center).toArray(),[10,20,30]);
  }
  assert.notEqual(game.getState().actor.x,before.actor.x);
});

test('a wall masks the moving car side until the resident crosses or boards, even in a clear cinematic shot',()=>{
  const floor={id:'deck',minX:-640,maxX:640,minZ:-640,maxZ:640,floor:0,thickness:12};
  const wall={x:0,z:-42,halfWidth:160,halfDepth:1,top:-100,bottom:0};
  const map={id:'backup-strats',spawn:[0,0],space:{radius:16,plates:[floor],solids:[wall]}};
  for(const aspect of [390/844,16/9,844/390]){
    const actor={id:'resident',lookX:0,lookZ:-1024,x:0,y:0,z:0,grounded:true};
    const state={mode:'play',mapId:map.id,map,actor};
    const d=createDrivingAvatars(),volume=createVisionVolume(T),depth=createCanvasEyeOcclusion();
    const director=createCarDirector(),camera=new T.PerspectiveCamera(cinematicFov(aspect),aspect,1,4000);
    const center=new T.Vector3(),corner=(x,y)=>({x,y,z:wall.z});
    for(let n=0;n<=6;n++){
      d.accept(input(n*250,n*460,n*15),actor);
      d.selectCamera('director');
      if(n===4)actor.z=-75;
      if(n===5)d.setMounted(true);
      if(n===6)d.setMounted(false);
      const frame=d.view(state),lens=drivingLens(frame,{}),car=lens.target;
      const shot=director(lens,camera,center,map,aspect);
      camera.lookAt(center);camera.updateMatrixWorld(true);
      const seat=new T.Vector3(car.x,cockpitSeatHeight-car.y,car.z).project(camera);
      assert.ok(Math.hypot(seat.x,seat.y)<1e-9);
      const position=new T.Vector3(car.x,16-car.y,car.z).project(camera);
      assert.ok(position.toArray().every(v=>Math.abs(v)<1));
      assert.ok(clearCameraSight(map,shot.eye,{x:car.x,y:car.y-16,z:car.z}));
      volume.update(frame.actor,map);
      const {x,y,z}=volume.origin;
      assert.deepEqual([x,y,z],n===5?[car.x,16+cockpitSeatHeight-car.y,car.z]:[0,16,actor.z]);
      // Sample a panel past the car, inside the forward field even while
      // the avatar stays behind the wall. Test real face depth, not yaw.
      const side={x:car.x,y:car.y-16,z:car.z-25};
      assert.equal(volume.containsField(new T.Vector3(side.x,-side.y,side.z)),true);
      assert.equal(clearCameraSight(map,{x,y:-y,z},side),n>=4);
      depth.reset(x,y,z);
      depth.add(corner(-160,0),corner(-160,100),corner(160,100),2,false,corner(160,0),volume.environment.near);
      const point=dx=>({wx:side.x+dx,wy:-side.y,wz:side.z});
      assert.deepEqual(depth.blockers(point(-2),point(2)),n<4?null:[]);
    }
  }
});

test('temporary car framing preserves the Demo runner, pending route, resident and shot',t=>{
  const game=registered(t),d=game.driving,resident=game.getState();
  const bot=Object.freeze({id:'demo-cedar',x:-200,y:0,z:900,queued:['turn','next']});
  const shot=Object.freeze({id:'demo/rows'});
  const demo=Object.freeze({...resident,mode:'demo',actor:bot,peers:[{id:'other'}],demoCamera:{shot}});
  d.accept(input(1),resident.actor);
  assert.equal(d.presentDemo(demo,resident),demo);
  for(const mode of ['director','follow']){
    d.selectCamera(mode);
    const frame=d.presentDemo(demo,resident);
    assert.equal(frame.actor,resident.actor);
    assert.equal(frame.demoCamera,undefined);
    assert.equal(frame.peers[0],bot);
    assert.equal(drivingLens(frame,{}).target,d.pose);
    assert.equal(d.mounted,false);
    assert.deepEqual(game.getState().actor,resident.actor);
    assert.equal(demo.demoCamera.shot,shot);
  }
  d.selectCamera(null);
  assert.equal(d.presentDemo(demo,resident),demo);
  assert.deepEqual(demo.actor.queued,['turn','next']);
});

test('explicit approach and ride on native terrain preserve the seat, then return the grounded player',t=>{
  const game=registered(t),d=game.driving;
  const view=()=>d.view(game.getState()),original=game.getState();
  assert.equal(game.visitCar('ride'),false);
  game.acceptVehicleInput(input(1));game.acceptVehicleInput(input(251,1100));
  assert.equal(game.canBoardCar(),false);
  assert.equal(game.visitCar('ride'),false);
  assert.deepEqual(view().actor,original.actor);
  assert.equal(game.visitCar('teleport'),true);
  assert.equal(view().actor.grounded,true);
  assert.notDeepEqual(positions(view().actor),positions(d.pose));
  assert.equal(game.visitCar('ride'),true);
  assert.equal(game.visitCar('teleport'),false);
  const parked=game.getState().actor;
  const next=input(501,1400,240,90);next.sample.yawMrad=1280;
  assert.ok(game.acceptVehicleInput(next));
  const pose=d.pose;
  assert.ok(Math.abs(Math.atan2(pose.lookX,-pose.lookZ)-1.28)<.001);
  game.press('right');game.step(15);game.clearInput();
  assert.equal(d.pose,pose);
  assert.deepEqual(positions(game.getState().actor),positions(parked));
  const seat=view();
  assert.equal(seat.actor.name,original.actor.name);
  assert.notEqual(seat.actor,pose);
  assert.equal(seat.actor.vehicle,undefined);
  assert.deepEqual(positions(seat.actor),[pose.x,pose.y-cockpitSeatHeight,pose.z]);
  assert.equal(seat.actor.lookX,pose.lookX);
  const eye=createVisionVolume(T);
  eye.update(seat.actor,seat.map);
  assert.deepEqual(eye.origin.toArray(),[pose.x,16+cockpitSeatHeight-pose.y,pose.z]);
  assert.equal(game.visitCar('dismount'),true);
  const landed=view().actor;
  assert.equal(landed.grounded,true);assert.equal(landed.inVoid,false);
  assert.equal(d.mounted,false);assert.equal(d.camera,null);
  assert.notDeepEqual(positions(landed),positions(pose));
  game.acceptVehicleInput(input(751,2700));
  assert.deepEqual(positions(view().actor),positions(landed));
  game.press('left');game.step(26);
  assert.notDeepEqual(positions(view().actor),positions(landed));
});

test('stale or unavailable support never invents movement or strands a passenger',t=>{
  const game=registered(t),d=game.driving;
  game.acceptVehicleInput(input(1));
  const parked=game.getState().actor;
  assert.ok(game.visitCar('ride'));
  game.acceptVehicleInput(input(550,500000));
  const held=d.view(game.getState()).actor;
  d.markStale();
  game.step(32);
  assert.deepEqual(d.view(game.getState()).actor,held);
  assert.equal(game.visitCar('dismount'),true);
  assert.deepEqual(positions(game.getState().actor),positions(parked));
  assert.equal(game.visitCar('teleport'),false);
  assert.equal(game.visitCar('ride'),false);
  game.acceptVehicleInput(input(800,500500));
  assert.equal(game.visitCar('teleport'),false);
  assert.deepEqual(positions(game.getState().actor),positions(parked));
  assert.equal(besideCar({space:{radius:16,plates:[],solids:[],roundSolids:[]}},d.pose),null);
});

test('a car visit never moves a remote seat or an unrelated avatar',t=>{
  const game=registered(t,{externalDriver:()=>true}),d=game.driving;
  const local=game.getState();
  game.acceptVehicleInput(input(0));
  assert.equal(game.visitCar('ride'),false);
  assert.equal(game.visitCar('teleport'),false);
  assert.equal(d.selectCamera('director'),true);
  assert.equal(d.view(local).actor,local.actor);
  assert.deepEqual(game.getState().actor,local.actor);
  assert.equal(d.selectCamera('unknown'),false);
  d.configure({car:false});
  assert.equal(d.view(local),local);
  assert.equal(d.camera,null);
});

test('the measured car uses a single World sphere, with no duplicate resident or separate vehicle mesh',()=>{
  const actor={x:0,y:0,z:0,lookX:0,lookZ:-1024};
  const state={mapId:'backup-strats',map:{},mode:'play',actor};
  const d=createDrivingAvatars();
  const rendered=(firstPerson=false)=>{
    const bodies=[];
    forEachDrivingBody(d.view(state),firstPerson,pose=>bodies.push(pose));
    return bodies;
  };
  assert.deepEqual(rendered(),[]);
  for(const details of [false,true]){
    d.configure({details});
    assert.ok(d.accept({...input(details?251:1),preview:{lanes:[]}},actor));
    const car=d.pose;
    assert.equal(car.vehicle,undefined);
    assert.equal(d.view(state).actor,actor);
    assert.deepEqual(rendered(),[car]);
    assert.deepEqual(rendered(true),[car]);
    assert.ok(d.setMounted(true));
    assert.deepEqual(rendered(),[car]);
    assert.deepEqual(rendered(true),[]);
    assert.ok(d.setMounted(false));
    d.markStale();
    assert.deepEqual(rendered(),[car]);
  }
  d.configure({car:false});
  assert.deepEqual(rendered(),[]);
});
