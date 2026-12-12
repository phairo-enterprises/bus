import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {buildCourseTerrain} from '../plate/course-terrain.js';
import {createEnvironmentProxies} from '../plate/environment-proxy.js';
import {ZERO_MAPS} from '../plate/zero-maps.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const map=ZERO_MAPS.find(m=>m.id==='mark-bridge');
const plates=map.depthCourse.plates;

function terrain(){
  const stage=new T.Group(),box=new T.BoxGeometry(),paint=new T.MeshBasicMaterial();
  function block(parent,x,y,z,w,h,d){
    const mesh=new T.Mesh(box,paint);
    mesh.position.set(x,y,z);mesh.scale.set(w,h,d);parent.add(mesh);
    return mesh;
  }
  buildCourseTerrain(T,stage,x=>x,map,block,()=>paint);
  stage.updateMatrixWorld(true);
  const bridge=stage.children.filter(m=>m.userData.plateId);
  assert.deepEqual(bridge.map(m=>m.userData.plateId),plates.map(p=>p.id));
  return {stage,bridge};
}

// Flat shading duplicates vertices per face. Weld by position before
// counting edge uses so that a split or missing face fails the check.
function closedShell(g,id){
  const pos=g.attributes.position,indices=g.index.array;
  const keys=Array.from({length:pos.count},(_,i)=>new T.Vector3().fromBufferAttribute(pos,i).toArray().join(','));
  const edges=new Set();
  for(let i=0;i<indices.length;i+=3){
    for(let j=0;j<3;j++){
      const a=keys[indices[i+j]],b=keys[indices[i+(j+1)%3]];
      assert.notEqual(a,b,id);
      assert.ok(!edges.has(a+'|'+b),id);
      edges.add(a+'|'+b);
    }
  }
  for(const edge of edges)assert.ok(edges.has(edge.split('|').reverse().join('|')),id+' '+edge);
}

test('Mark Bridge keeps open arches, connected bearings and level footings in both meshes',()=>{
  const {bridge}=terrain();
  const across=new T.Vector3(0,0,1);
  for(const [i,mesh] of bridge.entries()){
    const p=plates[i],w=p.maxX-p.minX;
    assert.ok(mesh.material.vertexColors && !mesh.material.map);
    for(const g of [mesh.geometry,mesh.reliefLod.geometry]){
      assert.ok(!g.attributes.uv);
      closedShell(g,p.id);
      // Raycast the actual reduced triangles, bypassing source-only picking.
      const surface=new T.Mesh(g,mesh.material);
      const hit=(u,depth)=>new T.Raycaster(new T.Vector3(u*w,-p.gradeX*u-depth,-1),across)
        .intersectObject(surface)[0];
      if(p.id.endsWith('-span')||p.id.endsWith('-gangway')||p.gradeX){
        for(const u of [.10,.90]){
          assert.ok(!hit(u,21),p.id+' opening above arch');
          assert.ok(hit(u,37),p.id+' arch');
          assert.ok(!hit(u,52),p.id+' opening below arch');
        }
        assert.ok(hit(.5,18) && !hit(.5,30),p.id+' apex');
        for(const sign of [-1,1]){
          const neighbor=bridge[i+sign];
          const pier=new T.Mesh(g===mesh.geometry?neighbor.geometry:neighbor.reliefLod.geometry,mesh.material);
          const end=sign<0?p.minX:p.maxX,y=-p.floor-(sign<0?0:p.gradeX)-52,z=(p.minZ+p.maxZ)/2;
          // Opposed rays from inside the joint must hit the same plane.
          for(const [part,origin,dir] of [[pier,neighbor.position,sign],[surface,mesh.position,-sign]]){
            const start=new T.Vector3(end-dir*2,y,z).sub(origin);
            const ray=new T.Raycaster(start,new T.Vector3(dir,0,0));
            assert.equal(ray.intersectObject(part)[0]?.distance,2,p.id+' bearing');
          }
        }
      }else{
        assert.ok(hit(.5,90),p.id+' pier');
        g.computeBoundingBox();
        assert.equal(g.boundingBox.min.y+mesh.position.y,-map.spawn[1]-122,p.id);
      }
    }
  }
});

test('Mark Bridge swaps all supports at distance and leaves all seven center jumps open',t=>{
  const {stage,bridge}=terrain(),lod=createEnvironmentProxies(T);
  const camera=new T.PerspectiveCamera(52,2,.1,30000);
  const source=bridge.map(m=>m.geometry);
  lod.index(stage,new Set(bridge),map.id);
  t.after(()=>lod.dispose());
  for(const far of [false,true,false]){
    camera.position.set(778,-350,far?6000:550);
    camera.lookAt(778,-425,0);camera.updateMatrixWorld(true);
    for(const [i,mesh] of bridge.entries()){
      assert.equal(lod.select(mesh,100,28,camera,640),far);
      assert.equal(mesh.geometry,far?mesh.reliefLod.geometry:source[i]);
    }
    if(far){
      const {active,sourceTriangles,proxyTriangles}=lod.inspect();
      assert.equal(active,plates.length);
      assert.ok(proxyTriangles<sourceTriangles);
      t.diagnostic(active+' sections · '+sourceTriangles+' detailed triangles · '+proxyTriangles+' reduced');
    }
    const down=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0));
    for(const [i,[x,y,w]] of map.platforms.entries()){
      down.ray.origin.set(x+w/2,0,0);
      assert.equal(down.intersectObjects(stage.children)[0].point.y,-y);
      const next=map.platforms[i+1];
      if(!next)break;
      down.ray.origin.x=(x+w+next[0])/2;
      assert.equal(down.intersectObjects(stage.children).length,0);
    }
  }
});
