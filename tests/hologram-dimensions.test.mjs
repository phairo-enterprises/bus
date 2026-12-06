import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {cabinetHologram} from '../plate/cabinet-hologram.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const cases=[
  ['tapered cylinder',()=>new T.CylinderGeometry(.8,1,1.6,48,4)],
  ['partial sphere',()=>new T.SphereGeometry(1,32,16,.2,3.7,.25,2.3)],
  ['rotated and stretched sphere',()=>new T.SphereGeometry(1,32,16).rotateX(.33).scale(2,3,4)],
  ['rotated open torus',()=>new T.TorusGeometry(1,.2,12,24,4.7).rotateY(.5)]
];
for(const [name,build] of cases){
  test('hologram retains the size of a '+name+' at every detail stop',()=>{
    const mesh=new T.Mesh(build(),new T.MeshBasicMaterial());
    mesh.scale.set(2,3,4);mesh.position.set(31,57,-42);
    const expected=new T.Box3().setFromObject(mesh),costs=[];
    try{
      for(const limit of [24,48,128,384,Infinity]){
        const {parts,cost}=cabinetHologram(mesh,1,limit,T);
        const drawn=new T.Box3().setFromPoints(parts[0].vertices);
        assert.ok(drawn.min.distanceTo(expected.min)<1e-6 && drawn.max.distanceTo(expected.max)<1e-6,
          'submitted vertices retain all six authored extrema at '+limit);
        costs.push(cost);
      }
      assert.ok(costs[0]<costs[4] && costs.every((cost,i)=>i===0 || cost>=costs[i-1]),costs.join(', '));
      assert.equal(costs[4],mesh.geometry.index.count/3);
    }finally{mesh.geometry.dispose();mesh.material.dispose();}
  });
}

test('editing a previously omitted vertex updates the cached holographic outline',()=>{
  const mesh=new T.Mesh(new T.CylinderGeometry(1,1,1,48,4),new T.MeshBasicMaterial());
  try{
    const sample=()=>cabinetHologram(mesh,1,24,T).parts[0];
    const used=new Set(sample().sources);
    const vertex=mesh.geometry.index.array.find(i=>!used.has(i));
    assert.notEqual(vertex,undefined);
    const positions=mesh.geometry.getAttribute('position');
    positions.setX(vertex,8);
    positions.needsUpdate=true;
    assert.equal(Math.max(...sample().vertices.map(p=>p.x)),8);
  }finally{mesh.geometry.dispose();mesh.material.dispose();}
});
