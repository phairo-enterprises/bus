import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const source=await readFile(new URL('../map-bootstrap.js',import.meta.url),'utf8');
const marker='a'.repeat(64);
function boot(service,{offline=false,timeout=false}={}){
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
  runInNewContext(source,page);
  return {ready:page.mapStreamReady,requests};
}

test('blocked worker storage leaves the direct browser game available',async()=>{
  const blocked=()=>Promise.reject(new DOMException('Worker storage denied','SecurityError'));
  await boot({getRegistration:blocked}).ready;
  await boot({getRegistration:async()=>null,register:blocked}).ready;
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

test('a first install that fails verification cannot start the protected game',async()=>{
  const service={getRegistration:async()=>null,register:async()=>({installing:{state:'redundant'}})};
  await assert.rejects(boot(service).ready,/could not be verified/);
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
