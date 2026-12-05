import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createCityParcels} from '../plate/city-render-parcels.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

function buildModel(meshes){
  const stage=new T.Group(),city=new T.Group(),dock=new T.Group(),snapshots=new Map();
  city.userData.citySource='district';
  dock.userData.cityVisits=['district'];
  city.add(...meshes);
  stage.add(city,dock);
  createCityParcels(T,stage,snapshots,'world');
  return [...snapshots.values()][0].parts[0];
}

test('city parcels index repeated corners without changing triangle order, transform, normals or paint',()=>{
  const box=new T.BoxGeometry(3,4,6),paint=new T.MeshStandardMaterial({color:0x5588cc,vertexColors:true});
  const colors=new Float32Array(box.attributes.position.count*3).map((_,i)=>(i+1)/80);
  box.setAttribute('color',new T.BufferAttribute(colors,3));
  const facade=new T.Mesh(box,paint),second=new T.Mesh(box,paint.clone());
  facade.position.set(-7,8,2);facade.scale.set(2,.4,1.2);facade.rotation.y=.37;
  second.position.set(5,-4,1);second.material.color.setHex(0xee4444);
  const plain=new T.Mesh(new T.PlaneGeometry(3,1).toNonIndexed(),new T.MeshStandardMaterial());
  plain.position.set(2,3,-8);
  const meshes=[facade,second,plain],model=buildModel(meshes);
  const g=model.geometry,attributes=g.attributes;
  assert.ok(g.index.array instanceof Uint16Array);
  assert.equal(attributes.position.count,54);
  assert.equal(g.index.count,78);
  const vector=new T.Vector3(),normalMatrix=new T.Matrix3();
  let corner=0;
  for(const mesh of meshes){
    const {position,normal,color}=mesh.geometry.attributes,index=mesh.geometry.index,tint=mesh.material.color;
    normalMatrix.getNormalMatrix(mesh.matrixWorld);
    for(let i=0;i<(index?.count??position.count);i++){
      const src=index?index.getX(i):i,dest=g.index.getX(corner++);
      const check=(attribute,expected)=>assert.deepEqual(vector.fromBufferAttribute(attribute,dest).toArray(),expected.map(Math.fround));
      check(attributes.position,vector.fromBufferAttribute(position,src).applyMatrix4(mesh.matrixWorld).sub(model.position).toArray());
      check(attributes.normal,vector.fromBufferAttribute(normal,src).applyNormalMatrix(normalMatrix).toArray());
      check(attributes.color,[tint.r*(color?.getX(src)??1),tint.g*(color?.getY(src)??1),tint.b*(color?.getZ(src)??1)]);
    }
  }
});

test('city parcels keep plain draws when indices grow storage or exceed the portable index range',()=>{
  const paint=new T.MeshBasicMaterial(),plain=new T.PlaneGeometry(1,1).toNonIndexed();
  assert.equal(buildModel([new T.Mesh(plain,paint)]).geometry.index,null);
  const grid=new T.PlaneGeometry(1,1,1,32767);
  assert.equal(grid.attributes.position.count,65536);
  const merged=buildModel([new T.Mesh(grid,paint)]).geometry;
  assert.equal(merged.index,null);
  assert.equal(merged.attributes.position.count,grid.index.count);
  const expected=new T.Vector3().fromBufferAttribute(grid.attributes.position,65535);
  const slot=grid.index.array.indexOf(65535);
  assert.ok(slot>=0);
  assert.deepEqual(new T.Vector3().fromBufferAttribute(merged.attributes.position,slot),expected);
});
