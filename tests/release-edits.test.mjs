import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {currentEdits,editsFor,releaseInputs,manifestEdit,selectRelease} from '../tools/release-edits.mjs';
const releaseEdits=async(...args)=>(await releaseInputs(...args)).updates;

const tag=data=>'sha256-'+createHash('sha256').update(data).digest('base64');
const record=data=>({integrity:tag(data),bytes:data.length});
const worker=(await readFile(new URL('../map-stream-worker.js',import.meta.url),'utf8')).replace(/^import [^\n]*\n/,'');
const site='https://example.test/map-stream-worker.js';
const bytes=Buffer.from(Array.from({length:1000},(_,i)=>'export const a'+i+'="🌀'+i+'";\n').join(''));
const modified=Buffer.concat([Buffer.from('// 星\n'),bytes.subarray(0,773),Buffer.from('abc'),bytes.subarray(778,20500),bytes.subarray(20630)]);
const recipe=editsFor(bytes,modified);

// Exercise the actual installation handler. An ordinary verified fetch is
// the only fallback. The previous key must survive every failure.
async function install({before=bytes,after=modified,edit=recipe,source=before,fail,headers={},url='/stage.js',mime='text/javascript'}={}){
  const events={},reads=[],current=record(after);
  const store=new Map([[tag(before),new Response(source,{headers:{'content-type':mime,etag:'old','content-encoding':'gzip',...headers}})]]);
  const self={location:new URL(site),registration:{active:{scriptURL:site+'?release='+'8'.repeat(64)}},
    clients:{matchAll:async()=>[]},addEventListener(name,handler){events[name]=handler;}};
  const cache={
    async keys(){return Array.from(store.keys(),url=>({url}));},
    async match(key){
      if(key===tag(before) && fail==='read')throw Error('refused read');
      return store.get(key)?.clone();
    },
    async put(key,response){
      if(key===current.integrity && fail==='write')throw Error('refused write');
      store.set(key,response);
    }
  };
  let active=0;
  self.skipWaiting=async()=>{active++;};
  runInNewContext(worker,{self,URL,Request,Response,Headers,crypto,atob,btoa,assetCache:'assets',cacheAddress:x=>x,
    caches:{open:async name=>name==='assets'?cache:{match:async()=>null,put:async()=>{}}},
    async readMapResource(path,file){
      if(file.releaseManifest){
        const response=Response.json({files:{[url]:current},startup:[url],updates:{[url]:edit}});
        store.set(file.integrity,response.clone());return response;
      }
      assert.equal(path,url);assert.equal(file.integrity,current.integrity);
      reads.push(path);
      const body=new Response(after);
      store.set(current.integrity,body.clone());return body;
    }
  });
  let ready;events.install({waitUntil:p=>{ready=p;}});await ready;
  assert.equal(active,1);
  const result=store.get(current.integrity);
  assert.deepEqual(Buffer.from(await result.arrayBuffer()),after);
  assert.deepEqual(Buffer.from(await store.get(tag(before)).arrayBuffer()),source);
  return {reads,headers:result.headers};
}

test('a matching previous body supplies edits at sorted byte offsets, including multibyte content',async()=>{
  assert.deepEqual(currentEdits(recipe,modified),recipe);
  assert.ok(recipe.edits.length>=3);
  for(const [url,mime] of [['/stage.js','text/javascript'],['/stage.mjs','application/javascript; charset="UTF-8"'],
    ['/sheet.css','text/css; charset=utf-8']]){
    const result=await install({url,mime});
    assert.deepEqual(result.reads,[]);
    assert.equal(result.headers.get('content-type'),mime);
    for(const h of ['etag','content-encoding'])assert.equal(result.headers.get(h),null);
  }
});

test('a stale source, incompatible headers or invalid edit requests the original release resource',async()=>{
  const tampered=Buffer.from(bytes);tampered[0]^=1;
  for(const options of [{source:tampered},{fail:'read'},{fail:'write'},{mime:'text/javascript; charset=utf-16le'},
    {mime:'application/javascript; foo=1'}, {mime:'text/html'}, {url:'/stage.css',mime:'text/css;charset=latin1'},
    {headers:{'content-security-policy':"default-src 'none'"}},{headers:{'content-range':'bytes 0-1/3'}},
    {headers:{'content-disposition':'attachment'}},{url:'/data.json'},
    ...[{from:tag(modified)},{bytes:bytes.length-1},{edits:[...recipe.edits].reverse()},
      {edits:[[1,-1,'']]},{edits:[[0,bytes.length+1,'']]},{edits:[['0',1,'']]},
      {edits:[[1,1.5,'']]},{edits:[[0,1,'!!']]},{edits:[[0,0,'']]},{edits:[[0,0,'ff']]},
      {edits:Array(97).fill([0,0,'QQ=='])},{edits:[[0,0,'a'.repeat(8196)]]},
      {edits:[[0,0,'QQ=='],...recipe.edits.slice(1)]},
      {edits:recipe.edits.map(([p,n,v],i)=>[p,n,i?v:Buffer.alloc(Buffer.from(v,'base64').length).toString('base64')])}
    ].map(changes=>({edit:{...recipe,...changes}}))]){
    const {reads}=await install(options);
    assert.deepEqual(reads,[options.url??'/stage.js']);
  }
});

test('no-op, oversized and invalid instructions cannot enter the next release',()=>{
  assert.equal(editsFor(bytes,bytes),undefined);
  assert.equal(editsFor(bytes,Buffer.alloc(3*1024*1024)),undefined);
  assert.equal(editsFor(bytes,Buffer.alloc(bytes.length,123)),undefined);
  for(const changes of [{edits:[]},{bytes:1},{from:'bad'},{edits:[...recipe.edits].reverse()},
    {edits:[[0,0,'YQ==']]},{edits:[[0,0,'']]},{edits:[[0,0,{}]]},{edits:[[0,-1,'']]}])
    assert.equal(currentEdits({...recipe,...changes},modified),undefined);
  const inserted=Buffer.concat([bytes,Buffer.from('extra')]),hint=editsFor(bytes,inserted);
  assert.deepEqual(currentEdits(hint,inserted),hint);
  assert.equal(currentEdits({...hint,from:tag(modified)},inserted),undefined);
});

test('a reversible manifest edit proves the prior bytes from a clean archive',()=>{
  const change=manifestEdit(bytes,modified);
  assert.equal(change.from,tag(bytes));
  assert.equal(change.bytes,bytes.length);
  assert.equal(change.target,modified.length);
  assert.ok(change.undo);
  assert.deepEqual(manifestEdit(undefined,modified,JSON.parse(JSON.stringify(change))),change);
  assert.equal(manifestEdit(bytes,bytes),null);
  assert.equal(manifestEdit(bytes,modified.subarray(0,1024)),null);
  assert.equal(manifestEdit(bytes,Buffer.alloc(2097153)),null);
  assert.equal(manifestEdit(bytes,bytes.subarray(0,15000)),null);
  const wrong=Buffer.from(change.undo,'base64');
  wrong[0]^=1;
  for(const patch of [
    {target:change.target-1},{from:tag(Buffer.from('other'))},{undo:undefined},{undo:'!'},
    {undo:wrong.toString('base64')},{undo:change.undo.slice(4)},{undo:'a'.repeat(8200)},
    {edits:[...change.edits].reverse()},{bytes:change.bytes-1}
  ])assert.equal(manifestEdit(undefined,modified,{...change,...patch}),null);
  const stale=Buffer.from(modified);
  stale[900]^=1;
  assert.equal(manifestEdit(undefined,stale,change),null);
  const longer=Buffer.concat([bytes,Buffer.from('tail')]);
  const insert=manifestEdit(bytes,longer);
  assert.equal(insert.undo,'');
  assert.deepEqual(manifestEdit(undefined,longer,insert),insert);
});

test('an archive retains valid hints without build history and drops stale targets',async t=>{
  const {mkdtemp,writeFile,rm}=await import('node:fs/promises');
  const {tmpdir}=await import('node:os');
  const {join,resolve,dirname}=await import('node:path');
  const parent=resolve(tmpdir());
  const temp=async()=>{
    const dir=await mkdtemp(join(parent,'max-edits-'));
    assert.equal(dirname(dir),parent);
    t.after(()=>rm(dir,{recursive:true,force:true}));
    return dir;
  };
  const prior=await temp(),root=await temp();
  async function prepare(dir,data,updates){
    const files={'/stage.js':record(data)},startup=Object.keys(files);
    const raw=JSON.stringify({files,startup,updates})+'\n';
    await writeFile(join(dir,'stage.js'),data);
    await writeFile(join(dir,'map-stream-manifest.json'),raw);
    await writeFile(join(dir,'map-stream-version.js'),'export const integrity='+JSON.stringify(tag(raw))+';\n');
    return [root,files,startup];
  }
  await prepare(prior,bytes);
  const args=await prepare(root,modified);
  const hints=await releaseEdits(...args,prior);
  assert.deepEqual(hints,{'/stage.js':recipe});
  assert.deepEqual((await releaseInputs(...args,prior)).defer,{url:'/stage.js',body:modified});
  assert.equal(await releaseEdits(...args),undefined);
  await prepare(root,modified,hints);
  assert.deepEqual(await releaseEdits(...args),hints);
  assert.equal((await releaseInputs(...args)).defer,undefined);
  assert.equal((await releaseInputs(...args,root)).defer,undefined);
  await writeFile(join(root,'stage.js'),bytes);
  assert.equal(await releaseEdits(root,{'/stage.js':record(bytes)},['/stage.js']),undefined);
  await prepare(root,modified,hints);
  await writeFile(join(prior,'stage.js'),modified);
  await assert.rejects(releaseEdits(...args,prior),/Previous file mismatch/);
  await writeFile(join(prior,'map-stream-version.js'),'invalid');
  await assert.rejects(releaseEdits(...args,prior),/Previous manifest mismatch/);
  await writeFile(join(root,'map-stream-version.js'),'invalid');
  assert.equal(await releaseEdits(...args),undefined);

  // Retain compact metadata without reading a historical release.
  const short=bytes.subarray(0,7200),edited=Buffer.concat([short,Buffer.from('changed')]);
  await prepare(prior,short);
  const compact=await prepare(root,edited);
  const selected=await releaseEdits(...compact,prior);
  assert.deepEqual(selected,{'/stage.js':editsFor(short,edited)});
  await prepare(root,edited,selected);
  assert.deepEqual(await releaseEdits(...compact),selected);
  assert.deepEqual((await releaseInputs(...compact,prior)).extra.changed.map(row=>row.url),['/stage.js']);
  assert.deepEqual((await releaseInputs(...compact,root)).extra.changed,[]);
  await writeFile(join(prior,'stage.js'),short.subarray(0,-1));
  await assert.rejects(releaseEdits(...compact,prior),/Previous file mismatch/);

  // A high-density short row must not consume space reserved for older,
  // larger candidates. Exclude source files outside the old startup set.
  const oldFiles={},newFiles={},large=[],small=[];
  for(let i=0;i<16;i++){
    const full=i<10,path='/asset-'+i+'.js';
    const source=Buffer.alloc(full?16000:9000,65),target=Buffer.from(source);
    target.fill(66,0,full?500:1);
    oldFiles[path]=record(source);newFiles[path]=record(target);(full?large:small).push(path);
    await writeFile(join(prior,path),source);await writeFile(join(root,path),target);
  }
  const old=JSON.stringify({files:oldFiles,startup:[...large,...small.slice(1)]})+'\n';
  await writeFile(join(prior,'map-stream-manifest.json'),old);
  await writeFile(join(prior,'map-stream-version.js'),'export const integrity='+JSON.stringify(tag(old))+';\n');
  const regular=await releaseEdits(root,newFiles,large,prior);
  const combined=await releaseInputs(root,newFiles,[...small,...large],prior);
  assert.deepEqual(combined.extra.standard,regular);
  assert.equal(combined.defer.url,Object.keys(regular).at(-1));
  assert.equal(Object.keys(regular).length,large.length);
  assert.ok(!combined.updates[small[0]] && combined.updates[small[1]]);
  assert.ok(Object.keys(combined.updates).length<large.length+small.length-1);
  assert.ok(Buffer.byteLength(JSON.stringify({updates:combined.updates}))<=8192);
});

// Compact rows have the same complete source and destination checks. The
// manifest repair path retains its independent 12 KiB lower bound.
test('only verified short startup scripts and styles bypass a full request',async()=>{
  const before=bytes.subarray(0,5800),after=Buffer.concat([before,Buffer.from('\n// refreshed\n')]);
  const edit=editsFor(before,after);
  for(const [url,mime] of [['/stage.js','text/javascript'],['/stage.mjs','application/javascript'],['/style.css','text/css']]){
    const fixture={before,after,edit,url,mime};
    assert.deepEqual((await install(fixture)).reads,[]);
    for(const change of [{source:before.subarray(0,-1)},{mime:'application/octet-stream'},
      {edit:{...edit,from:tag(after)}},{headers:{'content-range':'bytes 0-1/2'}},{fail:'read'},{fail:'write'}]){
      assert.deepEqual((await install({...fixture,...change})).reads,[url]);
    }
  }
  const tiny=after.subarray(0,3071);
  assert.deepEqual((await install({before,after:tiny,edit:editsFor(before,tiny)})).reads,['/stage.js']);
  assert.equal(manifestEdit(before,after),null);
});

test('short edits cannot trigger another full manifest or increase delivery cost',()=>{
  const standard={worker:'a',marker:'m',change:{},manifest:'standard'};
  const expanded={worker:'a',marker:'m',change:{},manifest:'extra'};
  const inputs={priorBytes:Buffer.from('prior'),updates:{},extra:{bytes:1024,gzip:36}};
  const render=rows=>rows?expanded:standard;
  assert.equal(selectRelease(inputs,render),expanded);
  expanded.change=null;
  assert.equal(selectRelease(inputs,render),standard);
  expanded.change={};expanded.worker='x'.repeat(2048);
  assert.equal(selectRelease(inputs,render),standard);
  expanded.worker=bytes.subarray(0,900).toString();
  assert.equal(selectRelease(inputs,render),standard);
  assert.equal(selectRelease({...inputs,priorBytes:Buffer.from('extra')},render),expanded);
});

test('a reversible manifest trims only the lowest density changed short rows in at most four tries',()=>{
  const standard={'/large.js':{}},updates={...standard,'/carried.css':{}};
  const changed=Array.from({length:6},(_,i)=>({url:'/short-'+i+'.js',bytes:4000,gzip:100}));
  for(const row of changed)updates[row.url]={};
  const inputs={priorBytes:Buffer.from('prior'),updates,extra:{standard,changed,bytes:24000,gzip:600}};
  const calls=[];
  function choose(limit,worker='b'){
    calls.length=0;
    return selectRelease(inputs,rows=>{
      const keys=Object.keys(rows);
      calls.push(keys);
      return {keys,worker:rows===standard?'a':worker,marker:'m',manifest:'current',
        change:keys.length<=limit?{}:null};
    }).keys;
  }
  const all=Object.keys(updates),base=Object.keys(standard);
  assert.deepEqual(choose(6),all.slice(0,-2));
  assert.deepEqual(calls,[all,base,all.slice(0,-1),all.slice(0,-2)]);
  assert.deepEqual(choose(3),base);
  assert.equal(calls.length,6);
  // Two remaining edits can save only 8,000 raw bytes and 200 compressed.
  assert.deepEqual(choose(4,'x'.repeat(8100)),base);
  assert.deepEqual(choose(4,Buffer.from(Array.from({length:240},(_,i)=>i))),base);
  assert.deepEqual(choose(8),all);
  assert.equal(calls.length,2);
  assert.deepEqual(Object.keys(updates),all);
});

test('nearby short edits retain the unchanged middle and archived larger spans still replay',async()=>{
  for(const length of [3072,12287,12288]){
    const body=fill=>Buffer.concat([Buffer.alloc(length-64,46),Buffer.alloc(16,fill),
      Buffer.alloc(32,45),Buffer.alloc(16,fill)]);
    const before=body(65),after=body(66);
    const archived={from:tag(before),bytes:length,edits:[[length-64,64,after.subarray(-64).toString('base64')]]};
    assert.deepEqual(currentEdits(archived,after),archived);
    const edit=editsFor(before,after);
    if(length<12288){
      assert.deepEqual(edit.edits.map(([at,n])=>[at,n]),[[length-64,16],[length-16,16]]);
      assert.ok(JSON.stringify(edit).length<JSON.stringify(archived).length);
    }else assert.deepEqual(edit,archived);
    assert.deepEqual(currentEdits(edit,after),edit);
    for(const hint of [archived,edit]){
      assert.deepEqual((await install({before,after,edit:hint})).reads,[]);
      assert.deepEqual((await install({before,after,edit:hint,source:before.subarray(1)})).reads,['/stage.js']);
    }
  }
});

test('one full script can recover a reversible manifest only for a cheaper verified update',()=>{
  const standard={'/first.js':{},'/last.js':{}},updates={...standard,'/kept.css':{}};
  const defer={url:'/last.js',body:Buffer.alloc(13000,65)};
  const extra={standard,bytes:0,gzip:0,changed:[]};
  const inputs={priorBytes:Buffer.from('prior'),updates,defer,extra};
  const ordinary={worker:'a',marker:'m',manifest:'x'.repeat(50000),change:null};
  const expanded={...ordinary,manifest:ordinary.manifest+'kept'};
  const repair={worker:'b',marker:'m',manifest:'new',change:{}};
  const seen=[];
  const choose=(trial,source=inputs)=>{
    seen.length=0;
    return selectRelease(source,rows=>{
      seen.push(rows);
      return rows===updates?expanded:rows===standard?ordinary:trial;
    });
  };
  assert.equal(choose(repair),repair);
  assert.deepEqual(seen,[updates,standard,{'/first.js':{},'/kept.css':{}}]);
  assert.deepEqual(Object.keys(updates),['/first.js','/last.js','/kept.css']);
  assert.equal(choose({...repair,change:null}),ordinary);
  for(const body of [Buffer.alloc(60000),bytes.subarray(0,13000)]){
    assert.equal(choose(repair,{...inputs,defer:{...defer,body}}),ordinary);
  }
  assert.equal(choose(repair,{...inputs,extra:{...extra,changed:[{url:'/kept.css'}]}}),ordinary);
  assert.equal(seen.length,2);
  ordinary.change={};
  assert.equal(choose(repair),ordinary);
  assert.equal(seen.length,2);
  const single={updates:{'/last.js':{}},defer};
  assert.equal(selectRelease(single,rows=>rows===undefined?repair:expanded),repair);
});

test('an oversized list can retain printable spans through a clean build and ordinary worker checks',()=>{
  const edge=Buffer.alloc(52000,46);
  const body=value=>Buffer.concat([edge,Buffer.from(value),edge]);
  const before=body('B'.repeat(2400));
  const inserted='C'.repeat(4400)+' "$$ $& $1 $\' `\"\\';
  const after=body(inserted);
  const edit=manifestEdit(before,after,null,true);
  assert.equal(edit.ascii,1);
  assert.equal(edit.edits[0][2],inserted);
  assert.equal(edit.undo,'B'.repeat(2400));
  assert.ok(Buffer.byteLength(JSON.stringify(edit))<=8192);
  assert.equal(manifestEdit(before,after),null);
  assert.equal(manifestEdit(undefined,after,edit),null);
  assert.deepEqual(manifestEdit(undefined,after,edit,true),edit);
  assert.deepEqual(manifestEdit(after,after,edit,true),edit);
  const unpack=runInNewContext(worker+'\nmanifestProof',{URL,btoa,self:{location:new URL(site),addEventListener(){}}});
  const base=editsFor(before,after),decoded={...base,target:after.length,undo:before.subarray(edge.length,-edge.length).toString('base64')};
  assert.deepEqual(JSON.parse(JSON.stringify(unpack(edit))),decoded);
  assert.equal(unpack(decoded),decoded);
  assert.equal(unpack(null),null);
  const smaller=body('short');
  assert.deepEqual(manifestEdit(before,smaller,null,true),manifestEdit(before,smaller));
  for(const text of ['\n','\r','\0','\x7f','é','☀','-import-source.js','-export-entry.mjs']){
    assert.equal(manifestEdit(before,body(inserted+text),null,true),null);
    assert.equal(manifestEdit(body('B'.repeat(2400)+text),after,null,true),null);
  }
  assert.equal(manifestEdit(body('B'.repeat(300)),body('A'.repeat(6145)),null,true),null);
  assert.equal(manifestEdit(body('B'.repeat(6145)),body('A'.repeat(300)),null,true),null);
  assert.equal(manifestEdit(before,body('A'.repeat(5900)),null,true),null);
  for(const changes of [{ascii:2},{ascii:null},{undo:null},{undo:edit.undo.slice(1)},
    {undo:'\x00'+edit.undo.slice(1)},{undo:'Z'.repeat(6145)},{target:edit.target-3},
    {edits:null},{edits:[null]},{edits:[[0,0]]},{edits:[[0,0,42]]},
    {edits:[[0,0,'A'.repeat(6145)]]},{edits:Array(97).fill([0,0,'a'])}]){
    const bad={...edit,...changes};
    assert.equal(manifestEdit(undefined,after,bad,true),null);
    assert.equal(unpack(bad),null);
  }
  assert.equal(manifestEdit(undefined,after,{...edit,undo:'Z'+edit.undo.slice(1)},true),null);
  assert.equal(manifestEdit(undefined,body(inserted+'!'),edit,true),null);
});
