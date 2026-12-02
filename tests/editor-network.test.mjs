import assert from 'node:assert/strict';
import test from 'node:test';
import {editorNetwork,updateEditorConnection} from '../plate/editor-network.js';

test('a missed library page recovers the subscribed plate on an unchanged world heartbeat',async t=>{
  let now=0,calls=0,pending,visible=[];
  const reads=[],events=new EventTarget();
  t.mock.method(Date,'now',()=>now);
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'dispatchEvent');
  Object.defineProperty(globalThis,'dispatchEvent',{value:event=>events.dispatchEvent(event),configurable:true});
  t.after(()=>{
    updateEditorConnection(null,null);
    if(descriptor)Object.defineProperty(globalThis,'dispatchEvent',descriptor);
    else delete globalThis.dispatchEvent;
  });
  const page={version:'3/1',plates:[{id:'summit'}],subscriptions:[{plateId:'summit',itemId:''}],next:null};
  const host=async ({cursor})=>{
    reads.push(cursor);
    if(cursor===0)return {...page,plates:[{id:'entry'}],next:1};
    if(++calls===1)throw new TypeError('Connection interrupted');
    return page;
  };
  events.addEventListener('max-editor-library-change',()=>{
    if(!editorNetwork.connected){visible=[];return;}
    pending=editorNetwork.read().then(result=>{
      visible=result.plates.map(plate=>plate.id);
    });
  });
  updateEditorConnection(host,'3/1');
  await assert.rejects(pending,/interrupted/);
  assert.deepEqual(visible,[]);
  now=999;
  updateEditorConnection(host,'3/1');
  assert.deepEqual(reads,[0,1]);
  now=1000;
  updateEditorConnection(host,'3/1');
  await pending;
  assert.deepEqual(visible,['entry','summit']);
  assert.deepEqual(reads,[0,1,0,1]);
  now=10000;
  updateEditorConnection(host,'3/1');
  assert.deepEqual(reads,[0,1,0,1]);

  const retired=Promise.withResolvers();
  updateEditorConnection(()=>retired.promise,'0/0');
  const oldRead=pending;
  updateEditorConnection(host,'3/1');
  await pending;
  const count=reads.length;
  retired.reject(new Error('Previous host disconnected'));
  await assert.rejects(oldRead,/disconnected/);
  now+=60000;
  updateEditorConnection(host,'3/1');
  assert.equal(reads.length,count);
});
