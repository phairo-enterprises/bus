import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {editsFor} from '../tools/release-edits.mjs';

const source=async path=>(await readFile(new URL('../'+path,import.meta.url),'utf8')).replace(/^import .+$/m,'');
const worker=await source('map-stream-worker.js');
const storage=(await source('plate/map-storage.js')).replace(/^export /gm,'');
const hex=b=>createHash('sha256').update(b).digest('hex');
const tag=b=>'sha256-'+Buffer.from(hex(b),'hex').toString('base64');
const file=b=>({integrity:tag(b),bytes:Buffer.byteLength(b)});
// Separate two changed spans with unchanged entries, above the edit size floor.
const same=Object.fromEntries(Array.from({length:140},(_,i)=>['/same'+i+'.js',file('same')]));
const manifest=b=>Buffer.from(JSON.stringify({worker:tag(b),files:{...same,'/stage.js':file(b)},startup:['/stage.js']})+'\n');
const before=manifest('old'),after=manifest('new'),base=editsFor(before,after);
const undo=Buffer.concat(base.edits.map(([at,n])=>before.subarray(at,at+n))).toString('base64');

for(const mode of ['missing','truncated','healthy','closed','wrong origin','bad undo','write denied','lost after activation','damaged after activation',
  'lost after retry','stale backup after retry','corrupt backup after retry']){
  test('pinned prior manifest during activation: '+mode,async()=>{
    const change={...base,target:after.length,undo};
    if(mode==='bad undo')change.undo=(undo[0]==='A'?'B':'A')+undo.slice(1);
    const script=worker.replace(/^const version=.+;$/m,'const version="'+hex(after)+'";')
      .replace(/^const manifestChange=.+;$/m,'const manifestChange='+JSON.stringify(change)+';');
    const url='https://example.test/map-stream-worker.js?release=';
    const location=new URL(url+hex(after)),priorURL=url+hex(before);
    const registration={active:{scriptURL:mode==='wrong origin'?priorURL.replace('example.test','other.test'):priorURL}};
    const key=b=>location.origin+'/.plate-content/'+encodeURIComponent(tag(b)),prior=key(before);
    const data=new Map([[key('old'),'old'],[key('new'),'new']]),requests=[],writes=[];
    const retry=mode.endsWith('after retry'),late=mode.endsWith('after activation') || retry;
    if(mode==='healthy' || late)data.set(prior,before);
    if(mode==='truncated')data.set(prior,before.subarray(0,-1));
    const store=data=>({
      async match(k){if(data.has(k))return new Response(data.get(k));},
      async keys(){return Array.from(data.keys(),url=>({url}));},
      async delete(k){return data.delete(k.url??k);},
      async put(k,res){
        const bytes=Buffer.from(await res.arrayBuffer());
        if(k===prior){
          writes.push(bytes);
          if(mode==='write denied')throw Error('quota');
        }
        data.set(k,bytes);
      }
    });
    const assets=store(data),state=store(new Map()),chunks=store(new Map());
    let clients=[{id:'old',type:'window',url:location.origin+'/'}],claimed=false;
    const run=()=>{
      const events={};
      const self={location,registration,addEventListener(name,handler){events[name]=handler;},async skipWaiting(){},
        clients:{matchAll:async()=>clients,async claim(){claimed=true;}}};
      runInNewContext(storage+'\n'+script,{self,location,URL,Request,Response,Headers,TransformStream,TextDecoder,TextEncoder,
        crypto,atob,btoa,recordNetworkReceipt(){},
        caches:{open:async name=>name==='plate-map-assets-v1'?assets:name==='plate-map-chunks-v1'?chunks:state},
        async fetch(u,options){
          requests.push(u.href);
          if(u.search!=='?v='+hex(after) || options.integrity!==tag(after))throw Error('unavailable');
          return new Response(after);
        }});
      return (name,payload={})=>{
        let done;
        events[name]({...payload,waitUntil:p=>{done=p;},respondWith:p=>{done=p;}});
        return done;
      };
    };
    const event=run();
    await event('install');
    assert.equal(writes.length,0);
    assert.equal(tag(data.get(key(after))),tag(after));
    const backup=key(after)+'?documents',initial=data.get(backup);
    if(retry)clients.push({id:'joined',type:'window',url:location.origin+'/'});
    if(mode==='closed')clients=[];
    registration.active={scriptURL:location.href};
    await event('activate');
    assert.ok(claimed);
    const restore=mode==='missing'||mode==='truncated';
    assert.deepEqual(writes.map(tag),restore||mode==='write denied'?[tag(before)]:[]);
    if(retry){
      clients.push({id:'current',type:'window',url:location.origin+'/'});
      location.searchParams.set('retry','second');
      const replacement=run();
      await replacement('install');
      if(mode==='stale backup after retry')data.set(backup,initial);
      if(mode==='corrupt backup after retry')data.set(backup,data.get(backup).subarray(1));
      clients.push({id:'latest',type:'window',url:location.origin+'/'});
      registration.active={scriptURL:location.href};
      await replacement('activate');
    }
    if(late){
      if(mode==='lost after activation' || retry)data.delete(prior);
      else data.set(prior,before.subarray(4));
    }
    const cold=run(),read=async id=>(await cold('fetch',{request:new Request(new URL('/stage.js',location)),clientId:id})).text();
    assert.equal(await read('new'),'new');
    if(retry){
      assert.equal(await read('current'),'new');
      assert.equal(await read('latest'),'new');
    }
    if(late)assert.equal(writes.length,0);
    if(retry)assert.equal(await read('joined'),'old');
    if(restore || mode==='healthy' || late){
      assert.equal(await read('old'),'old');
      assert.equal(tag(data.get(prior)),tag(before));
      if(late)assert.deepEqual(writes.map(tag),[tag(before)]);
    }
    if(restore || mode==='healthy' || mode==='closed' || late)assert.ok(requests.every(u=>u===location.origin+'/map-stream-manifest.json?v='+hex(after)));
  });
}