import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {avatarScreenAnchor} from '../plate/plate-camera.js';
import {createMapZoomControls} from '../plate/map-zoom-controls.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

for(const diameter of [36,44]){
  test(`a ${diameter}px map lock clears a moved keyboard corner and returns after scrolling`,t=>{
    const element=()=>Object.assign(new EventTarget(),{dataset:{},style:{},setAttribute(){},toggleAttribute(){}});
    const socket={x:180,y:140},half=diameter/2;
    const lock=Object.assign(element(),{offsetWidth:diameter});
    let keyLeft=socket.x+diameter;
    const keyRect=()=>({left:keyLeft,top:socket.y+half/2,right:keyLeft+40,bottom:socket.y+half/2+40});
    const key=Object.assign(element(),{getBoundingClientRect:keyRect,closest:()=>key});
    const bounds={left:0,top:0,right:400,bottom:300};
    const board=Object.assign(element(),{isConnected:true,querySelectorAll:()=>[key],getBoundingClientRect:()=>bounds});
    const scene={closest:()=>null};
    const doc={createElement:element,querySelector:()=>board,elementFromPoint(x,y){
      const r=keyRect();
      return x>=r.left && x<=r.right && y>=r.top && y<=r.bottom?key:scene;
    }};
    const group=Object.assign(element(),{querySelector:selector=>selector==='[data-map-lock]'?lock:element(),
      append(){},contains:()=>false,parentElement:{getBoundingClientRect:()=>bounds}});
    let keyboardChanged;
    const stubs={document:doc,window:Object.assign(new EventTarget(),{matchMedia:()=>({matches:false})}),
      MutationObserver:class {constructor(callback){keyboardChanged=callback;} observe(){} disconnect(){}},
      ResizeObserver:class {observe(){}},localStorage:{getItem:()=>null}};
    for(const [name,value] of Object.entries(stubs)){
      const previous=Object.getOwnPropertyDescriptor(globalThis,name);
      Object.defineProperty(globalThis,name,{value,configurable:true});
      t.after(()=>previous?Object.defineProperty(globalThis,name,previous):delete globalThis[name]);
    }
    const controls=createMapZoomControls({ownerDocument:doc,after(){}},group,{viewState:()=>({zoom:1,minZoom:0})});
    controls.layout(null,{ownerDocument:doc,clientWidth:400,clientHeight:300});
    const place=()=>{
      controls.update({x:180,y:65,radius:110,ballRadius:7,lockPoint:socket,progress:0},400,300);
      const [,x,y]=/translate\((-?\d+)px,(-?\d+)px\)/.exec(lock.style.transform);
      return {x:Number(x),y:Number(y)};
    };
    assert.deepEqual(place(),socket);
    keyLeft=socket.x+half/2;
    keyboardChanged(); // Moving the board changes its inline position.
    const moved=place(),r=keyRect();
    const gap=Math.hypot(Math.max(r.left-moved.x,0,moved.x-r.right),Math.max(r.top-moved.y,0,moved.y-r.bottom));
    assert.ok(gap>=half,`map lock still overlaps the key by ${half-gap}px`);
    keyLeft=socket.x+diameter;
    board.dispatchEvent(new Event('scroll')); // Scrolling moves keys without changing their attributes.
    assert.deepEqual(place(),socket);
  });
}

test('rotating past the avatar drops its outline anchor until the avatar re-enters',t=>{
  const element=()=>Object.assign(new EventTarget(),{dataset:{},setAttribute(){}});
  const ownerDocument={createElement:element,querySelector:()=>null};
  const canvas={clientWidth:800,clientHeight:600,ownerDocument};
  const group=Object.assign(element(),{querySelector:element,append(){},parentElement:element()});
  const map={ownerDocument,after(){}};
  const controlsCamera={viewState:()=>({zoom:1,minZoom:0})};
  const stubs={
    window:Object.assign(new EventTarget(),{matchMedia:()=>({matches:false})}),
    MutationObserver:class {},ResizeObserver:class {observe(){}}
  };
  for(const [name,value] of Object.entries(stubs)){
    const previous=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{value,configurable:true});
    t.after(()=>{if(previous)Object.defineProperty(globalThis,name,previous);else delete globalThis[name];});
  }
  const controls=createMapZoomControls(map,group,controlsCamera);
  const camera=new T.PerspectiveCamera(45,800/600,1,10000);
  const avatar=new T.Vector3(0,0,-120);
  function sample(yaw){
    camera.rotation.y=yaw;
    camera.updateMatrixWorld();
    const optical=avatarScreenAnchor(camera,avatar,800,600,false);
    return controls.layout(optical,canvas).anchor;
  }
  const facing=sample(0);
  assert.ok(facing.radius>3);
  assert.equal(sample(Math.PI/2),null);
  assert.equal(sample(Math.PI),null);
  const reacquired=sample(.1);
  assert.ok(reacquired.radius>3 && reacquired.x>facing.x);
});
