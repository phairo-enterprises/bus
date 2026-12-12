import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {avatarArt,avatarMaterial,createAvatarEyeMesh,drawGravyAvatar,preloadResidentArt} from '../plate/gravy-avatar.js';
import {ZERO_CAST} from '../plate/zero-cast.js';
import {createHash} from 'node:crypto';
import {marblePigment,paintMarbleShell} from '../plate/marble-surface.js';
import {createMarbleMotion,finishForSlot,hasMarbleShell,peerFinish} from '../plate/marble-motion.js';
import {pixelPose} from '../plate/plate-camera.js';
import {createFallbackRenderer} from '../plate/render-fallback.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const eye=new T.Vector3(5,9,13);
const actor={lookX:0,lookZ:-1,color:0x9bf5d8};
const finishes=['spiral','glass','crystal',undefined];

test('the local marble keeps one finish from the courtyard through the shared jungle and Peaks',()=>{
  const maps=[{id:'backup-strats'},{id:'cabinet-exhibit',cabinetExhibit:{device:'subgame-2'}},
    {id:'rat-001',campaign:'Rat Race'},{id:'rat-002',campaign:'Rat Race'},
    {id:'safeside-jungle',campaign:'Subgame Zero'}];
  for(const finish of ['spiral','glass','crystal']){
    const move=createMarbleMotion(finish);
    for(const map of maps){
      assert.equal(hasMarbleShell(map),true);
      assert.deepEqual(move(actor,actor),{...actor,marbleFinish:finish});
      assert.equal('marbleFinish' in actor,false);
    }
  }
  assert.equal(hasMarbleShell({id:'kilnreach',campaign:'Hollow Soul'}),false);
  assert.equal(hasMarbleShell({id:'phone-runner-plane'}),false);
});

test('local and resident finish slots contain exactly one crystal per thousand',()=>{
  const slots=Array.from({length:1000},(_,i)=>i);
  const totals=list=>finishes.map(finish=>list.filter(value=>value===finish).length);
  assert.deepEqual(totals(slots.map(finishForSlot)),[50,50,1,899]);
  assert.deepEqual([0,1,50,51,100,101,999].map(finishForSlot),
    ['crystal','spiral','spiral','glass','glass',undefined,undefined]);
  for(const bot of [true,false]){
    const list=slots.map(ordinal=>peerFinish({ordinal,bot}));
    assert.deepEqual(totals(list),[50,50,1,899]);
    const crystal=list.indexOf('crystal');
    assert.equal(peerFinish({bot,ordinal:crystal+1000}),'crystal');
    assert.equal(peerFinish({bot,ordinal:crystal,ghost:true}),undefined);
    assert.equal(peerFinish({bot,ordinal:crystal,manualDrivingBody:true}),undefined);
  }
  const byId=slots.map(i=>peerFinish({id:'peer-'+i}));
  assert.ok(byId.includes('glass'));
  assert.deepEqual(slots.map(i=>peerFinish({id:'peer-'+i,x:45,z:-12})),byId);
});

test('the local slot rejects a biased random tail and persists the finish across renderer changes',t=>{
  const storage=new Map(),samples=[65535,65000,64000];
  const crypto={getRandomValues(array){assert.ok(samples.length);array[0]=samples.shift();}};
  const localStorage={getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)};
  for(const [name,value] of Object.entries({localStorage,crypto})){
    const old=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{value,configurable:true});
    t.after(()=>old?Object.defineProperty(globalThis,name,old):delete globalThis[name]);
  }
  for(let i=0;i<2;i++){
    const paint=createMarbleMotion();
    assert.equal(paint({x:0},{x:0},2).marbleFinish,'crystal');
    assert.deepEqual([...storage.values()],['0']);
  }
  assert.equal(samples.length,0);
});

test('changing travel axis or speed leaves the local spiral attached to the same pixel pose',()=>{
  const paint=createMarbleMotion('spiral'),source={x:1.25,y:3.875,z:-7.25,spinAngle:.52};
  const pose=pixelPose(source);
  for(const motion of [{vx:-200},{vz:5},{vy:10},{vx:0,vy:0,vz:0}]){
    const shell=paint({...source,...motion},pose,1);
    assert.deepEqual(shell,{...pose,marbleFinish:'spiral'});
    assert.equal(shell.spinAngle,source.spinAngle);
  }
});

test('a backward stop or turn leaves the same crystal visible when the first-person shell returns',t=>{
  let shell;
  const doc={createElement(){
    const canvas=Object.assign(new EventTarget(),{style:{},ownerDocument:doc,setAttribute(){},after(){},remove(){},
      width:384,height:384,clientWidth:960,clientHeight:540});
    const ctx={canvas,globalAlpha:1,clearRect(){},resetTransform(){},setTransform(){},transform(){},save(){},restore(){},
      beginPath(){},closePath(){},fillRect(){},clip(){},rect(){},moveTo(){},lineTo(){},stroke(){},fill(){},
      createImageData:(w,h)=>({data:new Uint8ClampedArray(4*w*h)}),putImageData(image){this.pixels=image.data;},
      drawImage(tile){if(tile.width===64 && tile.getContext('2d').pixels)shell=tile.getContext('2d').pixels.slice();}};
    canvas.getContext=()=>ctx;
    return canvas;
  }};
  const localStorage={getItem:key=>key.includes('marble-slot')?'0':null,setItem(){}};
  const Path=class{moveTo(){}lineTo(){}closePath(){}rect(){}};
  for(const [name,value] of Object.entries({THREE:T,document:doc,window:new EventTarget(),Path2D:Path,localStorage})){
    const old=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{value,configurable:true});
    t.after(()=>old?Object.defineProperty(globalThis,name,old):delete globalThis[name]);
  }
  const renderer=createFallbackRenderer(doc.createElement(),{canControl:()=>false});
  t.after(()=>renderer.destroy());
  const map={id:'backup-strats',spawn:[200,0],waitRoom:{anchor:{x:0,y:0,z:0}},
    room:{width:400,depth:2400,floor:0,landmarks:[],barriers:[]}};
  const state={map,mapId:map.id,devices:[],mode:'play',tick:0,arrival:7,peers:[]};
  function draw(view,vx=0,vz=0){
    shell=null;
    state.actor={...actor,x:200.25,y:0,z:50.25,facing:1,vx,vz};
    state.tick++;renderer.setView(view);renderer.setZoom(view==='first'?5:1);
    renderer.draw(state,{wakeMap:true});
    return shell;
  }
  draw('follow',0,-.5);
  const backward=draw('follow');
  assert.ok(backward);
  draw('follow',.5,0);
  assert.deepEqual(draw('follow'),backward);
  assert.equal(draw('first',0,-.5),null);
  assert.deepEqual(draw('follow'),backward);
});

function pigment(a,view){
  const cells=new Uint8Array(64*64*4);
  marblePigment(cells,a,view);
  return cells;
}
function program(material,isWebGL2=true,maxFragmentUniforms=224){
  const shader={...T.ShaderLib.basic,uniforms:{}};
  material.onBeforeCompile(shader,{capabilities:{isWebGL2,maxFragmentUniforms}});
  return shader;
}

test('software samples preserve the original interior at three spins and four camera orientations',()=>{
  // #216 paint(data,finish,angle,null,0,view) with only the phase marker omitted.
  const expected={
    spiral:'498ecb2cd7d414f3b3bf2be4465831e9e5baabfa3e1dea7705e0f23b3326eae7',
    glass:'349af2c143a3d1cdd11a7850066fcc8c09009d996e267320781f03a8a9ac3676',
    crystal:'dec64de7403a28998a15aeaaf99ca219d3c3f5acc63ba4a495247d3f8ee70ac2',
    plain:'2aae7dc846aaf25f1cadf55f1666862046c6db9d65d84bdc07fa039dac405606'
  };
  const camera=new T.PerspectiveCamera();
  for(const marbleFinish of finishes){
    const hash=createHash('sha256');
    for(const spinAngle of [0,.7,1.125]){
      const motion=spinAngle>1?{pixelPhase:.73,speedRatio:.62}:{};
      hash.update(pigment({...actor,marbleFinish,spinAngle,...motion}));
    }
    if(marbleFinish)for(const [yaw,pitch,roll=0] of [[0,0],[Math.PI/2,0],[0,-Math.PI/2],[0,0,.65]]){
      camera.rotation.set(pitch,yaw,roll,'YXZ');camera.updateMatrixWorld();
      hash.update(pigment({...actor,marbleFinish},camera.matrixWorld.elements));
    }
    assert.equal(hash.digest('hex'),expected[marbleFinish??'plain']);
  }
});

test('spin updates procedural pigment without moving, reshaping, mapping or duplicating the shell',()=>{
  const owned=[],body=createAvatarEyeMesh(T,item=>{owned.push(item);return item;});
  const {mesh}=body,{material,geometry}=mesh;
  body.update(actor,eye,.32);
  const pose=mesh.quaternion.clone(),empty=program(material),keys=new Set();
  assert.ok(!empty.vertexShader.includes('vMarbleUV'));
  assert.equal(geometry.index.count/3,720);
  const firstFrames=[];
  for(const marbleFinish of finishes){
    const paint=spinAngle=>{
      const a={...actor,marbleFinish,spinAngle};
      body.update(a,eye,.32);
      return pigment(a);
    };
    const first=paint(0),version=material.version,shader=program(material);
    keys.add(material.customProgramCacheKey());
    assert.equal(material.map,null);
    if(!marbleFinish){
      assert.equal(shader.fragmentShader,empty.fragmentShader);
      assert.deepEqual(paint(.7),first);
      assert.equal(material.version,version);
      continue;
    }
    assert.match(shader.vertexShader,/normalMatrix\*normal/);
    assert.match(shader.fragmentShader,/diffuseColor\.rgb=mix/);
    assert.equal(material.lightMap,null);
    assert.doesNotMatch(shader.fragmentShader,/include <map_fragment>|sampler2D/);
    // r128 keeps a disabled USE_LIGHTMAP branch in the basic material.
    assert.deepEqual(shader.fragmentShader.match(/texture2D\([^\n]+/g),empty.fragmentShader.match(/texture2D\([^\n]+/g));
    assert.match(shader.fragmentShader,/floor\(uv\*64\.0\)/);
    const {marbleView,marbleCount,marbleBounds}=shader.uniforms;
    assert.equal(marbleView,empty.uniforms.marbleView);
    const [rows,faces]=marbleCount.value;
    assert.deepEqual([rows,faces],{glass:[72,6],spiral:[36,10],crystal:[8,0]}[marbleFinish]);
    if(faces)assert.equal(marbleBounds.value.length,rows*4);
    assert.equal(marbleView.value[0],1);
    for(const previous of firstFrames)assert.notDeepEqual(first,previous);
    firstFrames.push(first);
    paint(0);
    assert.equal(material.version,version);
    assert.notDeepEqual(paint(.7),first);
    assert.equal(material.version,version,'a new spin reuses the compiled program');
    assert.equal(marbleView.value[0],Math.fround(Math.cos(.7)));
    assert.equal(mesh.geometry,geometry);assert.equal(mesh.children.length,0);
    assert.deepEqual(mesh.position,eye);assert.ok(mesh.quaternion.equals(pose));
    assert.equal(material.color.getHex(),actor.color);
    assert.equal(material.opacity,.32);assert.equal(material.depthWrite,false);
  }
  assert.equal(keys.size,4);
  assert.equal(owned.filter(item=>item.isTexture).length,0);
  body.update(actor,eye,.32);
  assert.equal(material.map,null);
  assert.equal(program(material).fragmentShader,empty.fragmentShader);
});

test('shader variants share current bindings across finish changes and respect the low WebGL 1 uniform limit',()=>{
  const body=createAvatarEyeMesh(T,x=>x),{material}=body.mesh;
  const shaders=new Map();
  for(const marbleFinish of ['glass','crystal',undefined,'spiral','glass','crystal','spiral']){
    body.update({...actor,marbleFinish,spinAngle:.25,pixelPhase:.75,speedRatio:.55},eye,.32);
    const fast=program(material),compact=program(material,false,16),key=material.customProgramCacheKey();
    assert.doesNotMatch(compact.fragmentShader,/marbleRing\[|marbleBounds\[|uniform vec\d marble(Profile|Colors)\[/);
    assert.ok(!compact.fragmentShader.includes('sampler2D'));
    if(marbleFinish)assert.ok(fast.fragmentShader.includes('marbleFace')&&compact.fragmentShader.includes('marbleFace'));
    for(const shader of [compact,fast])assert.doesNotMatch(shader.fragmentShader,/marbleSpin|marbleTrail|marbleMarker/);
    assert.equal(fast.uniforms.marbleView,compact.uniforms.marbleView);
    if(shaders.has(key)){
      const old=shaders.get(key);
      assert.equal(fast.fragmentShader,old.fragmentShader);
      for(const name of Object.keys(fast.uniforms))assert.equal(fast.uniforms[name],old.uniforms[name]);
    }else shaders.set(key,fast);
  }
  assert.equal(shaders.size,4);
});

test('Canvas clips a single solid texture tinted from the same pigment as WebGL',()=>{
  const body=createAvatarEyeMesh(T,item=>item);
  let writes=0,fills=0,clips=0,draws=0;
  const pen={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData(image){this.image=image;writes++;}};
  const doc={createElement:()=>({getContext:()=>pen})};
  const ctx={canvas:{ownerDocument:doc},fillStyle:'#9bf5d8',globalAlpha:.32,
    fill(){fills++;},clip(){clips++;},
    drawImage(tile,...bounds){
      assert.equal(tile.getContext(),pen);
      assert.deepEqual(bounds,[30,45,40,30]);
      assert.equal(this.globalAlpha,.32);assert.equal(this.imageSmoothingEnabled,false);
      draws++;
    }};
  const draw=a=>paintMarbleShell(ctx,a,{x:50,y:60},{halfW:20,halfH:15});
  draw(actor);
  assert.equal(fills,1);assert.equal(writes,0);
  const painted=finishes.filter(Boolean);
  for(const marbleFinish of painted){
    const a={...actor,marbleFinish,spinAngle:1.125,pixelPhase:.73,speedRatio:.62};
    body.update(a,eye,.32);draw(a);draw(a);
    assert.equal(body.mesh.material.map,null);
    const pigment=new Uint8Array(64*64*4),pixels=pen.image.data;
    marblePigment(pigment,a);
    for(let i=0;i<pigment.length;i+=4){
      const mix=pigment[i+3]/255;
      for(let channel=0;channel<3;channel++){
        const base=(actor.color>>(16-8*channel))&255;
        assert.equal(pixels[i+channel],Math.round(base*(1-mix)+pigment[i+channel]*mix));
      }
      assert.equal(pixels[i+3],255);
    }
  }
  assert.equal(writes,painted.length);assert.equal(fills,1);
  assert.equal(draws,painted.length*2);assert.equal(clips,draws);
});

test('the travel marker is absent at every phase and full speed on all finishes',()=>{
  const body=createAvatarEyeMesh(T,item=>item);
  for(const marbleFinish of finishes){
    const base={...actor,marbleFinish,spinAngle:1.05},image=pigment(base);
    if(!marbleFinish)assert.ok(image.every(n=>n===0));
    body.update(base,eye,.32);
    const before=program(body.mesh.material),version=body.mesh.material.version;
    for(const pixelPhase of [0,.25,.5,.99,1])for(const speedRatio of [0,.42,1]){
      const motion={...base,pixelPhase,speedRatio};
      assert.deepEqual(pigment(motion),image);
      body.update(motion,eye,.32);
      assert.equal(body.mesh.material.version,version);
      assert.equal(program(body.mesh.material).fragmentShader,before.fragmentShader);
    }
  }
});

test('an orbit exposes the inside of a stationary marble in world axes without repainting a repeated view',()=>{
  const camera=new T.PerspectiveCamera(),body=createAvatarEyeMesh(T,x=>x);
  for(const marbleFinish of ['spiral','glass','crystal']){
    const read=(yaw,pitch,roll=0)=>{
      camera.rotation.set(pitch,yaw,roll,'YXZ');
      camera.position.set(0,0,100).applyQuaternion(camera.quaternion).add(eye);
      camera.updateMatrixWorld();
      body.update({...actor,marbleFinish},eye,.32,1,camera);
      const u=program(body.mesh.material).uniforms,m=camera.matrixWorld.elements;
      const expected=[m[0],-m[4],m[8],m[1],-m[5],m[9],m[2],-m[6],m[10]];
      assert.deepEqual(Array.from(u.marbleView.value,n=>n||0),expected.map(n=>Math.fround(n)||0));
      return pigment({...actor,marbleFinish},m);
    };
    const front=read(0,0),side=read(Math.PI/2,0),above=read(0,-Math.PI/2),bank=read(0,0,.65);
    const images=[front,side,above,bank];
    // Count changed interior pigment only. A sliding glint on a static
    // billboard must not pass the orbit test.
    for(const [index,a] of images.entries())for(const b of images.slice(0,index)){
      let changed=0;
      for(let i=0;i<a.length;i+=4){
        if(a[i]===b[i] && a[i+1]===b[i+1] && a[i+2]===b[i+2])continue;
        if(a[i]===246 || b[i]===246)continue;
        changed++;
      }
      assert.ok(changed>150,marbleFinish+' '+changed);
    }
    assert.deepEqual(read(0,0),front);
    const revision=body.mesh.material.version;
    read(0,0);
    assert.equal(body.mesh.material.version,revision);
    assert.equal(body.mesh.children.length,0);
    assert.equal(body.mesh.material.opacity,.32);
  }
});

test('near residents share preloaded angled portraits with Canvas and preserve the sprite silhouette',t=>{
  const doc={createElement(){
    const canvas={ownerDocument:doc};
    const ctx={canvas,globalAlpha:1,save(){},restore(){},
      createImageData:(w,h)=>({data:new Uint8ClampedArray(4*w*h)}),
      putImageData(image){this.pixels=image.data;},drawImage(image){this.source=image;}};
    canvas.getContext=()=>ctx;
    return canvas;
  }};
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document');
  Object.defineProperty(globalThis,'document',{configurable:true,value:doc});
  t.after(()=>previous?Object.defineProperty(globalThis,'document',previous):delete globalThis.document);
  const own=x=>x,initialized=new Set(),camera=new T.PerspectiveCamera();
  preloadResidentArt(T,own,{initTexture:map=>initialized.add(map)});
  const tint=0x00ffff,ctx=doc.createElement().getContext('2d');
  for(const finish of finishes){
    const view=camera.matrixWorld.elements;
    const read=()=>avatarMaterial(T,own,tint,false,finish,view);
    camera.rotation.set(0,0,0);camera.position.set(0,0,100);camera.updateMatrixWorld();
    const material=read(),{map}=material,revision=map.version;
    assert.ok(initialized.has(map));
    assert.equal(material.isSpriteMaterial,true);
    const pixels=()=>map.image.getContext('2d').pixels.slice();
    const front=pixels();
    camera.position.set(0,0,200);camera.updateMatrixWorld();
    assert.equal(read(),material);assert.equal(map.version,revision);
    camera.position.set(150,80,0);camera.lookAt(0,0,0);camera.updateMatrixWorld();
    assert.equal(read(),material);assert.equal(map.version,revision+1);
    const side=pixels();
    assert.notDeepEqual(side,front);
    assert.deepEqual(side.filter((v,i)=>i%4===3),front.filter((v,i)=>i%4===3));
    drawGravyAvatar(ctx,32,32,20,null,null,tint,true,false,1,undefined,finish,view);
    assert.deepEqual(ctx.source.getContext('2d').pixels,side);
    assert.equal(read(),material);assert.equal(map.version,revision+1);
  }
});

test('peer sprites and thumbnails reuse the same finished portrait under the costume',t=>{
  const doc={createElement(){
    const canvas={ownerDocument:doc};
    const ctx={canvas,globalAlpha:1,inks:[],save(){},restore(){},scale(){},beginPath(){},closePath(){},moveTo(){},lineTo(){},
      fill(){this.inks.push(this.fillStyle);},drawImage(image){this.source=image;},
      createImageData:(w,h)=>({data:new Uint8ClampedArray(4*w*h)}),putImageData(image){this.pixels=image.data;}};
    canvas.getContext=()=>ctx;
    return canvas;
  }};
  for(const [name,value] of Object.entries({document:doc,THREE:T})){
    const old=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{value,configurable:true});
    t.after(()=>old?Object.defineProperty(globalThis,name,old):delete globalThis[name]);
  }
  const own=item=>item,tint=ZERO_CAST.tangy.color;
  const original=avatarArt(T,doc,tint),source=original.detail.getContext('2d');
  const opacity=data=>data.filter((v,i)=>i%4===3);
  const destination=doc.createElement().getContext('2d');
  const materials=new Set();
  for(const finish of finishes){
    const art=avatarArt(T,doc,tint,false,finish);
    const detail=art.detail.getContext('2d');
    assert.equal(art.coarse.getContext('2d').source,art.detail);
    assert.equal(avatarArt(T,doc,tint,false,finish),art);
    assert.deepEqual(opacity(detail.pixels),opacity(source.pixels));
    assert.deepEqual(detail.inks,source.inks);assert.ok(detail.inks.includes('#c84f55'));
    if(finish)assert.notDeepEqual(detail.pixels,source.pixels);
    const material=avatarMaterial(T,own,tint,false,finish);
    assert.equal(material,avatarMaterial(T,own,tint,false,finish));
    assert.equal(material.map.image,art.detail);
    materials.add(material);
    drawGravyAvatar(destination,80,80,32,null,null,tint,true,false,1,undefined,finish);
    assert.equal(destination.source,art.coarse);
  }
  assert.equal(materials.size,4);
  assert.equal(avatarArt(T,doc,tint,false,'unknown'),original);
  const ghost=avatarMaterial(T,own,tint,true,'crystal');
  assert.equal(ghost,avatarMaterial(T,own,tint,true));
  assert.equal(ghost.map.image,original.detail);
  assert.equal(ghost.opacity,.45);assert.equal(ghost.depthWrite,false);
});
