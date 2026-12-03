import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {avatarScreenAnchor} from '../plate/plate-camera.js';
import {createMapZoomControls} from '../plate/map-zoom-controls.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

function mapControlsFixture(t) {
  const element=()=>Object.assign(new EventTarget(),{dataset:{},setAttribute(){}});
  const ownerDocument={createElement:element,querySelector:()=>null};
  const canvas={clientWidth:800,clientHeight:600,ownerDocument};
  const lock=element();
  const group=Object.assign(element(),{querySelector:selector=>selector==='[data-map-lock]'?lock:element(),append(){},parentElement:element()});
  const map={ownerDocument,after(){}};
  let zoom=1;
  const controlsCamera={viewState:()=>({zoom,minZoom:0}),setZoom:value=>{zoom=value;}};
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
  return {canvas,controls,group,lock,controlsCamera};
}

function keyEvent(group,type,key) {
  const event=Object.assign(new Event(type,{bubbles:true,cancelable:true}),{key});
  group.dispatchEvent(event);
  return event;
}

test('a locked minimap lets the game receive both ends of a movement arrow',t=>{
  const {group,controlsCamera}=mapControlsFixture(t);
  for(const key of ['ArrowUp','ArrowDown']){
    assert.equal(keyEvent(group,'keydown',key).cancelBubble,false);
    assert.equal(keyEvent(group,'keyup',key).cancelBubble,false);
  }
  assert.equal(controlsCamera.viewState().zoom,1);
});

test('changing minimap focus or lock during a movement press preserves its release',t=>{
  const {group,controls,lock,controlsCamera}=mapControlsFixture(t);
  for(const mode of ['focused','unlocked']){
    assert.equal(keyEvent(group,'keydown','ArrowUp').cancelBubble,false);
    if(mode==='focused')controls.setFocused(true);
    else lock.dispatchEvent(new Event('click'));
    assert.equal(keyEvent(group,'keyup','ArrowUp').cancelBubble,false);
    const beforeZoom=controlsCamera.viewState().zoom;
    const zoomPress=keyEvent(group,'keydown','ArrowDown');
    assert.ok(zoomPress.cancelBubble && zoomPress.defaultPrevented);
    assert.ok(controlsCamera.viewState().zoom<beforeZoom);
    assert.equal(keyEvent(group,'keyup','ArrowDown').cancelBubble,false);
    if(mode==='focused')controls.setFocused(false);
    else lock.dispatchEvent(new Event('click'));
  }
});

test('minimap buttons keep native keyboard activation in the control group',t=>{
  const {group}=mapControlsFixture(t);
  for(const key of ['Enter',' '])for(const type of ['keydown','keyup']){
    const event=keyEvent(group,type,key);
    assert.equal(event.defaultPrevented,false);
    assert.equal(event.cancelBubble,true);
  }
});

test('rotating past the avatar drops its outline anchor until the avatar re-enters',t=>{
  const {canvas,controls}=mapControlsFixture(t);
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
