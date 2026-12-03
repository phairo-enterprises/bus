import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {screenPoint,visiblePrimitive} from '../plate/canvas-panorama.js';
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
