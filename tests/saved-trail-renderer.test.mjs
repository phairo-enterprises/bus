import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createTrailGpu,createTrailCanvas,createTrailPlayback} from '../plate/comma-trail-view.js';
import {createSavedTrailRecord} from '../plate/pass-app-trail-record.js';
import {createSavedTrailRenderer} from '../plate/saved-trail-renderer.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const pose=(x,y,z)=>({xMm:x,yMm:y,zMm:z});
function drive() {
  const a=pose(300000000,10000,0), b=pose(300004300,18500,1300), c=pose(300008900,20000,null);
  const fit=pose(300004300,15000,1300);
  const forecast=pose(300005000,10000,2000);
  const record={
    paths:{observed:[[a,b],[c]],fitted:[[a,fit]],predicted:[[fit,forecast]]},
    bounds:{min:[a.xMm,10000,0],max:[c.xMm,20000,2000]}
  };
  return {record,state:{observed:b,fitted:fit,predicted:null,forecast:null},view:{azimuth:.7,elevation:.5,zoom:1}};
}
function canvasContext() {
  const strokes=[];
  let path=[];
  return {strokes,beginPath(){path=[];},closePath(){},moveTo(x,y){path.push(['M',x,y]);},
    lineTo(x,y){path.push(['L',x,y]);},stroke(){strokes.push({color:this.strokeStyle,path});},
    setLineDash(){},fillRect(){},setTransform(){}};
}

test('the same interpolated vehicle marker reaches GPU and Canvas during replay and after seeking',()=>{
  let camera,marker;
  const raw=[{index:0,point:{...pose(200000000,0,0),yawMrad:0,tMs:700}},
    {index:1,point:{...pose(200004000,6000,8000),yawMrad:200,tMs:900}}];
  const record=createSavedTrailRecord(raw,[]),playback=createTrailPlayback();
  playback.receive({record});
  const gpu=createTrailGpu(T,{render(s,c){camera=c;marker=s.children[0].children.at(-1);}});
  const ctx=canvasContext(),canvas=createTrailCanvas(T,ctx);
  for(const [time,t,w,h] of [[700,0,390,844],[750,.25,390,844],[800,.5,844,390],[900,1,320,568],[800,.5,320,568]]){
    playback.seek(time);
    const frame={...playback.frame(0),view:{azimuth:.7,elevation:.5,zoom:1}};
    ctx.strokes.length=0;
    gpu.draw(frame,w,h);canvas(frame,w,h);
    const expected=new T.Vector3((t-.5)*6,(t-.5)*8,(.5-t)*4);
    assert.ok(marker.position.distanceTo(expected)<1e-10);
    const screen=expected.project(camera);
    const stroke=ctx.strokes.find(s=>s.path.length===32);
    const [,x,y]=stroke.path[0];
    assert.ok(Math.abs(x-(1+screen.x)*w/2)<1e-7);
    assert.ok(Math.abs(y+8-(1-screen.y)*h/2)<1e-7);
  }
  gpu.dispose();
});

test('saved GPU and Canvas project actual coordinates; unequal markers, path breaks and fit survive orbit, zoom and resize',()=>{
  const frame=drive(), retained=structuredClone(frame.record);
  let scene,camera;
  const gpu=createTrailGpu(T,{render(s,c){scene=s;camera=c;}});
  const ctx=canvasContext(), canvas=createTrailCanvas(T,ctx);
  function render(w,h) {
    ctx.strokes.length=0;
    gpu.draw(frame,w,h); canvas(frame,w,h);
    const [observed,fitted,predicted]=scene.children;
    const observedLine=observed.children[0], observedPoint=observed.children[1];
    assert.equal(observedLine.geometry.attributes.position.count,2,'no span to disconnected singleton');
    assert.equal(observedPoint.geometry.attributes.position.count,1);
    assert.equal(predicted.visible,false,'forecast geometry waits for issue time');
    const centerOf=object=>object.position.clone().project(camera);
    const observedCenter=centerOf(observed.children[2]),fitCenter=centerOf(fitted.children[2]);
    assert.ok(observedCenter.distanceTo(fitCenter)>.01,'observed and CMC poses remain separate');
    if(frame.view.zoom===1) for(const group of [observed,fitted,predicted]) {
      const positions=group.children[0].geometry.attributes.position;
      for(let i=0;i<positions.count;i++) {
        const ndc=new T.Vector3().fromBufferAttribute(positions,i).project(camera);
        assert.ok(Math.max(Math.abs(ndc.x),Math.abs(ndc.y),Math.abs(ndc.z))<1,'bounding sphere fits viewport');
      }
    }
    const painted=ctx.strokes.find(stroke=>stroke.color==='#66e3ac').path;
    assert.equal(painted.length,2);
    assert.ok(Math.abs(painted[1][1]-(observedCenter.x+1)*w/2)<1e-5);
    assert.ok(Math.abs(painted[1][2]-(1-observedCenter.y)*h/2)<1e-5);
    return observedCenter;
  }
  const original=render(700,280);
  frame.view.azimuth+=1.4; frame.view.elevation-=.3;
  const rotated=render(700,280);
  assert.ok(original.distanceTo(rotated)>.05);
  frame.view.zoom*=1.7;
  assert.ok(render(700,280).distanceTo(rotated)>.05);
  frame.view.zoom=1;
  render(180,420);
  frame.state.forecast={fromMs:1200}; frame.state.predicted=frame.record.paths.predicted[0][1];
  frame.state.preview={fromMs:1200,path:frame.record.paths.observed[0]};
  gpu.draw(frame,180,420);
  assert.equal(scene.children[2].visible,true);
  assert.equal(scene.children[3].geometry.attributes.position.count,2);
  const allocated=new Set(), released=new Set();
  scene.traverse(object=>{
    for(const resource of [object.geometry,object.material].filter(Boolean)) {
      allocated.add(resource);
      resource.addEventListener('dispose',()=>released.add(resource));
    }
  });
  gpu.dispose();
  assert.deepEqual(released,allocated);
  assert.deepEqual(frame.record,retained);
});

test('saved Canvas backend needs no WebGL context and close disables drawing',()=>{
  globalThis.THREE=T;
  try {
    const ctx=canvasContext(), surface={width:1,height:1,clientWidth:222,clientHeight:128,style:{},
      getContext:type=>type==='2d'?ctx:null};
    const renderer=createSavedTrailRenderer(surface), frame=drive();
    frame.record.paths.fitted=[]; frame.record.paths.predicted=[]; frame.state.fitted=null;
    assert.equal(renderer.drawDrivingTrail(frame),true);
    assert.equal(surface.width,222); assert.equal(surface.height,128);
    assert.ok(ctx.strokes.some(s=>s.color==='#66e3ac' && s.path.length===2));
    renderer.dispose(); renderer.dispose();
    const count=ctx.strokes.length;
    assert.equal(renderer.drawDrivingTrail(frame),false);
    assert.equal(ctx.strokes.length,count);
  } finally {delete globalThis.THREE;}
});

test('partial WebGL initialization releases the acquired context and listeners before Canvas recovery',()=>{
  const active=new Map(), ctx=canvasContext();
  let losses=0, replaced=null;
  const gl={MAX_RENDERBUFFER_SIZE:1, MAX_VIEWPORT_DIMS:2, getParameter:k=>k===1?4096:[4096,4096],
    getExtension:()=>({loseContext(){losses++;}})};
  const fallback={width:1,height:1,clientWidth:300,clientHeight:140,style:{},getContext:type=>type==='2d'?ctx:null};
  const surface={...fallback,getContext:type=>type==='webgl2'?gl:null,
    addEventListener(type,fn){active.set(type,fn);},
    removeEventListener(type,fn){if(active.get(type)===fn)active.delete(type);},
    cloneNode:()=>fallback,replaceWith:next=>{replaced=next;}};
  const add=surface.addEventListener;
  globalThis.THREE={...T,WebGLRenderer:class {
    constructor({canvas}) {
      canvas.addEventListener('webglcontextlost',()=>{},false);
      canvas.addEventListener('webglcontextrestored',()=>{},false);
      throw Error('Incomplete driver');
    }
  }};
  try {
    const renderer=createSavedTrailRenderer(surface);
    assert.equal(active.size,0); assert.equal(losses,1); assert.equal(surface.addEventListener,add);
    assert.equal(renderer.surface,replaced); assert.equal(replaced,fallback);
    assert.equal(renderer.drawDrivingTrail(drive()),true);
    renderer.dispose();
    assert.equal(fallback.width,1); assert.equal(fallback.height,1);
  } finally {delete globalThis.THREE;}
});
