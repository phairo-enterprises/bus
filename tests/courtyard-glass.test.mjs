import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {buildCourt,court} from '../plate/arcade-court.js';
import {cabinetBodies,cabinetGlass,mountCabinetBody,setCabinetDetail} from '../plate/cabinet-shell.js';
import {createPlateMaterials,selectGlass} from '../plate/plate-materials.js';
import {buildPaving} from '../plate/world-landmarks.js';
import {buildWorkshopMeshes} from '../plate/workshop-geometry.js';
import {captureCourt} from '../plate/plate-workshop.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const keep=resource=>resource;

function hits(root,from,along){
  root.updateWorldMatrix(true,true);
  const ray=new T.Raycaster(new T.Vector3(...from),new T.Vector3(...along));
  return ray.intersectObject(root,true).filter(({object})=>{
    for(let p=object;p;p=p.parent)if(!p.visible)return false;
    return object.isMesh;
  }).map(hit=>hit.object);
}
const occludes=mesh=>mesh.material.depthWrite && !mesh.material.transparent;

test('upright and handheld side windows transmit through the enclosure while the monitor retains backing',()=>{
  setCabinetDetail('auto');
  for(const kind of ['cabinet','handheld']){
    const device={kind,color:0x2288bb,x:0,y:0,z:0},small=kind==='handheld';
    const root=new T.Group(),material=createPlateMaterials(T,keep),box=new T.BoxGeometry();
    const panes=cabinetGlass(small).map(([x,y,z,w,h,d])=>{
      const pane=new T.Mesh(box,material(device.color));
      pane.scale.set(w,h,d);pane.position.set(x,y,z);root.add(pane);return pane;
    });
    const choose=mountCabinetBody(root,device,cabinetBodies(T,keep),panes);
    const from=[-80,small?49:25,2];
    choose(device,100);
    const near=hits(root,from,[1,0,0]);
    assert.ok(near.length>0 && near.every(mesh=>!occludes(mesh)));
    assert.ok(hits(root,[0,small?49:75,60],[0,0,-1]).some(occludes));
    choose({...device,x:101},100);
    assert.ok(panes.every(p=>!p.visible));
    assert.ok(hits(root,from,[1,0,0]).some(occludes));
    choose({...device,x:101},100,device);
    assert.ok(panes.every(p=>p.visible));
  }
});

test('tower bays change opacity with distance while roof, piers and footings stay solid',()=>{
  const stage=new T.Group();
  const tower={id:'east-tower-shaft',region:'east-roof-ward',color:0x556688,
    minX:0,maxX:116,minZ:0,maxZ:116,floor:0,thickness:290};
  buildPaving(T,stage,keep,{plates:[tower]});
  const wall=()=>hits(stage,[-10,-100,58],[1,0,0]);
  assert.ok(wall().length>0 && wall().every(mesh=>mesh.glassLod && !occludes(mesh)));
  assert.ok(hits(stage,[-10,-100,.3],[1,0,0]).some(occludes));
  assert.ok(hits(stage,[58,20,58],[0,-1,0]).some(occludes));
  assert.ok(hits(stage,[-10,-289,58],[1,0,0]).some(occludes));
  const pane=wall()[0],near=pane.material;
  selectGlass(pane,15,10,20);
  assert.ok(pane.material.opacity>near.opacity && pane.material.opacity<1);
  selectGlass(pane,20,10,20);
  assert.ok(wall().every(occludes));
  selectGlass(pane,9,10,20);
  assert.equal(pane.material,near);
});

test('the ten courtyard fins keep solid supports and a workshop copy keeps its glass LOD',()=>{
  const stage=new T.Group();
  buildCourt(T,stage,keep,new T.BoxGeometry());
  const fins=stage.children.filter(mesh=>mesh.children.some(child=>child.glassLod));
  assert.equal(fins.length,10);
  const fin=fins[0],y=fin.position.y;
  const through=hits(fin,[-8,y,-190],[0,0,1]);
  assert.ok(through.length>0 && through.every(mesh=>!occludes(mesh)));
  assert.ok(hits(fin,[-8,-court.floor+2,-190],[0,0,1]).some(occludes));
  assert.ok(hits(fin,[-14,y,-190],[0,0,1]).some(occludes));
  const copy=new T.Group();
  const catalog=captureCourt(T,keep);
  const slot=catalog.findIndex(mesh=>mesh.position.equals(fin.position)&&mesh.children.some(child=>child.glassLod));
  assert.equal(slot,69);
  const asset='court/'+slot;
  buildWorkshopMeshes(T,copy,keep,{workshopParts:[{asset,x:0,y:0,z:0,turn:0}]},[]);
  const glazing=copy.children.filter(part=>part.glassLod);
  assert.equal(glazing.length,1);
  assert.ok(!occludes(glazing[0]));
  selectGlass(glazing[0],200,10,20);
  assert.ok(occludes(glazing[0]));
});
