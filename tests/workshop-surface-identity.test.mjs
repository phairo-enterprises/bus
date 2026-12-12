import test from 'node:test';
import assert from 'node:assert/strict';
import {physicalWorkshopPart} from '../plate/community-workshop-geometry.js';
import {primitiveMesh,transformMeshes} from '../plate/workshop-mesh-transforms.js';

const pose={x:-10,y:170,z:21,plateId:'hill',placement:'ridge',serial:2,turn:0};
const ramp={...pose,asset:'shape/ramp',size:[120,16,80],rise:[50,-20]};
function orientedOutward({vertices,faces}){
  const center=[0,1,2].map(i=>vertices.reduce((sum,p)=>sum+p[i],0)/vertices.length);
  for(const face of faces){
    const [a,b,c]=face.map(i=>vertices[i]);
    const u=b.map((x,i)=>x-a[i]),v=c.map((x,i)=>x-a[i]);
    const normal=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    assert.ok(normal.reduce((sum,x,i)=>sum+x*(a[i]-center[i]),0)>0,'Inward face '+face);
  }
}

test('converted contact survives vertex renumbering, face ordering, winding and opposite planar diagonals',()=>{
  for(const original of [ramp,{...pose,asset:'shape/box'},{...ramp,rise:[65536,64000]},{...ramp,rise:[-65536,-64000]}]){
    for(let turn=0;turn<4;turn++){
      const part={...original,turn},converted=primitiveMesh(part);
      orientedOutward(converted.mesh);
      for(const floor of [0,430])assert.deepEqual(physicalWorkshopPart(converted,floor),physicalWorkshopPart(part,floor));
      converted.mesh.vertices.reverse();
      converted.mesh.faces=converted.mesh.faces.map(([a,b,c])=>[7-b,7-a,7-c]).reverse();
      for(const floor of [0,430])assert.deepEqual(physicalWorkshopPart(converted,floor).plates,physicalWorkshopPart(part,floor).plates);
      const alternate=primitiveMesh(part);
      alternate.mesh.faces.splice(0,2,[0,3,1],[1,3,2]);
      orientedOutward(alternate.mesh);
      assert.deepEqual(physicalWorkshopPart(alternate),physicalWorkshopPart(part));
    }
  }
});

test('missing, overlapping, displaced and nonplanar triangles never regain slab contact',()=>{
  for(const edit of [
    m=>m.faces.pop(),
    m=>m.faces[0]=m.faces[1],
    m=>m.faces[0]=[0,3,1],
    m=>m.faces[0]=[0,1,6],
    m=>m.vertices[0][1]++
  ]){
    const part=primitiveMesh(ramp);
    edit(part.mesh);
    const {plates,roundSolids}=physicalWorkshopPart(part);
    assert.equal(plates.length,0);
    assert.equal(roundSolids.length,part.mesh.faces.length);
  }
});

test('all eight reflection parities and four turns preserve outward base and detail winding',()=>{
  const part=primitiveMesh(ramp);
  part.detail=structuredClone(part.mesh);
  part.detail.faces.splice(0,2,[0,3,1],[1,3,2]);
  for(let mask=0;mask<8;mask++)for(let turn=0;turn<4;turn++){
    const scale=[1,2,3].map((n,i)=>mask&(1<<i)?-n:n);
    const result=transformMeshes(part,{scale,turn,divisor:2,offset:[15,-8,21]});
    orientedOutward(result.mesh);
    orientedOutward(result.detail);
  }
  const pair={...part,detail:{vertices:[...part.mesh.vertices,[1,0,0]],faces:[...part.mesh.faces,[1,2,8]]}};
  assert.throws(()=>transformMeshes(pair,{divisor:2}),/whole numbers/);
});
