import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createRenderingResources,renderingResources} from '../plate/rendering-resources.js';
import {createCanvasSphereComparison} from '../plate/canvas-sphere-comparison.js';
import {copyComparisonFrame} from '../plate/frame-comparison.js';
import {createPlateSnapshots} from '../plate/plate-snapshots.js';
import {createFallbackRenderer} from '../plate/render-fallback.js';
import {createPinMapFrame} from '../plate/pin-map-frame.js';
import {unitsPerMetre} from '../plate/community-geometry.js';
import '../plate/observation-map.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

test('separate renderers, interleaved attributes, inactive LOD and snapshot samplers count shared storage once',()=>{
  const pool=createRenderingResources();
  const bytes=new Float32Array(64);
  const image={width:50,height:25},texture=new T.Texture(image);
  const target=new T.WebGLRenderTarget(8,16);
  target.depthTexture=new T.DepthTexture(8,16,T.UnsignedShortType);
  function mesh(){
    const interleaved=new T.InterleavedBuffer(bytes.subarray(0,24),6);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.InterleavedBufferAttribute(interleaved,3,0));
    g.setAttribute('normal',new T.InterleavedBufferAttribute(interleaved,3,3));
    g.setIndex(new T.BufferAttribute(new Uint16Array(bytes.buffer,96,3),1));
    const m=new T.ShaderMaterial({uniforms:{maps:{value:[texture,new T.Texture(image),target.texture,target.depthTexture]}}});
    return new T.Mesh(g,m);
  }
  const a=mesh(),b=mesh();
  const detail=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute([1,2,3],3));
  a.workshopLod={base:a.geometry,detail};
  const close1=pool.register(v=>{v.tree(a);v.owned([texture,a.geometry,a.material]);});
  const close2=pool.register(v=>{v.tree(b);v.target('snapshots',target,2);v.target('targets',target,2);});
  const canvas={width:20,height:10},survey={cells:[{},{}],ids:new Set(['a','b','c'])};
  const r=pool.inspect(v=>{
    v.image('minimap',canvas);v.image('minimap',canvas);
    v.survey(survey);v.survey(survey);
  });
  assert.equal(r.views,2);assert.equal(r.geometryCount,3);assert.equal(r.groups.geometry.buffers,2);
  assert.equal(r.groups.geometry.bytes,bytes.byteLength+12);
  assert.equal(r.groups.textures.estimated,50*25*4);assert.equal(r.targetCount,1);
  assert.equal(r.groups.snapshots.estimated,8*16*6);assert.equal(r.groups.targets.estimated,0);
  assert.equal(r.groups.minimap.estimated,20*10*4);assert.deepEqual([r.surveys,r.cells,r.slabs],[1,2,3]);
  assert.equal(r.deviceBytes,null);assert.equal(r.heapBytes,null);
  close1();close1();assert.equal(pool.inspect().groups.geometry.bytes,bytes.byteLength);
  close2();assert.equal(pool.inspect().views,0);assert.equal(pool.inspect().groups.geometry.bytes,0);
  target.dispose();a.geometry.dispose();b.geometry.dispose();detail.dispose();texture.dispose();
});

test('the page shares four copy slots and a byte ceiling, releasing both on success, rejection and early cancellation',async()=>{
  const pool=createRenderingResources(),unit=1024*1024;
  const done=pool.readback(12*unit);
  let work=0,finish;
  assert.equal(pool.encode(5*unit,()=>work++),null);
  const job=pool.encode(4*unit,()=>new Promise(resolve=>{finish=resolve;}));
  let state=pool.inspect().pending;
  assert.deepEqual([state.count,state.bytes,state.readbacks,state.readbackBytes],[2,16*unit,1,12*unit]);
  assert.equal(pool.encode(4,()=>work++),null);assert.equal(work,0);
  done();done();finish('ok');assert.equal(await job,'ok');
  const stops=Array.from({length:4},()=>pool.readback(12));
  assert.equal(pool.encode(1,()=>work++),null);assert.equal(pool.readback(1),null);
  stops.forEach(stop=>stop());
  await assert.rejects(pool.encode(12,()=>Promise.reject(Error('encoder failed'))),/failed/);
  assert.throws(()=>pool.encode(3,()=>{throw Error('setup failed');}),/failed/);
  state=pool.inspect().pending;assert.equal(state.count,0);assert.equal(state.bytes,0);assert.equal(state.deferred,4);
});

test('cached comparison addressing counts whole backing buffers, aliases and per-view coverage independently',()=>{
  const sphere=createCanvasSphereComparison(T),camera=new T.PerspectiveCamera(60,1,1,3000);
  camera.updateMatrixWorld();
  const pixels={data:new Uint8ClampedArray(32*32*4)};
  const source={canvas:{width:32,height:32},getImageData:()=>pixels};
  sphere.draw(source,{putImageData(){}},camera);
  const pool=createRenderingResources(),view=pool.register(v=>sphere.allocations(v));
  const first=pool.inspect().groups.comparisons;
  assert.equal(first.buffers,3);assert.ok(first.bytes>=32*32*8);
  pool.comparison(pixels.data);pool.comparison(pixels.data.subarray(0,3));pool.comparison(pixels.data);
  const blob=new Blob(['held']);pool.comparison(blob);pool.comparison(blob);
  assert.equal(pool.inspect().groups.comparisons.bytes,first.bytes+pixels.data.byteLength+blob.size);
  sphere.clear();assert.equal(pool.inspect().groups.comparisons.bytes,pixels.data.byteLength+blob.size);
  view();
});

test('plate snapshot targets release independently and reconstruct from unchanged source objects',()=>{
  const pool=createRenderingResources(),scene=new T.Scene(),owner=new T.Group(),camera=new T.PerspectiveCamera(50,1,.1,6000);
  const mesh=new T.Mesh(new T.BoxGeometry(80,90,60),new T.MeshBasicMaterial());
  owner.userData.plateId='fixture';owner.position.z=-900;owner.add(mesh);scene.add(owner);scene.updateMatrixWorld();
  const renderer={autoClear:true,getRenderTarget:()=>null,getClearColor:c=>c.set(0x441133),getClearAlpha:()=>1,
    setClearColor(){},setRenderTarget(){},clear(){},outputEncoding:T.sRGBEncoding};
  const cache=createPlateSnapshots(T,renderer,scene,[],()=>{});
  cache.add({object:mesh,band:'far',shown:true});cache.finishIndex();
  const source=mesh.geometry,pose=owner.matrixWorld.clone();
  const borders={bounds:o=>new T.Box3().setFromObject(o),admits:()=>true};
  const frame=()=>cache.update(camera,480,undefined,borders,paint=>paint(),256);
  const close=pool.register(v=>{cache.allocations(v);v.tree(scene);});
  frame();const first=cache.active.get('fixture');assert.ok(first);
  const r=pool.inspect();assert.equal(r.groups.snapshots.estimated,first.width*first.height*6);
  let released=0;first.target.addEventListener('dispose',()=>released++);
  cache.invalidateViews();assert.equal(released,1);assert.equal(cache.inspect().views,0);
  assert.equal(pool.inspect().groups.snapshots.estimated,0);
  frame();const next=cache.active.get('fixture');
  assert.notEqual(next.target,first.target);assert.equal(next.width,first.width);assert.equal(next.height,first.height);
  assert.equal(mesh.geometry,source);assert.equal(mesh.parent,owner);assert.ok(owner.matrixWorld.equals(pose));
  assert.equal(cache.inspect().captures,2);close();cache.dispose();mesh.geometry.dispose();mesh.material.dispose();
});

function syntheticSurface(t){
  const doc={createElement(){
    const canvas=Object.assign(new EventTarget(),{style:{},dataset:{},ownerDocument:doc,setAttribute(){},after(){},remove(){},
      width:384,height:384,clientWidth:960,clientHeight:540});
    const context={canvas,drawImage(){},fill(){},createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
      putImageData(){},clearRect(){},resetTransform(){},setTransform(){},transform(){},save(){},restore(){},beginPath(){},
      closePath(){},fillRect(){},clip(){},rect(){},moveTo(){},lineTo(){},stroke(){}};
    canvas.getContext=()=>context;return canvas;
  }};
  const Path=class {moveTo(){}lineTo(){}closePath(){}rect(){}};
  for(const [name,value] of Object.entries({THREE:T,document:doc,window:new EventTarget(),Path2D:Path})){
    const prior=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{value,configurable:true});
    t.after(()=>prior?Object.defineProperty(globalThis,name,prior):delete globalThis[name]);
  }
  return doc;
}
test('the live CPU renderers register, count the dock and paired picture, rerender and release without motion',t=>{
  const doc=syntheticSurface(t),main=createFallbackRenderer(doc.createElement(),{canControl:()=>false});
  const dock=createFallbackRenderer(doc.createElement(),{canControl:()=>false,transientView:'first'});
  const actor={x:200,y:0,z:50,facing:1,lookX:0,lookZ:1,color:0xff1144};
  const map={id:'render-cache',spawn:[200,0],room:{width:400,depth:2400,floor:0,
    landmarks:[{x:200,z:500},{x:200,z:1200}],barriers:[]}};
  const state={actor,map,mapId:map.id,devices:[],mode:'play',tick:1,peers:[]};
  const initial=structuredClone(state);
  main.draw(state,{});dock.draw(state,{});
  const picture=copyComparisonFrame(main.frameSource());
  const pane=doc.createElement(),other=doc.createElement();
  const report=renderingResources.inspect(v=>globalThis.ObservationMap.allocations([pane,other,pane],v));
  assert.equal(report.views,2);assert.ok(report.groups.geometry.bytes>0);
  assert.equal(report.groups.minimap.estimated,2*pane.width*pane.height*4);
  assert.ok(report.groups.comparisons.estimated>=4*picture.width*picture.height);
  const before=main.fields.renderCache(),basis=structuredClone(main.opticalBasis()),angles=main.viewAngles();
  const otherView=dock.fields.renderCache();
  assert.equal(before.mapId,map.id);assert.ok(before.storage.current());before.clearPanorama();
  assert.equal(before.storage.current(),false);assert.equal(otherView.storage.current(),true);
  assert.equal(main.fields.renderCache().panorama.residentPixels,0);
  main.draw(state,{});
  assert.deepEqual(main.opticalBasis(),basis);assert.deepEqual(main.viewAngles(),angles);assert.deepEqual(state,initial);
  assert.ok(main.fields.inspectGeometry().source.triangles>0);
  assert.equal(picture.width,main.frameSource().width);
  dock.destroy();assert.equal(renderingResources.inspect().views,1);
  main.destroy();assert.equal(renderingResources.inspect().views,0);
});


test('the actual pin selector reports retained parts and fragments without changing its sample or duplicating geometry',()=>{
  const map={},primary={x:0,y:16/unitsPerMetre,z:0},pins=[];
  const mesh=new T.Mesh(new T.PlaneGeometry(6,6),new T.MeshBasicMaterial({side:T.DoubleSide}));
  mesh.position.set(0,16,12);mesh.updateMatrixWorld();
  const prepare=createPinMapFrame(T),pool=createRenderingResources(),read=()=>[{model:mesh}];
  const first=prepare(map,primary,pins,read);
  assert.ok(first.geometry.length>0);
  const bytes=pool.inspect(v=>v.tree(mesh)).groups.geometry.bytes;
  const r=pool.inspect(v=>{v.tree(mesh);prepare.allocations(v);prepare.allocations(v);});
  assert.equal(r.groups.geometry.bytes,bytes);assert.equal(r.geometryCount,1);assert.ok(r.queries>0);
  assert.equal(r.parts,1);assert.equal(r.fragments,first.geometry.length);
  const again=prepare(map,primary,pins,read);
  assert.equal(again.geometry,first.geometry);assert.equal(again.revision,first.revision);assert.equal(again.prepared,0);
  mesh.material.dispose();mesh.geometry.dispose();
});

test('depth-only targets count one R8 color byte and the full packed depth attachment',()=>{
  const depthTexture=new T.DepthTexture(127,63,T.UnsignedInt248Type);
  depthTexture.format=T.DepthStencilFormat;
  const target=new T.WebGLRenderTarget(127,63,{format:T.RedFormat,depthTexture});
  const report=createRenderingResources().inspect(v=>{
    v.target('targets',target,4,1);v.owned([target,target.texture,target.depthTexture]);
  });
  assert.equal(report.groups.targets.estimated,127*63*5);
  assert.equal(report.groups.textures.estimated,0);
  assert.equal(report.unknownDepth,0);
  target.depthTexture.dispose();target.dispose();
});

test('two targets sharing the same attachments report one color plane and one depth plane',()=>{
  const a=new T.WebGLRenderTarget(8,8),b=new T.WebGLRenderTarget(8,8);
  a.depthTexture=new T.DepthTexture(8,8,T.UnsignedShortType);
  b.texture=a.texture;b.depthTexture=a.depthTexture;
  const report=renderingResources.inspect(v=>{v.target('snapshots',a,2);v.target('targets',b,2);});
  assert.equal(report.groups.snapshots.estimated+report.groups.targets.estimated,8*8*6);
  a.dispose();b.dispose();
});
