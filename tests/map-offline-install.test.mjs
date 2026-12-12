import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

// Exercise the real install/message handlers with a tiny content-addressed
// store. The separate storage tests cover HTTP, integrity and quota recovery.
const worker=(await readFile(new URL('../map-stream-worker.js',import.meta.url),'utf8')).replace(/^import [^\n]*\n/,'');
const version=/const version="([0-9a-f]{64})"/.exec(worker)[1];
const manifestKey='sha256-'+Buffer.from(version,'hex').toString('base64');

function release({marker=false,missing=true,quota=false,transient=false}={}){
  const events={},reads=[],stored=new Set([manifestKey,'same']);
  let scans=0,activations=0;
  if(marker)stored.add(manifestKey+'?offline');
  if(!missing)stored.add('changed');
  const cache={
    async match(key){if(stored.has(key))return new Response('complete');},
    async keys(){
      if(++scans===1 && transient)throw Error('Cache inventory unavailable');
      return Array.from(stored,url=>({url}));
    },
    async put(key){stored.add(key);}
  };
  const state={match:async()=>null,put:async()=>{}};
  const site='https://example.test/map-stream-worker.js?release=';
  const self={location:new URL(site+version),registration:{active:{scriptURL:site+'1'.repeat(64)}},
    addEventListener:(name,handler)=>{events[name]=handler;},clients:{matchAll:async()=>[]},
    async skipWaiting(){activations++;}};
  const files={'/kept.js':{integrity:'same'},'/new.js':{integrity:'changed'}};
  runInNewContext(worker,{self,URL,Response,btoa,assetCache:'assets',cacheAddress:key=>key,
    caches:{open:async name=>name==='assets'?cache:state},
    async readMapResource(path,file){
      if(path==='/map-stream-manifest.json?v='+version){
        assert.equal(file.integrity,manifestKey);
        return {json:async()=>({files,startup:Object.keys(files)})};
      }
      reads.push(path);
      assert.equal(file,files[path]);
      if(!quota)stored.add(file.integrity);
    }});
  function send(name){
    let result;
    events[name]({data:'map-stream:prepare-offline',source:{id:'tab'},waitUntil:promise=>{result=promise;}});
    return result;
  }
  return {stored,reads,get scans(){return scans;},get activations(){return activations;},
    install:()=>send('install'),prepare:()=>send('message')};
}

test('replacement opens only missing bodies, including eviction after an earlier completion marker',async()=>{
  for(const marker of [false,true]){
    const update=release({marker});
    await update.install();
    assert.deepEqual(update.reads,['/new.js']);
    assert.equal(update.scans,2);
    assert.ok(update.stored.has(manifestKey+'?offline'));
    assert.equal(update.activations,1);
  }
});

test('an in-memory fallback cannot activate an incomplete replacement despite an old marker',async()=>{
  const update=release({marker:true,quota:true});
  await assert.rejects(update.install(),/could not be saved/);
  assert.equal(update.activations,0);
});

test('a warm title uses the completion marker and a transient inventory failure retains normal reads',async()=>{
  const warm=release({marker:true,missing:false});
  await warm.prepare();
  assert.equal(warm.scans,0);
  assert.deepEqual(warm.reads,[]);
  const fallback=release({transient:true});
  await fallback.install();
  assert.deepEqual(fallback.reads.sort(),['/kept.js','/new.js']);
  assert.equal(fallback.activations,1);
});
