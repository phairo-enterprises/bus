import test from 'node:test';
import assert from 'node:assert/strict';
import {fisheyePoint,unfisheyePoint,createWorldFisheye} from '../plate/world-fisheye.js';

test('fisheye coverage protects the center, increases toward a full view, and pins the display bounds',()=>{
  const w=1440,h=900;
  for(const [x,y] of [[0,0],[w,750],[1100,h],[290,0],[w/2,h/2]]){
    for(const coverage of [0,.22,.5,1])assert.deepEqual(fisheyePoint(x,y,w,h,coverage),{x,y});
  }
  const x=w*.8,y=h*.55;
  assert.deepEqual(fisheyePoint(x,y,w,h,.22),{x,y});
  assert.ok(fisheyePoint(x,y,w,h,1).x>fisheyePoint(x,y,w,h,.5).x);
  assert.ok(fisheyePoint(w*.965,h/2,w,h,.22).x>w*.965);
});

test('camera picking inverts curved landscape and portrait points to a hundredth of a CSS pixel',()=>{
  for(const [w,h] of [[3840,2160],[390,844]])for(const coverage of [0,.22,.5,.75,1]){
    for(let row=0;row<25;row++)for(let col=0;col<33;col++){
      const x=col*w/32,y=row*h/24;
      const p=fisheyePoint(x,y,w,h,coverage);
      const back=unfisheyePoint(p.x,p.y,w,h,coverage);
      assert.ok(Math.hypot(back.x-x,back.y-y)<.01);
    }
  }
});

test('the display filter caches the displacement table, preserves source alpha, resizes and releases',t=>{
  let pixels,svg,writes=0,resize;
  class Observer {
    constructor(callback){resize=callback;}
    observe(){}
    disconnect(){resize=null;}
  }
  const previous=Object.getOwnPropertyDescriptor(globalThis,'ResizeObserver');
  Object.defineProperty(globalThis,'ResizeObserver',{value:Observer,configurable:true});
  t.after(()=>previous?Object.defineProperty(globalThis,'ResizeObserver',previous):delete globalThis.ResizeObserver);
  const node=(tag)=>({tag,attributes:{},children:[],style:{},
    setAttribute(k,v){this.attributes[k]=v;},append(...children){this.children.push(...children);},
    remove(){this.removed=true;}});
  const styles=new Map();
  const surface={clientWidth:1000,clientHeight:600,style:{},after(value){svg=value;},
    parentElement:{style:{setProperty:(k,v)=>styles.set(k,v),removeProperty:k=>styles.delete(k)}},
    ownerDocument:{createElementNS:(_,tag)=>node(tag),createElement:()=>({
      getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
        putImageData(image){pixels=image.data;}}),toDataURL(){writes++;return 'fixture';}
    })}};
  const lens=createWorldFisheye(surface);
  lens.setCoverage(0);assert.equal(writes,0);
  lens.setCoverage(.22);assert.equal(writes,1);
  assert.match(surface.style.filter,/url\(#world-fisheye-/);
  assert.equal(styles.get('--world-fisheye'),surface.style.filter);
  const [image,displacement,,center,edges,blend]=svg.children[0].children;
  assert.deepEqual([center,edges,blend].map(n=>n.attributes.operator),['in','out','arithmetic']);
  assert.equal(blend.attributes.k2,1);assert.equal(blend.attributes.k3,1);
  assert.equal(image.attributes.width,1000);
  const side=Math.sqrt(pixels.length/4),row=(side-1)/2;
  assert.equal(pixels[(row*side+row)*4+2],255);
  const col=side-6,i=(row*side+col)*4,x=(col+.5)*1000/side;
  const painted=x+(pixels[i]/255-.5)*displacement.attributes.scale;
  assert.ok(Math.abs(painted-unfisheyePoint(x,300,1000,600,.22).x)<.6);
  assert.equal(pixels[i+2],0);
  lens.setCoverage(.22);resize();assert.equal(writes,1);
  surface.clientWidth=900;resize();assert.equal(image.attributes.width,900);assert.equal(writes,2);
  lens.setCoverage(0);assert.equal(surface.style.filter,'');assert.equal(styles.size,0);
  assert.equal(svg.removed,true);assert.equal(resize,null);
});
