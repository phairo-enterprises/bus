import test from 'node:test';
import assert from 'node:assert/strict';
import {createLookLock} from '../plate/look-lock.js';

function fixture() {
  const doc=new EventTarget(),button=new EventTarget(),changes=[],motion=[],notices=[];
  let enabled=true;
  button.setAttribute=(key,value)=>{button[key]=value;};
  const canvas={ownerDocument:doc,focus(){},requestPointerLock(){changes.push('request');}};
  function change(target){doc.pointerLockElement=target;doc.dispatchEvent(new Event('pointerlockchange'));}
  doc.exitPointerLock=()=>{changes.push('exit');change(null);};
  const control=createLookLock(canvas,button,{canLook:()=>enabled,look:(...args)=>motion.push(args),notice:text=>notices.push(text)});
  function emit(type,props={}){
    return doc.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),props));
  }
  return {control,doc,button,canvas,motion,changes,notices,change,emit,disable(){enabled=false;}};
}

test('look locks on confirmation, turns with no button down, then consumes the unlock click',()=>{
  const f=fixture();
  f.button.dispatchEvent(new Event('click'));
  assert.equal(f.button['aria-pressed'],'false');
  f.change(f.canvas);
  assert.equal(f.button['aria-pressed'],'true');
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
  assert.equal(f.button['aria-pressed'],'false');
  f.emit('pointerdown',{button:0});
  assert.equal(picked,1);
});

test('browser escape, blocked controls and late acquisition all release look',()=>{
  const f=fixture();
  f.button.dispatchEvent(new Event('click'));
  f.change(f.canvas);
  f.change(null);
  assert.equal(f.button['aria-pressed'],'false');
  f.button.dispatchEvent(new Event('click'));
  f.change(f.canvas);
  f.disable();
  f.emit('mousemove',{movementX:8,movementY:0,buttons:0});
  assert.equal(f.motion.length,0);
  assert.equal(f.doc.pointerLockElement,null);
  const pending=fixture();
  pending.button.dispatchEvent(new Event('click'));
  pending.control.release();
  pending.change(pending.canvas);
  assert.equal(pending.doc.pointerLockElement,null);
});

test('a refused request leaves ordinary controls available',()=>{
  const f=fixture();
  f.button.dispatchEvent(new Event('click'));
  f.emit('pointerlockerror');
  assert.equal(f.notices.length,1);
  assert.equal(f.button['aria-pressed'],'false');
  f.button.dispatchEvent(new Event('click'));
  f.change(f.canvas);
  assert.equal(f.button['aria-pressed'],'true');
});
