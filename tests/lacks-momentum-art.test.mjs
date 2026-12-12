import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {addDepthCourse} from '../plate/course-slope.js';
import {ZERO_MAPS} from '../plate/zero-maps.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const course=ZERO_MAPS.find(m=>m.id==='lacks-momentum').depthCourse;

for(const reduced of [false,true]){
  test('Lacks Momentum keeps both drops open above the shelf at '+(reduced?'reduced':'full')+' detail',()=>{
    const stage=new T.Group();
    addDepthCourse(T,stage,g=>g,course);
    stage.updateMatrixWorld(true);
    assert.equal(stage.children.length,course.plates.length);
    for(const mesh of stage.children){
      if(reduced)mesh.geometry=mesh.reliefLod.geometry;
      assert.ok(!mesh.material.map && !mesh.geometry.attributes.uv);
    }

    // Probe both edges and the entire fall through to the walkable shelf.
    const down=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0));
    function floor(x,z){
      down.ray.origin.set(x,-300,z);
      return down.intersectObjects(stage.children)[0]?.object.userData.plateId;
    }
    for(const [left,right,from,to] of [[805,847,'west-lip','skipping-stone'],[980,1011,'skipping-stone','east-island']]){
      for(const z of [77,98,129]){
        assert.equal(floor(left-.01,z),'momentum-'+from);
        assert.equal(floor(right+.01,z),'momentum-'+to);
        for(let x=left+.5;x<right;x++)assert.equal(floor(x,z),'momentum-catch-shelf');
      }
    }

    // Two distinct points on the underside remain visible from below.
    const up=new T.Raycaster(new T.Vector3(),new T.Vector3(0,1,0));
    const heights=[888,914,950].map(x=>{
      up.ray.origin.set(x,-515,107);
      const [hit]=up.intersectObjects(stage.children);
      assert.equal(hit.object.userData.plateId,'momentum-skipping-stone');
      return hit.point.y;
    });
    assert.ok(heights[1]>Math.max(heights[0],heights[2])+8);
    const stone=stage.children.find(m=>m.userData.plateId==='momentum-skipping-stone');
    const bounds=new T.Box3().setFromObject(stone);
    assert.equal(bounds.max.y,-382);
    assert.ok(bounds.min.y>=-516+80);
  });
}
