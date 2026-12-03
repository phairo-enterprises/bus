import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createVisionVolume,visionWallRadius} from '../plate/vision-volume.js';
import {createVoidSky} from '../plate/world-stars.js';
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

test('GPU batches keep exactly the clipping constraints that can affect submitted geometry',()=>{
  const volume=createVisionVolume(T),camera=new T.PerspectiveCamera();
  volume.update(actor,map);
  const material=new T.MeshBasicMaterial(),geometry=new T.BoxGeometry(200,300,500);
  const cube=new T.Mesh(geometry,material);
  cube.position.set(20,50,-20);cube.updateMatrixWorld();
  const batch=[{object:cube,material}];
  assert.deepEqual(volume.gpuPlanes(batch,[],camera),[volume.planes[0]]);
  // The moving, rotated box now intersects the convex outer wall as well.
  cube.position.set(6300,1400,6100);cube.scale.set(8,3,7);
  cube.rotation.set(.2,.5,.1);cube.updateMatrixWorld();
  const active=volume.gpuPlanes([],batch,camera);
  assert.ok(active.length>1);
  const pos=geometry.attributes.position,v=new T.Vector3();
  let inside=false,outside=false;
  for(let i=0;i<pos.count;i++){
    v.fromBufferAttribute(pos,i).applyMatrix4(cube.matrixWorld);
    const keep=volume.planes.every(p=>p.distanceToPoint(v)>=0);
    assert.equal(active.every(p=>p.distanceToPoint(v)>=0),keep);
    inside||=keep;outside||=!keep;
  }
  assert.ok(inside && outside);
  // Non-attenuated sprite size grows with camera depth, including in free cam.
  const sprite=new T.Sprite(new T.SpriteMaterial({sizeAttenuation:false}));
  sprite.position.set(300,0,300);sprite.scale.set(.5,.5,1);sprite.updateMatrixWorld();
  camera.position.set(0,0,-50000);
  assert.ok(volume.gpuPlanes([{object:sprite,material:sprite.material}],[],camera).length>1);
});

test('wall-projected stars stay within every facet without widening clipping for terrain',()=>{
  const volume=createVisionVolume(T),sky=createVoidSky(T,v=>v,volume),camera=new T.PerspectiveCamera();
  const {points}=sky,batch=[{object:points,material:points.material}],v=new T.Vector3();
  for(const yaw of [0,1.2,3.1]){
    const body={...actor,x:873,y:210,z:-600,lookX:Math.sin(yaw),lookZ:Math.cos(yaw)};
    volume.update(body,map);sky.update(body,11);
    const {position}=points.geometry.attributes,count=points.geometry.drawRange.count;
    assert.ok(count>0);
    for(let i=0;i<count;i++){
      v.fromBufferAttribute(position,i);
      assert.ok(volume.planes.every(p=>p.distanceToPoint(v)>=-1e-3));
    }
    assert.equal(volume.gpuPlanes(batch,[],camera,points).length,1);
    assert.ok(volume.gpuPlanes(batch,[],camera).length>1,'sky bounding box has empty exterior corners');
  }
});
