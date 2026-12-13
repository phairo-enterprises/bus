import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const source=await readFile(new URL('../map-bootstrap.js',import.meta.url),'utf8');
const marker='a'.repeat(64);
function boot(service,{offline=false,timeout=false,pageOverrides={}}={}){
  const requests=[];
  const page={
    navigator:{serviceWorker:service,onLine:!offline},isSecureContext:true,URL,AbortController,MessageChannel,
    crypto:{randomUUID:()=> 'marker-probe'},location:new URL('https://example.org/'),
    document:{documentElement:{dataset:{}}},localStorage:{getItem:()=>null},
    sessionStorage:{removeItem(){}},clearTimeout,
    setTimeout(fn,ms){
      // Fast-forward only the warm update's budget. Marker fetches still run normally.
      return setTimeout(fn,timeout && ms>4000 ? 0:ms);
    },
    fetch(url){requests.push(String(url));return Promise.resolve(new Response('export const version="'+marker+'";'));}
  };
  Object.assign(page,pageOverrides);
  runInNewContext(source,page);
  return {ready:page.mapStreamReady,requests};
}

test('blocked worker storage leaves the direct browser game available',async()=>{
  const blocked=()=>Promise.reject(new DOMException('Worker storage denied','SecurityError'));
  await boot({getRegistration:blocked}).ready;
  await boot({getRegistration:async()=>null,register:blocked}).ready;
});

test('local HTTP gameplay gets v4 identifiers from browser entropy before scripts start',async()=>{
  let draws=0;
  const crypto={getRandomValues(bytes){
    assert.equal(bytes.byteLength,16);
    return bytes.fill(++draws);
  }};
  const options={location:new URL('http://192.168.66.1:12783/'),isSecureContext:false,crypto};
  const run=boot(undefined,{pageOverrides:options});
  assert.equal(crypto.randomUUID(),'01010101-0101-4101-8101-010101010101');
  assert.equal(crypto.randomUUID(),'02020202-0202-4202-8202-020202020202');
  await run.ready;
  assert.equal(run.requests.length,0);
  const native=()=> 'native';
  const nativeCrypto={randomUUID:native,getRandomValues:assert.fail};
  await boot(undefined,{pageOverrides:{...options,crypto:nativeCrypto}}).ready;
  assert.equal(nativeCrypto.randomUUID,native);
  assert.equal(crypto.subtle,undefined);
});

test('a slow replacement installs in the background while the verified current game opens',async()=>{
  const sent=[],active={postMessage:data=>sent.push(data)};
  const installing={state:'installing',addEventListener(){},removeEventListener(){}};
  const registration={active,installing};
  const service={controller:active,getRegistration:async()=>registration,
    async register(url){
      assert.equal(new URL(url).searchParams.get('release'),marker);
      return registration;
    }};
  const run=boot(service,{timeout:true});
  await run.ready;
  assert.deepEqual(sent,['map-stream:prepare-offline']);
  assert.match(run.requests[0],/map-stream-version\.js\?release-check=/);
});

test('a deferred controller refreshes the idle title and preserves a game that opened during installation',async()=>{
  for(const phase of ['idle','loading-game','playing']){
    const active={postMessage(){}},worker=Object.assign(new EventTarget(),{state:'installing',scriptURL:'https://example.org/map-stream-worker.js?release='+marker});
    const registration={active,installing:worker};
    const service=Object.assign(new EventTarget(),{controller:active,getRegistration:async()=>registration,register:async()=>registration});
    const classes=new Set(phase==='idle'?[]:[phase]);
    let changed,reloads=0;
    const doc=Object.assign(new EventTarget(),{readyState:'complete',documentElement:{dataset:{}},
      getElementById:id=>id==='game-player',body:{classList:{contains:name=>classes.has(name)}}});
    const observer=class {constructor(fn){changed=fn;}observe(){}disconnect(){changed=null;}};
    await boot(service,{timeout:true,pageOverrides:{document:doc,MutationObserver:observer,location:{origin:'https://example.org',reload(){reloads++;}}}}).ready;
    await new Promise(done=>setTimeout(done,0));
    worker.state='activated';service.controller=worker;worker.dispatchEvent(new Event('statechange'));
    service.dispatchEvent(new Event('controllerchange'));
    await new Promise(done=>setTimeout(done,0));
    if(phase!=='idle'){
      assert.equal(reloads,0);
      classes.clear();changed();
    }
    assert.equal(reloads,1);
    service.dispatchEvent(new Event('controllerchange'));
    assert.equal(reloads,1);
  }
});

test('a first install that fails verification cannot start the protected game',async()=>{
  const attempts=[];
  const service={getRegistration:async()=>null,register:async url=>{
    attempts.push(new URL(url));
    return {installing:{state:'redundant'}};
  }};
  await assert.rejects(boot(service).ready,/could not be verified/);
  assert.deepEqual(attempts.map(url=>url.searchParams.get('release')),[marker,marker]);
  assert.deepEqual(attempts.map(url=>url.searchParams.get('retry')),[null,'marker-probe']);
});

test('a stale release worker retries once at a fresh URL and remains installed on return',async()=>{
  for(const failure of ['script evaluation','install rejection']){
    const attempts=[],sent=[];
    const service={controller:null,getRegistration:async()=>null,async register(url,options){
      attempts.push(new URL(url));
      assert.equal(options.scope,'/');
      assert.equal(options.type,'module');
      assert.equal(options.updateViaCache,'none');
      if(attempts.length===1){
        if(failure==='script evaluation')throw new TypeError('ServiceWorker script evaluation failed');
        const worker=Object.assign(new EventTarget(),{state:'installing'});
        setTimeout(()=>{worker.state='redundant';worker.dispatchEvent(new Event('statechange'));},0);
        return {installing:worker};
      }
      const worker={state:'activated',scriptURL:url,postMessage:op=>sent.push(op)};
      this.controller=worker;
      this.getRegistration=async()=>({active:worker});
      return {active:worker};
    }};
    await boot(service).ready;
    await boot(service).ready;
    const controller=service.controller;
    service.controller=null;
    service.addEventListener=(_,callback)=>setTimeout(()=>{service.controller=controller;callback();},0);
    service.removeEventListener=()=>{};
    await boot(service).ready;
    assert.deepEqual(attempts.map(url=>url.pathname),Array(2).fill('/map-stream-worker.js'));
    assert.deepEqual(attempts.map(url=>url.searchParams.get('release')),[marker,marker]);
    assert.deepEqual(attempts.map(url=>url.searchParams.get('retry')),[null,'marker-probe']);
    assert.deepEqual(sent,Array(3).fill('map-stream:prepare-offline'));
  }
});

test('a fresh install claims the existing title and preserves its first Play click',async()=>{
  const sent=[],worker={state:'installed',scriptURL:'https://example.org/map-stream-worker.js?release='+marker,
    postMessage:value=>sent.push(value)};
  const service={controller:null,getRegistration:async()=>null,
    async register(){return {installing:worker};},
    addEventListener(event,callback){
      assert.equal(event,'controllerchange');
      setTimeout(()=>{this.controller=worker;callback();},0);
    },
    removeEventListener(){}};
  await boot(service).ready;
  assert.deepEqual(sent,['map-stream:prepare-offline']);
});

test('an active compatibility worker reporting the current release needs no second install',async()=>{
  const worker={scriptURL:'https://example.org/map-stream-worker.js',postMessage(op,ports){
    if(op==='map-stream:release')ports[0].postMessage(marker);
  }};
  const service={controller:worker,getRegistration:async()=>({active:worker}),register(){assert.fail('redundant install');}};
  await boot(service).ready;
});

test('Android and Windows recheck the hosted release and reuse a matching worker',async()=>{
  for(const api of [{maxAndroid:{directCar:true}},{chrome:{webview:{}}}]){
    const sent=[],worker={scriptURL:'https://backupstrats.com/map-stream-worker.js?release='+marker,postMessage:value=>sent.push(value)};
    const service={controller:worker,getRegistration:async()=>({active:worker}),register:assert.fail};
    const run=boot(service,{pageOverrides:{location:new URL('https://backupstrats.com/'),...api}});
    await run.ready;
    assert.deepEqual(run.requests,['https://backupstrats.com/map-stream-version.js?release-check=marker-probe']);
    assert.deepEqual(sent,['map-stream:prepare-offline']);
  }
});

test('the worker leaves private Android previews to the device',async()=>{
  const worker=await readFile(new URL('../map-stream-worker.js',import.meta.url),'utf8');
  const listeners={};
  const self={location:new URL('https://backupstrats.com/map-stream-worker.js'),
    addEventListener:(name,callback)=>{listeners[name]=callback;}};
  runInNewContext(worker.replace(/^import .*?;\r?\n/,''),{self,URL,btoa});
  for(const path of ['/__android/atlas/12.jpg','/__android/preview/9.png']){
    listeners.fetch({request:new Request(new URL(path,self.location)),respondWith:assert.fail});
  }
});

test('the verified replacement carries only one in-flight Play across the exact same tab reload',async()=>{
  const main=await readFile(new URL('../main.js',import.meta.url),'utf8');
  const consume=main.slice(main.indexOf('    // Consume an interrupted Play'),main.indexOf('    if (player && (pendingWorldEntry'));
  const key='map-stream:pending-play';
  for(const state of ['idle','early','loading','another address','another worker','history']){
    const target=new URL('https://example.org/#max-desktop=0');
    const store=new Map(),sessionStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
    const old={scriptURL:'https://example.org/map-stream-worker.js?release=old'};
    const next={scriptURL:'https://example.org/map-stream-worker.js?release='+marker,postMessage(){}};
    const service={controller:old,getRegistration:async()=>({active:old}),register:async()=>{service.controller=next;return {active:next};}};
    const document={documentElement:{dataset:{}},body:{classList:{contains:name=>name==='loading-game'&&state!=='idle'&&state!=='early'}},
      getElementById:()=>({dataset:{playRequested:state==='early'?'true':undefined}})};
    let reloaded;
    const seen=new Promise(ok=>reloaded=ok);
    const location={href:target.href,origin:target.origin,reload:reloaded};
    const {ready}=boot(service,{pageOverrides:{document,location,sessionStorage}});
    await Promise.race([seen,ready.then(()=>assert.fail('No reload'))]);
    assert.equal(store.has(key),state!=='idle');
    if(state==='another address')location.href+='x';
    if(state==='another worker')service.controller=old;
    const prompt=()=>{const immersionPrompt={dataset:{}};
      runInNewContext(consume,{immersionPrompt,player:{},location,sessionStorage,navigator:{serviceWorker:service},
        performance:{getEntriesByType:()=>[{type:state==='history'?'back_forward':'reload'}]}});
      return immersionPrompt.dataset.playRequested;
    };
    assert.equal(prompt(),state==='early'||state==='loading'?'true':undefined);
    assert.equal(store.has(key),false);
    assert.equal(prompt(),undefined);
  }
});

test('an uncontrolled hard refresh reloads after replacing the active worker and preserves one pending Play',async()=>{
  const location=new URL('https://example.org/?play=online#max-desktop=2160');
  const previous={scriptURL:location.origin+'/map-stream-worker.js?release='+'b'.repeat(64)};
  const next={scriptURL:location.origin+'/map-stream-worker.js?release='+marker,postMessage(){}};
  const registration={active:previous};
  const service={controller:null,getRegistration:async()=>registration,async register(){
    registration.active=next;
    service.controller=next;
    return registration;
  }};
  const state=new Map(),sessionStorage={setItem:(key,value)=>state.set(key,value),getItem:key=>state.get(key)};
  let done;
  const reloaded=new Promise(ok=>{done=ok;});
  location.reload=done;
  const document={documentElement:{dataset:{}},getElementById:()=>({dataset:{playRequested:'true'}})};
  const {ready}=boot(service,{pageOverrides:{document,location,sessionStorage}});
  await Promise.race([ready.then(()=>assert.fail('Pinned previous release must reload')),reloaded]);
  assert.equal(state.get('map-stream:pending-play'),location.href+' '+next.scriptURL);
});
