import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createPinMapFrame} from '../plate/pin-map-frame.js';
import {unitsPerMetre} from '../plate/community-geometry.js';
import {LOCAL_PIN_OPACITY} from '../plate/pin-range.js';
import '../plate/observation-map.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const primary={x:0,y:16/unitsPerMetre,z:0};
const map={};
const farPin={type:'directional',position:{x:400,y:16,z:0},yaw:0,reach:90};

function surface(x,z){
  const mesh=new T.Mesh(new T.PlaneGeometry(6,6),new T.MeshBasicMaterial({side:T.DoubleSide}));
  mesh.position.set(x,16,z);
  return mesh;
}

test('bounded map queries prepare only the faint neighborhood and active pin, and invalidate stationary occlusion',()=>{
  const near=surface(0,12),target=surface(400,40),wall=surface(800,20),distant=surface(3000,3000);
  wall.scale.set(3,3,1);
  const prepare=createPinMapFrame(T),pins=[farPin],bounds=new T.Box3();
  const read=box=>[near,target,wall,distant].filter(mesh=>{
    mesh.updateMatrixWorld();
    return bounds.setFromObject(mesh).intersectsBox(box);
  }).map(model=>({model}));
  const faint=prepare(map,primary,[],read);
  assert.ok(faint.geometry.length);
  assert.ok(faint.geometry.every(f=>f.mesh===near && f.opacityScale===LOCAL_PIN_OPACITY));
  const admitted=prepare(map,primary,pins,read);
  assert.ok(admitted.geometry.some(f=>f.mesh===target && f.layer==='pin'));
  assert.ok(admitted.geometry.every(f=>f.mesh!==distant));
  const reused=prepare(map,primary,pins,read);
  assert.equal(reused.geometry,admitted.geometry);
  assert.equal(reused.prepared,0);
  wall.position.x=400;
  const blocked=prepare(map,primary,pins,read);
  assert.notEqual(blocked.revision,reused.revision);
  assert.ok(blocked.geometry.some(f=>f.mesh===wall));
  assert.ok(!blocked.geometry.some(f=>f.mesh===target));
  wall.material.transparent=true;wall.material.opacity=.25;
  const glass=prepare(map,primary,pins,read);
  assert.ok(glass.geometry.some(f=>f.mesh===target));
  const overlap=prepare(map,primary,[farPin,{...farPin}],read);
  assert.equal(overlap.geometry.length,glass.geometry.length);
});

test('the map projects selected geometry, preserves faint opacity, and clears an edited stationary view immediately',()=>{
  const strokes=[],ctx={clearRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){strokes.push(this.globalAlpha);}};
  const canvas={getContext:()=>ctx,hidden:true};
  const snapshot={primary,cameraBasis:{eye:{x:0,y:16,z:-36},right:{x:1,y:0,z:0},up:{x:0,y:1,z:0},
    forward:{x:0,y:0,z:1},projection:{x:1,y:1,offsetX:0,offsetY:0}}};
  const line={points:[{x:0,y:16,z:24},{x:4,y:16,z:24}],color:'#abcdef',material:{opacity:1}};
  const draw=(revision,opacity,time,angle=0)=>ObservationMap.draw(canvas,snapshot,{compact:true,viewport:{width:144,height:72},
    readSolids(){throw Error('unexpected all-map enumeration');},time,angle,
    selection:{revision,geometry:opacity?[{...line,opacityScale:opacity}]:[]}});
  assert.equal(draw(1,LOCAL_PIN_OPACITY,0).drawn,1);
  assert.equal(strokes.at(-1),.78*LOCAL_PIN_OPACITY);
  assert.equal(draw(2,1,1).drawn,1);
  assert.equal(strokes.at(-1),.78);
  assert.equal(draw(2,1,2).drawn,0);
  assert.equal(draw(3,0,3).drawn,0);
  assert.equal(strokes.length,2);
  assert.equal(draw(4,1,4,.1).drawn,1);
  assert.equal(snapshot.cameraBasis.eye.x,0);
});

test('outside cabinets and the space between separated pins never expand model topology',()=>{
  const cabinet=new T.Group(),denied=new T.Box3(new T.Vector3(190,0,-5),new T.Vector3(200,24,5));
  cabinet.userData.prepareHologram=()=>assert.fail('outside cabinet expanded');
  const neighbor=surface(400,24);
  neighbor.updateMatrixWorld();
  const granted=new T.Box3().setFromObject(neighbor),prepare=createPinMapFrame(T),queries=[];
  const read=box=>{queries.push(box.clone());return [{cabinetRoot:cabinet,bounds:denied},{model:neighbor,bounds:granted}];};
  const result=prepare(map,primary,[farPin],read);
  assert.ok(result.geometry.some(f=>f.mesh===neighbor));
  assert.equal(result.candidates,1);
  assert.ok(queries.every(box=>!box.intersectsBox(denied)));
});

test('normal pin faces consume display coverage, faint and transparent faces keep background detail',()=>{
  const ctx={clearRect(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){}};
  const snapshot={primary,cameraBasis:{eye:{x:0,y:16,z:0},right:{x:1,y:0,z:0},up:{x:0,y:1,z:0},
    forward:{x:0,y:0,z:1},projection:{x:1,y:1,offsetX:0,offsetY:0}}};
  function drawLayers(opacityScale,transparent=false){
    const geometry=Array.from({length:8},(_,i)=>({mesh:{},opacityScale,material:{opacity:1,transparent},color:'#abcd12',
      points:[{x:-70,y:-48,z:40+i},{x:70,y:-48,z:40+i},{x:70,y:80,z:40+i},{x:-70,y:80,z:40+i}]}));
    geometry.push({mesh:{},opacityScale:1,material:{opacity:1},color:'#ffffff',
      points:[{x:-1,y:15,z:80},{x:1,y:15,z:80},{x:1,y:17,z:80},{x:-1,y:17,z:80}]});
    return ObservationMap.draw({getContext:()=>ctx},snapshot,{viewport:{width:160,height:160},selection:{geometry}});
  }
  assert.ok(drawLayers(1).skippedFaces>0);
  assert.equal(drawLayers(.05).skippedFaces,0);
  assert.equal(drawLayers(1,true).skippedFaces,0);
});
