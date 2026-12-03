import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {projectHollowSoulFloor,projectHollowSoulScenery,addHollowSoulFloor} from '../plate/hollow-soul-floor.js';

import {hollowSoulRooms} from '../plate/hollow-soul-rooms.js';

const require=createRequire(import.meta.url);
const T=require('../vendor/three-r128.min.js');
const bounds={minX:220,maxX:245,minY:110,maxY:145};

test('the authored K0 slab retains its footprint, thickness and outward triangle winding',()=>{
  const floorMesh=projectHollowSoulFloor('starter:K0',bounds,8,430);
  assert.equal(floorMesh.id,'floor-starter:K0');
  assert.deepEqual(floorMesh.vertices,[
    [16,-430,232],[176,-430,232],[176,-430,72],[16,-430,72],
    [16,-432,232],[176,-432,232],[176,-432,72],[16,-432,72]
  ]);
  const stage=new T.Group(), resources=[];
  const paint=new T.MeshBasicMaterial();
  assert.equal(addHollowSoulFloor(T,stage,value=>(resources.push(value),value),{floorMesh},()=>paint),true);
  const mesh=stage.children[0], geometry=mesh.geometry;
  assert.equal(geometry.getAttribute('position').count,8);
  assert.equal(geometry.index.count,36);
  assert.equal(mesh.userData.staticGround,true);
  assert.equal(resources.length,1);
  // Every outward normal points away from the slab centre, including its underside.
  // This catches the handedness reversal introduced by campaign +v -> render -z.
  const centre=new T.Vector3(96,-431,152);
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  const position=geometry.getAttribute('position');
  for(let i=0;i<geometry.index.count;i+=3) {
    a.fromBufferAttribute(position,geometry.index.getX(i));
    b.fromBufferAttribute(position,geometry.index.getX(i+1));
    c.fromBufferAttribute(position,geometry.index.getX(i+2));
    const normal=b.clone().sub(a).cross(c.clone().sub(a));
    const away=a.clone().add(b).add(c).multiplyScalar(1/3).sub(centre);
    assert.ok(normal.dot(away)>0,'triangle '+i/3+' must face outwards');
  }
  geometry.dispose();paint.dispose();
});

test('current campaign bounds translate the authored mesh without stretching its source dimensions',()=>{
  const original=projectHollowSoulFloor('starter:K0',bounds,8,430);
  const moved=projectHollowSoulFloor('starter:K0',{...bounds,minX:227,maxY:156},8,430);
  assert.deepEqual(moved.vertices,original.vertices.map(([x,y,z])=>[x-56,y,z+88]));
  assert.deepEqual(moved.triangles,original.triangles);
  const approach=projectHollowSoulFloor('starter:K10',bounds,8,430);
  assert.equal(approach.id,'floor-starter:K10');
  assert.deepEqual(approach.vertices[0],[-160,-430,176]);
  assert.equal(projectHollowSoulFloor('unknown:room',bounds,8,430),null);
  const stage=new T.Group();
  assert.equal(addHollowSoulFloor(T,stage,()=>assert.fail('no unknown-room allocation'),{},
    ()=>assert.fail('no unknown-room material')),false);
  assert.equal(stage.children.length,0);
});

test('each recovered native guest chart projects its actual floor and the scenery clears all walkable contacts',()=>{
  assert.equal(hollowSoulRooms.size,68);
  for(const [id,[,,x0,v0,x1,v1]] of hollowSoulRooms){
    const bounds={minX:x0,maxY:v1};
    const width=(x1-x0)*8,depth=(v1-v0)*8;
    const mesh=projectHollowSoulFloor(id,bounds,8,430);
    assert.deepEqual(mesh.support.map(p=>[p.minX,p.minZ,p.maxX,p.maxZ,p.floor]),[[0,0,width,depth,430]],id);
    const scenery=projectHollowSoulScenery(id,bounds,8);
    assert.ok(scenery.length>=3,id);
    for(const prop of scenery)assert.ok(prop.x+prop.width/2<=0 || prop.z+prop.depth/2<=0,id);
  }
});

test('each native chart shows adjoining ground beyond its bounds and keeps the full doorway clear',async()=>{
  const {hollowSoulRooms:rooms}=await import('../plate/hollow-soul-native-geometry.js');
  const {projectHollowSoulApproaches}=await import('../plate/hollow-soul-floor.js');
  const overlaps=(a,b)=>a.minX<b.maxX&&b.minX<a.maxX&&a.minZ<b.maxZ&&b.minZ<a.maxZ;
  for(const source of Object.values(rooms)){
    const b=source.bounds,scale=8;
    const current={minX:0,maxX:(b.maxX-b.minX)*scale,minZ:0,maxZ:(b.maxY-b.minY)*scale};
    const approaches=projectHollowSoulApproaches(source.id,b,scale,430);
    assert.ok(approaches.vertices.length,source.id);
    const ground=[current];
    for(let i=0;i<approaches.vertices.length;i+=4){
      const [minX,,minZ]=approaches.vertices[i],[maxX,,maxZ]=approaches.vertices[i+2];
      const patch={minX,maxX,minZ,maxZ};
      assert.ok(minX<maxX&&minZ<maxZ,source.id);
      assert.ok(ground.every(previous=>!overlaps(previous,patch)),source.id);
      ground.push(patch);
    }
    for(const w of approaches.walls){
      const wall={minX:w.x-w.width/2,maxX:w.x+w.width/2,minZ:w.z-w.depth/2,maxZ:w.z+w.depth/2};
      assert.ok(ground.every(p=>!overlaps(p,wall)),source.id);
    }
  }
  const forecourt=rooms['starter:K0'];
  const approaches=projectHollowSoulApproaches(forecourt.id,forecourt.bounds,8,430);
  assert.ok(approaches.walls.some(w=>w.tall>20));
  assert.ok(approaches.fixtures.some(f=>f.style==='rack' && f.x<0),'Mill Verge bike racks appear beyond the approach');
  const stage=new T.Group(),paint=new T.MeshBasicMaterial(),resources=[];
  addHollowSoulFloor(T,stage,v=>(resources.push(v),v),{floor:430,
    floorMesh:projectHollowSoulFloor(forecourt.id,forecourt.bounds,8,430),approaches},()=>paint);
  assert.ok(stage.children.some(m=>m.name===approaches.id));
  assert.ok(stage.children.some(m=>m.scale.y===approaches.walls[0].tall));
  resources.forEach(r=>r.dispose());paint.dispose();
});
