import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {currentEdits,editsFor,releaseInputs,manifestEdit} from '../tools/release-edits.mjs';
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
  assert.equal(await releaseEdits(...args),undefined);
  await prepare(root,modified,hints);
  assert.deepEqual(await releaseEdits(...args),hints);
  await writeFile(join(root,'stage.js'),bytes);
  assert.equal(await releaseEdits(root,{'/stage.js':record(bytes)},['/stage.js']),undefined);
  await prepare(root,modified,hints);
  await writeFile(join(prior,'stage.js'),modified);
  await assert.rejects(releaseEdits(...args,prior),/Previous file mismatch/);
  await writeFile(join(prior,'map-stream-version.js'),'invalid');
  await assert.rejects(releaseEdits(...args,prior),/Previous manifest mismatch/);
  await writeFile(join(root,'map-stream-version.js'),'invalid');
  assert.equal(await releaseEdits(...args),undefined);
});
