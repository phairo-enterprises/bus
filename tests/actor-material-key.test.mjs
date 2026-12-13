import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {avatarMaterial} from '../plate/gravy-avatar.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

test('ordinary seat lookups remain owner-local and release stale materials',t=>{
  const doc={createElement(){
    const canvas={ownerDocument:doc};
    const context={canvas,save(){},restore(){},drawImage(){},putImageData(){},
      scale(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){},
      createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})};
    canvas.getContext=()=>context;
    return canvas;
  }};
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document');
  Object.defineProperty(globalThis,'document',{configurable:true,value:doc});
  t.after(()=>previous?Object.defineProperty(globalThis,'document',previous):delete globalThis.document);
  const own=x=>x,other=x=>x,ink=0x45aabb;
  const ordinary=()=>avatarMaterial(T,own,ink);
  const initial=ordinary(),separate=avatarMaterial(T,other,ink);
  assert.equal(ordinary(),initial);
  assert.equal(avatarMaterial(T,own,String(ink)),initial);
  assert.equal(avatarMaterial(T,own,ink,false,'unknown'),initial);
  assert.notEqual(initial,separate);
  for(const finish of ['spiral','glass','crystal']){
    assert.notEqual(avatarMaterial(T,own,ink,false,finish),initial);
    assert.equal(ordinary(),initial);
  }
  assert.notEqual(avatarMaterial(T,own,ink,true),initial);
  assert.notEqual(avatarMaterial(T,own,ink+1),initial);
  assert.equal(ordinary(),initial);
  const view=new T.Matrix4(),near=()=>avatarMaterial(T,own,ink,false,undefined,view.elements);
  const portrait=near(),before=portrait.map.version;
  assert.notEqual(portrait,initial);
  assert.equal(ordinary(),initial);
  view.makeRotationY(.37);
  assert.equal(near(),portrait);
  assert.ok(portrait.map.version>before);
  assert.equal(ordinary(),initial);
  initial.dispose();
  const next=ordinary();
  assert.notEqual(next,initial);
  assert.equal(ordinary(),next);
  assert.equal(avatarMaterial(T,other,ink),separate);
  next.dispose();
  assert.equal(avatarMaterial(T,own,String(ink)),ordinary());
  const costume=0xf1b269;
  assert.equal(avatarMaterial(T,own,costume),avatarMaterial(T,own,costume,false,undefined,view.elements));
});
