import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createCanvasPanorama,screenPoint} from '../plate/canvas-panorama.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);

function landmark(key,p,extent){
  return {key,center:p,bounds:new T.Box3(p.clone().sub(extent),p.clone().add(extent)),revision:0};
}

// Record the actual affine destination of a marker inside its emitted Canvas
// triangle. The expected pixel comes independently from the optical camera.
function fixture(){
  const doc={createElement(){
    const image={points:[]},ctx={canvas:image,clearRect(){image.points=[];},getImageData(){
      const size=image.width,data=new Uint8ClampedArray(size*size*4);
      for(const {x,y} of image.points)data[4*(Math.min(size-1,Math.floor(y))*size+Math.min(size-1,Math.floor(x)))+3]=255;
      return {data};
    }};
    image.getContext=()=>ctx;
    return image;
  }};
  const w=640,h=360,camera=new T.PerspectiveCamera(57,w/h,1,100000),focal=.5*h*camera.projectionMatrix.elements[5];
  const pano=createCanvasPanorama(T,doc,116);
  pano.setFarResolution(1024);
  let now=performance.now();
  function frame(eye,items,shift=vec(38,23,155),observers=[eye],owner=0){
    const vertices=[],display=[],observed=[];
    let matrix,poly=[];
    const ctx={canvas:{width:w,height:h},save(){},restore(){},beginPath(){poly=[];},moveTo(x,y){poly.push([x,y]);},
      lineTo(x,y){poly.push([x,y]);},closePath(){},clip(){},transform(...m){matrix=m;},drawImage(source){
        const [a,b,c,d,e,f]=matrix;
        for(const point of source.points){
          const x=point.x*a+point.y*c+e,y=point.x*b+point.y*d+f;
          const signs=poly.map(([px,py],i)=>{const [qx,qy]=poly[(i+1)%3];return (qx-px)*(y-py)-(qy-py)*(x-px);});
          if(signs.every(s=>s>=-1e-7)||signs.every(s=>s<=1e-7))display.push({x,y,point});
        }
      }};
    camera.position.copy(eye).add(shift);camera.lookAt(items[0].center);camera.updateMatrixWorld(true);
    const projection=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    function project(p){
      const v=new T.Vector4(p.x,p.y,p.z,1).applyMatrix4(projection);
      return screenPoint(.5*w*(v.w+v.x),.5*h*(v.w-v.y),v.w);
    }
    pano.begin(observers,camera);
    for(const item of items)pano.include(owner,item);
    pano.draw(ctx,camera,p=>{vertices.push(p.clone());return project(p);},w,h,focal,now,16,0,
      (item,face,_f,size,_h,queue)=>{
        const p=face(item.center);
        if(p.d>=p.near && p.x>=0 && p.x<=size && p.y>=0 && p.y<=size)queue.push({...p,world:item.center});
      },(ctx,points)=>{ctx.canvas.points=points;},item=>observed.push(item));
    now+=170;
    const error=display.reduce((max,{x,y,point})=>{
      const p=project(point.world);
      return Math.max(max,Math.hypot(x-p.x,y-p.y));
    },0);
    return {vertices,observed,display,error};
  }
  return {frame,pano};
}

test('Canvas warps cached landmarks onto the moving owner sphere at a common radius',()=>{
  const {frame,pano}=fixture();
  const point=landmark('p',vec(3640,490,-72000),vec(50,60,80));
  for(const [x,y,z] of [[0,0,0],[22,12,6],[57,53,8],[59,63,17],[83,74,25],[59,63,17],[57,53,8]]){
    const eye=vec(x,y,z),anchor=eye.clone().divideScalar(116).round().multiplyScalar(116);
    const f=frame(eye,[point]);
    assert.ok(f.observed.includes(point) && f.display.length,`missing cached landmark at ${eye.toArray()}`);
    assert.ok(f.error<1,`landmark moved ${f.error} px`);
    const radius=point.center.distanceTo(anchor);
    assert.ok(f.vertices.every(v=>Math.abs(v.distanceTo(eye)-radius)<1e-7));
  }
  assert.equal(pano.inspect().captures,2);
  const secondary=vec(136,5,7),other=frame(secondary,[point],vec(),[vec(),secondary],1);
  assert.ok(other.observed.includes(point) && other.display.length && other.error<1);
  const radius=point.center.distanceTo(vec(116,0,0));
  assert.ok(other.vertices.every(v=>Math.abs(v.distanceTo(secondary)-radius)<1e-7));
  pano.clear();
});

test('Canvas waits for complete cube seams and keeps excessive depth ranges live',()=>{
  const {frame,pano}=fixture();
  const landmarkA=landmark('a',vec(39400,80,-40200),vec(1200,450,1200));
  const landmarkB=landmark('b',vec(40900,100,-39900),vec(1200,450,1200));
  const eye=vec(46,25,0),items=[landmarkA,landmarkB];
  assert.deepEqual(frame(eye,items).observed,[]);
  const warm=frame(eye,items),r=(landmarkA.center.length()+landmarkB.center.length())/2;
  assert.ok(warm.display.length>=2 && warm.error<1,`expected both seam markers within a pixel; saw ${warm.display.length}, error ${warm.error}`);
  assert.ok(warm.vertices.every(v=>Math.abs(v.distanceTo(eye)-r)<1e-7));
  const broad=landmark('c',vec(320,0,-6100),vec(30,50,3000));
  assert.deepEqual(frame(eye,[broad]).observed,[]);
  assert.ok(frame(vec(),[broad],vec()).observed.includes(broad));
  pano.clear();
});

test('Canvas recaptures a switched LOD before displaying either half of its silhouette',()=>{
  const {frame,pano}=fixture(),eye=vec();
  const item=landmark('city',vec(4000,0,-4000),vec(120,80,120));
  item.object=new T.Object3D();
  function draw(variant){
    item.object.userData.renderLodVariant=variant;
    return frame(eye,[item],vec()).observed;
  }
  assert.deepEqual(draw('source'),[]);
  assert.ok(draw('source').includes(item));
  assert.deepEqual(draw('proxy'),[]);
  assert.ok(draw('proxy').includes(item));
  assert.ok(draw('source').includes(item));
  assert.equal(pano.inspect().captures,4);
  pano.clear();
});
