import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createFarPanoramas,createStaticIdentifier} from '../plate/far-panorama.js';
import {farFaceSizes} from '../plate/plate-display.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const vector=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);

test('only complete bands with sufficient sampling consume the far texture budget',()=>{
  const requests=['ab','bcd','ef','a'].flatMap((keys,band)=>Array.from(keys,key=>({band,key})));
  assert.deepEqual([...farFaceSizes(requests,256,2048,800)],['a','b','c','d','e','f'].map(key=>[key,1600]));
  assert.deepEqual([...farFaceSizes(requests,256,2048,200).values()],Array(6).fill(416));
  assert.equal(farFaceSizes(requests,256,512,300).size,0);
});

function fixture(){
  const scene=new T.Scene(),origins=[];
  const renderer={capabilities:{maxTextureSize:1024},xr:{enabled:false},
    getRenderTarget:()=>null,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    getClearAlpha:()=>1,getClearColor:()=>{},setRenderTarget(){},setClearColor(){},
    render(_scene,lens){origins.push(lens.getWorldPosition(vector()));}};
  const cache=createFarPanoramas(T,renderer,scene,[1,4]);
  cache.setFarResolution(1024);
  const camera=new T.PerspectiveCamera(55,16/9,1,100000),forward=vector();
  let time=performance.now();
  function frame(entries,owner,eye,cameraOffset=vector()){
    for(const field of cache.fields)cache.prepare(field);
    const field=cache.fields[owner];
    field.origin.copy(eye);cache.prepare(field);field.extent=90000;
    for(const entry of entries){
      entry.capturedTime=-Infinity;entry.capturedPosition=null;
      const box=new T.Box3(entry.min.clone().add(entry.position),entry.max.clone().add(entry.position));
      cache.observe(field,entry,box);
    }
    camera.position.copy(eye).add(cameraOffset);camera.lookAt(entries[0].position);
    camera.updateMatrixWorld(true);camera.getWorldDirection(forward);
    cache.beginFrame(time,16);cache.display(camera,forward,280);cache.endFrame(time+1);time+=170;
    return [...field.bands.values()].find(b=>b.count)?.orb;
  }
  function landmark(p,half,object=new T.Object3D()){
    scene.add(object);object.position.copy(p);object.layers.set(1);
    scene.updateMatrixWorld(true);
    return {object,position:p,min:half.clone().negate(),max:half};
  }
  return {cache,camera,frame,landmark,origins};
}

// Intersect the actual indexed shell patches with a captured landmark ray,
// including triangle interpolation. Compare against direct world projection.
function projectedError(orb,anchor,landmark,camera){
  const {geometry}=orb,c=orb.material.uniforms.captureOffset.value;
  const attributes=geometry.attributes.position;
  const vertices=Array.from({length:attributes.count},(_,i)=>{
    const d=vector().fromBufferAttribute(attributes,i),along=d.dot(c);
    const t=Math.sqrt(1-c.lengthSq()+along*along)-along;
    return d.multiplyScalar(t).add(c).multiplyScalar(orb.scale.x).add(orb.position);
  });
  const ray=new T.Ray(anchor,landmark.clone().sub(anchor).normalize());
  const indices=geometry.index.array,hit=vector();
  for(let i=0;i<indices.length;i+=3){
    if(!ray.intersectTriangle(vertices[indices[i]],vertices[indices[i+1]],vertices[indices[i+2]],false,hit))continue;
    const delta=hit.project(camera).sub(landmark.clone().project(camera));
    const height=2*280/camera.projectionMatrix.elements[5];
    return Math.hypot(delta.x*camera.aspect,delta.y)*height/2;
  }
  assert.fail('capture ray missed its displayed face');
}

test('a cached landmark retains its bearing as the shell walks, jumps, reverses and changes cell',()=>{
  const {cache,camera,frame,landmark,origins}=fixture();
  try{
    const entry=landmark(vector(300,100,-12000),vector(80,60,100));
    for(const [x,y,z] of [[0,0,0],[23,9,8],[57,31,11],[59,60,33],[76,90,29],[59,60,33],[57,31,11],[0,0,0]]){
      const eye=vector(x,y,z),lensOffset=vector(40,20,175);
      const orb=frame([entry],0,eye,lensOffset),field=cache.fields[0];
      assert.ok(orb.visible && entry.capturedPosition);
      assert.deepEqual(orb.position.toArray(),eye.toArray());
      assert.deepEqual(field.anchor.toArray(),eye.clone().divideScalar(116).round().multiplyScalar(116).toArray());
      for(const px of [-80,80])for(const py of [-60,60])for(const pz of [-100,100]){
        const point=entry.position.clone().add(vector(px,py,pz));
        assert.ok(projectedError(orb,field.anchor,point,camera)<1);
      }
    }
    assert.equal(origins.length,2);
    assert.ok(origins[0].equals(vector()) && origins[1].equals(vector(116,116,0)));
    const second=frame([entry],1,vector(120,-12,0));
    assert.ok(second.visible && entry.capturedPosition);
    assert.ok(second.position.equals(vector(120,-12,0)));
    assert.ok([...cache.fields[0].bands.values()].every(b=>!b.orb.visible));
  }finally{cache.dispose();}
});

test('switching a far LOD rebuilds both seam faces before showing them and reuses the original on return',()=>{
  const {cache,frame,landmark,origins}=fixture();
  try{
    const entry=landmark(vector(4000,0,-4000),vector(120,80,120));
    const draw=variant=>{
      entry.object.userData.renderLodVariant=variant;
      return frame([entry],0,vector()).visible;
    };
    assert.equal(draw('source'),false);
    assert.equal(draw('source'),true);
    assert.equal(draw('proxy'),false);
    assert.equal(entry.capturedPosition,null);
    assert.equal(draw('proxy'),true);
    assert.equal(draw('source'),true);
    assert.equal(origins.length,4);
  }finally{cache.dispose();}
});

test('a cold cube seam stays live until both faces exist; broad depths stay live beyond a pixel',()=>{
  const {cache,camera,frame,landmark}=fixture();
  try{
    const entry=landmark(vector(4000,0,-4000),vector(155,100,155));
    const eye=vector(45,20,7);
    assert.equal(frame([entry],0,eye).visible,false);
    assert.equal(entry.capturedPosition,null);
    const orb=frame([entry],0,eye);
    assert.ok(orb.visible && entry.capturedPosition);
    for(const x of [-120,120])for(const z of [-120,120]){
      const point=entry.position.clone().add(vector(x,55,z));
      assert.ok(projectedError(orb,cache.fields[0].anchor,point,camera)<1);
    }
    const broad=landmark(vector(300,0,-6500),vector(30,50,3500));
    assert.equal(frame([broad],0,eye,vector(110,0,150)).visible,false);
    assert.equal(broad.capturedPosition,null);
    assert.ok(frame([broad],0,vector()).visible);
    assert.ok(broad.capturedPosition);
  }finally{cache.dispose();}
});

test('a geometry edit refreshes both warm seam faces without recapturing the other observer',()=>{
  const {cache,frame,landmark,origins}=fixture();
  const mesh=new T.Mesh(new T.BoxGeometry(30,30,30),new T.MeshBasicMaterial());
  const entry=landmark(vector(4000,0,-4000),vector(15,15,15),mesh);
  const other=landmark(vector(116,0,-6000),vector(15,15,15));
  const eye=vector(),scope=vector(116,0,0);
  function step(){
    frame([entry],0,eye);frame([other],1,scope);
  }
  try{
    for(let i=0;i<8;i++)step();
    assert.equal(cache.inspect().captures,3);
    function editsBothFaces(edit){
      const before=origins.length;
      edit();
      for(let i=0;i<10;i++)step();
      assert.equal(origins.length,before+2);
      assert.ok(origins.slice(before).every(p=>p.equals(eye)));
    }
    editsBothFaces(()=>{
      const p=mesh.geometry.attributes.position;
      p.setX(0,p.getX(0)/2);p.needsUpdate=true;
    });
    editsBothFaces(()=>{mesh.geometry.setAttribute('position',mesh.geometry.attributes.position.clone());});
    editsBothFaces(()=>{mesh.geometry.setDrawRange(0,6);});
    const captures=cache.inspect().captures;
    for(let i=0;i<10;i++)step();
    assert.equal(cache.inspect().captures,captures);
  }finally{cache.dispose();}
});

test('static geometry keys follow edited bytes and interleaved sources across independent objects',()=>{
  const identify=createStaticIdentifier(),material=new T.MeshBasicMaterial();
  function model(){
    const geometry=new T.BufferGeometry();
    const data=new T.InterleavedBuffer(new Float32Array([0,0,0,1,0,0,0,1,0]),3);
    geometry.setAttribute('position',new T.InterleavedBufferAttribute(data,3,0));
    return new T.Mesh(geometry,material);
  }
  const mesh=model(),same=model(),first=identify(mesh),attribute=mesh.geometry.attributes.position;
  assert.equal(first,createStaticIdentifier()(same));
  const original=attribute.data;
  attribute.data=new T.InterleavedBuffer(original.array.slice(),3);
  attribute.data.array[0]=.25;
  const replaced=identify(mesh);
  assert.notEqual(first,replaced);
  attribute.setX(1,4);attribute.needsUpdate=true;
  assert.notEqual(replaced,identify(mesh));
  attribute.data=original;
  assert.equal(first,identify(mesh));
});

test('an archive lookup in flight cannot restore the old authored geometry to a second observer',async t=>{
  const reads=[],turn=()=>new Promise(resolve=>setImmediate(resolve));
  const db={close(){},transaction(_stores,mode='readonly'){
    assert.equal(mode,'readonly');
    return {objectStore:()=>({get(id){const request={id};reads.push(request);return request;}})};
  }};
  const original=Object.getOwnPropertyDescriptor(globalThis,'indexedDB');
  t.after(()=>{if(original)Object.defineProperty(globalThis,'indexedDB',original);else delete globalThis.indexedDB;});
  Object.defineProperty(globalThis,'indexedDB',{configurable:true,value:{open(){
    const request={result:db};queueMicrotask(()=>request.onsuccess());return request;
  }}});
  const {cache,frame,landmark,origins}=fixture();
  const model=new T.Mesh(new T.BoxGeometry(20,20,20),new T.MeshBasicMaterial());
  const entry=landmark(vector(0,0,-12000),vector(10,10,10),model);
  const identify=createStaticIdentifier(),initialKey=identify(model);
  entry.staticKey=initialKey;cache.clearStage('geometry-edit');
  async function returnSavedFace(index){
    const request=reads[index],key=JSON.parse(request.id)[2],size=Number(key.slice(key.lastIndexOf('/')+1));
    assert.equal(size,576);
    request.result={value:{blob:{arrayBuffer:async()=>new ArrayBuffer(size*size*4)},poses:[entry.position.toArray()]}};
    request.onsuccess();await turn();
  }
  try{
    frame([entry],0,vector());await turn();
    await returnSavedFace(0);
    assert.equal(cache.inspect().staticRestores,1);
    assert.equal(origins.length,0);
    frame([entry],1,vector(116,0,0));await turn();
    assert.equal(reads.length,2);
    const p=model.geometry.attributes.position;
    p.setX(0,5);p.needsUpdate=true;
    assert.notEqual(identify(model),initialKey);
    await returnSavedFace(1);
    assert.equal(cache.inspect().staticRestores,1);
    frame([entry],1,vector(116,0,0));
    assert.deepEqual(origins.map(v=>v.x),[116]);
    assert.equal(entry.staticKey,null);
    for(let i=0;i<6;i++)frame([entry],0,vector());
    assert.deepEqual(origins.map(v=>v.x),[116,0]);
    assert.equal(reads.length,2);
  }finally{cache.dispose();db.onversionchange?.();}
});
