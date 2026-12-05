import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {createSphereSourceRevision} from '../plate/sphere-source-revision.js';
const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

test('stationary cubeface sources reuse until visible content or physical clipping changes',()=>{
  const scene=new T.Scene(),mesh=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial());
  scene.add(mesh);
  const plane=new T.Plane(new T.Vector3(0,1,0),2);
  const volume={origin:new T.Vector3(),planes:[plane],floorShadows:[],starShadows:[]};
  const read=createSphereSourceRevision(T);
  let previous=read(scene,99,volume);
  const stable=()=>assert.equal(read(scene,99,volume),previous);
  const changed=()=>{
    const current=read(scene,99,volume);assert.notEqual(current,previous);
    previous=current;stable();
  };
  stable();mesh.position.x++;changed();mesh.material.color.setHex(0xffff00);changed();
  mesh.geometry.attributes.position.needsUpdate=true;changed();
  mesh.material.map=new T.Texture();changed();mesh.material.map.needsUpdate=true;changed();
  plane.constant++;changed();mesh.visible=false;changed();mesh.visible=true;changed();
  volume.environment={planes:volume.planes,floorShadows:[[plane.clone()]]};changed();
  volume.environment.floorShadows[0][0].constant++;changed();
  mesh.onBeforeRender=()=>{};assert.notEqual(read(scene,99,volume),read(scene,99,volume));
  mesh.geometry.dispose();mesh.material.map.dispose();mesh.material.dispose();
});
