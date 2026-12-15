import test from 'node:test';
import assert from 'node:assert/strict';
import {createLookLock,bindLookPointers} from '../plate/look-lock.js';

test('only an active LA cabinet touch requests a screen-only pick outside the look strip',()=>{
  const canvas=new EventTarget(),strip=new EventTarget(),pick=[];
  let active=false;
  canvas.ownerDocument={pointerLockElement:null};
  canvas.closest=selector=>active && selector==='#plate[data-cabinet-map="la-cabinet"]'?{}:null;
  strip.getBoundingClientRect=()=>({left:0,top:100,right:300,bottom:200});
  const remove=bindLookPointers(canvas,strip,(event,request)=>pick.push(request),()=>{},()=>{});
  const start=(target,y,kind='touch')=>target.dispatchEvent(Object.assign(new Event('pointerdown'),{pointerType:kind,clientX:50,clientY:y}));
  start(canvas,50);active=true;
  start(canvas,50);start(canvas,150);start(strip,50);start(canvas,50,'mouse');
  canvas.ownerDocument.pointerLockElement=canvas;start(canvas,50);
  remove();start(canvas,50);
  assert.deepEqual(pick,[false,'la-cabinet',false,false,true,false]);
});

function fixture() {
  const doc=new EventTarget(),changes=[],motion=[],notices=[];
  let enabled=true;
  const canvas={ownerDocument:doc,focus(){},requestPointerLock(){changes.push('request');}};
  function change(target){doc.pointerLockElement=target;doc.dispatchEvent(new Event('pointerlockchange'));}
  doc.exitPointerLock=()=>{changes.push('exit');change(null);};
  const control=createLookLock(canvas,{canLook:()=>enabled,look:(...args)=>motion.push(args),notice:text=>notices.push(text)});
  function emit(type,props={}){
    return doc.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),props));
  }
  return {control,doc,canvas,motion,changes,notices,change,emit,disable(){enabled=false;}};
}

test('look locks on confirmation, turns with no button down, then consumes the unlock click',()=>{
  const f=fixture();
  f.control.toggle();
  assert.equal(f.control.locked(),false);
  f.change(f.canvas);
  assert.equal(f.control.locked(),true);
  f.emit('mousemove',{movementX:12,movementY:-4,buttons:0});
  f.emit('mousemove',{movementX:-2,movementY:3,buttons:2});
  assert.deepEqual(f.motion,[[12,-4,false],[-2,3,true]]);
  let picked=0;
  f.doc.addEventListener('pointerdown',()=>picked++);
  f.emit('pointerdown',{button:0});
  f.emit('pointerup',{button:0});
  f.emit('click',{button:0});
  assert.equal(picked,0);
  assert.deepEqual(f.changes,['request','exit']);
  f.emit('mousemove',{movementX:8,movementY:0,buttons:0});
  assert.equal(f.motion.length,2);
  assert.equal(f.control.locked(),false);
  f.emit('pointerdown',{button:0});
  assert.equal(picked,1);
});

test('browser escape, blocked controls and late acquisition all release look',()=>{
  const f=fixture();
  f.control.toggle();
  f.change(f.canvas);
  f.change(null);
  assert.equal(f.control.locked(),false);
  f.control.toggle();
  f.change(f.canvas);
  f.disable();
  f.emit('mousemove',{movementX:8,movementY:0,buttons:0});
  assert.equal(f.motion.length,0);
  assert.equal(f.doc.pointerLockElement,null);
  const pending=fixture();
  pending.control.toggle();
  pending.control.release();
  pending.change(pending.canvas);
  assert.equal(pending.doc.pointerLockElement,null);
});

test('a refused request leaves ordinary controls available',()=>{
  const f=fixture();
  f.control.toggle();
  f.emit('pointerlockerror');
  assert.equal(f.notices.length,1);
  assert.equal(f.control.locked(),false);
  f.control.toggle();
  f.change(f.canvas);
  assert.equal(f.control.locked(),true);
});
