import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test from 'node:test';
import {assetCache,cacheAddress,chunkCache,readMapResource} from '../plate/map-storage.js';
import {loadMapChunk} from '../plate/map-stream.js';
import {readNetworkReceipts} from '../plate/network-receipts.js';

const realFetch=globalThis.fetch.bind(globalThis);
const origin='https://example.test';
const body='current release';
const integrity='sha256-'+createHash('sha256').update(body).digest('base64');
const asset={integrity,bytes:Buffer.byteLength(body)};

function network(t,path,replies) {
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    const attempt=calls.length;
    calls.push(new URL(url));
    assert.equal(url.origin,origin);
    assert.equal(url.pathname,path);
    assert.deepEqual(options,{integrity,cache:'no-store',credentials:'same-origin',redirect:'error'});
    assert.ok(attempt<replies.length,'unexpected network request');
    const reply=replies[attempt];
    if(typeof reply==='number')return new Response('missing',{status:reply});
    // The native fetch implementation enforces SRI locally on these bytes.
    return realFetch('data:text/plain,'+encodeURIComponent(reply),options);
  });
  const calls=[];
  return calls;
}
globalThis.location=new URL(origin);

function chunks(t,cache){storage(t,chunkCache,cache);}
function storage(t,expected,cache,previousChunk){
  const previous=Object.getOwnPropertyDescriptor(globalThis,'caches');
  Object.defineProperty(globalThis,'caches',{value:{match:async (key,options)=>{
    if(previousChunk){assert.equal(options.cacheName,chunkCache);return previousChunk(key);}
    assert.equal(options.cacheName,expected);return cache.match(key);
  },open:async name=>{
    assert.equal(name,expected);return cache;
  }},configurable:true});
  t.after(()=>previous?Object.defineProperty(globalThis,'caches',previous):delete globalThis.caches);
}

test('an opening course reuses only verified previous chunk bytes and leaves that copy intact',async t=>{
  const path='/opening.json',calls=network(t,path,[]),ref={...asset,chunk:true,startup:true};
  const address=cacheAddress(integrity),previous=new Response(body,{headers:{
    'content-type':'application/json','x-map-content-bytes':String(asset.bytes)}});
  const lookups=[],writes=[];
  let current;
  storage(t,assetCache,{
    async match(){return current?.clone();},
    async put(key,response){writes.push(key);current=response;}
  },key=>{lookups.push(key);return previous.clone();});
  const pair=await Promise.all([readMapResource(path,ref),readMapResource(path,ref)]);
  for(const response of pair){
    assert.equal(response.headers.get('content-type'),'application/json');
    assert.equal(response.headers.has('x-map-content-bytes'),false);
    assert.equal(await response.text(),body);
  }
  assert.equal(await (await readMapResource(path,ref)).text(),body);
  assert.deepEqual(lookups,[address]);
  assert.deepEqual(writes,[address]);
  assert.equal(await previous.text(),body);
  assert.equal(previous.headers.get('x-map-content-bytes'),String(asset.bytes));
  assert.equal(calls.length,0);
});

test('a damaged previous opening chunk falls back to the ordinary verified request',async t=>{
  const path='/old-opening.json',calls=network(t,path,[body]),ref={...asset,chunk:true,startup:true};
  const bad='x'.repeat(asset.bytes),previous=new Response(bad),lookups=[];
  let current;
  storage(t,assetCache,{
    async match(){},
    async put(key,response){current=response;}
  },key=>{lookups.push(key);return previous.clone();});
  assert.equal(await (await readMapResource(path,ref)).text(),body);
  assert.deepEqual(lookups,[cacheAddress(integrity)]);
  assert.equal(await current.text(),body);
  assert.equal(await previous.text(),bad);
  assert.equal(calls.length,1);
});

test('a verified chunk is decoded without reading back a newly stored body, then reused offline',async t=>{
  const path='/incoming-tile.json',calls=network(t,path,[body]),ref={...asset,chunk:true};
  const address=cacheAddress(integrity),storage=new Map(),removed=[];
  const old=cacheAddress('old');
  storage.set(old,new Response('old',{headers:{'x-map-content-bytes':String(32*1024*1024)}}));
  storage.set(address,new Response('x'.repeat(asset.bytes)));
  let reads=0,writes=0;
  chunks(t,{
    async match(key){if(key===address)reads++;return storage.get(key)?.clone();},
    async matchAll(){return [...storage.values()].map(response=>response.clone());},
    async put(key,response){writes++;storage.set(key,response);},
    async delete(key){removed.push(key);return storage.delete(key);},
    async keys(){return [...storage.keys()];}
  });
  assert.equal(await (await readMapResource(path,ref,true)).text(),body);
  assert.equal(writes,1);assert.equal(reads,2,'one lookup of the damaged entry plus the size check');
  assert.deepEqual(removed,[address,old]);
  assert.equal(storage.get(address).headers.get('x-map-content-bytes'),String(asset.bytes));
  assert.equal(await (await readMapResource(path,ref,true)).text(),body);
  assert.equal(calls.length,1);
  const rows=(await readNetworkReceipts()).rows.filter(r=>r.resource===path);
  assert.equal(rows.length,1);assert.equal(rows[0].responseBytes,asset.bytes);
  assert.equal(rows[0].outcome,'ok');
});

test('adding a tile below the cache limit uses one bulk query instead of visiting every key',async t=>{
  const path='/joined-tile.json',calls=network(t,path,[body]);
  let entries=0,scans=0,lookups=0;
  chunks(t,{async match(){lookups++;},async put(){entries++;},
    async matchAll(){scans++;return [new Response(body,{headers:{'x-map-content-bytes':String(asset.bytes)}})];},
    async keys(){lookups++;return [];}});
  assert.equal(await (await readMapResource(path,{...asset,chunk:true},true)).text(),body);
  assert.equal(calls.length,1);
  assert.deepEqual({entries,scans,lookups},{entries:1,scans:1,lookups:1});
});

test('a page can decode a signed tile while the worker still waits for one durable write',async t=>{
  const path='/travelling.json',calls=network(t,path,['stale',body]),ref={...asset,chunk:true};
  let release,writes=0,finished=false;
  const gate=new Promise(resolve=>{release=resolve;});
  chunks(t,{async match(){},async put(){writes++;await gate;},async keys(){return [];}});
  const first=readMapResource(path,ref,true,{earlyChunk:true});
  await new Promise(resolve=>setImmediate(resolve));
  const second=readMapResource(path,ref,true).then(r=>{finished=true;return r.text();});
  try{
    assert.equal(await (await first).text(),body);
    assert.equal(await (await readMapResource(path,ref,true,{earlyChunk:true})).text(),body);
    assert.equal(finished,false);
    assert.equal(writes,1);
  }finally{release();}
  assert.equal(await second,body);
  assert.equal(calls.length,2);
  const rows=(await readNetworkReceipts()).rows.filter(r=>r.resource===path);
  assert.deepEqual(rows.map(r=>r.outcome).sort(),['failed','ok']);
  assert.equal(rows.find(r=>r.outcome==='ok').responseBytes,asset.bytes);
});

test('an early reader never admits a failed retry and can retry again after the failure',async t=>{
  const path='/invalid-tile.json',calls=network(t,path,['wrong','still wrong',body]),ref={...asset,chunk:true};
  let writes=0;
  chunks(t,{async match(){},async put(){writes++;},async keys(){return [];}});
  const immediate=()=>readMapResource(path,ref,true,{earlyChunk:true});
  const results=await Promise.allSettled([immediate(),readMapResource(path,ref,true)]);
  assert.ok(results.every(r=>r.status==='rejected' && r.reason.name==='TypeError'));
  assert.equal(writes,0);assert.equal(calls.length,2);
  assert.equal(await (await immediate()).text(),body);
  assert.equal(calls.length,3);assert.equal(writes,1);
});

test('verified terrain can join a worker write in progress without another response stream',async t=>{
  const url='/joining-tile.json',text='\uFEFF[{"name":"Entrée"},{"x":14}]';
  const ref={url,chunk:true,bytes:Buffer.byteLength(text),integrity:'sha256-'+createHash('sha256').update(text).digest('base64')};
  let release,entered,stored,finished=false;
  const gate=new Promise(resolve=>{release=resolve;});
  const writing=new Promise(resolve=>{entered=resolve;});
  const fetches=t.mock.method(globalThis,'fetch',async (source,options)=>{
    assert.equal(source.pathname,url);
    assert.equal(options.integrity,ref.integrity);
    return realFetch('data:application/json,'+encodeURIComponent(text),options);
  });
  chunks(t,{async match(){},async put(key,response){stored=response;entered();await gate;},async keys(){return [];}});
  const worker=readMapResource(url,ref,true).then(r=>{finished=true;return r;});
  await writing;
  try{
    const page=loadMapChunk(ref,true);
    const observed=await Promise.race([page,new Promise(resolve=>setImmediate(()=>resolve('waiting on storage')))]);
    assert.deepEqual(observed,[{name:'Entrée'},{x:14}]);
    assert.equal(finished,false);
  }finally{release();}
  const result=await worker;
  assert.equal(result.headers.get('x-map-content-bytes'),String(ref.bytes));
  assert.deepEqual(await result.json(),await stored.json());
  assert.equal(fetches.mock.callCount(),1);
});

test('verified cache hits decode the checked bytes directly and preserve JSON errors',async t=>{
  const url='/cached-terrain.json';
  let body;
  const ref=value=>{
    body=value;
    return {url,bytes:Buffer.byteLength(body),integrity:'sha256-'+createHash('sha256').update(body).digest('base64')};
  };
  const fetches=t.mock.method(globalThis,'fetch',async()=>{throw Error('unexpected read');});
  chunks(t,{async match(){return new Response(body);}});
  const parse=t.mock.method(Response.prototype,'json');
  assert.deepEqual(await loadMapChunk(ref('[{"z":23}]'),true),[{z:23}]);
  await assert.rejects(loadMapChunk(ref('bad json'),true),SyntaxError);
  assert.equal(fetches.mock.callCount(),0);
  assert.equal(parse.mock.callCount(),0,'avoid queuing a second stream after verifying a terrain body');
});

test('an older chunk at the same URL cannot mask a concurrent new release',async t=>{
  const url='/shared-terrain.json';
  const ref=value=>({url,bytes:value.length,integrity:'sha256-'+createHash('sha256').update(value).digest('base64')});
  const previous=ref('[1]'),next=ref('[2]');
  chunks(t,{async match(){},async put(){},async keys(){return [];}});
  t.mock.method(globalThis,'fetch',async (source,options)=>{
    const body=options.integrity===previous.integrity?'[1]':'[2]';
    return realFetch('data:application/json,'+encodeURIComponent(body),options);
  });
  assert.deepEqual(await Promise.all([loadMapChunk(previous,true),loadMapChunk(next,true)]),[[1],[2]]);
});

test('a refused cache write still delivers independent verified copies and a single receipt',async t=>{
  const path='/quota-tile.json',calls=network(t,path,[body]),ref={...asset,chunk:true};
  let writes=0;
  chunks(t,{async match(){},async put(){writes++;throw new Error('Quota exceeded');}});
  const pair=await Promise.all([readMapResource(path,ref,true),readMapResource(path,ref,true)]);
  assert.deepEqual(await Promise.all(pair.map(r=>r.text())),[body,body]);
  assert.equal(writes,1);assert.equal(calls.length,1);
  const rows=(await readNetworkReceipts()).rows.filter(r=>r.resource===path);
  assert.equal(rows.length,1);assert.equal(rows[0].responseBytes,asset.bytes);
  assert.equal(rows[0].outcome,'ok');
});

test('cached release manifests require the marker digest even without an advertised size',async t=>{
  const path='/map-stream-manifest.json',calls=network(t,path,[body]);
  const url=path+'?v='+createHash('sha256').update(body).digest('hex');
  const manifest={integrity,releaseManifest:true},deleted=[];
  let entry=new Response(body);
  storage(t,assetCache,{
    async match(){return entry?.clone();},
    async put(key,response){entry=response;},
    async delete(key){deleted.push(key);entry=null;}
  });
  assert.equal(await (await readMapResource(url,manifest,true)).text(),body);
  assert.equal(calls.length,0);
  entry=new Response('x'.repeat(asset.bytes));
  assert.equal(await (await readMapResource(url,manifest,true)).text(),body);
  assert.deepEqual(deleted,[cacheAddress(integrity)]);
  assert.equal(await (await readMapResource(url,manifest,true)).text(),body);
  assert.equal(calls.length,1);
  assert.equal(calls[0].search,new URL(url,origin).search);
});

test('correct first response needs one request and one terminal receipt',async t=>{
  const path='/first.js',calls=network(t,path,[body]);
  assert.equal(await (await readMapResource(path,asset)).text(),body);
  assert.equal(calls.length,1);
  assert.ok(calls[0].searchParams.has('asset'));
  assert.equal(calls[0].searchParams.has('retry'),false);
  const rows=(await readNetworkReceipts()).rows.filter(row=>row.resource===path);
  assert.equal(rows.length,1);
  assert.equal(rows[0].outcome,'ok');
  assert.equal(rows[0].responseBytes,asset.bytes);
});

for(const [label,stale] of [['HTTP 404',404],['mismatched digest','stale release']]) {
  test(label+' retries once with identical integrity and independent receipts',async t=>{
    const path=typeof stale==='number'?'/missing.js':'/stale.js';
    const calls=network(t,path,[stale,body]);
    const results=await Promise.all([readMapResource(path,asset),readMapResource(path,asset)]);
    for(const result of results)assert.equal(await result.text(),body);
    assert.equal(calls.length,2);
    assert.equal(calls[0].searchParams.has('retry'),false);
    assert.ok(calls[1].searchParams.get('retry'));
    calls[1].searchParams.delete('retry');
    assert.equal(calls[1].href,calls[0].href);
    const rows=(await readNetworkReceipts()).rows.filter(row=>row.resource===path);
    assert.equal(new Set(rows.map(row=>row.id)).size,2);
    assert.deepEqual(rows.map(row=>row.outcome).sort(),['failed','ok']);
    const failed=rows.find(row=>row.outcome==='failed');
    assert.equal(failed.status,typeof stale==='number'?404:null);
    assert.equal(failed.responseBytes,typeof stale==='number'?7:null);
    assert.equal(rows.find(row=>row.outcome==='ok').responseBytes,asset.bytes);
  });
}

test('a second bad digest still rejects and preserves a versioned manifest key',async t=>{
  const calls=network(t,'/manifest.json',['stale','still stale']);
  await assert.rejects(readMapResource('/manifest.json?v=abc',asset),TypeError);
  assert.equal(calls.length,2);
  assert.equal(calls[1].searchParams.get('v'),'abc');
  assert.equal(calls[1].searchParams.has('asset'),false);
  assert.ok(calls[1].searchParams.get('retry'));
});

test('the HTTP status from a failed retry reaches the caller',async t=>{
  const calls=network(t,'/gone.js',[404,410]);
  await assert.rejects(readMapResource('/gone.js',asset),/Map resource returned 410/);
  assert.equal(calls.length,2);
});

test('a streamed script reaches joined readers after storage without reopening its body',async t=>{
  const path='/joined-script.js',address=cacheAddress(integrity),calls=network(t,path,[body]);
  let stored,reads=0,writes=0,finished=false;
  const entered=Promise.withResolvers(),allowed=Promise.withResolvers();
  storage(t,assetCache,{
    async match(key){reads++;assert.equal(key,address);return stored?.clone();},
    async put(key,data){
      writes++;assert.equal(key,address);
      const copy=await data.arrayBuffer();
      entered.resolve();await allowed.promise;
      stored=new Response(copy,{headers:data.headers});
    }
  });
  const first=readMapResource(path,asset).then(r=>{finished=true;return r;});
  await entered.promise;
  const second=readMapResource(path,asset);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(finished,false);
  assert.equal((await readNetworkReceipts()).rows.find(r=>r.resource===path).outcome,'pending');
  allowed.resolve();
  const a=await first,b=await second;
  assert.equal(reads,2,'one lookup per reader and no read after the write');
  assert.equal(writes,1);
  for(const r of [a,b,stored]){
    assert.equal(r.status,200);
    assert.equal(r.url,'');assert.equal(r.redirected,false);
    assert.equal(r.headers.get('content-type'),'text/plain');
    assert.equal(r.bodyUsed,false);
  }
  a.headers.set('x-independent','a');
  assert.ok(!b.headers.has('x-independent')&&!stored.headers.has('x-independent'));
  assert.equal(await a.text(),body);
  assert.equal(await b.text(),body);
  assert.equal(await (await readMapResource(path,asset)).text(),body);
  assert.equal(reads,3);assert.equal(calls.length,1);
  const rows=(await readNetworkReceipts()).rows.filter(r=>r.resource===path);
  assert.equal(rows.length,1);assert.equal(rows[0].outcome,'ok');assert.equal(rows[0].responseBytes,asset.bytes);
});

test('a failed shell write still supplies the complete response to the first reader',async t=>{
  const path='/full-storage.css',calls=network(t,path,[body]);
  const attempted=[];
  storage(t,assetCache,{async match(){},async put(key,data){
    attempted.push([key,await data.text()]);
    throw Error('Storage quota');
  }});
  assert.equal(await (await readMapResource(path,asset)).text(),body);
  assert.deepEqual(attempted,[[cacheAddress(integrity),body]]);assert.equal(calls.length,1);
  const rows=(await readNetworkReceipts()).rows.filter(r=>r.resource===path);
  assert.equal(rows.length,1);assert.equal(rows[0].outcome,'ok');assert.equal(rows[0].responseBytes,asset.bytes);
});

test('an interrupted script stream preserves the partial receipt and cannot complete a cache write',async t=>{
  const path='/partial-script.js',parts=Promise.withResolvers();
  let count=0,committed=false,partial;
  storage(t,assetCache,{async match(){},async put(key,data){
    const reader=data.body.getReader();
    partial=(await reader.read()).value.length;parts.resolve();
    await reader.read();committed=true;
  }});
  const fetch=t.mock.method(globalThis,'fetch',async()=>new Response(new ReadableStream({
    async pull(controller){
      if(!count++){controller.enqueue(new Uint8Array([1,2,3]));return;}
      await parts.promise;controller.error(new TypeError('Interrupted'));
    }
  })));
  await assert.rejects(readMapResource(path,asset),/Interrupted/);
  assert.equal(fetch.mock.callCount(),1);assert.equal(partial,3);assert.equal(committed,false);
  const rows=(await readNetworkReceipts()).rows.filter(r=>r.resource===path);
  assert.equal(rows.length,1);assert.equal(rows[0].outcome,'failed');assert.equal(rows[0].responseBytes,3);
});
