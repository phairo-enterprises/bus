import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';

const source=async path=>(await readFile(new URL('../'+path,import.meta.url),'utf8')).replace(/^import .+$/m,'');
const worker=(await source('map-stream-worker.js')).replace(/^const manifestChange=.+;$/m,'const manifestChange=null;');
const storage=(await source('plate/map-storage.js')).replace(/^export /gm,'');
const origin='https://example.test',hash=b=>createHash('sha256').update(b).digest('hex');
const tag=b=>'sha256-'+Buffer.from(hash(b),'hex').toString('base64');
const key=b=>origin+'/.plate-content/'+encodeURIComponent(tag(b));
function release(body){
  const title='<script src="/stage.js?asset='+hash(body)+'"></script>';
  const sources={'/index.html':title,'/map-bootstrap.js':'boot','/stage.js':body};
  const files=Object.fromEntries(Object.entries(sources).map(([k,v])=>[k,{integrity:tag(v),bytes:v.length}]));
  const raw=JSON.stringify({files,startup:Object.keys(files)})+'\n',id=hash(raw);
  return {id,body,title,raw,sources,scriptURL:origin+'/map-stream-worker.js?release='+id};
}
const before=release('prior'),after=release('current'),other=release('unrelated');

async function install(previous,current=after,history=''){
  const assets=new Map(),pins=new Map(),chunks=new Map(),network=[];
  const marker=key(current.raw)+'?offline',state=origin+'/.plate-documents/'+current.id;
  for(const rel of [previous,current].filter(Boolean)){
    for(const b of [rel.raw,...Object.values(rel.sources)])assets.set(key(b),b);
  }
  if(previous)assets.set(key(previous.raw)+'?offline','complete');
  if(history){
    for(const body of [other.raw,...Object.values(other.sources)])assets.set(key(body),body);
    assets.set(key(other.raw)+'?offline','complete');
    if(history==='bad')pins.set(origin+'/.plate-documents/'+previous.id,'{');
    if(history==='valid')pins.set(origin+'/.plate-documents/'+previous.id,
      JSON.stringify({previous:other.id,clients:{open:other.id}}));
  }
  const cache=data=>({
    async keys(){return Array.from(data.keys(),url=>({url}));},
    async match(k){k=k.url||k;if(data.has(k))return new Response(data.get(k));},
    async put(k,r){data.set(k,await r.text());},
    async delete(k){return data.delete(k.url||k);}
  });
  const caches={open:async name=>cache(name==='plate-map-assets-v1'?assets:name==='plate-map-chunks-v1'?chunks:pins)};
  const registration={active:previous},windows=[{id:'open',url:origin+'/',type:'window'}];
  let activated=false;
  function start(){
    const events={},location=new URL(current.scriptURL);
    const self={location,registration,async skipWaiting(){activated=true;},addEventListener(k,v){events[k]=v;},
      clients:{matchAll:async()=>windows,async claim(){}}};
    const script=worker.replace(/^const version=.+;$/m,'const version="'+current.id+'";');
    runInNewContext(storage+'\n'+script,{self,location,caches,crypto,atob,btoa,Headers,Request,Response,
      URL,TextDecoder,TextEncoder,TransformStream,recordNetworkReceipt(){},async fetch(url){network.push(url.href);throw Error('offline');}});
    return (name,payload={})=>{
      let done;
      events[name]({...payload,waitUntil:p=>{done=p;},respondWith:p=>{done=p;}});
      return done;
    };
  }
  await start()('install');
  if(activated || !previous)registration.active=current;
  return {assets,pins,marker,backup:key(current.raw)+'?documents',state,network,start,windows,get activated(){return activated;}};
}

for(const history of ['valid','bad','missing']){
  test('a lost legacy pin cannot reassign an earlier open tab: '+history,async()=>{
    const r=await install(before,after,history);
    if(history==='valid'){
      assert.equal(r.activated,true);
      // Lose the preceding worker's pins before activation. The installed
      // snapshot preserves the earlier tab and also admits a newly opened one.
      r.pins.delete(origin+'/.plate-documents/'+before.id);
      r.windows.push({id:'joined',type:'window',url:origin+'/'});
      await r.start()('activate');
      assert.deepEqual(JSON.parse(r.pins.get(r.state)).clients,{open:other.id,joined:before.id});
    }else{
      assert.equal(r.activated,false);
      assert.equal(r.pins.has(r.state),false);
      const boot={id:'boot',url:origin+'/',type:'window'};
      r.windows.push(boot);
      const ready=async()=>{
        let value;
        await r.start()('message',{data:'map-stream:activate-at-boot',source:boot,ports:[{postMessage:v=>{value=v;}}]});
        return value;
      };
      assert.equal(await ready(),false);
      assert.equal(r.activated,false);
      r.windows.shift();
      assert.equal(await ready(),true);
      assert.equal(r.activated,true);
    }
    for(const rel of [other,before,after]){
      assert.equal(r.assets.get(key(rel.raw)),rel.raw);
      assert.equal(r.assets.get(key(rel.body)),rel.body);
    }
    assert.deepEqual(r.network,[]);
  });
}

for(const mode of ['first','healthy','legacy with pins','missing','corrupt','legacy','wrong release','bad checksum','damaged backup','both absent']){
  test('restart between install and activation: '+mode,async()=>{
    const first=mode==='first',r=await install(first?null:before);
    const {assets,pins,marker,backup,state,start}=r;
    if(!first){
      assert.equal(JSON.parse(pins.get(state)).clients.open,before.id);
      if(!['healthy','legacy with pins'].includes(mode))pins.delete(state);
      if(mode==='corrupt')pins.set(state,'{');
      assert.equal(assets.get(marker),'complete');
      if(mode.startsWith('legacy') || mode==='both absent')assets.delete(backup);
      if(mode==='both absent')assets.delete(marker);
      if(mode==='bad checksum'){
        const original=assets.get(backup),changed=original.replaceAll(before.id,other.id);
        assert.notEqual(changed,original);
        assets.set(backup,changed);
      }
      if(mode==='damaged backup')assets.set(backup,assets.get(backup).slice(0,-1));
      if(mode==='wrong release'){
        const foreign=await install(other,release('different'));
        assets.set(backup,foreign.assets.get(foreign.backup));
      }
    }
    await start()('activate');
    const event=start();
    const ask=async id=>{
      let value;
      await event('message',{data:'map-stream:document-release',source:{id},ports:[{postMessage:v=>{value=v;}}]});
      return value;
    };
    const stage=async(id,rel)=>(await event('fetch',{clientId:id,request:new Request(origin+'/stage.js?asset='+hash(rel.body))})).text();
    if(first){
      await event('message',{data:'map-stream:prepare-offline',source:{id:'open'}});
      assert.equal(assets.get(marker),'complete');
      assert.equal(assets.has(backup),false);
      assert.equal(await ask('open'),after.id);
    }else{
      assert.equal(assets.get(key(before.raw)),before.raw);
      assert.equal(assets.get(key(before.body)),before.body);
      if(['healthy','legacy with pins','missing','corrupt'].includes(mode)){
        assert.equal(await ask('open'),before.id);
        assert.equal(await stage('open',before),before.body);
      }else assert.ok([after.id,null].includes(await ask('open')));
    }
    const request=new Request(origin+'/');
    Object.defineProperties(request,{mode:{value:'navigate'},destination:{value:'document'}});
    const page=await event('fetch',{request,clientId:'open',resultingClientId:'new'});
    assert.equal(await page.text(),after.title);
    assert.equal(await ask('new'),after.id);
    assert.equal(await stage('new',after),after.body);
    // A changed query alone cannot switch the new document to a retained body.
    if(!first)assert.notEqual(await stage('new',before),before.body);
    assert.deepEqual(r.network,[]);
  });
}