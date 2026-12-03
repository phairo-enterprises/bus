import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createPlateFields,PLATE_UNITS_PER_METRE} from '../plate/plate-fields.js';
import {NEAR_FIELD_LAYER} from '../plate/near-field-pass.js';
import {createDonutRaster,donutSamplingGain,fitFarBands,FAR_FACE_CAPACITY,worldPixelRatio} from '../plate/plate-display.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

test('a widened Donut retains projected samples up to the drawing-buffer budget',()=>{
  const ramp=createDonutRaster();
  for(const metres of [16,32,64,96]){
    const gain=ramp(donutSamplingGain(metres,metres,0,16),metres);
    assert.equal(160/metres*gain,10);
  }
  assert.equal(worldPixelRatio(512,256,1,8192,6),6);
  assert.equal(worldPixelRatio(2048,2048,1,8192,6),2);
});

test('a full far cache retains every occupied direction and depth for both observers',()=>{
  const groups=Array.from({length:2},(_,observer)=>new Map(Array.from({length:20},(_,level)=>
    [level,{min:level,max:level+.5,items:Array.from({length:6},(_,face)=>[observer+'/'+face+'/'+level])}])));
  const fitted=fitFarBands(groups);
  const count=fitted.reduce((n,bands)=>n+[...bands.values()].reduce((m,b)=>m+b.items.filter(face=>face.length).length,0),0);
  assert.ok(count<=FAR_FACE_CAPACITY);
  for(const [observer,bands] of fitted.entries())for(let face=0;face<6;face++){
    assert.deepEqual([...bands.values()].flatMap(b=>b.items[face]),Array.from({length:20},(_,level)=>observer+'/'+face+'/'+level));
  }
});

test('visible scenery stays in the frame while crossing into an uncaptured far slice',()=>{
  const scene=new T.Scene(),stage=new T.Group();
  const mesh=new T.Mesh(new T.BoxGeometry(2,2,2),new T.MeshBasicMaterial());
  mesh.position.set(0,PLATE_UNITS_PER_METRE,22*PLATE_UNITS_PER_METRE);
  stage.add(mesh);scene.add(stage);
  const camera=new T.PerspectiveCamera(60,1,1,4000);
  camera.position.y=PLATE_UNITS_PER_METRE;camera.lookAt(mesh.position);camera.updateMatrixWorld(true);
  const fields=createPlateFields(T,{capabilities:{maxTextureSize:256}},scene,stage,[]);
  const actor={x:0,y:0,z:0,facing:1};
  try{
    fields.indexStage('handoff',new Set([mesh]));
    fields.update(actor,0,camera);
    assert.equal(mesh.layers.mask,1);
    actor.z=-10*PLATE_UNITS_PER_METRE;
    fields.update(actor,1,camera);
    assert.equal(fields.inspect().far,1);
    fields.drawVisible(()=>assert.equal(mesh.layers.mask,1<<NEAR_FIELD_LAYER));
    assert.equal(mesh.layers.mask,1<<1);
  }finally{fields.dispose();mesh.geometry.dispose();mesh.material.dispose();}
});

test('one transformed scenery group can occupy the Center, Donut and Outer sphere at once',()=>{
  const scene=new T.Scene(),stage=new T.Group(),landmark=new T.Group();
  scene.add(stage);stage.add(landmark);
  landmark.position.set(0,PLATE_UNITS_PER_METRE,30);
  landmark.rotation.y=-Math.PI/2;
  landmark.scale.setScalar(2);
  const box=new T.BoxGeometry(1,1,1),paint=new T.MeshBasicMaterial();
  const parts=[4,22,40].map(metres=>{
    const mesh=new T.Mesh(box,paint);
    mesh.position.x=(metres*PLATE_UNITS_PER_METRE-30)/2;
    landmark.add(mesh);
    return mesh;
  });
  const camera=new T.PerspectiveCamera(60,1,1,3000);
  camera.position.y=PLATE_UNITS_PER_METRE;
  camera.lookAt(0,camera.position.y,300);
  camera.updateMatrixWorld(true);
  const fields=createPlateFields(T,{capabilities:{maxTextureSize:256}},scene,stage,[]);
  const actor={x:0,y:0,z:0,facing:1,lookX:0,lookZ:1};
  try {
    fields.indexStage('compound',new Set([landmark]));
    fields.update(actor,0,camera);
    assert.deepEqual(parts.map(mesh=>mesh.layers.mask),[1<<NEAR_FIELD_LAYER,1,1<<1]);
    assert.deepEqual(fields.mapSnapshot().solids.map(s=>Math.round(s.z)),[4,22]);
    landmark.visible=false;
    fields.update(actor,0,camera);
    assert.deepEqual(fields.mapSnapshot().solids,[]);
    landmark.visible=true;
    actor.z=18*PLATE_UNITS_PER_METRE;
    fields.update(actor,0,camera);
    assert.deepEqual(parts.map(mesh=>mesh.layers.mask),[1<<NEAR_FIELD_LAYER,1<<NEAR_FIELD_LAYER,1]);
    assert.ok(parts.every(mesh=>mesh.parent===landmark));
  } finally {fields.dispose();box.dispose();paint.dispose();}
});
