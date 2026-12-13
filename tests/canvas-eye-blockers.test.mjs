import test from 'node:test';
import assert from 'node:assert/strict';
import {createCanvasEyeOcclusion} from '../plate/canvas-eye-occlusion.js';

const point=(x,y,z)=>({x,y,z});
const ray=(wx,wy,wz)=>({wx,wy,wz});
function panel(depth,left,right,bottom,top,z,near){
  depth.add(point(left,bottom,z),point(left,top,z),point(right,top,z),2,false,point(right,bottom,z),near);
}

test('covered faces, late additions and frame resets preserve partial clip planes and depth order',()=>{
  const depth=createCanvasEyeOcclusion();
  const sample=()=>depth.blockers(ray(-18,0,20),ray(18,0,20));
  depth.reset(0,0,0);
  panel(depth,2,4,-2,2,6);
  panel(depth,-1,1,-1,1,9); // Fully behind the nearer centre panel.
  panel(depth,-2,2,-2,2,4);
  const first=sample(),snapshot=structuredClone(first);
  assert.deepEqual(first.map(planes=>planes[0].constant),[-4.0001,-6.0001]);
  assert.deepEqual(first.map(planes=>planes.length),[5,5]);
  assert.ok(first[0][1].normal.x>0 && first[0][2].normal.y<0 &&
    first[0][3].normal.x<0 && first[0][4].normal.y>0);
  panel(depth,-5,-3,-2,2,7);
  const late=sample();
  assert.deepEqual(late.map(planes=>planes[0].constant),[-4.0001,-6.0001,-7.0001]);
  assert.strictEqual(late[0],first[0]);
  assert.strictEqual(late[1],first[1]);
  depth.reset(0,0,0);
  assert.equal(depth.active,false);
  assert.deepEqual(sample(),[]);
  panel(depth,-5,5,-1,1,5);
  sample();
  assert.deepEqual(first,snapshot);
});

test('invalid and back-facing blockers leave no coefficients before a mirrored face and exact cap tie',()=>{
  const depth=createCanvasEyeOcclusion();
  depth.reset(0,0,0);
  const a=point(-2,-2,4),b=point(-2,2,4),c=point(2,2,4),d=point(2,-2,4);
  depth.add(a,b,c,2,false,c);
  depth.add(a,b,c,1,false,d);
  assert.equal(depth.active,false);
  depth.add(a,b,c,1,true,d);
  depth.add(a,b,c,2,false,d);
  const at=z=>depth.blockers(ray(0,0,z),ray(0,1,z));
  assert.deepEqual(at(4.0001-4*Number.EPSILON),[]);
  assert.equal(at(4.0001),null);
  const both=depth.blockers(ray(-18,0,20),ray(18,0,20));
  assert.equal(both.length,2);
  assert.deepEqual(both[0],both[1]);
  assert.notStrictEqual(both[0],both[1]);
});

test('an oblique near plane through body clearance keeps variable polygon lengths and the open seam',()=>{
  const depth=createCanvasEyeOcclusion();
  depth.reset(0,0,0);
  panel(depth,-30,30,-30,30,4,{distanceToPoint:p=>p.x+p.y-7});
  const across=depth.blockers(ray(-100,0,8),ray(100,0,8));
  assert.deepEqual(across.map(planes=>[planes.length,planes[0].constant]),[[4,-4.0001],[6,-4.0001]]);
  assert.deepEqual(depth.blockers(ray(5,-5,8),ray(-5,5,8)),[]);
});

test('axis crossings in every direction keep the same full, partial and clear classifications',()=>{
  const depth=createCanvasEyeOcclusion();
  for(const origin of [0,2**24])for(const sign of [-1,1])for(let axis=0;axis<3;axis++){
    depth.reset(origin,origin,origin);
    const coords=(u,v,z)=>{
      const xyz=[origin+u,origin+v,origin+sign*z];
      return [...xyz.slice(axis),...xyz.slice(0,axis)];
    };
    const p=(x,y)=>point(...coords(x,y,4)),r=(x,y)=>ray(...coords(x,y,8));
    depth.add(p(-2,-2),p(-2,2),p(2,2),2,false,p(2,-2));
    assert.equal(depth.blockers(r(-1,0),r(1,0),r(0,1)),null);
    assert.deepEqual(depth.blockers(r(5,0),r(8,0),r(7,1)),[]);
    assert.equal(depth.blockers(r(-10,0),r(10,0),r(0,8)).length,1);
  }
});

test('stationary resubmission has fresh public planes, stable late additions and an empty reset',()=>{
  const depth=createCanvasEyeOcclusion();
  const sample=()=>depth.blockers(ray(-18,0,20),ray(18,0,20));
  let previous;
  for(let frame=0;frame<5;frame++){
    depth.reset(0,0,0);
    assert.equal(depth.active,false);
    assert.deepEqual(sample(),[]);
    panel(depth,-2,2,-2,2,4);
    panel(depth,2,4,-2,2,6);
    panel(depth,-1,1,-1,1,9);
    const current=sample();
    assert.deepEqual(current.map(p=>p[0].constant),[-4.0001,-6.0001]);
    assert.notStrictEqual(current[0],previous);
    assert.strictEqual(sample()[0],current[0]);
    if(frame===2){
      panel(depth,-5,-3,-2,2,7);
      const late=sample();
      assert.deepEqual(late.map(p=>p[0].constant),[-4.0001,-6.0001,-7.0001]);
      assert.strictEqual(late[0],current[0]);
    }
    previous=current[0];
    previous[0].constant=999;
  }
  depth.reset(0,0,0);
  assert.deepEqual(sample(),[]);
});

test('stationary resubmission checks both registration planes and vertices moved before finish',()=>{
  const depth=createCanvasEyeOcclusion();
  function frame(mirror=false,shift=false){
    depth.reset(0,0,0);
    const a=point(2,-2,4),b=point(2,2,4),c=point(4,2,4),d=point(4,-2,4);
    const vertices=[a,b,c,d];
    if(mirror)for(const p of vertices)p.x=-p.x;
    depth.add(a,b,c,2,false,d);
    // Reflection preserves centroid depth. Restoring the coordinates before
    // finish must not replace the registered planes with the previous set.
    if(mirror)for(const p of vertices)p.x=-p.x;
    if(shift)for(const p of vertices)p.x+=100;
    depth.finish();
    return depth.blockers(ray(6,0,8),ray(6,1,8));
  }
  for(let i=0;i<3;i++)assert.equal(frame(),null);
  assert.deepEqual(frame(true,false),[]);
  for(let i=0;i<3;i++)assert.equal(frame(),null);
  assert.deepEqual(frame(false,true),[]);
  assert.equal(frame(),null);
});

test('late depth runs merge stably across the zero axis regardless of insertion order',()=>{
  const depth=createCanvasEyeOcclusion();
  depth.reset(0,0,0);
  for(const z of [13,5,12,6,11,7,10,8,9]){
    // The two centroids have opposite x coordinates and equal squared depths.
    // Submit the positive side first. The negative bin is visited first.
    panel(depth,3,6,-2,2,z);
    panel(depth,-5,-2,-2,2,z);
    depth.finish();
  }
  const hits=depth.blockers(ray(-50,0,32),ray(50,0,32));
  const expected=[];
  for(let z=5;z<=13;z++)expected.push([-z-.0001,1],[-z-.0001,-1]);
  assert.deepEqual(hits.map(p=>[p[0].constant,Math.sign(p[1].normal.z)]),expected);
});

test('dense, sparse and empty eyes clear old sectors on stationary and moving resets',()=>{
  const depth=createCanvasEyeOcclusion();
  let earlier;
  for(const [x,mode] of [[0,2],[0,2],[0,1],[0,-1],[0,0],[1,2],[-1,1],[1,-1],[-1,0]]){
    depth.reset(x,0,0);
    assert.equal(depth.active,false);
    for(const side of [-1,1]){
      if(mode===2)panel(depth,x-64,x+64,-64,64,side*4);
      else if(mode===side)panel(depth,x-.5,x+.5,-.5,.5,side*4);
    }
    depth.finish();
    for(const side of [-1,1]){
      const r=u=>ray(x+u,0,side*8);
      const center=depth.blockers(r(-.1),r(.1));
      assert.deepEqual(center,mode===2 || mode===side?null:[]);
      assert.deepEqual(depth.blockers(r(6),r(8)),mode===2?null:[]);
      if(mode===side){
        const partial=depth.blockers(r(-2),r(2));
        assert.equal(partial.length,1);
        assert.equal(partial[0][0].normal.z,side);
        if(!earlier)earlier=partial;
      }
    }
  }
  assert.equal(earlier[0][0].normal.z,1);
});
