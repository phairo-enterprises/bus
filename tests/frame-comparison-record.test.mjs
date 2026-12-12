import assert from 'node:assert/strict';
import test from 'node:test';
import {IDBFactory,IDBObjectStore} from 'fake-indexeddb';
import {comparisonDimensions,comparisonStore,decodeComparison,encodeComparison} from '../plate/frame-comparison-record.js';

function fixture() {
  return {
    width:2,height:1,
    metadata:{capturedAt:'2026-12-11T16:00:00.000Z',tick:210,mapId:'fixture',environmentRevision:null,
      titleBuild:'fixture-title',plateBuild:null,renderer:'Local pixel fixture',
      camera:{eyeX:-0.75,view:'follow',rightY:0},configured:{center:15},effective:{radius:null,outerComparison:false}},
    fields:Uint8ClampedArray.of(0,255,25,255,100,135,238,255),
    sphere:Uint8ClampedArray.of(155,0,25,255,99,140,3,255),
    difference:Uint8ClampedArray.of(155,255,0,255,1,5,235,255)
  };
}

test('a lossless comparison freezes the exact pixel pair, derived image and provenance before async export',async()=>{
  const source=fixture();
  const encoding=encodeComparison(source);
  source.metadata.camera.eyeX=1;
  source.fields.fill(0);
  const encoded=await encoding;
  const imported=new File([encoded],'fixture.maxframe');
  assert.deepEqual(await decodeComparison(imported),fixture());
  assert.deepEqual(await (await encodeComparison(await decodeComparison(imported))).arrayBuffer(),await encoded.arrayBuffer());
  assert.equal(comparisonDimensions(4096,2160),4096*2160*4);
  assert.throws(()=>comparisonDimensions(8193,10),/dimensions/);
  assert.throws(()=>comparisonDimensions(8192,4096),/dimensions/);
  await assert.rejects(encodeComparison({...fixture(),sphere:new Uint8ClampedArray(4)}),/Incomplete/);
  const transparent=fixture();
  transparent.fields[3]=0;
  await assert.rejects(encodeComparison(transparent),/opaque/);
});

test('manifest and plane size, integrity and semantic checks reject invalid packages before storage',async()=>{
  const original=await encodeComparison(fixture());
  const data=new Uint8Array(await original.arrayBuffer());
  const header=36,start=header+new DataView(data.buffer).getUint32(0,true);
  for(const [offset,error] of [[header,/metadata checksum/],[start,/fields/],[start+8,/sphere/],[start+16,/difference/]]){
    const changed=data.slice();
    changed[offset]^=1;
    await assert.rejects(decodeComparison(new Blob([changed])),error);
  }
  await assert.rejects(decodeComparison(original.slice(0,-1)),/package size/);
  await assert.rejects(decodeComparison(new Blob([original,'extra'])),/package size/);

  // A recomputed checksum does not bypass metadata or difference validation.
  async function edited(change) {
    const manifest=JSON.parse(new TextDecoder().decode(data.subarray(header,start)));
    const body=data.slice(start);
    await change(manifest,body);
    const bytes=new TextEncoder().encode(JSON.stringify(manifest)),size=new DataView(new ArrayBuffer(4));
    size.setUint32(0,bytes.length,true);
    return new Blob([size,await crypto.subtle.digest('SHA-256',bytes),bytes,body]);
  }
  for(const change of [
    m=>delete m.metadata.tick,
    m=>m.metadata.configured={extra:{data:'hidden'}},
    m=>m.metadata.camera={constructor:1},
    m=>m.metadata.capturedAt='unknown',
    m=>m.metadata.secret='unrelated'
  ])await assert.rejects(decodeComparison(await edited(change)),/metadata/);
  const inconsistent=await edited(async(m,body)=>{
    body[16]++;
    m.hashes[2]=Buffer.from(await crypto.subtle.digest('SHA-256',body.subarray(16))).toString('hex');
  });
  const store=comparisonStore({indexedDB:new IDBFactory()});
  await assert.rejects(store.save('Bad difference',inconsistent),/Difference pixels/);
  assert.deepEqual(await store.list(),[]);
});

test('catalog and bytes commit or roll back together, including abort after a successful package write',async t=>{
  const indexedDB=new IDBFactory(),store=comparisonStore({indexedDB});
  const blob=await encodeComparison(fixture());
  const first=await store.save(' First ',blob);
  const latest=await store.save('First',new File([blob],'import.maxframe'));
  assert.notEqual(first.id,latest.id);
  assert.equal(first.name,'First');
  const reopened=comparisonStore({indexedDB});
  assert.deepEqual(await reopened.list(),[latest,first]);
  assert.deepEqual(await reopened.open(first.id),fixture());
  await reopened.remove(first.id);
  await assert.rejects(store.open(first.id),/unavailable/);
  await assert.rejects(store.save(' ',blob),/name/);
  const add=IDBObjectStore.prototype.add;
  t.mock.method(IDBObjectStore.prototype,'add',function(...args){
    const request=add.apply(this,args);
    if(this.name==='packages')request.addEventListener('success',()=>this.transaction.abort());
    return request;
  });
  await assert.rejects(store.save('Aborted',blob),/interrupted/);
  assert.deepEqual(await reopened.list(),[latest]);
  assert.deepEqual(await reopened.open(latest.id),fixture());
  await assert.rejects(comparisonStore({}).save('Unavailable',blob),/unavailable/);
});
