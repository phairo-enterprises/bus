import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createTerrainMarkBatch} from '../plate/terrain-mark-batch.js';

import {buildPaving} from '../plate/world-landmarks.js';
import {spiralPlates} from '../plate/dev-spiral-path.js';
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

test('published spiral draws the admitted indexed board faces in two undistorted material batches',t=>{
  const scene=new T.Scene(),stage=new T.Group();
  scene.add(stage);
  buildPaving(T,stage,value=>value,{plates:spiralPlates});
  const sources=stage.children.filter(object=>object.userData.spiralBoard);
  assert.equal(sources.length,spiralPlates.length);
  const camera=new T.PerspectiveCamera(60,16/9,1,700000);
  const bounds=new T.Box3().setFromObject(stage),center=bounds.getCenter(new T.Vector3());
  camera.position.copy(center).add(new T.Vector3(0,170000,160000));
  camera.lookAt(center);camera.updateMatrixWorld();scene.updateMatrixWorld();
  const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  sources[0].visible=false;
  sources[1].layers.set(3);
  const expected=sources.filter(object=>object.visible && object.layers.mask===1 && frustum.intersectsObject(object));
  assert.ok(expected.length>100);
  const draw=createTerrainMarkBatch(T,stage,value=>value,()=>{
    const batches=stage.children.filter(object=>object.visible && object.name==='Visible Dev Spiral boards');
    assert.equal(batches.length,2);
    assert.ok(expected.every(object=>!object.visible));
    const point=new T.Vector3(),projected=new T.Vector3(),sourceView=new T.Matrix4();
    for(const batch of batches){
      const material=sources.find(object=>object.material.terrainMarkBatch===batch.material).material;
      const members=expected.filter(object=>object.material===material);
      const shader={uniforms:{},vertexShader:'#include <project_vertex>'};
      batch.material.onBeforeCompile(shader);
      const translations=shader.uniforms.markOrigins.value.image.data;
      const geometry=batch.geometry;
      let corner=0;
      for(const object of members){
        sourceView.multiplyMatrices(camera.matrixWorldInverse,object.matrixWorld);
        const firstIndex=geometry.index.getX(corner);
        const slot=geometry.attributes.markSlot.getX(firstIndex);
        assert.deepEqual([...translations.slice(4*slot,4*slot+3)],sourceView.elements.slice(12,15).map(Math.fround));
        for(const id of object.geometry.index.array){
          const batchId=geometry.index.getX(corner++);
          point.fromBufferAttribute(object.geometry.attributes.position,id);
          projected.fromBufferAttribute(geometry.attributes.position,batchId);
          assert.deepEqual(projected.toArray(),point.toArray());
        }
      }
      assert.equal(corner,geometry.drawRange.count);
    }
    t.diagnostic(expected.length+' visible board draws combined into '+batches.length+' material draws');
  },true,2048);
  draw(scene,camera);
  assert.equal(sources[0].visible,false);
  assert.ok(expected.every(object=>object.visible));
});
