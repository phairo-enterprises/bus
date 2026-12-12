import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {IDBFactory,IDBKeyRange} from 'fake-indexeddb';
import {createCanvasPanorama,screenPoint} from '../plate/canvas-panorama.js';
import {createFarPanoramas} from '../plate/far-panorama.js';
import {createPanoramaArchive} from '../plate/panorama-archive.js';
import {renderingResources} from '../plate/rendering-resources.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
globalThis.indexedDB=new IDBFactory();
globalThis.IDBKeyRange=IDBKeyRange;
const turn=()=>new Promise(resolve=>setImmediate(resolve));
async function waitFor(predicate){
  for(let i=0;i<100;i++){if(await predicate())return;await turn();}
  assert.fail('The in-memory cache operation did not finish.');
}
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const center=v(0,0,-40000),extent=v(20,20,20),bounds=new T.Box3(center.clone().sub(extent),center.clone().add(extent));

test('Canvas keeps the selected resolution when another view is busy, retries archival and reconstructs after clearing',async t=>{
  let saved=0,size=0,paints=0,restored=0;
  const previous=Object.getOwnPropertyDescriptor(globalThis,'createImageBitmap');
  Object.defineProperty(globalThis,'createImageBitmap',{configurable:true,value:async blob=>{
    assert.equal(await blob.text(),'face');return {width:size,height:size,close(){restored++;}};
  }});
  t.after(()=>previous?Object.defineProperty(globalThis,'createImageBitmap',previous):delete globalThis.createImageBitmap);
  const doc={createElement(){
    const image={toBlob(cb){saved++;size=image.width;cb(new Blob(['face']));}};
    const context={canvas:image,clearRect(){},drawImage(){},getImageData(){return {data:new Uint8ClampedArray(image.width*image.height*4)};}};
    image.getContext=()=>context;return image;
  }};
  const panorama=createCanvasPanorama(T,doc,116),camera=new T.PerspectiveCamera(60,1,1,100000);
  panorama.activate('canvas-a');panorama.setFarResolution(1024);camera.updateMatrixWorld(true);
  const item={key:'one',staticKey:'static',center,bounds,revision:17};
  const ctx={canvas:{width:96,height:96}},project=p=>screenPoint(-48*p.z+48*p.x,-48*p.z-48*p.y,-p.z);
  let now=performance.now();
  function frame(){
    panorama.begin([v()],camera);panorama.include(0,item);
    panorama.draw(ctx,camera,project,96,96,60,now,16,0,()=>{},()=>{paints++;},()=>{});
    now+=175;
  }
  const release=Array.from({length:4},()=>renderingResources.readback(2048));
  t.after(()=>{release.forEach(done=>done());panorama.clear();});
  frame();await panorama.storage().inspect();await turn();frame();
  const initial=panorama.inspect();assert.equal(initial.faces,1);assert.equal(paints,1);
  assert.ok(initial.residentPixels>0);assert.equal(panorama.farResolution(),1024);assert.equal(saved,0);
  assert.ok(renderingResources.inspect().pending.deferred>0);
  release.forEach(done=>done());frame();
  await waitFor(async()=>{const info=await panorama.storage().inspect();return info.faces===1 && !info.pending;});
  assert.equal(saved,1);assert.equal(paints,1);
  const read=()=>renderingResources.inspect(visit=>panorama.allocations(visit)).groups.panoramas;
  assert.equal(read().estimated,initial.residentPixels*4);
  const old=panorama.storage();panorama.reclaim();
  assert.equal(old.current(),false);assert.equal(read().estimated,0);
  frame();await waitFor(()=>panorama.inspect().staticRestores===1);
  assert.equal(restored,1);assert.equal(paints,1);assert.equal(read().estimated,initial.residentPixels*4);
  const result=await panorama.storage().remove();assert.equal(result.faces,1);
  assert.equal((await panorama.storage().inspect()).faces,0);
  assert.equal(read().estimated,initial.residentPixels*4,'disk-only reclamation leaves the current image intact');
  panorama.reclaim();frame();await panorama.storage().inspect();await turn();frame();
  assert.equal(paints,2);assert.equal(panorama.inspect().residentPixels,initial.residentPixels);
  assert.equal(panorama.farResolution(),1024);
});

function farFixture(t){
  let pending=0,submissions=0;
  // Plain CPU test doubles. No graphics context or actual pixel read is created.
  const shim={getParameter:()=>null,createBuffer:()=>({}),deleteBuffer(){pending--;},
    bindBuffer(){},bufferData(){pending++;},readPixels(){},fenceSync:()=>({}),flush(){},deleteSync(){},
    clientWaitSync:()=>1,TIMEOUT_EXPIRED:1,WAIT_FAILED:2};
  const renderer={capabilities:{maxTextureSize:1024,isWebGL2:true},getContext:()=>shim,xr:{enabled:false},
    getRenderTarget:()=>null,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,getClearAlpha:()=>1,
    getClearColor(){},setRenderTarget(){},setClearColor(){}};
  const scene=new T.Scene(),landmark=new T.Object3D();
  landmark.position.copy(center);landmark.layers.set(1);scene.add(landmark);scene.updateMatrixWorld(true);
  const cache=createFarPanoramas(T,renderer,scene,[1,4],()=>{submissions++;});
  cache.setFarResolution(1024);cache.clearStage('far-a');
  const camera=new T.PerspectiveCamera(60,1,1,100000),forward=v();
  camera.updateMatrixWorld(true);camera.getWorldDirection(forward);
  const entry={object:landmark,position:center,min:extent.clone().negate(),max:extent,staticKey:'durable'};
  let now=performance.now();
  function frame(){
    for(const field of cache.fields)cache.prepare(field);
    const field=cache.fields[0];field.extent=90000;
    entry.capturedTime=-Infinity;entry.capturedPosition=null;
    cache.observe(field,entry,bounds);
    cache.beginFrame(now,16);cache.display(camera,forward,90);cache.endFrame(now+1);now+=9000;
  }
  t.after(()=>cache.dispose());
  return {cache,frame,scene,landmark,get pending(){return pending;},get submissions(){return submissions;}};
}

test('synthetic asynchronous readback accounting follows actual panorama disposal and complete reconstruction',async t=>{
  const fixture=farFixture(t),{cache,frame,scene,landmark}=fixture;
  const reads=Array.from({length:4},()=>renderingResources.readback(2048));
  t.after(()=>reads.forEach(done=>done()));
  frame();await cache.storage().inspect();await turn();frame();
  assert.equal(fixture.submissions,1);assert.equal(cache.inspect().pendingReadbacks,0);
  assert.equal(cache.inspect().residentFaces,1);assert.equal(fixture.pending,0);
  const pixels=cache.inspect().residentPixels;
  reads.forEach(done=>done());frame();
  const report=renderingResources.inspect(v=>{cache.allocations(v);v.tree(scene);});
  assert.equal(report.groups.panoramas.estimated,pixels*4);
  assert.equal(report.pending.readbacks,1);assert.equal(report.pending.readbackBytes,pixels*4);
  assert.equal(fixture.pending,1);assert.equal(cache.inspect().readbackBytes,pixels*4);
  const handle=cache.storage();cache.reclaim('far-a');
  assert.equal(handle.current(),false);assert.equal(fixture.pending,0);
  assert.equal(renderingResources.inspect().pending.count,0);assert.equal(cache.inspect().residentPixels,0);
  assert.deepEqual(scene.children,[landmark]);assert.equal(cache.farResolution(),1024);
  await turn();frame();await cache.storage().inspect();await turn();frame();
  assert.equal(fixture.submissions,2);assert.equal(cache.inspect().residentPixels,pixels);
  assert.equal(cache.inspect().pendingReadbacks,1);assert.ok(landmark.position.equals(center));
  cache.dispose();assert.equal(fixture.pending,0);assert.equal(renderingResources.inspect().pending.count,0);
});

test('a current layout clear preserves already queued work for a different layout on the same renderer',async t=>{
  const fixture=farFixture(t),{cache,frame}=fixture;
  async function capture(){frame();await cache.storage().inspect();await turn();frame();}
  await capture();assert.equal(fixture.pending,1);
  cache.clearStage('far-b');await capture();
  assert.equal(fixture.pending,2);assert.equal(cache.inspect().residentFaces,1);
  cache.reclaim('far-b');
  assert.equal(fixture.pending,1,'the earlier layout’s copy must survive');
  assert.equal(cache.inspect().residentFaces,0);assert.equal(renderingResources.inspect().pending.readbacks,1);
  cache.dispose();assert.equal(fixture.pending,0);assert.equal(renderingResources.inspect().pending.count,0);
});

test('clearing a temporary archive retires a delayed encoding without touching the next map',async()=>{
  const cache=createPanoramaArchive();
  let complete;
  cache.put('one',new Promise(resolve=>{complete=resolve;}));
  assert.deepEqual(cache.inspect(),{entries:1,blobBytes:0,unknown:1});
  cache.clear();cache.put('one',{blob:new Blob(['current'])});complete({blob:new Blob(['old'])});
  await waitFor(()=>cache.inspect().unknown===0);
  const row=await new Promise(resolve=>cache.restore('one',resolve));
  assert.equal(await row.blob.text(),'current');
  assert.deepEqual(cache.inspect(),{entries:1,blobBytes:7,unknown:0});
  cache.clear();assert.deepEqual(cache.inspect(),{entries:0,blobBytes:0,unknown:0});
});
