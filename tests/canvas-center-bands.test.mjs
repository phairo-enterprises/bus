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
