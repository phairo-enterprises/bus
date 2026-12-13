import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const worker=(await readFile(new URL('../map-stream-worker.js',import.meta.url),'utf8')).replace(/^import [^\n]*\n/,'');
const origin='https://archive.invalid';
function entrance({fault='manifest',offline=false,recovery}={}){
  const calls=[],self={location:new URL('/map-stream-worker.js',origin),navigator:{onLine:!offline},
    addEventListener(name,listener){if(name==='fetch')this.fetch=listener;}};
  const entry={integrity:'title'};
  const files={'/map-bootstrap.js':entry,'/index.html':entry,'/plate/index.html':entry,'/world/index.html':entry,'/main.js':entry};
  runInNewContext(worker,{self,URL,Response,Headers,crypto,AbortSignal,btoa,atob,
    caches:{open:async()=>({match:async()=>undefined})},
    async readMapResource(path){
      const isList=path.startsWith('/map-stream-manifest.json?');
      if((isList?'manifest':'body')===fault || path===fault)throw Error('Unavailable old resource');
      if(isList)return {json:async()=>({files})};
      return new Response('original');
    },
    async fetch(url,options){
      calls.push({url,options});
      return recovery?.()??new Response('updater',{headers:{'content-type':'text/html; charset=utf-8','content-length':'7'}});
    }});
  function get(path='/',overrides={}){
    let reply;
    const request={url:new URL(path,origin).href,method:'GET',mode:'navigate',destination:'document',
      headers:new Headers(),...overrides};
    self.fetch({request,respondWith(response){reply=response;}});
    return reply;
  }
  return {calls,get};
}

test('a broken offline title recovers under the requested document URL without caching the updater',async()=>{
  for(const fault of ['manifest','body']){
    const {get,calls}=entrance({fault});
    for(const path of ['/?play=online','/index.html','/plate/','/plate/index.html?view=program','/world/']){
      const result=await get(path);
      assert.equal(await result.text(),'updater');
      assert.equal(result.url,'');
      assert.equal(result.headers.get('content-length'),null);
      assert.equal(result.headers.get('cache-control'),'no-store');
    }
    assert.equal(calls.length,5);
    assert.equal(new Set(calls.map(c=>c.url.searchParams.get('release-check'))).size,5);
    for(const {url,options} of calls){
      assert.equal(url.origin,origin);
      assert.equal(url.pathname,'/update/');
      assert.deepEqual([...url.searchParams.keys()],['release-check']);
      assert.equal(options.redirect,'error');
      assert.equal(options.mode,'same-origin');
      assert.equal(options.credentials,'same-origin');
      assert.equal(options.cache,'no-store');
      assert.ok(options.signal);
    }
  }
});

test('healthy releases, offline failures, subframes and asset reads never open recovery',async()=>{
  const ready=entrance({fault:null});
  assert.equal(await (await ready.get()).text(),'original');
  assert.equal(ready.calls.length,0);
  const offline=entrance({offline:true});
  await assert.rejects(offline.get(),/Unavailable old resource/);
  assert.equal(offline.calls.length,0);
  const {get,calls}=entrance();
  await assert.rejects(get('/main.js'),/Unavailable old resource/);
  await assert.rejects(get('/',{destination:'iframe'}),/Unavailable old resource/);
  await assert.rejects(get('/index.html',{mode:'same-origin'}),/Unavailable old resource/);
  await assert.rejects(get('/',{integrity:'sha256-pinned'}),/Unavailable old resource/);
  assert.equal(get('/update/'),undefined);
  assert.equal(get('/map-stream-version.js?release-check=random'),undefined);
  assert.equal(get('/__android/preview/9.png'),undefined);
  assert.equal(get('/',{method:'POST'}),undefined);
  assert.equal(get('https://other.invalid/'),undefined);
  for(const name of ['authorization','range'])assert.equal(get('/',{headers:new Headers({[name]:'test'})}),undefined);
  assert.equal(calls.length,0);
});

test('failed recovery cannot substitute a redirect, wrong MIME type or error page',async()=>{
  for(const recovery of [
    ()=>new Response('body',{status:404,headers:{'content-type':'text/html'}}),
    ()=>new Response('body',{headers:{'content-type':'application/json'}}),
    ()=>({status:200,redirected:true})
  ])await assert.rejects(entrance({recovery}).get(),/Unavailable old resource/);
});

test('a missing bootstrap recovers before an early Start and never recurses on the same-version check',async()=>{
  const {get,calls}=entrance({fault:'/map-bootstrap.js'});
  assert.equal(await (await get('/')).text(),'updater');
  await assert.rejects(get('/index.html?installed-check=one',{mode:'same-origin',destination:''}),/Unavailable old resource/);
  assert.equal(calls.length,1);
});