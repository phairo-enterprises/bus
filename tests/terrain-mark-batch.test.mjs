import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createTerrainMarkBatch} from '../plate/terrain-mark-batch.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

test('each world pass packs only its admitted markings and restores the source meshes',()=>{
  const scene=new T.Scene(),stage=new T.Group(),mat=new T.MeshBasicMaterial();
  scene.add(stage);
  const camera=new T.PerspectiveCamera(60,1,1,200);
  const sources=[-3,0,3,1000].map(x=>{
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,0,1,0],3));
    const mesh=new T.Mesh(geometry,mat);
    mesh.position.set(x,0,-15);mesh.terrainMarking=true;stage.add(mesh);return mesh;
  });
  scene.updateMatrixWorld();camera.updateMatrixWorld();
  let inspect;
  const owned=[],original=mat.onBeforeCompile,submit=()=>inspect();
  assert.equal(createTerrainMarkBatch(T,stage,resource=>resource,submit,true,0),submit);
  const draw=createTerrainMarkBatch(T,stage,resource=>{owned.push(resource);return resource;},submit,true,4096);
  assert.equal(mat.onBeforeCompile,original);
  const origins=owned.find(resource=>resource.isDataTexture).image.data;
  const batch=stage.children.at(-1);
  assert.deepEqual(new T.Raycaster(new T.Vector3(0,0,1),new T.Vector3(0,0,-1)).intersectObject(batch),[]);
  const selectedIndices=()=>[...batch.geometry.index.array.slice(0,batch.geometry.drawRange.count)];
  const visibility=()=>sources.map(object=>object.visible);

  sources[1].layers.set(3);
  inspect=()=>{
    assert.equal(batch.visible,true);
    assert.deepEqual(visibility(),[false,true,false,true]);
    assert.deepEqual(selectedIndices(),[0,1,2,6,7,8]);
    assert.deepEqual([...origins.slice(8,11)],[3,0,-15]);
  };
  draw(scene,camera);
  assert.deepEqual(visibility(),[true,true,true,true]);
  assert.equal(batch.visible,false);

  const indicesVersion=batch.geometry.index.version;
  sources[2].position.z-=1;camera.position.z+=2;
  scene.updateMatrixWorld();camera.updateMatrixWorld();
  inspect=()=>{
    assert.equal(batch.geometry.index.version,indicesVersion);
    assert.deepEqual([...origins.slice(8,11)],[3,0,-18]);
    throw new Error('interrupted submission');
  };
  assert.throws(()=>draw(scene,camera),/interrupted submission/);
  assert.deepEqual(visibility(),[true,true,true,true]);
  assert.equal(batch.visible,false);

  sources[0].visible=false;sources[1].layers.set(0);
  inspect=()=>assert.deepEqual(selectedIndices(),[3,4,5,6,7,8]);
  draw(scene,camera);
  assert.deepEqual(visibility(),[false,true,true,true]);

  sources[2].geometry.setDrawRange(0,0);
  inspect=()=>{
    assert.equal(batch.visible,false);
    assert.deepEqual(visibility(),[false,true,true,true]);
  };
  draw(scene,camera);
  sources[2].geometry.setDrawRange(0,Infinity);
  draw(new T.Scene(),camera);
  camera.layers.set(3);draw(scene,camera);
});
