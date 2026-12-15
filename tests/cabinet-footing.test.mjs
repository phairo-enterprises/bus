import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {cabinetBodies,cabinetGlass} from '../plate/cabinet-shell.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

for(const kind of ['cabinet','handheld']){
  test(kind+' enamel meets the floor on every side at both detail levels',()=>{
    const make=cabinetBodies(T,x=>x);
    const [,y,,,height]=cabinetGlass(kind==='handheld')[0];
    const floor=y-height/2;
    for(const [detailed,glazed] of [[true,true],[true,false],[false,false]]){
      const body=make({kind,color:0xffff00},detailed,null,glazed);
      assert.equal(new T.Box3().setFromObject(body).min.y,floor);
      // Exclude glass and the selection marker. Floor contact must come
      // from the solid cabinet itself, even in an unselected station.
      for(const [x,z] of [[0,1],[0,-1],[1,0],[-1,0]]){
        const origin=new T.Vector3(32*x,floor+.25,32*z);
        const ray=new T.Raycaster(origin,new T.Vector3(-x,0,-z),0,32);
        assert.ok(ray.intersectObject(body).length,'open foot at '+x+','+z);
      }
    }
  });
}
