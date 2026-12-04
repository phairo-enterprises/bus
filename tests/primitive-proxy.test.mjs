import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {buildCourt} from '../plate/arcade-court.js';
import {bakePrimitiveGeometry} from '../plate/primitive-proxy.js';
import {createEnvironmentProxies} from '../plate/environment-proxy.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
test('the real courtyard arch uses a lower-triangle ring at distance and preserves material and aperture',()=>{
  const stage=new T.Group(),resources=new Set(),own=r=>(resources.add(r),r);
  buildCourt(T,stage,own,own(new T.BoxGeometry(1,1,1)));
  const ring=stage.children.find(o=>o.geometry?.type==='TorusGeometry');
  const original=ring.geometry,paint=ring.material;
  const camera=new T.PerspectiveCamera(60,1,1,10000),proxies=createEnvironmentProxies(T);
  try{
    stage.updateWorldMatrix(true,true);
    proxies.index(stage,new Set([ring]),'backup-strats');
    camera.position.copy(ring.position);camera.position.z+=4000;
    camera.lookAt(ring.position);camera.updateMatrixWorld(true);
    proxies.prepare([camera.position],camera,512,()=>28);
    assert.equal(proxies.select(ring,130,28,camera,512),true);
    assert.equal(original.index.count/3,768);
    assert.equal(ring.geometry.index.count/3,192);
    assert.equal(ring.material,paint);
    const ray=new T.Raycaster(camera.position,new T.Vector3(0,0,-1));
    assert.equal(ray.intersectObject(ring).length,0);
    camera.position.x+=ring.scale.x;
    ray.set(camera.position,new T.Vector3(0,0,-1));
    assert.ok(ray.intersectObject(ring).length>0);
    assert.equal(proxies.select(ring,20,28,camera,512),false);
    assert.equal(ring.geometry,original);
  }finally{proxies.dispose();for(const r of resources)r.dispose();}
});

test('sphere LOD copies authored UVs and normals, rejects edited primitives and reports the actual midpoint displacement',()=>{
  const g=new T.SphereGeometry(5,16,12);
  const bake=bakePrimitiveGeometry(T,g);
  try{
    assert.ok(bake.error>0 && bake.error<1);
    const hi=g.attributes,lo=bake.geometry.attributes;
    for(let y=0;y<=6;y++)for(let x=0;x<=8;x++){
      const a=y*9+x,b=2*y*17+2*x;
      for(const key of ['uv','normal','position']){
        assert.equal(lo[key].getX(a),hi[key].getX(b));
        assert.equal(lo[key].getY(a),hi[key].getY(b));
      }
    }
    const p=new T.Vector3(),q=new T.Vector3(),r=new T.Vector3(),src=hi.position;
    let measured=0;
    for(let y=0;y<12;y+=2)for(let x=0;x<16;x+=2){
      const start=y*17+x;
      for(const [a,b] of [[start,start+2],[start,start+34],[start,start+36],
        [start+2,start+36],[start+34,start+36]]){
        p.fromBufferAttribute(src,a);q.fromBufferAttribute(src,b);
        r.fromBufferAttribute(src,(a+b)/2);
        measured=Math.max(measured,r.distanceTo(p.lerp(q,.5)));
      }
    }
    assert.ok(Math.abs(measured-bake.error)<1e-9);
    g.rotateX(.3);assert.equal(bakePrimitiveGeometry(T,g),null);
  }finally{bake.geometry.dispose();g.dispose();}
});
