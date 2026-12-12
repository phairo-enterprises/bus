import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';

// Exercise the real install/message handlers with a tiny content-addressed
// store. The separate storage tests cover HTTP, integrity and quota recovery.
const worker=(await readFile(new URL('../map-stream-worker.js',import.meta.url),'utf8')).replace(/^import [^\n]*\n/,'');
const version=/const version="([0-9a-f]{64})"/.exec(worker)[1];
const manifestKey='sha256-'+Buffer.from(version,'hex').toString('base64');

function release({marker=false,missing=true,quota=false,transient=false,
  path='/new.js',asset={integrity:'changed'},fetch}={}){
  const cached=new Map();
  const events={},reads=[],stored=new Set([manifestKey,'same']);
  let scans=0,activations=0;
  if(marker)stored.add(manifestKey+'?offline');
  if(!missing)stored.add(asset.integrity);
  const cache={
    async match(key){if(stored.has(key))return new Response('complete');},
    async keys(){
      if(++scans===1 && transient)throw Error('Cache inventory unavailable');
      return Array.from(stored,url=>({url}));
    },
    async put(key,response){
      if(quota)throw Error('No space');
      stored.add(key);cached.set(key,response);
    }
  };
  const state={match:async()=>null,put:async()=>{}};
  const site='https://example.test/map-stream-worker.js?release=';
  const self={location:new URL(site+version),registration:{active:{scriptURL:site+'1'.repeat(64)}},
    addEventListener:(name,handler)=>{events[name]=handler;},clients:{matchAll:async()=>[]},
    async skipWaiting(){activations++;}};
  const files={'/kept.js':{integrity:'same'},[path]:asset};
  runInNewContext(worker,{self,URL,Request,Response,Headers,fetch,crypto,atob,btoa,assetCache:'assets',cacheAddress:key=>key,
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
  return {stored,reads,cached,get scans(){return scans;},get activations(){return activations;},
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

const body='cached title script',hash=createHash('sha256').update(body).digest();
const asset={integrity:'sha256-'+hash.toString('base64'),bytes:Buffer.byteLength(body)};

test('first offline preparation keeps a matching title dependency without a second transfer',async()=>{
  for(const path of ['/vendor/three-r128.min.js','/command-board.css','/map-bootstrap.js']){
    const calls=[];
    const boot=release({path,asset,fetch:async request=>{
      calls.push(request);
      return new Response(body,{headers:{'content-type':'text/javascript','content-encoding':'gzip'}});
    }});
    await boot.prepare();
    assert.deepEqual(boot.reads,[]);
    assert.equal(calls.length,1);
    const [r]=calls;
    assert.equal(r.url,'https://example.test'+path+(path==='/map-bootstrap.js'?'?boot=':'?asset=')+hash.toString('hex'));
    assert.equal(r.cache,'only-if-cached');assert.equal(r.mode,'same-origin');
    assert.equal(r.redirect,'error');assert.equal(r.integrity,asset.integrity);
    const response=boot.cached.get(asset.integrity);
    assert.equal(await response.text(),body);
    assert.equal(response.headers.has('content-encoding'),false);
    assert.ok(boot.stored.has(manifestKey+'?offline'));
    await boot.prepare();assert.equal(calls.length,1);
  }
});

test('a missing, stale or unreadable title body falls back to verified retrieval before completion',async()=>{
  for(const reply of [
    ()=>new Response(null,{status:504}),()=>new Response('changed title bytes'),
    ()=>new Response('short'),()=>{throw new TypeError('HTTP cache unavailable');}
  ]){
    let probes=0;
    const boot=release({asset,fetch:async()=>{probes++;return reply();}});
    await boot.prepare();
    assert.equal(probes,1);
    assert.deepEqual(boot.reads,['/new.js']);
    assert.equal(boot.cached.has(asset.integrity),false);
    assert.ok(boot.stored.has(manifestKey+'?offline'));
  }
});

test('HTTP title reuse cannot bypass offline quota checks or change replacement installation',async()=>{
  let probes=0;
  const fetch=async()=>{probes++;return new Response(body);};
  const first=release({asset,fetch,quota:true});
  await first.prepare();
  assert.equal(probes,1);
  assert.equal(first.stored.has(manifestKey+'?offline'),false);
  const upgrade=release({asset,fetch});
  await upgrade.install();
  assert.deepEqual(upgrade.reads,['/new.js']);
  assert.equal(probes,1);
  assert.equal(upgrade.activations,1);
});
