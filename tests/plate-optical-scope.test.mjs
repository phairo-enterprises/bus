import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createReviveOptics,createScopeControls} from '../plate/revive-optics.js';
import {createCameraViewState} from '../plate/plate-camera.js';
import {createFallbackRenderer} from '../plate/render-fallback.js';
import '../plate/observation-map.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const unit=29;
function canvasDocument(){
  const doc={createElement(){
    const canvas=Object.assign(new EventTarget(),{style:{},dataset:{},ownerDocument:doc,setAttribute(){},after(){},
      remove(){this.removed=true;},width:384,height:384,clientWidth:960,clientHeight:540});
    const context={canvas,images:[],fills:0,drawImage(...args){this.images.push(args);},fill(){this.fills++;},
      createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)};},
      putImageData(pixels){this.pixels=pixels.data;},clearRect(){},resetTransform(){},setTransform(){},transform(){},save(){},restore(){},beginPath(){},closePath(){},
      fillRect(){},clip(){},rect(){},moveTo(){},lineTo(){},stroke(){},arc(){}};
    canvas.getContext=()=>context;return canvas;
  }};
  return doc;
}

test('normal and wide Canvas follow composite the translucent player over the rear backing',t=>{
  const doc=canvasDocument(),surface=doc.createElement();
  const Path=class {moveTo(){}lineTo(){}closePath(){}rect(){}};
  for(const [key,value] of Object.entries({THREE:T,document:doc,window:new EventTarget(),Path2D:Path})){
    const previous=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>previous?Object.defineProperty(globalThis,key,previous):delete globalThis[key]);
  }
  const renderer=createFallbackRenderer(surface,{canControl:()=>false});
  t.after(()=>renderer.destroy());
  const actor={x:200,y:0,z:50,facing:1,lookX:0,lookZ:1,color:0xff1144};
  const map={id:'shell-room',spawn:[200,0],room:{width:400,depth:2400,floor:0,landmarks:[],barriers:[]}};
  const state={actor,map,mapId:map.id,devices:[],mode:'play',tick:0,peers:[]};
  const ctx=renderer.frameSource().getContext('2d'),fills=[],stack=[];
  Object.assign(ctx,{globalAlpha:1,save(){stack.push(this.globalAlpha);},restore(){this.globalAlpha=stack.pop();},
    fill(path){fills.push({ink:this.fillStyle,alpha:this.globalAlpha,backing:path instanceof Path});}});
  for(const zoom of [1,.25,.001]){
    renderer.setView('follow');renderer.setZoom(zoom);state.tick++;fills.length=0;
    renderer.draw(state,{});
    const last=fills.findLastIndex(f=>f.backing);
    assert.ok(last>=0);
    assert.ok(fills.slice(last+1).some(f=>f.ink==='#ff1144' && f.alpha===.32),'visible shell at '+zoom);
  }
});

test('projection opens the actual rear backing and regular mode restores a solid cut on the next frame',t=>{
  const doc=canvasDocument(),surface=doc.createElement(),ctx=surface.getContext('2d');
  const Path=class {moveTo(){}lineTo(){}closePath(){}rect(){}};
  for(const [key,value] of Object.entries({THREE:T,window:new EventTarget(),document:doc,Path2D:Path})){
    const previous=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>previous?Object.defineProperty(globalThis,key,previous):delete globalThis[key]);
  }
  const renderer=createFallbackRenderer(surface,{canControl:()=>false});
  t.after(()=>renderer.destroy());
  const actor={x:200,y:0,z:150,facing:1,lookX:0,lookZ:1,color:0xff1144};
  const map={id:'projected-shadow',spawn:[200,0],room:{width:400,depth:2400,floor:0,landmarks:[],barriers:[]}};
  const state={actor,map,mapId:map.id,devices:[],mode:'play',tick:0,peers:[]};
  const stack=[],paths=[];
  Object.assign(ctx,{globalCompositeOperation:'source-over',
    save(){stack.push([this.globalCompositeOperation,this.globalAlpha]);},
    restore(){[this.globalCompositeOperation,this.globalAlpha]=stack.pop();},
    fill(path){if(path instanceof Path)paths.push(this.globalCompositeOperation);}});
  for(const projection of [false,true,false]){
    renderer.setZoom(1);paths.length=0;state.tick++;
    renderer.draw(state,{projection,drawMap:()=>({visionOpacity:1})});
    assert.ok(paths.length);
    assert.equal(paths.includes('destination-out'),projection);
    assert.equal(ctx.globalCompositeOperation,'source-over');
  }
});

test('opening the scope preserves the displayed ray and remote sample distances remain selectable',()=>{
  const doc=canvasDocument(),scene=doc.createElement(),sensors=[];
  const body={x:120,y:64,z:38,facing:1,lookX:0,lookZ:1};
  const state={actor:body,map:{}};
  const basis={eye:{x:36,y:112,z:-90},forward:{x:0,y:-.6,z:.8},up:{x:0,y:.8,z:.6},fov:46};
  const fields={inspect:()=>({centerDistance:12,middleDistance:21.75}),farResolution:()=>256};
  const sampledOccupants={map:'courtyard',tracks:new Map()};
  const rail=createCameraViewState('follow');
  const main={viewState:()=>rail,setZoom:rail.setZoom,opticalBasis:()=>basis,fields,sampledOccupants:()=>sampledOccupants};
  const scope=createReviveOptics(scene,bitmap=>{
    const sensor={bitmap,frames:[],fields:{setRadii(){},setFarResolution(){}},
      draw(s,options){
        assert.equal(s,state);assert.equal(options.sampledOccupants,sampledOccupants);
        this.frames.push(options.opticalEye);
      },
      destroy(){this.disposed=true;}};
    sensors.push(sensor);return sensor;
  });
  scope.draw(state,main,0,true,{});
  assert.equal(sensors.length,0);
  const changes=[];
  const controls=createScopeControls(main,scope,()=>rail.select('first'),value=>changes.push(value),()=>true);
  for(const view of ['follow','wide','close','first']){
    rail.select(view);
    for(const requested of [5,5.125,10,80]){
      controls.set(requested);
      assert.equal(controls.read(),5);
      assert.equal(scope.enabled,false);
      assert.equal(rail.view,view);
    }
  }
  rail.select('follow');
  controls.enable(true);
  assert.equal(rail.view,'first');
  scope.draw(state,main,1,true,{});
  const first=sensors[0].frames[0];
  assert.equal(scope.peerLens,first);
  assert.deepEqual([first.x,16-first.y,first.z],Object.values(basis.eye));
  assert.deepEqual([first.lookX,first.lookY,first.lookZ],Object.values(basis.forward));
  assert.deepEqual(first.up,basis.up);
  function magnification(optic){
    const size=Math.min(scene.clientWidth,scene.clientHeight)*.58;
    return size/scene.clientHeight*Math.tan(basis.fov*Math.PI/360)/Math.tan(optic.fov*Math.PI/360);
  }
  assert.ok(Math.abs(magnification(first)-2)<1e-9);
  scope.setPower(8);
  scope.draw(state,main,1.5,true,{});
  assert.ok(Math.abs(magnification(sensors[0].frames.at(-1))-8)<1e-9);
  assert.deepEqual(sensors[0].frames.at(-1).up,basis.up);
  scope.setPower(2);
  scope.setFocus(2);
  scope.draw(state,main,2,true,{});
  const remote=sensors[0].frames.at(-1);
  assert.equal(remote.fromLens,undefined);
  assert.equal(remote.fov,22);
  assert.ok(Math.abs(Math.hypot(remote.x-body.x,remote.y-body.y,remote.z-body.z)-2*21.75*unit)<1e-9);
  assert.ok(Math.abs(remote.lookY-basis.forward.y)<1e-9);
  const travel=new T.Vector3(remote.x-basis.eye.x,16-remote.y-basis.eye.y,remote.z-basis.eye.z);
  assert.ok(travel.normalize().distanceTo(new T.Vector3().copy(basis.forward))<1e-9);
  scope.hide();
  assert.equal(scope.peerLens,null);
  assert.equal(sensors[0].bitmap.hidden,true);
  scope.setFocus(0);
  scene.clientWidth=320;scene.clientHeight=840;
  scope.draw(state,main,3,true,{});
  assert.ok(Math.abs(magnification(sensors[0].frames.at(-1))-2)<1e-9);
  assert.equal(sensors[0].bitmap.hidden,false);
  assert.equal(sensors[0].bitmap.style.top,'420px');
  controls.set(4);
  assert.equal(scope.enabled,false);
  assert.equal(rail.view,'first');
  assert.equal(controls.read(),5);
  assert.ok(sensors[0].disposed && sensors[0].bitmap.removed);
  controls.set(6.25);
  assert.equal(scope.enabled,false);
  assert.equal(controls.read(),5);
  assert.deepEqual(changes,[true,false]);
  controls.enable(true);
  controls.set(6.25);
  assert.equal(scope.enabled,true);
  assert.equal(scope.power,1.25);
  rail.select('follow');
  scope.draw(state,main,4,true,{});
  assert.equal(sensors.length,1,'third-person cameras cannot produce optical samples');
  assert.equal(scope.peerLens,null);
  assert.deepEqual(changes,[true,false,true]);
  scope.destroy();
});

test('the optical sensor draws original distant room faces and moving colored players at their true projected centers',t=>{
  const doc=canvasDocument(),surface=doc.createElement();
  let time=0;
  for(const [key,value] of Object.entries({THREE:T,window:new EventTarget(),document:doc,
    Path2D:class {moveTo(){}lineTo(){}closePath(){}rect(){}},performance:{now:()=>time}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
  }
  const renderer=createFallbackRenderer(surface,{canControl:()=>false});
  t.after(()=>renderer.destroy());
  const a={x:200,y:0,z:50,facing:1,lookX:0,lookZ:1};
  const map={id:'scope-room',spawn:[200,0],room:{width:400,depth:2400,floor:0,
    landmarks:[{x:260,z:1300},{x:200,z:250}],barriers:[]}};
  const state={actor:a,map,mapId:map.id,devices:[],mode:'play',tick:0,peers:[
    {id:'red',x:160,y:0,z:1050,color:0xbf263a},{id:'blue',x:240,y:0,z:1050,color:0x278aff},
    {id:'offscreen',x:1600,y:0,z:1050,color:0xffff00}]};
  const optic={...a,lookY:0,fov:22,fromLens:true,up:{x:0,y:1,z:0}};
  const ctx=surface.getContext('2d');
  const focal=192/Math.tan(11*Math.PI/180);
  for(const displacement of [0,22,-34]){
    state.peers[0].x=160+displacement;time+=100;state.tick+=12;ctx.images.length=0;ctx.fills=0;
    renderer.draw(state,{opticalEye:optic});
    assert.ok(ctx.fills>0,'source room triangles are drawn');
    assert.equal(ctx.images.length,2,'both visible actors have one live portrait');
    assert.notEqual(ctx.images[0][0],ctx.images[1][0],'each tint keeps its own portrait');
    const centers=ctx.images.map(([,x,y,w])=>x+w/2).sort((a,b)=>a-b);
    const expected=state.peers.slice(0,2).map(p=>192-(p.x-a.x)*focal/(p.z-a.z)).sort((a,b)=>a-b);
    expected.forEach((x,i)=>assert.ok(Math.abs(centers[i]-x)<1e-6));
  }
  const red=state.peers[0];
  red.x=200;red.z=2050;time+=100;ctx.images.length=0;
  renderer.draw(state,{opticalEye:optic});
  assert.equal(ctx.images.length,1,'a close opaque pillar hides the far red player');
  red.x=130;time+=100;ctx.images.length=0;
  renderer.draw(state,{opticalEye:optic});
  assert.equal(ctx.images.length,2,'the same player reappears after clearing the pillar');
  const offset=1_000_000;
  state.map={...map,id:'distant-scope-room',room:{...map.room,landmarks:[{x:offset+260,z:offset+1300}]}};
  state.mapId=state.map.id;
  for(const body of [a,optic,...state.peers]){body.x+=offset;body.z+=offset;}
  time+=100;ctx.images.length=0;
  renderer.draw(state,{opticalEye:optic});
  const centers=ctx.images.map(([,x,,width])=>x+width/2).sort((a,b)=>a-b);
  const expected=state.peers.slice(0,2).map(p=>192-(p.x-a.x)*focal/(p.z-a.z)).sort((a,b)=>a-b);
  assert.equal(centers.length,2);
  expected.forEach((x,i)=>assert.ok(Math.abs(centers[i]-x)<1e-6,'physical world translation preserves the scoped bearing'));
});

test('a compact Canvas dock hides distant residents behind a pillar and reuses its pixel buffer',t=>{
  const doc=canvasDocument(),surface=doc.createElement(),ctx=surface.getContext('2d');
  surface.width=216;surface.height=108;
  for(const [key,value] of Object.entries({THREE:T,window:new EventTarget(),document:doc,
    Path2D:class {moveTo(){}lineTo(){}closePath(){}rect(){}}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
  }
  let rendered=0;
  const renderer=createFallbackRenderer(surface,{canControl:()=>false,onFrameVertices:()=>rendered++});
  t.after(()=>renderer.destroy());
  const actor={x:200,y:0,z:50,facing:1,lookX:0,lookZ:1};
  const map={id:'dock-corridor',spawn:[200,0],room:{width:400,depth:2400,floor:0,landmarks:[{x:200,z:150}],barriers:[]}};
  const peer={id:'resident',x:200,y:0,z:2050,color:0xbf263a};
  const state={actor,map,mapId:map.id,devices:[],mode:'play',tick:0,peers:[peer]};
  const opticalEye={...actor,lookY:0,fov:46,fromLens:true,dock:true,up:{x:0,y:1,z:0}};
  function frame(x){
    ctx.images.length=0;
    peer.x=x;state.tick+=12;
    renderer.draw(state,{opticalEye});
    return ctx.images.map(([image])=>image);
  }
  const hidden=frame(200);
  assert.equal(hidden.length,1,'the opaque layer contains the blocking pillar');
  assert.equal(hidden[0].width,216);assert.equal(hidden[0].height,108);
  const pixels=hidden[0].getContext('2d').pixels;
  assert.equal(pixels[4*(54*216+108)+3],255,'the pillar covers the center pixel');
  const clear=frame(100);
  assert.equal(clear.length,2,'a lateral step exposes the same resident');
  assert.equal(clear[0],hidden[0]);
  assert.equal(frame(200).length,1,'returning behind the pillar leaves no stale sprite');
  surface.width=180;surface.height=90;
  const resized=frame(100);
  assert.equal(resized[0].width,180);assert.equal(resized[0].height,90);
  assert.notEqual(resized[0],hidden[0]);
  renderer.draw(state,{wakeMap:true,drawMap:()=>({visionOpacity:0})});
  assert.equal(rendered,4,'a hidden frame without a regular feed can skip its paint');
  renderer.draw(state,{wakeMap:true,drawMap:()=>({visionOpacity:0,regularFeed:true})});
  assert.equal(rendered,5,'a regular feed still receives a full frame in hologram mode');
  assert.equal(surface.style.opacity,'0');
});

test('the Canvas minimap paints the live authored portraits behind the player, with ghost opacity',t=>{
  const doc=canvasDocument(),surface=doc.createElement();
  doc.defaultView={devicePixelRatio:1,matchMedia:()=>({matches:false})};
  for(const [key,value] of Object.entries({THREE:T,window:new EventTarget(),document:doc,
    Path2D:class {moveTo(){}lineTo(){}closePath(){}rect(){}}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
  }
  const renderer=createFallbackRenderer(surface,{canControl:()=>false});
  t.after(()=>renderer.destroy());
  renderer.setZoom(.25);
  const actor={x:200,y:0,z:200,lookX:0,lookZ:1,facing:1},map={id:'peer-survey',spawn:[200,0],
    room:{width:400,depth:1000,floor:0,landmarks:[],barriers:[]}};
  const peers=[{id:'live',color:0xdb3547,x:185,y:0,z:155},{id:'ghost',ghost:true,x:225,y:0,z:155}];
  const state={actor,map,mapId:map.id,mode:'play',devices:[],peers,
    equipment:{item:{id:'equipment',kind:'gun',x:200,y:0,z:155}}};
  const drawn=[];
  let lastImage,lastX;
  for(const delta of [0,14]){
    peers[0].x+=delta;
    renderer.setZoom(.25);
    renderer.draw(state,{drawMap:()=>({visionOpacity:0})});
    const frame=renderer.fields.mapFrame();
    const records=renderer.fields.mapSolids().filter(s=>s.round);
    assert.equal(records.length,3);
    const first=records[0].portrait?.detail,ghost=records[1].portrait?.detail;
    assert.ok(first && ghost && first!==ghost,'each remote body keeps its own detailed portrait');
    assert.match(records[2].color,/^#[0-9a-f]{6}$/,'pickup ink remains a valid canvas fill');
    assert.equal(first.width,128);
    const pixels=first.getContext('2d').pixels;
    assert.equal(pixels[3],0);
    assert.equal(pixels[4*(first.width*64+64)+3],255);
    if(lastImage)assert.equal(first,lastImage);
    lastImage=first;
    drawn.length=0;
    const canvas=doc.createElement();
    const ctx=canvas.getContext('2d');
    ctx.drawImage=(image,x,y,w,h)=>drawn.push({image,alpha:ctx.globalAlpha,x:x+w/2});
    ctx.ellipse=()=>{};
    ObservationMap.draw(canvas,frame,{view:'follow',zoom:.25,viewport:{width:960,height:540},
      hidePortrait:true,readSolids:bounds=>renderer.fields.mapSolids(null,bounds)});
    assert.ok(drawn.some(face=>face.image===ghost && face.alpha===.72*.45));
    const live=drawn.find(face=>face.image===first && face.alpha===.72);
    assert.ok(live);
    if(lastX!==undefined)assert.ok(live.x<lastX,'the portrait follows the peer behind the forward eye');
    lastX=live.x;
  }
});

test('opening the optical sensor resolves a distant portrait from its displayed world sector',t=>{
  const doc=canvasDocument(),worldSurface=doc.createElement(),opticalSurface=doc.createElement();
  doc.defaultView={devicePixelRatio:1,matchMedia:()=>({matches:false})};
  for(const [key,value] of Object.entries({THREE:T,window:new EventTarget(),document:doc,
    Path2D:class {moveTo(){}lineTo(){}closePath(){}rect(){}}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
  }
  const world=createFallbackRenderer(worldSurface,{canControl:()=>false});
  const sensor=createFallbackRenderer(opticalSurface,{canControl:()=>false});
  t.after(()=>{world.destroy();sensor.destroy();});
  world.fields.setRadii(12,21.75);
  const actor={x:200,y:0,z:50,facing:1,lookX:0,lookZ:1};
  const map={id:'occupied-corridor',spawn:[200,0],room:{width:400,depth:2400,floor:0,landmarks:[],barriers:[]}};
  const peer={id:'resident',x:167,y:0,z:1056,color:0xbf263a};
  const state={actor,map,mapId:map.id,devices:[],mode:'play',tick:0,peers:[peer]};
  world.draw(state,{drawMap:()=>({visionOpacity:0})});
  const samples=world.sampledOccupants();
  assert.equal(samples.tracks.get(peer.id).pose.x,160);
  const optics={...actor,lookY:0,fov:22,fromLens:true,up:{x:0,y:1,z:0}};
  const ctx=opticalSurface.getContext('2d'),focal=192/Math.tan(11*Math.PI/180);
  const centers=[];
  for(const tick of [0,6,12,18,24]){
    state.tick=tick;ctx.images.length=0;
    sensor.draw(state,{opticalEye:optics,sampledOccupants:samples});
    assert.equal(ctx.images.length,1);
    const [,x,,width]=ctx.images[0];
    centers.push(x+width/2);
  }
  const project=x=>192-(x-actor.x)*focal/(peer.z-actor.z);
  assert.ok(Math.abs(centers[0]-project(160))<1e-6);
  assert.ok(Math.abs(centers.at(-1)-project(167))<1e-6);
  assert.ok(centers.slice(1).every((x,i)=>x<centers[i]));
  assert.equal(peer.x,167);
});
