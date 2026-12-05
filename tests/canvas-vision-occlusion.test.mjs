import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {screenPoint,visiblePrimitive} from '../plate/canvas-panorama.js';
import {canvasOccludingFaces,createCanvasEyeOcclusion,eyeFaceVisible} from '../plate/canvas-eye-occlusion.js';

test('a sliced foreground face reveals the floor behind its removed half and keeps the remaining half opaque',()=>{
  const depth=createCanvasEyeOcclusion(),near={distanceToPoint:p=>p.x+p.z-4};
  depth.reset(0,0,0);
  const panel=[[-2,-2],[-2,2],[2,2],[2,-2]].map(([x,y])=>({x,y,z:4}));
  depth.add(panel[0],panel[1],panel[2],0,false,panel[3],near);
  const floor=(x,y)=>({wx:x,wy:y,wz:8});
  assert.deepEqual(depth.blockers(floor(-2,0),floor(-1,1)),[]);
  assert.equal(depth.blockers(floor(1,0),floor(2,1)),null);
});

test('a blocker behind the shifted plane still masks both sides outside the eye box',()=>{
  const depth=createCanvasEyeOcclusion(),origin={x:25,y:-3,z:180};
  depth.reset(origin.x,origin.y,origin.z);
  const near={distanceToPoint:p=>p.z-origin.z-8};
  const panel=[[-24,-2],[-24,2],[24,2],[24,-2]].map(([x,y])=>({x:origin.x+x,y:origin.y+y,z:origin.z+4}));
  depth.add(panel[0],panel[1],panel[2],0,false,panel[3],near);
  const sample=x=>({wx:origin.x+x,wy:origin.y,wz:origin.z+8});
  assert.deepEqual(depth.blockers(sample(-31),sample(31)),[]);
  assert.equal(depth.blockers(sample(-44),sample(-33)),null);
  assert.equal(depth.blockers(sample(33),sample(44)),null);
});

test('the detached display keeps exactly the eye-visible portions of a line through a doorway',()=>{
  const depth=createCanvasEyeOcclusion(),eye={x:0,y:0,z:0};
  depth.reset(eye.x,eye.y,eye.z);
  function panel(left,right){
    const p=[{x:left,y:-2,z:4},{x:left,y:2,z:4},{x:right,y:2,z:4},{x:right,y:-2,z:4}];
    depth.add(p[0],p[1],p[2],0,false);depth.add(p[0],p[2],p[3],0,false);
    return p;
  }
  const wall=panel(-4,-.5);panel(.5,4);
  const volume={planes:[],floorShadows:[]};
  for(const offset of [-6,0,6]){
    const lens={x:offset,y:1,z:-4};
    function project(x,y,z){
      const d=z-lens.z,p=screenPoint(100*d+30*(x-lens.x),100*d-30*(y-lens.y),d);
      return Object.assign(p,{wx:x,wy:y,wz:z,volume,eyeOcclusion:depth,inside:true,core:true});
    }
    const intervals=[];
    visiblePrimitive(project(-3,0,8),project(3,0,8),null,200,200,(p,q)=>intervals.push([p.wx,q.wx]));
    assert.ok(intervals.every(([a,b])=>a>=-1.00001 && b<=1.00001));
    assert.ok(Math.abs(intervals.reduce((sum,[a,b])=>sum+b-a,0)-2)<.00001);
    let prop=0;
    visiblePrimitive(project(2,0,8),project(3,0,8),project(2,1,8),200,200,()=>prop++);
    assert.equal(prop,0);
    assert.ok(eyeFaceVisible(...wall.slice(0,3),eye,lens,0));
    assert.ok(!eyeFaceVisible(...wall.slice(0,3),eye,{x:0,y:0,z:8},2));
  }
  depth.reset(0,0,0);
  assert.equal(depth.active,false);
});

test('a projected triangle receives a partial Canvas mask at the moving foreground edge',t=>{
  class Path {
    points=[];
    rect(){}
    moveTo(x,y){this.points.push([x,y]);}
    lineTo(x,y){this.points.push([x,y]);}
    closePath(){}
  }
  const previous=globalThis.Path2D;
  globalThis.Path2D=Path;
  t.after(()=>{if(previous)globalThis.Path2D=previous;else delete globalThis.Path2D;});
  const depth=createCanvasEyeOcclusion(),volume={planes:[],floorShadows:[]};
  const vertex=(x,y,z)=>({x,y,z,equals(p){return p.x===x && p.y===y && p.z===z;}});
  function project(p){
    return Object.assign(screenPoint(100*p.z+10*p.x,100*p.z-10*p.y,p.z),
      {wx:p.x,wy:p.y,wz:p.z,inside:true,core:true,volume,eyeOcclusion:depth});
  }
  for(const shift of [0,.5,2]){
    depth.reset(0,0,0);
    const corners=[vertex(-2+shift,-2,4),vertex(-2+shift,2,4),vertex(shift,2,4),vertex(shift,-2,4)];
    const faces=canvasOccludingFaces(corners,[0,1,2,0,2,3]);
    assert.equal(faces.length,1);
    const [a,b,c,d]=faces[0].map(index=>corners[index]);
    depth.add(a,b,c,0,false,d);
    const triangle=[vertex(-4,-2,8),vertex(4,-2,8),vertex(4,2,8)].map(project);
    let masks;
    visiblePrimitive(...triangle,200,200,(p,q,r,paths)=>{masks=paths;},true);
    assert.equal(masks.length,1);
    const xs=masks[0].points.map(([x])=>x);
    assert.ok(Math.abs(Math.max(...xs)-(100+2.5*shift))<1e-6);
  }
});
import {createVisionVolume} from '../plate/vision-volume.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const volume=createVisionVolume(T);
volume.update({x:0,y:0,z:0,lookX:0,lookZ:1},{
  space:{plates:[{minX:-8,maxX:8,minZ:-8,maxZ:8,floor:0,thickness:2}]}
});

// At y=-16 the eye at y=16 sees this support shadow span x=[-16,16],
// z=[-16,16]. Map its horizontal cross-section onto a 100px canvas.
function vertex(x,z){
  const world=new T.Vector3(x,-16,z);
  return Object.assign(screenPoint(x+50,z+50,1),{wx:x,wy:-16,wz:z,volume,
    core:volume.insideCore(world),inside:volume.containsField(world),u:x,v:z});
}
function pieces(a,b,c=null){
  const out=[];
  visiblePrimitive(a,b,c,100,100,(...points)=>out.push(points));return out;
}

test('a line with two visible ends still loses the hidden middle and keeps the UVs on either side',()=>{
  const result=pieces(vertex(-24,4),vertex(24,4)).sort((a,b)=>a[0].u-b[0].u);
  assert.equal(result.length,2);
  for(const [i,expected] of [-24,-16,16,24].entries()){
    assert.ok(Math.abs(result[Math.floor(i/2)][i%2].u-expected)<1e-10);
  }
  assert.deepEqual(pieces(vertex(-6,4),vertex(6,4)),[]);
  assert.equal(pieces(vertex(-24,21),vertex(24,21)).length,1);
});

test('a textured triangle can surround the shadow with all three corners in view',()=>{
  const verts=[vertex(-32,2),vertex(32,2),vertex(0,34)];
  const result=pieces(...verts);
  // The triangle covers 1024 px². Its intersection with the floor shadow
  // between z=2 and 16 is a 32x14 rectangle.
  const area=(a,b,c)=>Math.abs((b.u-a.u)*(c.v-a.v)-(c.u-a.u)*(b.v-a.v))/2;
  assert.equal(result.reduce((sum,p)=>sum+area(...p),0),1024-32*14);
  for(const points of result){
    const x=points.reduce((sum,p)=>sum+p.u/3,0),z=points.reduce((sum,p)=>sum+p.v/3,0);
    assert.ok(volume.contains(new T.Vector3(x,-16,z)));
  }
});

test('a segment first clipped at the rear bearing also loses its hidden front portion',()=>{
  const result=pieces(vertex(0,-30),vertex(0,30));
  assert.equal(result.length,1);
  assert.deepEqual(result[0].slice(0,2).map(p=>p.v),[16,30]);
});
