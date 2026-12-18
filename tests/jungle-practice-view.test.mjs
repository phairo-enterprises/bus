import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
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
import {filmId} from '../plate/rat-course/stage.js';
import {surveyPoint} from '../plate/recovered-terrain.js';
import {levelOnePoints} from '../plate/rat-course/level-one-points.js';
import {trialInputs} from '../tools/rat-level-one-drive.mjs';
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
  assert.equal(p.model.geometry.registration,filmId);
  assert(layers.length>0);
  assert(layers.some(f=>p.model.geometry.footprints.has(f.id)));
  assert(layers.every(f=>p.model.geometry.footprints.has(f.id)||p.model.ctx.pieces.has(f.id)));
  assert(layers.some(f=>f.id==='rat-001-first-gold'));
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
 const drawn=study.parts.filter(p=>p.design!=='housing');
 assert.equal(levelOnePoints.length,331);
 assert.equal(drawn.length,levelOnePoints.length);
 assert.equal(new Set(drawn.map(p=>p.id)).size,drawn.length);
 for(const id of ['s9-roof-01-001','s9-shelves-03-004','s9-shelves-03-005'])assert(!study.footprints.has(id));
 for(const id of ['s9-truss-05-009','s9-shelves-03-003','s9-crossing-11-001','s9-crossing-11-002',
  's9-crossing-11-003','s9-crossing-12-001','s9-crossing-12-002'])assert(study.footprints.has(id),id);
 assert(!drawn.some(p=>p.id.startsWith('s9-lg-')||p.id.startsWith('s9-gallery-')));
 const adjusted=new Set(['s9-tee-01-001','s9-tee-01-002','s9-tee-02-004','s9-basin-04-008']);
 let matched=0,reverse=0;
 const stone=new Set([0xb7a77a,0xcfbe8d,0xf5e3bd,0xfffaf1]);
 for(const [id,v]of levelOnePoints){
  assert.equal(v.length,24);
  assert(v.every(Number.isInteger));
  const pts=Array.from({length:8},(_,i)=>surveyPoint(v.slice(i*3,i*3+3)));
  const part=study.footprints.get(id),original=source.footprints.get(id);
  if(adjusted.has(id))assert.notDeepEqual(part.points,pts,id);
  else assert.deepEqual(part.points,pts,id);
  if(original&&JSON.stringify(original.points)===JSON.stringify(pts)){
   assert.deepEqual(part.ink,Array.isArray(original.ink)?original.ink:Array(12).fill(original.ink),id);
   matched++;
  }else if(part.capInk){
   assert.equal(new Set(part.ink).size,1,id);
   assert(stone.has(part.ink[0]),id);
   reverse++;
  }else assert.match(id,/^s9-(turnback-01|undertail-01|crossing-1[12])-/);
 }
 assert.equal(matched,258);
 assert.equal(reverse,65);
 assert.equal(study.footprints.get('s9-truss-02-001').ink[0],0xfffaf1);
 assert.equal(study.footprints.get('s9-arc-01-004').ink[0],0xcfbe8d);
 for(const p of drawn.filter(p=>p.assembly==='s9-tee-01'))assert.deepEqual(new Set(p.capInk),new Set([0,0xff0000]));
 const start=study.footprints.get(course.lineup.seats[0].support);
 assert.equal(start.ink[0],0xacffaa);
 assert.equal(start.capInk[0],0x00ff00);
 assert.equal(study.footprints.get('s9-tee-02-007').walkFace,8);
 const shade=new T.Color();
 let batch=0,panes=0;
 for(const group of study.groups.values()){
  const mesh=stage.children[batch++],g=mesh.geometry;
  if(group[0].design==='housing'){assert.equal(mesh.workshopLod,undefined);continue;}
  assert.equal(g.index,null);
  assert.equal(g.attributes.position.count,group.length*36);
  assert.equal(mesh.workshopLod.detail.index.count,group.length*36);
  assert(mesh.children.some(p=>p.geometry.index.count>0));
  const far=mesh.workshopLod.detail.attributes.position;
  for(const [n,part]of group.entries()){
   for(const [f,ink]of part.ink.entries()){
    const base=36*n+3*f;
    for(let k=base;k<base+3;k++){
     assert.equal(shade.fromBufferAttribute(g.attributes.color,k).getHex(),ink,part.id);
     if((f&~1)===(part.walkFace??0))
      assert.deepEqual(g.attributes.position.array.slice(3*k,3*k+3),far.array.slice(3*k,3*k+3),part.id);
    }
   }
  }
  for(const p of mesh.children)if(p.material.transparent){
   panes++;
   assert.equal(p.material.opacity,.52);
   assert(!p.material.depthWrite);
  }
 }
 assert(panes>0);
 const plank=study.footprints.get('s9-plank-01-001'),rim=study.footprints.get('s9-turnback-01-002');
 assert.deepEqual([plank.points[3],plank.points[7]],[rim.points[2],rim.points[6]]);
 assert(study.footprints.get('s9-undertail-01-001').box.top>plank.box.bottom);
 const surveyed=stage.children.length;
 const {batches,faces}=mountRatTerrain(T,stage,own,model);
 assert.equal(faces,463*12);assert.equal(stage.children.length,surveyed+batches);
 assert.deepEqual(model.courses.map(c=>[c.number,c.plates.length]),[[1,368],[99,89],[87,6]]);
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
test('both approaches to the trial finish on the filmed ground, including the repeat crossing',()=>{
 const {game,lens}=prepare('drive-rat-race');
 const original=practiceGround(game.getState().map);
 assert.notEqual(original.sharedJungle.raceRecordId,lens.world.sharedJungle.raceRecordId);
 for(const k of ['forward','reverse']){
  const heat=practiceRace(original,k),inputs=new Map();
  const r=heat.enroll({owner:'You',number:1}),body=r.body;
  assert(heat.begin());
  for(const input of trialInputs(original,r,k)){
   inputs.set(r.owner,input);heat.advance(inputs);
  }
  assert.equal(r.phase,'finished');assert.equal(r.body,body);
  assert.equal(r.support,'rat-001-finish-line');assert.equal(r.elapsed,heat.clock);
  const log=heat.journal.filter(e=>e.kind==='gate');
  assert.deepEqual(log.map(e=>e.direction),k==='forward'?[1,1,1]:[1,-1,1,1]);
  assert.equal(log.filter(e=>e.accepted).length,3);
  if(k==='reverse')assert.equal(log[2].reason,'repeat');
  assert.equal(heat.coins.length-heat.taken.size,200-r.bank/5);
  assert.equal(r.gate,3);
 }
 lens.close();game.destroy();
});
test('cabinet inputs and Walk use the same green start without a recorded driver',async t=>{
 const {game,lens}=prepare('drive-rat-race');
 t.after(()=>{lens.close();game.destroy();});
 const {geometry}=lens.world.ratWorld;
 assert.equal(geometry.registration,filmId);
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
 assert.equal(lens.walker.support,'s9-basin-04-003');
 assert.equal(lens.world.ratWorld.geometry,geometry);
 assert.equal(lens.display(game.getState()).race,null);
 const first=lens.world.sharedJungle.lineup.seats[0];
 assert.deepEqual([lens.walker.body.x,lens.walker.body.y,lens.walker.body.z],[first.x,first.y,first.z].map(x=>x*4096));
 assert.equal(lens.world.ratWorld.courses.length,100);
 for(let tick=0;tick<72;tick++){
  lens.tick();
  assert.deepEqual(lens.display(game.getState()).peers,[]);
 }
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
  assert(labels.some(([text])=>text==='High cut'));
  assert(labels.some(([text])=>text==='Finish'));
  assert.equal(tabs.length,6);
  for(const [i,a]of tabs.entries()){
   assert(a.x>=0&&a.y>=0&&a.x+a.w<=912&&a.y+a.h<=491);
   for(const b of tabs.slice(i+1))assert(a.x+a.w+5<b.x||a.y+a.h+5<b.y||a.x>b.x+b.w+5||a.y>b.y+b.h+5);
  }
 }
 lens.close();game.destroy();
});
