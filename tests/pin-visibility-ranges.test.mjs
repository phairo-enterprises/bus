import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {cabinetHologram} from '../plate/cabinet-hologram.js';
import {createPinVisibilitySelector} from '../plate/pin-visibility.js';

const T = createRequire(import.meta.url)('../vendor/three-r128.min.js');
const eye = {type:'directional', position:{x:0,y:16,z:0}, yaw:0, reach:128};
const paint = new T.MeshBasicMaterial({side:T.DoubleSide});

// A single leading triangle puts the near blocker across a range boundary.
function batch(split=false) {
  const positions=split ? [4094,14,16,4098,14,16,4098,18,16] : [];
  for (let i=0;i<49;i++) {
    const x=i===11 ? 0 : i===48 ? 1 : 4096;
    const z=i===48 ? 128 : 16;
    positions.push(x-2,14,z, x+2,14,z, x+2,18,z, x-2,14,z, x+2,18,z, x-2,18,z);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  const mesh=new T.Mesh(geometry,paint);
  mesh.userData.staticGround=true;
  mesh.userData.surveySurface=true;
  return mesh;
}

test('static pin ranges skip distant runs but retain exact reach, order and changing poses',()=>{
  const mesh=batch(), model=cabinetHologram(mesh,1,Infinity,T,true);
  const metrics={}, select=createPinVisibilitySelector(T);
  const read=()=>select({map:{},local:{...eye,type:'point'},localExtent:128,
    localHologram:true,metrics,queryGeometry:()=>model.parts});
  const point=model.parts[0].vertices[100], x=point.x;
  let reads=0;
  Object.defineProperty(point,'x',{get(){reads++;return x;},set(v){assert.equal(v,x);}});
  const first=read();
  assert.ok(reads>0);
  assert.deepEqual([...new Set(first.map(p=>p.primitive))],[22,23]);
  assert.equal(metrics.preparedPrimitives,4); // Two triangles exactly at the far plane reach the clipper.
  reads=0;
  assert.deepEqual(read(),first);
  assert.equal(reads,0);
  mesh.position.z=-512;
  model.refresh();
  assert.deepEqual(read(),[]);
  mesh.position.z=0;
  model.refresh();
  assert.deepEqual(read(),first);
});

test('registered batches preserve shadow quads, draw limits and material groups after edits',()=>{
  const target=new T.Mesh(new T.PlaneGeometry(1,1),paint);
  target.position.set(0,16,32);
  for (const split of [false,true]) {
    const mesh=batch(split), geometry=mesh.geometry;
    if (!split) {
      geometry.setIndex(Array.from({length:geometry.attributes.position.count},(_,i)=>i));
      mesh.userData.surveySurface=false;
      mesh.userData.startingEnds=[geometry.index.count];
    }
    const control=createPinVisibilitySelector(T), ranged=createPinVisibilitySelector(T);
    function match(pins=[eye]) {
      const queryGeometry=()=>[mesh,target].flatMap(m=>cabinetHologram(m,1,Infinity,T,true).parts);
      mesh.userData.staticGround=false;
      const direct=control({map:{},queryGeometry,pins});
      mesh.userData.staticGround=true;
      const actual=ranged({map:{},queryGeometry,pins});
      assert.deepEqual(actual,direct);
      return actual.some(p=>p.mesh===target);
    }
    assert.equal(match(),false);
    mesh.position.x=-4096;
    assert.equal(match(),false);
    mesh.position.x=0;
    mesh.scale.x=-1;
    match([{...eye,type:'point'},{...eye,yaw:Math.PI/2}]);
    geometry.setDrawRange(75,Infinity);
    assert.equal(match(),true);
    geometry.setDrawRange(0,Infinity);
    const start=split ? 69 : 66;
    const {position}=geometry.attributes;
    if (split) {
      for (let i=start;i<start+6;i++) position.setX(i,position.getX(i)+512);
      position.needsUpdate=true;
    } else {
      for (let i=start;i<start+6;i++) geometry.index.setX(i,i+6);
      geometry.index.needsUpdate=true;
    }
    assert.equal(match(),true);
    geometry.addGroup(0,150,0);
    geometry.addGroup(150,position.count-150,1);
    mesh.material=[paint,new T.MeshBasicMaterial({transparent:true,opacity:.44,side:T.DoubleSide})];
    mesh.position.x=4096;
    assert.equal(match(),false);
    geometry.groups[0].count=0;
    assert.equal(match(),true);
  }
});
