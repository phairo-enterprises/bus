import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
// Block 60, R11. Three measured triangles in the Super S9 / tee draw.
// Keep the captured geometry independent of later survey registrations.
const faces=[
  [73,[3160,-461,-5415],[-404,416,-7153],[112,-266,-4715]],
  [105,[-370,340,-7033],[-25,208,-5677],[-60,-28,-5735]],
  [117,[-146,81,-6122],[132,90,-4969],[91,-220,-5047]]
].map(([id,...points])=>{
  const vertices=points.map(v=>new T.Vector3(...v));
  return {id,vertices,plane:new T.Plane().setFromCoplanarPoints(...vertices)};
});
const lens=new T.Vector3(131.87582514401663,112.98539137917568,-5232.48194238379);
const eye=new T.Vector3(64,5,-5670),forward=new T.Vector3(-157,0,-1012).normalize();
const right=new T.Vector3(-forward.z,0,forward.x),up=new T.Vector3(0,1,0);
const frame=[411,849],crop=[248,512],halfHeight=Math.tan(58*Math.PI/360);
function ray([width,height],x,y){
  const direction=forward.clone().addScaledVector(right,((x+.5)*2/width-1)*halfHeight*frame[0]/frame[1])
    .addScaledVector(up,((y+.5)*2/height-1)*halfHeight).normalize();
  return new T.Ray(lens,direction);
}

function nearest(sight){
  let result;
  for(const face of faces){
    const p=sight.intersectTriangle(...face.vertices,true,new T.Vector3());
    if(!p)continue;
    const distance=p.distanceTo(sight.origin);
    if(!result || distance<result.distance)result={face,distance};
  }
  return result;
}

// The viewer tests a plane at the stored cube texel. Only the two minor
// axes are snapped to the 512-square face.
function rejected(point,plane){
  const delta=point.clone().sub(eye);
  const major=['x','y','z'].sort((a,b)=>Math.abs(delta[b])-Math.abs(delta[a]))[0];
  const sample=delta.clone().divideScalar(Math.abs(delta[major]));
  for(const k of ['x','y','z'])if(k!==major)sample[k]=(Math.floor((sample[k]+1)*256)+.5)/256-1;
  const sight=new T.Ray(eye,sample.normalize());
  const stored=nearest(sight).distance;
  const expected=Math.min(delta.length(),sight.distanceToPlane(plane));
  return expected>stored+Math.max(.035,stored*.00008);
}

test('the visible wall needs helper lanes rejected by the neighboring wall or floor',()=>{
  // Top-left output pixel, resolved lower-left source sample, face and
  // expected eye rejections in (00,01,10,11) order. The first row is clear.
  for(const [x,y,target,u,v,id,mask] of [
    [62,470,crop,37,228,105,'0000'],
    [63,470,crop,38,227,105,'0011'],
    [64,470,frame,64,378,105,'0011'],
    [70,483,crop,42,220,117,'0010'],
    [67,491,crop,40,215,117,'0010'],
    [63,507,crop,38,206,117,'0011'],
    [57,527,crop,34,194,105,'0011']
  ]){
    const owner=nearest(ray(target,u,v)).face;
    assert.equal(owner.id,id);
    assert.equal(nearest(ray(frame,x,frame[1]-1-y)).face.id,id);
    // Derivatives operate on one primitive, including helper fragments.
    // Extrapolate that plane before considering the adjacent occluder.
    const lanes=[];
    for(let i=0;i<2;i++)for(let j=0;j<2;j++){
      const sight=ray(target,(u&~1)+i,(v&~1)+j);
      lanes.push(sight.intersectPlane(owner.plane,new T.Vector3()));
    }
    const rejects=lanes.map(p=>Number(rejected(p,owner.plane))).join('');
    assert.equal(rejects,mask);
    assert.equal(rejects[(u&1)*2+(v&1)],'0','the selected sample must survive');
    // Project the surviving eye-space face back to the lighting frame.
    // The camera rotation is proper. Both view-position signs reverse,
    // leaving the direction of the cross product unchanged.
    const basis=new T.Matrix4().makeBasis(right,up,forward.clone().negate());
    const toWorld=new T.Matrix3().setFromMatrix4(basis);
    const toView=toWorld.clone().transpose();
    assert.ok(Math.abs(toView.determinant()-1)<1e-12);
    const fp=p=>p.fromArray(p.toArray().map(Math.fround));
    const projected=lanes.map(p=>fp(p.clone().sub(lens).applyMatrix3(toView)));
    const rebased=projected.map(p=>fp(p.clone().applyMatrix3(toWorld)));
    const face=([a,b,c])=>fp(fp(c.clone().sub(a)).cross(fp(b.clone().sub(a)))).normalize();
    const fallback=face(rebased).applyMatrix3(toView).normalize();
    const direct=face(projected.map(p=>p.clone().negate()));
    assert.ok(direct.dot(fallback)>.9999999);
    const dx=lanes[2].clone().sub(lanes[0]),dy=lanes[1].clone().sub(lanes[0]);
    assert.ok(dx.cross(dy).normalize().dot(owner.plane.normal)>.999999);
  }
});
