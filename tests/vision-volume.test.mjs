import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createVisionVolume,visionWallRadius} from '../plate/vision-volume.js';
import {screenPoint,visiblePrimitive} from '../plate/canvas-panorama.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const actor={x:0,y:0,z:0,lookX:0,lookZ:1};
const slab={minX:-100,maxX:100,minZ:-100,maxZ:100,floor:0,thickness:12};
const map={space:{plates:[slab]}};

test('rotating the observing body carries the half-egg while the rear cut hides only the exposed underfloor',()=>{
  const volume=createVisionVolume(T),eye=new T.Vector3(0,50,-100);
  const deep=new T.Vector3(0,-150,10),front=new T.Vector3(0,20,90);
  volume.update(actor,map);
  assert.equal(volume.contains(deep),true);
  assert.equal(volume.visibleFrom(eye,deep),false);
  assert.equal(volume.visibleFrom(new T.Vector3(0,50,1),deep),true);
  assert.equal(volume.visibleFrom(eye,front),true);
  assert.equal(volume.contains(new T.Vector3(0,16,-1)),false);
  assert.equal(volume.contains(new T.Vector3(0,16,visionWallRadius(map)+1)),false);
  assert.ok(volume.cutPoints.length>=3);
  for(const v of volume.cutPoints)assert.ok(v.y<=-12+1e-8);
  volume.update({...actor,lookZ:-1},map);
  assert.equal(volume.contains(front),false);
  assert.equal(volume.contains(new T.Vector3(0,16,-1)),true);
  volume.update(actor,{});
  assert.equal(volume.cutPoints.length,0);
});

test('Canvas clips crossing segments at the same avatar plane and interpolates their texture coordinates',()=>{
  const volume=createVisionVolume(T);volume.update(actor,map);
  function point(x,z,u){
    const world=new T.Vector3(x,16,z),p=screenPoint(x+50,40,1);
    return Object.assign(p,{volume,core:volume.insideCore(world),inside:volume.contains(world),wx:x,wy:16,wz:z,u,v:0});
  }
  const emitted=[];
  visiblePrimitive(point(-8,-2,0),point(8,2,1),null,100,100,(a,b)=>emitted.push([a,b]));
  assert.equal(emitted.length,1);
  assert.equal(emitted[0][0].x,50);
  assert.equal(emitted[0][0].u,.5);
  assert.equal(emitted[0][1].x,58);
  visiblePrimitive(point(-8,-2,0),point(8,-3,1),null,100,100,()=>assert.fail('rear segment leaked'));
});
