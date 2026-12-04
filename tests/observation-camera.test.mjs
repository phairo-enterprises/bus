import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {cabinetExhibit} from '../plate/cabinet-exhibit.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {RAT_MAPS} from '../plate/rat-maps.js';
import {createObservationCamera,createProofCourseCamera,pullBackToOverview} from '../plate/observation-camera.js';
import {createCameraViewState} from '../plate/plate-camera.js';
import {createCameraAim} from '../plate/camera-aim.js';
import {createVisionVolume} from '../plate/vision-volume.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const actor={x:80,y:-50,z:47,lookX:0,lookZ:1},radius=10000;
const centerOf=a=>new T.Vector3(a.x,16-a.y,a.z);

test('the proof course takes the arrows and parks a flown inspector through manual course flight',()=>{
  const courtyard={id:'backup-strats'},course={id:'world-proof-course',worldActivity:'course'};
  const savedModes=[],lensState=createCameraViewState('close',mode=>savedModes.push(mode));
  lensState.setZoom(.42);lensState.select('free');lensState.setZoom(2);
  let state={lensState,observer:createObservationCamera()};
  const travel=createProofCourseCamera(()=>({...state}),next=>{state=next;});
  const camera=new T.PerspectiveCamera(46),center=new T.Vector3();
  const position=()=>{
    state.observer.frame(camera,center,actor,1000,720,state.lensState.zoom,radius);
    return camera.position.toArray();
  };
  travel.selectMap(courtyard);
  position();state.observer.orbit(48,-17);state.observer.fly(1,0,0,.3);
  const parked=position();
  assert.equal(travel.selectMap(course),true);
  assert.equal(state.lensState.view,'follow');
  assert.equal(state.lensState.zoom,1);
  state.lensState.select('free');
  position();state.observer.fly(-1,1,0,.5);
  assert.equal(travel.selectMap(course),false);
  assert.equal(state.lensState.view,'free');
  assert.notDeepEqual(position(),parked);
  state.lensState.select('follow');
  assert.deepEqual(savedModes,['free']);
  assert.equal(travel.selectMap(courtyard),true);
  assert.equal(state.lensState.view,'free');
  assert.equal(state.lensState.zoom,2);
  assert.deepEqual(position(),parked);
  assert.equal(travel.takeReturnPose(courtyard.id),true);
  assert.equal(travel.takeReturnPose(courtyard.id),false);
  state.lensState.select('close');
  assert.equal(state.lensState.zoom,.42);
});

test('Rat Race takes player input through a cabinet and restores the parked courtyard camera',()=>{
  const savedModes=[];
  let state={observer:createObservationCamera(),lensState:createCameraViewState('close',mode=>savedModes.push(mode))};
  const travel=createProofCourseCamera(()=>({...state}),next=>{state=next;});
  const course=RAT_MAPS.find(map=>map.name==='Hard to Believe');
  const game=createPlateGame(null,{maps:RAT_MAPS,onChange:({map})=>travel.selectMap(map)});
  const courtyard=game.start({mode:'play'}),device=courtyard.devices.find(d=>d.id==='subgame-2');
  const eye=new T.PerspectiveCamera(46),center=new T.Vector3();
  const position=()=>{
    state.observer.frame(eye,center,courtyard.actor,1000,720,state.lensState.zoom,radius);
    return eye.position.toArray();
  };
  state.lensState.setZoom(.42);state.lensState.select('free');state.lensState.setZoom(2);
  position();state.observer.orbit(42,-13);state.observer.fly(1,0,0,.3);
  const parked=position();
  const chamber=cabinetExhibit(courtyard,{...device,id:'workshop-copy',targetId:device.id},2,course);
  assert.equal(game.enterExhibit(chamber),true);
  assert.equal(state.lensState.view,'follow');
  assert.equal(state.lensState.zoom,1);
  state.lensState.select('free');state.observer.orbit(-30,55);
  assert.equal(game.enterMap(course.id),true);
  assert.equal(state.lensState.view,'follow');
  const start=game.getState().actor.x;
  game.press('right');for(let i=0;i<24;i++)game.step();game.press('right',false);
  assert.ok(game.getState().actor.x>start);
  state.lensState.select('wide');state.lensState.setZoom(.7);
  assert.equal(game.enterMap(course.next),true);
  assert.equal(state.lensState.view,'wide');
  assert.equal(state.lensState.zoom,.7);
  state.lensState.select('free');state.observer.orbit(42,27);
  assert.equal(travel.selectMap(game.getState().map),false);
  assert.equal(state.lensState.view,'free');
  assert.equal(game.enterMap(courtyard.mapId),true);
  assert.equal(state.lensState.zoom,2);assert.equal(state.lensState.view,'free');
  assert.deepEqual(position(),parked);
  assert.deepEqual(savedModes,['free']);
  assert.equal(travel.takeReturnPose(courtyard.mapId),true);
  assert.equal(travel.takeReturnPose(courtyard.mapId),false);
  state.lensState.select('close');assert.equal(state.lensState.zoom,.42);
  game.destroy();
});

test('canceling a Rat Race cabinet or entering the race directly preserves the outer camera',()=>{
  let state={observer:createObservationCamera(),lensState:createCameraViewState('free')};
  const travel=createProofCourseCamera(()=>({...state}),next=>{state=next;});
  const courtyard=createPlateGame(null).start({mode:'play'});
  const [course]=RAT_MAPS;
  const device=courtyard.devices.find(d=>d.id==='subgame-2');
  const chamber=cabinetExhibit(courtyard,device,2,course);
  travel.selectMap(courtyard.map);
  state.lensState.setZoom(2);
  const outer=state;
  for(const destination of [chamber,course]){
    assert.equal(travel.selectMap(destination),true);
    assert.notEqual(state.observer,outer.observer);
    assert.equal(state.lensState.view,'follow');
    assert.equal(travel.selectMap(courtyard.map),true);
    assert.equal(state.observer,outer.observer);
    assert.equal(state.lensState,outer.lensState);
    assert.equal(travel.takeReturnPose(courtyard.mapId),true);
  }
  for(const destination of [undefined,{campaign:'Subgame Zero'}]){
    assert.equal(travel.selectMap(cabinetExhibit(courtyard,device,2,destination)),false);
    assert.equal(state.lensState.view,'free');assert.equal(travel.active,false);
    travel.selectMap(courtyard.map);
  }
});

test('the free overview contains the wall and hologram through orbit and the deepest follow zoom fits both',()=>{
  const wall=createVisionVolume(T);wall.update(actor,{});
  for(const [w,h] of [[390,844],[1000,720],[844,390]])for(const ratio of [.16,1,3.4]){
    const camera=new T.PerspectiveCamera(46,w/h,1,1e7),center=centerOf(actor),aim=createCameraAim(T,camera);
    const rig=createObservationCamera();
    const positions=[...wall.vertices];
    for(const x of [-.48,.48])for(const y of [-.39,.49])for(const z of [-.54,0])positions.push(
      new T.Vector3(x*ratio*radius,(-.06+y*.27*ratio)*radius,(-.02+z*ratio)*radius).add(center));
    function inside(){
      camera.updateMatrixWorld();
      for(const p of positions){const q=p.clone().project(camera);assert.ok(Math.abs(q.x)<1 && Math.abs(q.y)<1 && q.z<1);}
    }
    for(const [dx,dy] of [[0,0],[295,-375],[98,132],[-393,486]]){
      rig.orbit(dx,dy);
      aim(center,rig.frame(camera,center,actor,w,h,1,radius,ratio));inside();
    }
    for(const angle of [-1.4,-.3,.6,2]){
      camera.position.set(center.x+110,center.y+175*Math.sin(angle),center.z+175*Math.cos(angle));
      aim(center,Math.atan2(110,175*Math.cos(angle)));
      pullBackToOverview(camera,center,2**-20,w/h,radius,actor,ratio);inside();
    }
  }
});

test('observer flight leaves the avatar untouched and later body translation and rotation carry the optical frame',()=>{
  const rig=createObservationCamera(),camera=new T.PerspectiveCamera(46),center=new T.Vector3(),original={...actor};
  const frame=a=>rig.frame(camera,center,a,1000,720,1,radius);
  frame(actor);const opening=camera.position.clone();
  rig.orbit(19,-26);rig.pan(-50,20);rig.fly(1,0,1,.35);frame(actor);
  assert.deepEqual(actor,original);
  assert.ok(camera.position.distanceTo(opening)>100);
  const relative=camera.position.clone().sub(centerOf(actor)),target=center.clone().sub(centerOf(actor));
  const moved={...actor,x:163,y:9,z:-450,lookX:1,lookZ:0};
  frame(moved);
  const quarter=new T.Matrix4().makeRotationY(Math.PI/2);
  assert.ok(camera.position.distanceTo(relative.applyMatrix4(quarter).add(centerOf(moved)))<1e-8);
  assert.ok(center.distanceTo(target.applyMatrix4(quarter).add(centerOf(moved)))<1e-8);
  rig.reset();frame(actor);assert.ok(camera.position.distanceTo(opening)<1e-8);
});

test('the low follow anchor stays fixed while the unfolded portrait descends after scale parity',()=>{
  const camera=new T.PerspectiveCamera(46,1100/760,1,1e8),anchor=new T.Vector3();
  const angle=.38,wall=26100,body={...actor,lookZ:-1};
  const back=new T.Vector3(0,Math.sin(angle),Math.cos(angle)),up=new T.Vector3(0,Math.cos(angle),-Math.sin(angle));
  const tan=Math.tan(camera.fov*Math.PI/360),start=back.clone().multiplyScalar(350);
  // The returned-upright WebGL view puts the play anchor at y=554 of 760.
  start.addScaledVector(up,350*tan*(2*554/760-1));
  for(const ratio of [.35,1,2.5]){
    let previousY=0;
    for(const zoom of [.25,.2,.14,.09,.07,.05,.035,.02,.012,.008,.005,.001]){
      camera.position.copy(start);camera.lookAt(start.clone().sub(back));
      const t=pullBackToOverview(camera,anchor,zoom,camera.aspect,wall,body,ratio);
      if(t>1)break; // Beyond the complete overview, the map takes over magnification.
      camera.updateMatrixWorld();
      const range=(7*29+(.27*wall-7*29)*t)*ratio;
      const portrait=new T.Vector3(0,-t*.06*wall,t*(range+.02*wall)).project(camera);
      const y=380*(1-portrait.y);
      assert.ok(Math.abs(380*(1-anchor.clone().project(camera).y)-554)<1e-7);
      assert.ok(y>=previousY-1e-8 && y<760,`portrait ${previousY} → ${y} at zoom ${zoom}`);
      previousY=y;
    }
    assert.ok(previousY>555);
  }
});

test('follow zoom reaches the eye and map coverage keeps increasing beyond a readable overview',()=>{
  const camera=new T.PerspectiveCamera(46,16/9,1,1e6),center=centerOf(actor);
  const aim=createCameraAim(T,camera),start=new T.Vector3(400,190,360);
  function sample(zoom){
    camera.position.copy(center).add(start);aim(center,Math.atan2(start.x,start.z));
    return pullBackToOverview(camera,center,zoom,16/9,radius,actor);
  }
  const eye=center; // The physical eye and the avatar's visibility origin coincide.
  sample(4.999);assert.ok(camera.position.distanceTo(eye)>0 && camera.position.distanceTo(eye)<.1);
  sample(5);assert.ok(camera.position.distanceTo(eye)<1e-10);
  const far=sample(2**-17),finalEye=camera.position.clone(),farther=sample(2**-18);
  assert.ok(far>4);
  assert.equal(farther,far*2);
  assert.ok(finalEye.distanceTo(camera.position)<1e-8);
});

test('turning and inverting a follow camera never advances or reverses its map zoom state',()=>{
  const width=1363,height=936,aspect=width/height;
  const body={x:0,y:0,z:0,lookX:0,lookZ:-1};
  const anchor=centerOf(body),wall=57448.74;
  const camera=new T.PerspectiveCamera(52,aspect,1,1e8),aim=createCameraAim(T,camera);
  for(const renderer of ['canvas','webgl']){
    const canvas=renderer==='canvas',arm=canvas?325:376;
    camera.fov=canvas?52:46;
    camera.updateProjectionMatrix();
    function sample(zoom,yaw,pitch){
      const back=new T.Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
      const target=anchor.clone();
      target.y+=canvas?15:44;
      if(!canvas)target.add(new T.Vector3(-64*Math.sin(yaw),0,-64*Math.cos(yaw)));
      camera.position.copy(target).addScaledVector(back,arm);
      aim(target,yaw);
      return pullBackToOverview(camera,anchor,zoom,aspect,wall,body,1,arm);
    }
    const zooms=[.250001,.25,.249999,.015,.004,.002,.001,2**-18];
    const expected=zooms.map(z=>sample(z,0,.33));
    assert.equal(expected[1],0);
    assert.ok(expected[2]>=0 && expected[2]<1e-5);
    assert.ok(expected.some(v=>v>0 && v<1) && expected.some(v=>v>=4));
    const angles=[[Math.PI/2,.33],[Math.PI,.33],[Math.PI,2.5],[Math.PI,-1.6],[0,.33]];
    for(const [yaw,pitch] of angles)for(const i of [...zooms.keys()].reverse()){
      assert.equal(sample(zooms[i],yaw,pitch),expected[i],renderer+' zoom '+zooms[i]);
    }
  }
});
