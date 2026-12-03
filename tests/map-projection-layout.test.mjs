import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {avatarScreenAnchor} from '../plate/plate-camera.js';
import {createMapZoomControls} from '../plate/map-zoom-controls.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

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
