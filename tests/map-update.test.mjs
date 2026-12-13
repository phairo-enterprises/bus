import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {createHash} from 'node:crypto';

const page=await readFile(new URL('../update/index.html',import.meta.url),'utf8');
const source=page.match(/<script type="module">([\s\S]+?)<\/script>/)[1];
const manifest=await readFile(new URL('../map-stream-manifest.json',import.meta.url));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const previous='a'.repeat(64),release=hash(manifest);
const origin='https://game.invalid',path='/map-stream-worker.js';
const marker='/map-stream-version.js',json='/map-stream-manifest.json';
const current=()=>new Response('export const version="'+release+'";');
const unreachable=()=>{throw new TypeError('Unavailable');};

async function recover({installed=previous,online=true,fetch,register}){
  const calls=[],scripts=[],status={textContent:''},redirects=[];
  const service=Object.assign(new EventTarget(),{
    controller:{scriptURL:origin+path+(installed?'?release='+installed:'')},
    async register(url,opts){
      scripts.push({url:new URL(url),opts});
      if(register)return register(url,service);
      service.controller={scriptURL:url,state:'activated'};
      return {active:service.controller};
    }
  });
  await runInNewContext(source,{
    document:{querySelector:()=>status},location:{origin,replace:url=>redirects.push(url)},
    navigator:{serviceWorker:service,onLine:online},
    fetch:(url,opts)=>{
      const address=new URL(url,origin);calls.push({address,opts});
      return fetch(address.pathname);
    },
    crypto,URL,AbortSignal,TextDecoder,MessageChannel,setTimeout,clearTimeout,btoa
  });
  return {calls,scripts,error:status.textContent,redirects};
}

test('recovery hashes the original manifest bytes when the installed worker blocks the JS marker',async()=>{
  assert.match(page,/<p role="status"><\/p>/);
  assert.match(page,/\[role="status"\]\s*\{\s*font-family:\s*monospace\s*;?\s*\}/);
  const bytes=Buffer.concat([manifest,Buffer.from(' \n')]);
  const result=await recover({fetch:p=>p===marker?unreachable():new Response(bytes)});
  assert.deepEqual(result.calls.map(c=>c.address.pathname),[marker,json]);
  const queries=result.calls.map(c=>c.address.searchParams.get('release-check'));
  assert.ok(queries.every(Boolean));assert.notEqual(...queries);
  for(const {address,opts} of result.calls){
    assert.equal(address.origin,origin);assert.equal(opts.mode,'same-origin');
    assert.equal(opts.credentials,'same-origin');assert.equal(opts.cache,'no-store');
    assert.equal(opts.redirect,'error');assert.ok(opts.signal);
  }
  assert.equal(result.scripts.length,1);
  const {url,opts}=result.scripts[0];
  assert.equal(url.origin,origin);assert.equal(url.pathname,path);
  assert.equal(url.searchParams.get('release'),hash(bytes));assert.ok(url.searchParams.get('retry'));
  assert.deepEqual({...opts},{type:'module',scope:'/',updateViaCache:'none'});
  assert.deepEqual(result.redirects,['/']);assert.equal(result.error,'');
});

test('a matching active version checks the controlled title before returning to the root',async()=>{
  for(const [ok,title] of [[true,()=>new Response('title')],[false,unreachable],
    [false,()=>new Response('',{status:503})],[false,()=>new Response('')]]){
    const result=await recover({installed:release,fetch:p=>p===marker?current():title()});
    assert.deepEqual(result.calls.map(c=>c.address.pathname),[marker,'/index.html']);
    assert.ok(result.calls[1].address.searchParams.get('installed-check'));
    assert.equal(result.scripts.length,0);
    assert.deepEqual(result.redirects,ok?['/']:[]);
    if(!ok)assert.match(result.error,/Reload this page to retry/);
  }
});

test('offline and invalid evidence cannot initiate a replacement',async()=>{
  for(const spec of [{online:false,fetch:unreachable},{fetch:()=>new Response('bad marker')},
    ...[unreachable,()=>new Response('not JSON'),()=>new Response('{}'),()=>new Response(manifest,{status:503}),
      ()=>({status:200,redirected:true})].map(body=>({fetch:p=>p===marker?unreachable():body()}))]){
    const result=await recover(spec);
    assert.deepEqual(result.scripts,[]);assert.deepEqual(result.redirects,[]);
    assert.match(result.error,/Reload this page to retry/);
    if(spec.online===false)assert.deepEqual(result.calls,[]);
  }
});

test('neither a failed verification nor a different active worker can redirect recovery',async()=>{
  for(const register of [url=>({installing:{scriptURL:url,state:'redundant'}}),
    url=>({active:{scriptURL:url+'-different',state:'activated'}}),unreachable]){
    const result=await recover({fetch:p=>p===marker?unreachable():new Response(manifest),register});
    assert.deepEqual(result.redirects,[]);
    assert.match(result.error,/Reload this page to retry/);
  }
});

test('a pinned installation waits for control while the original bare worker still requires five proofs',async()=>{
  for(const installed of [previous,'']){
    const result=await recover({installed,fetch:p=>p===marker?current():new Response(p),register(url,service){
      const waiting={state:'installed',scriptURL:url,postMessage(data,ports){
        ports[0].postMessage(false);
      }};
      if(installed)setImmediate(()=>{
        service.controller=waiting;service.dispatchEvent(new Event('controllerchange'));
      });
      return {waiting};
    }});
    assert.deepEqual(result.calls.map(c=>c.address.pathname),installed?[marker]:
      [marker,'/index.html','/map-bootstrap.js','/main.js','/plate/plate-ui.js','/plate/map-catalog.js']);
    assert.deepEqual(result.redirects,installed?['/']:[]);
    if(!installed)assert.match(result.error,/installed game could not be identified/);
  }
});
