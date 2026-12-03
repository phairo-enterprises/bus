import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createPlateFields,PLATE_UNITS_PER_METRE} from '../plate/plate-fields.js';
import {NEAR_FIELD_LAYER} from '../plate/near-field-pass.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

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
