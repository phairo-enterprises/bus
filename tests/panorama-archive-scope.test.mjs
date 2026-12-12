import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory,IDBKeyRange,IDBCursor} from 'fake-indexeddb';
import {createStaticPanoramaArchive} from '../plate/panorama-archive.js';

globalThis.indexedDB=new IDBFactory();
globalThis.IDBKeyRange=IDBKeyRange;
const image=value=>({blob:new Blob([value]),stamp:value});
const get=(cache,key)=>new Promise(resolve=>cache.lookup(key,resolve));
const turn=()=>new Promise(resolve=>setImmediate(resolve));
async function settled(cache){
  for(let i=0;i<40;i++){
    const stats=await cache.storage().inspect();
    if(!stats.pending)return stats;
    await turn();
  }
  throw Error('pending encoder did not settle');
}
function open(format,layout){
  const cache=createStaticPanoramaArchive(format);cache.activate(layout);return cache;
}

test('a layout change during the cursor rolls back each selected row and the byte counter',async t=>{
  const a=open('canvas','cursor-A');a.put('one',image('one'));a.put('two',image('two'));
  const before=await settled(a);assert.equal(before.faces,2);
  const handle=a.storage();
  const remove=IDBCursor.prototype.delete;
  IDBCursor.prototype.delete=function(){
    const result=remove.call(this);a.activate('cursor-B');return result;
  };
  t.after(()=>{IDBCursor.prototype.delete=remove;});
  await assert.rejects(handle.remove(),/changed|expired/i);
  a.activate('cursor-A');assert.deepEqual(await settled(a),before);
});

test('closing a keyboard visit cannot erase pixels even if the map is unchanged',async()=>{
  const a=open('canvas','keyboard');a.put('one',image('one'));
  const before=await settled(a);
  await assert.rejects(a.storage().remove(()=>false),/changed|expired/i);
  assert.deepEqual(await settled(a),before);
});

test('a write already in the old scene cannot repopulate a removed layout while its cursor is open',async t=>{
  const a=open('canvas','late-A');a.put('one',image('one'));
  await settled(a);
  const remove=IDBCursor.prototype.delete;
  IDBCursor.prototype.delete=function(){
    const result=remove.call(this);a.put('late',image('late'));return result;
  };
  t.after(()=>{IDBCursor.prototype.delete=remove;});
  const result=await a.storage().remove();assert.equal(result.faces,1);
  assert.equal((await settled(a)).faces,0);
});

test('exact renderer/layout scope, late encoders and storage charges are isolated',async()=>{
  const key='a,"\\/😀',a=open('cpu',key),other=open('cpu',key+'x'),gpu=open('gl',key);
  const tile=image('original');a.put('key',tile);other.put('key',image('other'));gpu.put('key',image('gpu'));
  const before=await settled(a),prior=await settled(other),third=await settled(gpu);
  assert.equal(before.faces,1);assert.equal(prior.faces,1);assert.equal(third.faces,1);
  let finish;
  a.put('pending',new Promise(resolve=>{finish=resolve;}));
  assert.equal((await a.storage().inspect()).pending,1);
  const removed=await a.storage().remove();
  assert.equal(removed.pending,1);assert.equal(removed.faces,1);assert.equal(removed.bytes,before.bytes);
  assert.equal(removed.total,third.total-before.bytes);
  finish(image('late'));await turn();
  assert.equal(await get(a,'pending'),null);assert.equal(await get(a,'key'),null);
  assert.equal((await get(other,'key')).stamp,'other');assert.equal((await get(gpu,'key')).stamp,'gpu');
  assert.equal((await settled(a)).faces,0);assert.equal((await settled(other)).bytes,prior.bytes);
  a.put('key',image('fresh'));
  assert.equal((await settled(a)).faces,1);assert.equal((await get(a,'key')).stamp,'fresh');
  const selected=a.storage();a.close();assert.equal(a.storage(),null);
  await assert.rejects(selected.inspect(),/changed/);
});

test('a canceled transaction lets a queued encoder complete normally',async t=>{
  const a=open('cpu','cancel');a.put('first',image('first'));
  await settled(a);let live=true;
  const remove=IDBCursor.prototype.delete;
  IDBCursor.prototype.delete=function(){
    const value=remove.call(this);a.put('late',image('kept'));live=false;return value;
  };
  t.after(()=>{IDBCursor.prototype.delete=remove;});
  await assert.rejects(a.storage().remove(()=>live),/changed/);
  const after=await settled(a);assert.equal(after.faces,2);
  assert.equal((await get(a,'late')).stamp,'kept');
});

test('invalid storage accounting protects existing tiles and stays unknown',async()=>{
  const a=open('cpu','damaged');a.put('one',image('first'));await settled(a);
  const db=await new Promise((resolve,reject)=>{
    const req=indexedDB.open('plate-static-panoramas-v1',1);
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
  let prior;
  async function set(value){
    await new Promise((resolve,reject)=>{
      const tx=db.transaction('usage','readwrite'),store=tx.objectStore('usage');
      const old=store.get('bytes');
      old.onsuccess=()=>{prior??=old.result;store.put(value,'bytes');};
      tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
    });
  }
  try{
    for(const invalid of [-1,0,1,'unknown']){
      await set(invalid);
      await assert.rejects(a.storage().inspect(),/Unknown/);
      await assert.rejects(a.storage().remove(),/Unknown/);
      assert.equal((await get(a,'one')).stamp,'first');
    }
  }finally{await set(prior);db.close();}
  assert.equal((await settled(a)).faces,1);
});
