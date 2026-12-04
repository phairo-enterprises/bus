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

function mapControlsFixture(t,saved=[]) {
  const element=()=>Object.assign(new EventTarget(),{dataset:{},style:{},setAttribute(){},toggleAttribute(){}});
  const bounds={left:0,top:0,right:800,bottom:600};
  const ownerDocument={createElement:element,querySelector:()=>null,elementFromPoint:()=>({closest:()=>null})};
  const canvas={clientWidth:800,clientHeight:600,ownerDocument};
  const lock=Object.assign(element(),{offsetWidth:36}),buttons=[];
  const group=Object.assign(element(),{querySelector:selector=>selector==='[data-map-lock]'?lock:element(),
    append:button=>buttons.push(button),contains:()=>false,parentElement:{getBoundingClientRect:()=>bounds}});
  let input;
  const map={ownerDocument,after:target=>{input=target;}};
  let zoom=1;
  const controlsCamera={viewState:()=>({zoom,minZoom:0}),setZoom:value=>{zoom=value;}};
  const store=new Map(saved);
  const stubs={
    document:ownerDocument,localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},
    window:Object.assign(new EventTarget(),{matchMedia:()=>({matches:false})}),
    MutationObserver:class {},ResizeObserver:class {observe(){}}
  };
  for(const [name,value] of Object.entries(stubs)){
    const previous=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{value,configurable:true});
    t.after(()=>{if(previous)Object.defineProperty(globalThis,name,previous);else delete globalThis[name];});
  }
  const controls=createMapZoomControls(map,group,controlsCamera);
  return {canvas,controls,group,lock,controlsCamera,input,panButton:buttons[1],store};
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
    const beforeZoom=controlsCamera.viewState().zoom,beforeMap=controls.magnification;
    const zoomPress=keyEvent(group,'keydown','ArrowDown');
    assert.ok(zoomPress.cancelBubble && zoomPress.defaultPrevented);
    assert.equal(controlsCamera.viewState().zoom,beforeZoom);
    assert.ok(controls.magnification<beforeMap);
    assert.equal(keyEvent(group,'keyup','ArrowDown').cancelBubble,false);
    if(mode==='focused')controls.setFocused(false);
    else lock.dispatchEvent(new Event('click'));
  }
});

test('independent map magnification follows only hand-set world stops in either direction',t=>{
  const key='max.observation-map.world-stops.v1';
  const {controls,controlsCamera,group,store}=mapControlsFixture(t,[[key,JSON.stringify([['follow/1.00000000',{mag:'2',pan:null}]])]]);
  controls.setFocused(true);
  assert.equal(controls.magnification,1);
  keyEvent(group,'keydown','+');
  for(let i=1;i<=50;i++){
    controlsCamera.setZoom(1-i/100);
    assert.equal(controls.magnification,1.2);
  }
  keyEvent(group,'keydown','-');
  assert.equal(controls.magnification,1);
  const sweep=Array.from({length:51},(_,i)=>.5+i/100);
  function read(z){controlsCamera.setZoom(z);return controls.magnification;}
  const forward=sweep.map(read),reverse=[...sweep].reverse().map(read).reverse();
  assert.deepEqual(forward,reverse);
  assert.ok(forward.every((m,i)=>i===0||m>forward[i-1]));
  assert.equal(read(.25),1);
  assert.equal(read(2),1.2);
  assert.equal(JSON.parse(store.get(key)).length,2);
});

test('map drag follows the projected lip, pinch changes magnification and the hidden map releases input',t=>{
  const {controls,controlsCamera,group,input,panButton}=mapControlsFixture(t);
  controls.setFocused(true);
  const placement={x:400,y:350,ballRadius:13,radius:100,progress:0,pan:0,hitRegion:'inset(0)',
    panStops:[{x:400,y:300,depth:4},{x:400,y:400,depth:2}]};
  controls.update({...placement,emerging:true,frame:[[100,598],[700,598],[700,600],[100,600]],
    lockPoint:{x:660,y:601}},800,600);
  assert.equal(group.hidden,true);assert.equal(input.hidden,true);
  controls.update(placement,800,600);
  assert.equal(group.hidden,false);assert.equal(input.hidden,false);
  const pointer=(name,id,x,y)=>input.dispatchEvent(Object.assign(new Event(name,{cancelable:true}),{pointerId:id,clientX:x,clientY:y,button:0}));
  pointer('pointerdown',1,400,300);
  pointer('pointermove',1,400,350);
  assert.equal(controls.pan,.5);
  pointer('pointermove',1,400,400);
  assert.equal(controls.pan,1);
  pointer('pointerup',1,400,400);
  panButton.dispatchEvent(new Event('click'));assert.equal(controls.pan,0);
  panButton.dispatchEvent(new Event('click'));assert.equal(controls.pan,.5);
  pointer('pointerdown',1,400,330);pointer('pointerdown',2,440,330);
  pointer('pointermove',2,480,330);
  assert.equal(controls.magnification,2);
  assert.equal(controlsCamera.viewState().zoom,1);
  pointer('pointerup',2,480,330);pointer('pointermove',1,400,330);
  assert.ok(Math.abs(controls.pan-.5)<1e-6);
  controls.update(null,800,600);assert.equal(input.hidden,true);
  pointer('pointermove',1,400,399);assert.ok(Math.abs(controls.pan-.5)<1e-6);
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
