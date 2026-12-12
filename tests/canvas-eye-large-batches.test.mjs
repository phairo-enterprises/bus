import test from 'node:test';
import assert from 'node:assert/strict';
import {createCanvasEyeOcclusion} from '../plate/canvas-eye-occlusion.js';

const point=(x,y,z)=>({x,y,z});
const ray=(wx,wy,wz)=>({wx,wy,wz});

test('large stationary batches check final vertex positions and survive a full snapshot',()=>{
  const depth=createCanvasEyeOcclusion();
  const flat=[point(.1,.1,-10),point(.1,.4,-10),point(.4,.4,-10),point(.4,.1,-10)];
  const skew=[point(-.1,.1,-10),point(.1,.4,-10.1),point(.4,.2,-10.2),point(.2,-.1,-10.1)];
  function frame([a,b,c,d],move=false){
    depth.reset(0,0,0);
    // 37,450 raw quads exceed 4 MiB. A single closer panel covers the
    // repeated faces so registration stays linear, even on a cold frame.
    depth.add(point(-1,-1,-2),point(-1,1,-2),point(1,1,-2),2,false,point(1,-1,-2));
    for(let i=0;i<37450;i++)depth.add(a,b,c,2,false,d);
    const v=[point(-2,-2,4),point(-2,2,4),point(2,2,4),point(2,-2,4)];
    depth.add(v[0],v[1],v[2],2,false,v[3]);
    if(move)for(const p of v)p.x+=70;
    depth.finish();
    return depth.blockers(ray(0,0,8),ray(.1,.1,8));
  }
  const sample=()=>depth.blockers(ray(-18,0,20),ray(18,0,20))[0];
  assert.equal(frame(flat),null);
  const first=sample();
  first[0].constant=999;
  assert.equal(frame(flat),null);
  assert.notStrictEqual(sample(),first);
  assert.equal(sample()[0].constant,-4.0001);
  assert.deepEqual(frame(flat,true),[]);
  assert.equal(frame(flat),null);
  // Every adjacent coordinate changes, forcing the uncached path. The
  // trailing panel must still be indexed, with no stale prefix on reset.
  assert.equal(frame(skew),null);
  assert.deepEqual(frame(skew,true),[]);
  assert.equal(frame(flat),null);
});

test('opposing side and cap misses keep partial blocker planes in registration order',()=>{
  const depth=createCanvasEyeOcclusion();
  depth.reset(0,0,0);
  depth.add(point(-2,-2,4),point(-2,2,4),point(2,2,4),2,false,point(2,-2,4));
  const sample=()=>depth.blockers(ray(-8,0,8),ray(8,0,8))[0];
  const expected=structuredClone(sample());
  for(const [x,y,z] of [[4.01,0,8],[0,-4.01,8],[-4.01,0,8],[0,4.01,8],[0,0,4]]){
    assert.deepEqual(depth.blockers(ray(x,y,z),ray(x,y,z)),[]);
    assert.equal(depth.blockers(ray(0,0,8),ray(.1,.1,8)),null);
    assert.deepEqual(sample(),expected);
  }
});
