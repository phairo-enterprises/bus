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
  path='/new.js',asset={integrity:'changed'},fetch,lookup,failFirst=false}={}){
  const cached=new Map();
  const events={},reads=[],verified=[],stored=new Set([manifestKey,'same']);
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
    caches:{open:async name=>name==='assets'?cache:state,match:lookup},
    async readMapResource(path,file,verifyCached=false){
      if(path==='/map-stream-manifest.json?v='+version){
        assert.equal(file.integrity,manifestKey);
        assert.equal(file.releaseManifest,true);
        assert.equal(verifyCached,true);
        return {json:async()=>({files,startup:Object.keys(files)})};
      }
      reads.push(path);
      if(failFirst && reads.length===1)throw Error('Interrupted read');
      if(verifyCached)verified.push(path);
      assert.equal(file,files[path]);
      if(!quota)stored.add(file.integrity);
    }});
  function send(name){
    let result;
    events[name]({data:'map-stream:prepare-offline',source:{id:'tab'},waitUntil:promise=>{result=promise;}});
    return result;
  }
  function request(path,options){
    let response;
    events.fetch({request:new Request(new URL(path,self.location),options),clientId:'tab',
      respondWith:promise=>{response=promise;}});
    return response;
  }
  return {stored,reads,verified,cached,request,get scans(){return scans;},get activations(){return activations;},
    install:()=>send('install'),prepare:()=>send('message')};
}

test('missing pin proof between install and activation cannot prune a live previous release',async()=>{
  for(const losePins of [false,true]){
    const events={},prior='1'.repeat(64),site='https://example.test/map-stream-worker.js?release=';
    const self={location:new URL(site+version),registration:{active:{scriptURL:site+prior}},
      addEventListener:(name,handler)=>{events[name]=handler;},async skipWaiting(){},
      clients:{matchAll:async()=>[{id:'older'}],async claim(){}}};
    const assets={async match(){},async keys(){return [{url:manifestKey},{url:'same'}];},async put(){}};
    const pins=new Map(),state={
      async match(key){return pins.get(key)?.clone();},async put(key,value){pins.set(key,value);},
      async delete(key){pins.delete(key);}
    };
    const cleaned=[];
    runInNewContext(worker,{self,URL,Response,btoa,assetCache:'assets',cacheAddress:key=>key,
      caches:{open:async name=>name==='assets'?assets:state},
      async readMapResource(){return {json:async()=>({files:{'/kept.js':{integrity:'same'}},startup:['/kept.js']})};},
      async removeObsolete(files,integrity,retained){cleaned.push(retained.length);}
    });
    let done;
    const waitUntil=p=>{done=p;};
    events.install({waitUntil});await done;
    assert.equal(pins.size,1);
    if(losePins)pins.clear();
    events.activate({waitUntil});await done;
    assert.deepEqual(cleaned,losePins?[]:[1]);
    let release;
    events.message({data:'map-stream:document-release',source:{id:'older'},
      ports:[{postMessage:v=>{release=v;}}],waitUntil});
    await done;assert.equal(release,prior);
  }
});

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

test('first offline preparation can retain the verified HTML from the root navigation',async()=>{
  const path='/index.html',html='<!doctype html><title>MAX</title>';
  const title={integrity:'sha256-'+createHash('sha256').update(html).digest('base64'),bytes:html.length};
  const headers={'content-type':'text/html; charset=utf-8','content-encoding':'br','content-length':'17'};
  const hit=()=>new Response(html,{headers});
  const probes=[];
  const boot=release({path,asset:title,fetch:async request=>{probes.push(request);return hit();}});
  await boot.prepare();
  assert.deepEqual(boot.reads,[]);
  assert.equal(probes.length,1);
  const [r]=probes;
  assert.equal(r.url,'https://example.test/');
  assert.equal(r.cache,'only-if-cached');assert.equal(r.mode,'same-origin');
  assert.equal(r.credentials,'same-origin');assert.equal(r.redirect,'error');
  assert.equal(r.integrity,title.integrity);
  const saved=boot.cached.get(title.integrity);
  assert.equal(await saved.text(),html);
  assert.equal(saved.headers.get('content-type'),headers['content-type']);
  assert.equal(saved.headers.has('content-length'),false);
  assert.equal(saved.headers.has('content-encoding'),false);
  for(const reply of [
    ()=>new Response(null,{status:504}),()=>new Response(html.replace('MAX','OLD'),{headers}),
    ()=>new Response(html),()=>Object.defineProperty(hit(),'redirected',{value:true}),
    ()=>Object.defineProperty(hit(),'url',{value:'https://elsewhere.test/'})
  ]){
    const miss=release({path,asset:title,fetch:async()=>reply()});
    await miss.prepare();
    assert.deepEqual(miss.reads,[path]);
    assert.equal(miss.cached.has(title.integrity),false);
  }
  const full=release({path,asset:title,quota:true,fetch:async()=>hit()});
  await full.prepare();
  assert.equal(full.stored.has(manifestKey+'?offline'),false);
  const next=release({path,asset:title,fetch:async request=>{probes.push(request);return hit();}});
  await next.install();
  assert.deepEqual(next.reads,[path]);
  assert.equal(probes.length,1);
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

test('the title launcher and SRI retry verify the shared cached body once per request',async()=>{
  const path='/main.js',source=await readFile(new URL('..'+path,import.meta.url));
  const digest=createHash('sha256').update(source).digest();
  const asset={integrity:'sha256-'+digest.toString('base64'),bytes:source.length};
  const url=path+'?asset='+digest.toString('hex');
  const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
  assert.ok(html.includes('src="'+url+'" integrity="'+asset.integrity+'"'));
  const tab=release({path,asset,missing:false,fetch:assert.fail});
  await tab.request(url,{integrity:asset.integrity});
  await tab.request(url+'&retry=nonce',{integrity:asset.integrity});
  await tab.request('/kept.js');
  assert.equal(tab.request('https://other.invalid'+url),undefined);
  for(const headers of [{range:'bytes=0-1'},{authorization:'fixture'}])
    assert.equal(tab.request(url,{headers}),undefined);
  assert.deepEqual(tab.reads,[path,path,'/kept.js']);
  assert.deepEqual(tab.verified,[path,path]);
});

test('the offline worker verifies the four cached card tour JSON imports and leaves unrelated requests alone',async()=>{
  const engine=await readFile(new URL('../plate/card-tour-engine.js',import.meta.url),'utf8');
  const paths=[...engine.matchAll(/^import \w+ from ['"]([^'"]+\.json)['"]/gm)]
    .map(([,spec])=>new URL(spec,'https://example.test/plate/card-tour-engine.js').pathname);
  assert.equal(new Set(paths).size,4);
  for(const path of paths){
    const data=await readFile(new URL('..'+path,import.meta.url));
    const digest=createHash('sha256').update(data).digest();
    const file={integrity:'sha256-'+digest.toString('base64'),bytes:data.length};
    const tab=release({path,asset:file,fetch:assert.fail});
    const response=tab.request(path+'?asset='+digest.toString('hex'));
    assert.ok(response,path);
    await response;
    assert.deepEqual(tab.reads,[path]);
    assert.deepEqual(tab.verified,[path]);
  }
  const script=release();
  await script.request('/new.js');
  assert.deepEqual(script.verified,[]);
  const path=paths[0],tab=release({path,fetch:assert.fail});
  for(const other of ['/local-world/cards/nested/session.json','/world/scores.json',
    '/__android/atlas/1.jpg','https://elsewhere.test'+path])assert.equal(tab.request(other),undefined);
  for(const options of [{method:'POST'},{headers:{range:'bytes=0-1'}},{headers:{authorization:'fixture'}}])
    assert.equal(tab.request(path,options),undefined);
  assert.deepEqual(tab.reads,[]);
});

test('a missed first manifest write recovers only exact release bytes and preserves a durable copy',async()=>{
  const payload={files:{'/kept.js':{integrity:'same'}},startup:['/kept.js']};
  for(const ending of ['\n','',' \n']){
    const text=JSON.stringify(payload)+ending;
    const hash=createHash('sha256').update(text).digest();
    const id=hash.toString('hex'),address='sha256-'+hash.toString('base64');
    const events={},stored=new Map([['same',new Response('kept')]]),writes=[];
    const self={location:new URL('https://example.test/map-stream-worker.js?release='+id),
      registration:{active:null},addEventListener:(name,handler)=>{events[name]=handler;}};
    let reads=0,blocked=true;
    const cache={
      async match(key){return stored.get(key)?.clone();},
      async keys(){return Array.from(stored.keys(),url=>({url}));},
      async put(key,response){
        if(blocked)throw Error('Quota');
        writes.push(key);stored.set(key,response);
      }
    };
    runInNewContext(worker.replace(version,id),{self,URL,Response,crypto,btoa,assetCache:'assets',
      cacheAddress:key=>key,caches:{open:async()=>cache},fetch:assert.fail,
      async readMapResource(path,file){
        assert.equal(path,'/map-stream-manifest.json?v='+id);
        assert.equal(file.integrity,address);reads++;
        return new Response(text);
      }});
    function send(name){
      let result;
      events[name]({data:'map-stream:prepare-offline',source:{id:'tab'},waitUntil:p=>{result=p;}});
      return result;
    }
    await send('install');await send('message');
    assert.deepEqual(writes,[]);
    blocked=false;
    await send('message');await send('message');
    assert.equal(reads,1);
    if(ending===' \n'){
      assert.deepEqual(writes,[]);
      assert.equal(stored.has(address+'?offline'),false);
    }else{
      assert.deepEqual(writes,[address,address+'?offline']);
      assert.equal(await stored.get(address).text(),text);
      assert.equal(await stored.get(address+'?offline').text(),'complete');
    }
  }
});

test('prepared scripts and styles use one named lookup with ordinary recovery on a miss or denial',async()=>{
  for(const path of ['/other.js','/other.mjs','/theme.css']){
    const calls=[];
    const tab=release({path,asset:{integrity:'same'},marker:true,async lookup(key,options){
      calls.push([key,options.cacheName]);
      if(calls.length===1)return new Response('cached');
      if(calls.length===3)throw new Error('Denied');
    }});
    await tab.request(path);
    await tab.prepare();
    assert.equal(await (await tab.request(path)).text(),'cached');
    await tab.request(path);
    await tab.request(path);
    await tab.request(path,{integrity:manifestKey});
    assert.deepEqual(calls,Array(3).fill(['same','assets']));
    assert.deepEqual(tab.reads,Array(4).fill(path));
    assert.equal(tab.scans,0);
  }
  let attempts=0;
  const full=release({quota:true,async lookup(){attempts++;}});
  await full.prepare();
  await full.request('/kept.js');
  assert.equal(attempts,0);
  for(const path of ['/main.js','/local-world/cards/rules/tour-opening.json','/plate/rat-course/atlas/progress.json','/plate/rat-course/atlas/progress-park.json','/index.html','/archive.png']){
    let probes=0;
    const tab=release({path,marker:true,async lookup(){probes++;}});
    await tab.prepare();
    await tab.request(path);
    assert.equal(probes,0);
    assert.deepEqual(tab.reads,[path]);
  }
});

test('Play racing initial preparation skips a second open only on a readable named hit',async()=>{
  for(const mode of ['hit','evicted','denied','failed','quota','integrity']){
    let played,probes=0;
    const lookups=[],path='/new.js';
    const tab=release({quota:mode==='quota',failFirst:mode==='failed',
      async fetch(){
        probes++;
        played=tab.request(path,mode==='integrity'?{integrity:manifestKey}:{}).then(()=>true,()=>false);
        await played;
        if(mode==='evicted')tab.stored.delete('changed');
        return new Response(null,{status:504});
      },
      async lookup(key,{cacheName}){
        lookups.push([key,cacheName]);
        if(mode==='denied')throw Error('Access denied');
        if(tab.stored.has(key))return new Response('cached');
      }
    });
    await tab.prepare();
    assert.equal(probes,1);
    assert.equal(await played,mode!=='failed');
    assert.deepEqual(lookups,['failed','integrity'].includes(mode)?[]:[['changed','assets']]);
    assert.deepEqual(tab.reads,mode==='hit'?[path]:[path,path]);
    assert.equal(tab.scans,2);
    assert.equal(tab.stored.has(manifestKey+'?offline'),mode!=='quota');
  }
});

test('only exact cached title stamps can replace the two verified HTML requests',async()=>{
  const load=name=>readFile(new URL('..'+name,import.meta.url));
  const tag=bytes=>'sha256-'+createHash('sha256').update(bytes).digest('base64');
  const hex=id=>Buffer.from(id.slice(7),'base64').toString('hex');
  const pages=['/plate/index.html','/index.html'];
  const current=JSON.parse(await load('/map-stream-manifest.json'));
  const source=await Promise.all(pages.map(load));
  const vendor='/vendor/three-r128.min.js',site='https://example.test/map-stream-worker.js?release=';
  const map=source[0].toString().match(/<script type="importmap" id="release-imports">([^<]+)<\/script>/)[1];
  const original=JSON.parse(map).imports;
  const bare=Object.keys(original).filter(name=>name.endsWith('.js') && !name.includes('?') && current.startup.includes(name));
  for(const mode of ['match','renamed','evicted','corrupt','manifest','mime','quota','added','multiple','retired','mixed',
    'same length','alias','damaged','divergent','edited','csp','charset','read denied','over limit','added quota',
    'partial root','partial plate','partial marker','partial read','partial edited','partial manifest']){
    const retained=mode.startsWith('partial')?pages[mode==='partial root'?1:0]:null;
    const quota=mode==='quota' || mode==='added quota';
    const files=structuredClone(current.files),originals=new Map(),writes=new Map(),requests=[];
    const old=tag('earlier script');
    files[vendor].integrity=old;
    const imports={...original},removed=[];
    const added=mode==='multiple'?2:['added','mixed','same length','damaged','divergent','edited','csp','charset','read denied','added quota'].includes(mode)?1:0;
    for(const name of bare.slice(0,added)){delete files[name];delete imports[name];}
    const retired=mode==='over limit'?97:mode==='retired'?2:['alias','mixed','same length'].includes(mode)?1:0;
    for(let i=0;i<retired;i++){
      const name=mode==='same length'?'/z'+bare[0].slice(2):'/prior/script-'+i+'.mjs';
      imports[name+(mode==='alias'?'?version=old':'')]=name+'?asset='+hex(old);
      files[name]={integrity:old,bytes:14};removed.push(name);
    }
    const earlier=JSON.stringify({imports:Object.fromEntries(Object.keys(imports).sort().map(k=>[k,imports[k]]))});
    for(const [i,path] of pages.entries()){
      let text=source[i].toString().replace(map,()=>earlier).replace(/\bdata-title-build="[\w]+"/,'data-title-build="000000000000"')
        .replace(/data-screen-id="[a-f0-9]+"/,'data-screen-id="000000000000"')
        .replaceAll(current.files[vendor].integrity,old).replaceAll(hex(current.files[vendor].integrity),hex(old))
        .replaceAll(hex(current.files[pages[0]].integrity),hex(files[pages[0]].integrity));
      if(mode==='renamed')text=text.replace('"/plate/plate-ui.js":','"/plate/plate-ux.js":');
      if(mode==='damaged' || (mode==='divergent' && i))text=text.replace('{"imports":','{"imports";');
      if(mode==='edited' || (mode==='partial edited' && path===retained))text=text.replace('<head>','<heap>');
      files[path]={integrity:tag(text),bytes:Buffer.byteLength(text)};
      originals.set(files[path].integrity,text);
    }
    const startup=current.startup.filter(path=>files[path]).concat(removed).sort();
    const metadata=JSON.stringify({...current,files,startup}),id=tag(metadata),events={};
    originals.set(id,metadata);
    const stored=new Set([manifestKey,...originals.keys(),...current.startup.filter(p=>!pages.includes(p)).map(p=>current.files[p].integrity)]);
    if(retained)stored.add(current.files[retained].integrity);
    if(mode==='partial marker')stored.add(manifestKey+'?offline');
    if(mode==='evicted')stored.delete(files[pages[0]].integrity);
    const headers={'content-type':'text/html; charset=utf-8','content-encoding':'gzip','content-length':'3',etag:'old'};
    if(mode==='charset')headers['content-type']='text/html; charset=utf-16le';
    if(mode==='csp')headers['content-security-policy']="script-src 'self'";
    const assets={
      async match(key){
        if(!originals.has(key) || !stored.has(key))return;
        if(key===id)return new Response(mode==='manifest' || mode==='partial manifest'?'{}':metadata);
        if(mode==='partial read' && key===files[retained].integrity)throw Error('Interrupted sibling read');
        if(mode==='read denied')throw Error('Interrupted title read');
        return new Response(mode==='corrupt'?'damaged':originals.get(key),{headers:mode==='mime'?{'content-type':'text/plain'}:headers});
      },
      async keys(){return Array.from(stored,url=>({url}));},
      async put(key,response){
        assert.ok(!originals.has(key));
        if(quota && key===current.files[pages[0]].integrity)throw Error('No space');
        writes.set(key,response);stored.add(key);
      }
    };
    const self={location:new URL(site+version),registration:{active:{scriptURL:site+hex(id)}},
      addEventListener:(name,fn)=>{events[name]=fn;},clients:{matchAll:async()=>[]},async skipWaiting(){}};
    const state={async match(){},async put(){}};
    runInNewContext(worker,{self,URL,Response,Headers,TextDecoder,TextEncoder,crypto,atob,btoa,assetCache:'assets',cacheAddress:key=>key,
      caches:{open:async name=>name==='assets'?assets:state},
      async readMapResource(path,file){
        if(path==='/map-stream-manifest.json?v='+version)return {json:()=>current};
        assert.equal(file,current.files[path]);
        requests.push(path);stored.add(file.integrity);
      }});
    let done;
    events.install({waitUntil:task=>{done=task;}});await done;
    const reuse=['match','added','multiple','retired','mixed','partial root','partial plate','partial marker'].includes(mode);
    const expected=reuse?[]:quota?[pages[0]]:pages.filter(path=>path!==retained);
    assert.deepEqual(requests.sort(),expected.slice().sort(),mode);
    for(const [i,path] of pages.entries()){
      const response=writes.get(current.files[path].integrity);
      if(path===retained || expected.includes(path)){assert.equal(response,undefined);continue;}
      assert.deepEqual(Buffer.from(await response.arrayBuffer()),source[i]);
      assert.equal(response.headers.get('content-type'),headers['content-type']);
      for(const name of ['etag','content-encoding','content-length'])assert.equal(response.headers.get(name),null);
    }
    assert.ok(writes.has(manifestKey+'?offline'));
  }
});
