import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {surveyedTerrain} from '../plate/recovered-terrain.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {cabinetScreenFrame} from '../plate/cabinet-shell.js';
import {avatarCrownHeight} from '../plate/plate-camera.js';
import {openRatLens} from '../plate/rat-course/cabinet.js';
import {projector,paintLight,relief} from '../plate/rat-course/hologram.js';
import {mountRatTerrain} from '../plate/rat-course/terrain-mesh.js';
import {practiceGround} from '../plate/rat-course/ground.js';
import {practiceRace} from '../plate/rat-course/race.js';
import {julyId} from '../plate/rat-course/july.js';
import {julyDemo} from '../plate/rat-course/july-demo.js';
import {julyVectors,staggerVectors} from '../plate/rat-course/july-vectors.js';
import {PLATE_HZ,PLATE_SCALE} from '../plate/plate-movement.js';
import {routes} from './jungle-practice-inputs.mjs';
import {controlsAt} from '../plate/rat-course/field.js';
import {drawProjection} from '../plate/rat-course/projection.js';
import {mountRegisteredSurvey} from '../plate/survey-stage.js';
const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const equal=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' ≠ '+b);
function prepare(deviceId){
 const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld,onDevice:()=>{}});
 game.start({mode:'play'});game.setRatRaceActive(true);game.selectDevice(deviceId);
 if(deviceId==='drive-rat-race')game.interact(deviceId);
 const lens=openRatLens(game.getState(),deviceId);
 const state=lens.view(),s=lens.display(game.getState());
 const scene=new T.Scene(),screen=projector(T,scene);
 function eye(w,h,fov){
  const cam=new T.PerspectiveCamera(fov,w/h,1,18000);
  const {actor:a,demoCamera:c}=s;
  cam.position.set(a.x,avatarCrownHeight-a.y,a.z);
  const r=c.yaw+Math.PI,t=Math.cos(c.pitch);
  cam.lookAt(a.x+Math.sin(r)*t*60,cam.position.y-Math.sin(c.pitch)*60,a.z+Math.cos(r)*t*60);
  return cam;
 }
 return {game,lens,state,scene,screen,eye};
}
const context=()=>new Proxy({images:0,drawImage(){this.images++;}},{get(obj,k){
 if(k in obj)return obj[k];
 if(k==='canvas')return undefined;
 return (...a)=>{for(const v of a)if(typeof v==='number')assert(Number.isFinite(v));};
}});
test('the projector stays on the eye-to-cabinet line, fits three aspects and shares projected taps with the software view',()=>{
 for(const id of ['drive-rat-race','subgame-2']){
  const {game,lens,state,screen,scene,eye}=prepare(id),{pane}=state;
  assert.deepEqual(pane,cabinetScreenFrame(lens.device));
  const source={frame:1,image:{width:912,height:666}};
  const ctx=context();
  for(const [w,h,f]of [[1366,768,46],[390,844,58],[1024,768,52]]){
   const camera=eye(w,h,f),entry=screen.refresh(camera,state,source);
   const soft=paintLight(T,ctx,camera,w,h,state,source);
   assert.equal(screen.device,id);assert.equal(scene.children.length,1);
   assert(entry.x>.04&&entry.right<.96&&entry.y>.09&&entry.base<.91);
   equal(entry.width/entry.height,912/666);
   const a=camera.position.distanceTo(entry.center),b=camera.position.distanceTo(new T.Vector3(pane.x,pane.y,pane.z));
   assert(Math.abs(a/b-.68)<1e-4);assert.equal(screen.hit(.01,.01),null);
   drawProjection(ctx,state.model,state,912,666);
   const buttons=[{x:.1,y:.2},{x:.5,y:.5},{x:.9,y:.89}];
   for(const button of buttons){
    const x=entry.x+(entry.right-entry.x)*button.x,y=entry.y+(entry.base-entry.y)*button.y;
    for(const click of [screen.hit(x,y),soft.hit(x*w,y*h)]){
     equal(button.x,click.u);equal(button.y,click.v);
    }
   }
   assert(screen.group.children[2].geometry.attributes.position.count>0);
  }
  assert.equal(ctx.images,3);
  lens.focus();const p=lens.view(),layers=relief(p.model,p);
  assert.equal(p.model.geometry.registration,julyId);
  assert(layers.length>0);
  assert(layers.every(f=>p.model.geometry.footprints.has(f.id)));
  assert(relief(practiceGround(game.getState().map).ratWorld,p).some(f=>f.id==='rat-001-first-gold'));
  assert(layers.every(f=>f.pts.every(([x,y,z])=>x>=0&&x<=1&&y>82/666&&y<1-93/666&&z>0&&z<.026)));
  screen.refresh(eye(1024,768,52),p,source);assert.equal(screen.group.children[2].material.opacity,.44);
  lens.focus();lens.focus();screen.refresh(eye(1024,768,52),lens.view(),null);
  assert.equal(scene.children.length,0);assert(!screen.hit(.5,.5));
  screen.drop();lens.close();game.destroy();
 }
});

test('the registered surveyed ground and the raised route both mount on the World with finite opaque and glass faces',()=>{
 const {game,lens}=prepare('drive-rat-race');
 const stage=new T.Group(),owned=[],own=p=>{owned.push(p);return p;};
 const {ratWorld:model,sharedJungle:course}=practiceGround(game.getState().map);
 assert(mountRegisteredSurvey(T,stage,own,course,false,true));
 const source=surveyedTerrain(),study=model.geometry;
 assert.equal(study.parts.length-source.parts.length,39);
 assert.deepEqual(source.parts.filter(q=>study.footprints.get(q.id)!==q).map(q=>q.id).sort(),
  ['s9-basin-04-002','s9-basin-04-003','s9-basin-04-005','s9-tee-02-003','s9-tee-02-004']);
 assert.equal(createHash('sha256').update(JSON.stringify(study.parts)).digest('hex'),
  '79937868026e15e1d593b70871deef9198416ff6f094f359038fbf3145f6425c');
 const surveyed=stage.children.length;
 const {batches,faces}=mountRatTerrain(T,stage,own,model);
 assert.equal(faces,458*12);assert.equal(stage.children.length,surveyed+batches);
 assert.deepEqual(model.courses.map(c=>[c.number,c.plates.length]),[[1,363],[99,89],[87,6]]);
 let count=0,opaque=0,glass=0;
 for(const mesh of stage.children.slice(surveyed)){
  assert(mesh.userData.ratSurface);assert(mesh.userData.staticGround);
  assert(mesh.isMesh);assert(!mesh.isPoints);
  if(mesh.material.transparent)glass++;else opaque++;
  for(const key of ['position','color','normal'])assert(mesh.geometry.getAttribute(key).array.every(Number.isFinite));
  count+=mesh.geometry.getAttribute('position').count/3;
 }
 assert(glass>0 && opaque>0);assert.equal(count,faces);
 for(const obj of owned)obj.dispose?.();lens.close();game.destroy();
});
test('the two original recordings still finish on their own registration, including the repeat crossing',()=>{
 const {game,lens}=prepare('drive-rat-race');
 const original=practiceGround(game.getState().map);
 assert.notEqual(original.sharedJungle.raceRecordId,lens.world.sharedJungle.raceRecordId);
 for(const k of ['forward','reverse']){
  const heat=practiceRace(original,k),inputs=new Map();
  const r=heat.enroll({owner:'You',number:1}),body=r.body;
  assert(heat.begin());
  for(const q of routes[k])for(let i=0;i<q[0];i++){
   inputs.set(r.owner,controlsAt(q,i));heat.advance(inputs);
  }
  assert.equal(r.phase,'finished');assert.equal(r.body,body);
  assert.equal(r.support,'rat-001-finish-line');assert.equal(r.elapsed,k==='forward'?23236:17536);
  const log=heat.journal.filter(e=>e.kind==='gate');
  assert.deepEqual(log.map(e=>e.direction),k==='forward'?[1,1,1]:[1,-1,1,1]);
  assert.equal(log.filter(e=>e.accepted).length,3);
  if(k==='reverse')assert.equal(log[2].reason,'repeat');
  assert.equal(heat.coins.length-heat.taken.size,200-r.bank/5);
  assert.equal(r.gate,3);
 }
 lens.close();game.destroy();
});
test('July cabinet inputs move the same first-person body and Walk retains every measured gap',async t=>{
 const {game,lens}=prepare('drive-rat-race');
 t.after(()=>{lens.close();game.destroy();});
 const {geometry}=lens.world.ratWorld;
 assert.equal(geometry.registration,julyId);
 assert.equal(geometry.space.plates.length,7);
 const stage=new T.Group(),owned=[];
 assert(mountRegisteredSurvey(T,stage,o=>{owned.push(o);return o;},lens.world.sharedJungle,false,true));
 const meshes=stage.children.filter(m=>m.userData.surveySurface);
 assert.equal(meshes.filter(m=>!m.userData.surveyWalkGlass).length,geometry.groups.size);
 for(const m of meshes){
  // The unlit walking pane carries vertex color and position only.
  // The opaque survey groups use the standard material and computed normals.
  const pane=m.userData.surveyWalkGlass;
  assert(pane?m.material.isMeshBasicMaterial:m.material.isMeshStandardMaterial);
  const count=m.geometry.getAttribute('position').count;
  assert(count>0);
  for(const key of pane?['position','color']:['position','color','normal']){
   const attr=m.geometry.getAttribute(key);
   assert.equal(attr.count,count);
   assert(attr.array.every(Number.isFinite));
  }
 }
 for(const o of owned)o.dispose?.();
 for(const stick of [false,true]){
  assert(lens.selectSeat(1));assert(lens.focus());assert(lens.focus());
  const r=lens.heat.players.get('You'),body=r.body,start=[body.x,body.z];
  if(stick)lens.analog(0,-1);else lens.hold('forward',true);
  for(let i=0;i<36;i++)lens.tick();
  const end=lens.display(game.getState());
  assert.equal(r.phase,'running');assert.equal(r.body,body);assert.equal(lens.layer,'inside');
  assert.notDeepEqual([body.x,body.z],start);assert.equal(lens.heat.clock,36);
  assert.equal(end.actor.x,body.x/4096);assert.equal(end.actor.z,body.z/4096);
  assert.equal(end.race.pickups.length,27-lens.heat.taken.size);assert.equal(end.race.gateIndex,0);
  lens.release();
 }
 assert(await lens.loadAtlas());assert(lens.selectLevel(1));
 assert(lens.focus());assert(lens.focus());assert(lens.focus());
 assert.equal(lens.walker.support,'s9-tee-01-005');
 assert.equal(lens.world.ratWorld.geometry,geometry);
 assert.equal(lens.display(game.getState()).race,null);
 const sample=julyDemo(lens.world.ratWorld);
 const july7='local:jungle-july-7',july5='local:jungle-july-5-stagger';
 // A gap in one observation can coincide with a visible actor in the other.
 function checkRecording(rows,id,plateId){
  const poses=tick=>sample(tick).filter(actor=>actor.id===id);
  const intervals=[];
  let previous=null;
  for(const span of rows){
   let tick=0,x=0,y=0,z=0;
   for(let i=0;i<span.length;i+=4){
    tick+=span[i]*PLATE_HZ/60;
    x+=span[i+1];y+=span[i+2];z+=span[i+3];
    if(!i){
     assert.deepEqual(poses(tick-1),[]);
     if(previous!==null){
      assert(tick>previous);
      assert.deepEqual(poses((previous+tick)/2),[]);
     }
    }
    const pose=poses(tick);
    assert.equal(pose.length,1);assert(pose[0].ghost);
    assert.equal(pose[0].plateId,plateId);
    const position=[pose[0].x,pose[0].y,pose[0].z];
    assert(position.every(Number.isFinite));
    assert.deepEqual(position,[x/PLATE_SCALE,y/PLATE_SCALE,z/PLATE_SCALE]);
   }
   assert.deepEqual(poses(tick+1),[]);
   intervals.push([span[0],tick*60/PLATE_HZ]);
   previous=tick;
  }
  return intervals;
 }
 checkRecording(julyVectors,july7,'s9-basin-03-001');
 assert.deepEqual(checkRecording(staggerVectors,july5,'s9-basin-01-001'),
  [[47905,48499],[48562,48679],[56679,58337]]);
 const actorsAt=frame=>sample(frame*PLATE_HZ/60).map(actor=>actor.id).sort();
 assert.deepEqual(actorsAt(47906),[july5,july7]);
 assert.deepEqual(actorsAt(48218),[july5]);
});
test('all start labels and gate tabs fit the cabinet face without overlapping one another',()=>{
 const {game,lens}=prepare('drive-rat-race');
 const original=practiceGround(game.getState().map).ratWorld;
 for(const model of [original,lens.world.ratWorld])for(let n=1;n<=100;n++){
  lens.selectSeat(n);const state=lens.view(),c=context();
  const tabs=[],labels=[];
  c.strokeRect=(x,y,w,h)=>tabs.push({x,y,w,h});
  c.fillText=(label,x,y)=>labels.push([label,x,y]);
  drawProjection(c,model,state,912,666);
  assert(labels.some(([text])=>text==='Start '+n));assert(labels.some(([text])=>text==='YOU'));
  assert.equal(labels.some(([text])=>text==='High cut'),model===original);
  assert(labels.some(([text])=>text==='Finish'));
  assert.equal(tabs.length,model===original?6:5);
  for(const [i,a]of tabs.entries()){
   assert(a.x>=0&&a.y>=0&&a.x+a.w<=912&&a.y+a.h<=491);
   for(const b of tabs.slice(i+1))assert(a.x+a.w+5<b.x||a.y+a.h+5<b.y||a.x>b.x+b.w+5||a.y>b.y+b.h+5);
  }
 }
 lens.close();game.destroy();
});
