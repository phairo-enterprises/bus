import assert from 'node:assert/strict';
import test from 'node:test';
import {integrateBillboardCells,sameNearestGrid} from '../plate/canvas-center-bands.js';
import {centerRasterPitch} from '../plate/plate-display.js';

test('a newly admitted Canvas grid starts at the pitch that it replaces',()=>{
  for(const [threshold,distance] of [[1.25,0],[2,.9]]){
    const before=centerRasterPitch(threshold-1e-6,distance);
    const after=centerRasterPitch(threshold+1e-6,distance);
    assert.ok(Math.abs(after-before)<3e-6);
  }
  for(const core of [1.3773,2.2925,3.3333,48]){
    assert.equal(centerRasterPitch(core,0),core);
    assert.equal(centerRasterPitch(core,1),1);
  }
});

test('direct admission agrees with nearest source indices across the entire viewport',()=>{
  const w=1123,h=637,outX=1685/w,outY=956/h;
  for(const shift of [-.49,.49]){
    const sx=outX+shift/w,sy=outY-shift/h;
    assert.ok(sameNearestGrid(sx,sy,outX,outY,w,h));
    for(let i=0;i<1685;i++)assert.equal(Math.floor((i+.5)*sx/outX),i);
    for(let i=0;i<956;i++)assert.equal(Math.floor((i+.5)*sy/outY),i);
  }
  assert.equal(sameNearestGrid(outX+.51/w,outY,outX,outY,w,h),false);
  assert.equal(sameNearestGrid(outX,outY-.51/h,outX,outY,w,h),false);
});

test('a small opaque sprite keeps its coverage when it crosses cell corners',()=>{
  const samples=8,span=2*samples;
  for(let offset=0;offset<=samples;offset++){
    const high=new Uint8ClampedArray(span*span*4);
    for(let y=0;y<span;y++)for(let x=0;x<span;x++){
      const inside=x>=offset && x<offset+samples && y>=offset && y<offset+samples;
      high.set(inside?[17,150,203,255]:[255,0,255,0],(y*span+x)*4);
    }
    const result={width:2,height:2,data:new Uint8ClampedArray(16)};
    integrateBillboardCells(high,result,samples);
    let coverage=0;
    for(let i=0;i<16;i+=4){
      const alpha=result.data[i+3];coverage+=alpha;
      if(alpha)assert.deepEqual([...result.data.subarray(i,i+3)],[17,150,203]);
    }
    assert.ok(Math.abs(coverage-255)<=2);
  }
});
