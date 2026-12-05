import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {cabinetBodies,mountCabinetBody,setCabinetDetail} from '../plate/cabinet-shell.js';
import {cabinetHologram} from '../plate/cabinet-hologram.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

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
