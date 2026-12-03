import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {projectHollowSoulFloor,addHollowSoulFloor} from '../plate/hollow-soul-floor.js';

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
