import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {createCanvasCenterSampler} from '../plate/canvas-center-bands.js';
import {cameraBasis} from '../plate/plate-camera.js';
import {centerRasterPitch} from '../plate/plate-display.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const world=p=>({wx:p.x,wy:p.y,wz:p.z});

test('a two-triangle slab assigns each display pixel to the pitch of its own surface point',t=>{
  // Store the actual destination rectangles used for Canvas clips. A count
  // greater than one would blend a translucent face twice at a band edge.
  class Path {
    rects=[];
    rect(x,y,w,h){this.rects.push([x,y,x+w,y+h]);}
    covers(x,y){return this.rects.some(([l,t,r,b])=>x>=l && x<r && y>=t && y<b);}
  }
  const previous=globalThis.Path2D;
  globalThis.Path2D=Path;
  t.after(()=>{if(previous)globalThis.Path2D=previous;else delete globalThis.Path2D;});
  const w=97,h=71,ratio=1.5,radius=25,core=4,origin=new T.Vector3(0,3,0);
  const plane=new T.Plane(new T.Vector3(0,1,0),0);
  const v=(x,z)=>new T.Vector3(x,0,z);
  const a=v(-120,-120),b=v(120,-120),c=v(120,120),d=v(-120,120);
  for(const from of [v(0,48).setY(34),v(65,31).setY(7)]){
    const camera=new T.PerspectiveCamera(55,w/h,1,1e4);
    camera.position.copy(from);camera.lookAt(origin);camera.rotateZ(.28);camera.updateMatrixWorld();
    const px=Math.round(ratio*w),py=Math.round(ratio*h);
    const sample=createCanvasCenterSampler(T,origin,radius,core,cameraBasis(camera),w,h,px/w,py/h);
    const painted=[{p:world(a),q:world(b),r:world(c)},{p:world(a),q:world(c),r:world(d)}];
    for(const f of painted)sample(f);
    assert.equal(painted[0].surfacePlane,painted[1].surfacePlane);
    const bands=painted[0].surfacePlane,ray=new T.Raycaster(),hit=new T.Vector3(),used=new Set();
    for(let y=0;y<py;y++)for(let x=0;x<px;x++){
      const u=(x+.5)/px,v=(y+.5)/py;
      ray.setFromCamera({x:2*u-1,y:1-2*v},camera);
      if(!ray.ray.intersectPlane(plane,hit) || Math.max(Math.abs(hit.x),Math.abs(hit.z))>120)continue;
      const covering=bands.filter(b=>b.clip.covers(u*w,v*h));
      assert.equal(covering.length,1);
      const expected=centerRasterPitch(core,hit.distanceTo(origin)/radius);
      assert.equal(covering[0].pitch,expected);
      used.add(expected);
    }
    assert.ok(used.has(1));
    assert.ok(used.size>3);
  }
});

test('duplicate rounded roots and clipped conics retain a single pitch at every destination pixel',t=>{
  const previous=globalThis.Path2D;
  class Path {
    rows=[];
    rect(x,y,w,h){this.rows.push([x,y,x+w,y+h]);}
  }
  globalThis.Path2D=Path;
  t.after(()=>{if(previous)globalThis.Path2D=previous;else delete globalThis.Path2D;});
  const w=47,h=83,core=8.375,radius=24,origin=new T.Vector3(0,0,0);
  const camera=new T.PerspectiveCamera(64,w/h,.1,1000);
  camera.position.set(18,21,39);camera.lookAt(origin);camera.rotateZ(-.41);camera.updateMatrixWorld();
  const p=new T.Vector3(-60,-60,-18),q=new T.Vector3(60,-60,18),r=new T.Vector3(0,120,0);
  const plane=new T.Plane().setFromCoplanarPoints(p,q,r);
  const ray=new T.Raycaster(),hit=new T.Vector3();
  for(const [px,py] of [[1,23],[9,13],[37,104],[96,173]]){
    const f={p:world(p),q:world(q),r:world(r)};
    const sx=px/w,sy=py/h;
    createCanvasCenterSampler(T,origin,radius,core,cameraBasis(camera),w,h,sx,sy)(f);
    const grid=new Float64Array(px*py);
    for(const {pitch,clip} of f.surfacePlane)for(const [l,top,right,bottom] of clip.rows){
      for(let y=Math.round(top*sy);y<Math.round(bottom*sy);y++)for(let x=Math.round(l*sx);x<Math.round(right*sx);x++){
        const i=y*px+x;
        assert.equal(grid[i],0);
        grid[i]=pitch;
      }
    }
    for(let y=0;y<py;y++)for(let x=0;x<px;x++){
      ray.setFromCamera({x:2*(x+.5)/px-1,y:1-2*(y+.5)/py},camera);
      assert.ok(ray.ray.intersectPlane(plane,hit));
      assert.equal(grid[y*px+x],centerRasterPitch(core,hit.distanceTo(origin)/radius));
    }
  }
});

test('a stationary observer can reuse live masks only for the exact projection and first face',t=>{
  const oldPath=globalThis.Path2D,oldWeak=globalThis.WeakRef;
  class Path {rows=[];rect(...row){this.rows.push(row);}}
  globalThis.Path2D=Path;
  t.after(()=>{if(oldPath)globalThis.Path2D=oldPath;else delete globalThis.Path2D;globalThis.WeakRef=oldWeak;});
  const origin=new T.Vector3(),camera=new T.PerspectiveCamera(46,1,1,4000);
  camera.position.set(4,30,20);camera.lookAt(origin);camera.updateMatrixWorld();
  const view=cameraBasis(camera),args=[T,origin,40,4,view,71,71,1,1],history={};
  const face=y=>({p:{wx:-100,wy:y,wz:-100},q:{wx:100,wy:y,wz:-100},r:{wx:0,wy:y,wz:100}});
  function sample(cache,y=0){
    const first=face(y),sibling=face(y+.00001);
    const run=createCanvasCenterSampler(...args,cache);run(first);run(sibling);
    assert.equal(first.surfacePlane,sibling.surfacePlane);
    return first.surfacePlane;
  }
  let prior=sample(history);
  assert.ok(prior.length>1);assert.equal(sample(history),prior);
  // The old rounded key is identical despite the shifted first triangle.
  const shifted=sample(history,.00002);
  assert.notEqual(shifted,prior);assert.deepEqual(shifted,sample(null,.00002));
  prior=sample(history);
  for(const change of [
    ()=>{origin.x++;},()=>{view.eye.y++;},()=>{view.fov++;},
    ()=>{view.right.z+=.01;},()=>{view.up.y-=.02;},()=>{view.forward.x+=.01;},
    ()=>{args[2]++;},()=>{args[3]++;},()=>{args[5]++;},()=>{args[6]++;},
    ()=>{args[7]=1.2;},()=>{args[8]=1.3;}
  ]){
    change();
    const current=sample(history);
    assert.notEqual(current,prior);
    assert.deepEqual(current,sample(null));
    assert.equal(sample(history),current);
    prior=current;
  }
  globalThis.WeakRef=undefined;
  const rebuilt=sample(history);
  assert.notEqual(rebuilt,prior);assert.deepEqual(rebuilt,prior);
});

test('deferred bands union disjoint faces, retain ties and complete only newly selected paths',t=>{
  const previous=globalThis.Path2D;
  let fail=false,paths=0;
  class Path {
    rows=[];
    constructor(){paths++;}
    rect(...row){this.rows.push(row);if(fail)throw Error('interrupt path');}
  }
  globalThis.Path2D=Path;
  t.after(()=>{if(previous)globalThis.Path2D=previous;else delete globalThis.Path2D;});
  const triangle=(x,to,y=0)=>({p:{wx:x,wy:y,wz:0},q:{wx:to,wy:y,wz:0},r:{wx:x,wy:y,wz:3}});
  const origin=new T.Vector3(),camera=new T.PerspectiveCamera(52,1,1,4000);
  for(const height of [14,1e-7,0,-14]){
    camera.position.set(2,height,54);camera.lookAt(origin);camera.updateMatrixWorld();
    const args=[T,origin,40,8,cameraBasis(camera),113,121,1.5,1.75],history={};
    const controls=[triangle(0,5),triangle(32,54),triangle(9,28,.00001)];
    const eager=createCanvasCenterSampler(...args);
    controls.forEach(eager);
    const frame=(count,pool=history)=>{
      const draw=createCanvasCenterSampler(...args,pool);
      const faces=controls.slice(0,count).map(({p,q,r})=>({p,q,r}));
      faces.forEach(draw.defer);
      draw.resolve();draw.resolve();
      faces.forEach((f,i)=>{
        assert.equal(f.surfacePlane,faces[0].surfacePlane);
        assert.deepEqual(f.surfaceBands,controls[i].surfaceBands);
      });
      return faces;
    };
    assert.deepEqual(frame(0),[]);
    const [near,far]=frame(2);
    assert.ok(near.surfacePlane.some(b=>!b.clip));
    assert.ok(!near.surfaceBands.some(b=>far.surfaceBands.includes(b)));
    const selected=near.surfacePlane.filter(b=>b.clip).length;
    paths=0;
    const [expanded]=frame(3);
    assert.equal(expanded.surfacePlane,near.surfacePlane);
    assert.equal(paths,expanded.surfacePlane.filter(b=>b.clip).length-selected);
    assert.ok(paths>0);
    paths=0;frame(3);assert.equal(paths,0);
    const interrupted={};
    fail=true;assert.throws(()=>frame(3,interrupted),/interrupt path/);fail=false;
    frame(3,interrupted);
    const retry=createCanvasCenterSampler(...args,{}),again=triangle(0,40);
    retry.defer(again);
    fail=true;assert.throws(()=>retry.resolve(),/interrupt path/);fail=false;
    retry.resolve();
    const baseline=triangle(0,40);eager(baseline);
    assert.deepEqual(again.surfaceBands,baseline.surfaceBands);
    const native=createCanvasCenterSampler(T,origin,40,1,...args.slice(4),history),plain=triangle(0,5);
    native.defer(plain);native.resolve();assert.equal(plain.surfaceBands,undefined);
  }
});
