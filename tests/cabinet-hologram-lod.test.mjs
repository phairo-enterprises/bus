import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {cabinetBodies,mountCabinetBody,setCabinetDetail} from '../plate/cabinet-shell.js';
import {cabinetHologram} from '../plate/cabinet-hologram.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

test('distant holographic balls and rings retain their authored dimensions as detail changes',()=>{
  for(const geometry of [new T.SphereGeometry(1,32,24),new T.TorusGeometry(1,.15,12,48),
    new T.SphereGeometry(.5,9,6),new T.TorusGeometry(.46,.045,4,18)]){
    const material=new T.MeshBasicMaterial(),mesh=new T.Mesh(geometry,material);
    mesh.position.set(3,6,-4);
    mesh.scale.set(1,2,.5);
    const original=new T.Box3().setFromObject(mesh);
    let previousCost=0;
    for(const limit of [24,64,192,768]){
      const {parts,cost}=cabinetHologram(mesh,1,limit,T);
      const {vertices,indices}=parts[0];
      const bounds=new T.Box3().setFromPoints(vertices);
      for(const axis of ['x','y','z']){
        assert.ok(Math.abs(bounds.min[axis]-original.min[axis])<1e-5,axis+' minimum at '+limit);
        assert.ok(Math.abs(bounds.max[axis]-original.max[axis])<1e-5,axis+' maximum at '+limit);
      }
      if(geometry.type==='TorusGeometry'){
        const center=new T.Vector2(mesh.position.x,mesh.position.y);
        for(let i=0;i<indices.length;i+=3){
          const [a,b,c]=indices.slice(i,i+3).map(j=>new T.Vector2(vertices[j].x,vertices[j].y));
          const sides=[[a,b],[b,c],[c,a]].map(([v,w])=>w.clone().sub(v).cross(center.clone().sub(v)));
          assert.ok(sides.some(s=>s>0) && sides.some(s=>s<0),'ring opening at '+limit);
        }
      }
      assert.ok(cost>=previousCost && cost<=Math.max(32,limit));
      previousCost=cost;
    }
    geometry.dispose();material.dispose();
  }
});

test('map magnification chooses one authored cabinet enclosure independently of the forward view',()=>{
  const root=new T.Group(),resources=new Set();
  const own=resource=>{resources.add(resource);return resource;};
  const pane=new T.Mesh(own(new T.BoxGeometry(2,2,2)),own(new T.MeshBasicMaterial()));
  const screen=pane.clone(),hidden=pane.clone();
  hidden.visible=false;
  pane.add(hidden);
  root.add(pane);
  const device={x:0,y:0,z:0,color:0x55bbaa};
  const select=mountCabinetBody(root,device,cabinetBodies(T,own),[pane]);
  const [,high,low]=root.children;
  root.add(screen);
  const meshes=limit=>cabinetHologram(root,29,limit,T).parts.map(p=>p.mesh);
  try{
    setCabinetDetail('auto');
    select({x:1000,y:0,z:0},10);
    assert.equal(low.visible,true);
    assert.deepEqual(meshes(512).map(m=>m.uuid),[pane,high,screen].map(m=>m.uuid));
    assert.equal(low.visible,true);
    assert.equal(high.visible,false);
    assert.equal(pane.visible,false);
    select(device,10);
    assert.deepEqual(meshes(48).map(m=>m.uuid),[low,screen].map(m=>m.uuid));
    assert.equal(high.visible,true);
    assert.equal(pane.visible,true);
    setCabinetDetail('low');
    select(device,10);
    assert.deepEqual(meshes(512).map(m=>m.uuid),[low,screen].map(m=>m.uuid));
    root.visible=false;
    assert.deepEqual(meshes(48),[]);
  }finally{
    setCabinetDetail('auto');
    for(const resource of resources)resource.dispose();
  }
});
