import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const read=file=>readFileSync(new URL('..'+file,import.meta.url));
const digest=(bytes,encoding)=>createHash('sha256').update(bytes).digest(encoding);

test('worker dependency addresses preserve page and Node module identities',()=>{
  const {files,startup}=JSON.parse(read('/map-stream-manifest.json'));
  const page=JSON.parse(read('/index.html').toString().match(/id="release-imports">([\s\S]*?)<\/script>/)[1]).imports;
  const seen=new Set();
  function walk(file){
    const source=read(file).toString();
    const original=source.replace(/\bfrom ['"]([^'"]+)['"]/g,(line,spec)=>{
      const url=new URL(spec,'https://example.test'+file);
      const path=url.pathname,bytes=read(path);
      const entry=file==='/map-stream-worker.js';
      assert.equal(url.search,'?asset='+digest(bytes,entry?'base64url':'hex'),path);
      assert.equal(files[path].integrity,'sha256-'+digest(bytes,'base64'));
      assert.equal(files[path].bytes,bytes.length);
      if(path.startsWith('/plate/worker/')){
        assert.ok(!startup.includes(path));
        assert.equal(page[path],undefined);
      }
      if(!seen.has(path)){seen.add(path);walk(path);}
      return line.replace(spec,'./'+path.split('/').pop());
    });
    if(file.startsWith('/plate/worker/')){
      const shared=file.replace('/plate/worker/','/plate/');
      const provenance='// Generated from '+shared+' by tools/build-map-stream.mjs. Edit the source module.\n';
      assert.equal(original,provenance+read(shared).toString().replaceAll('\r\n','\n'));
      assert.equal(page[shared],shared+'?asset='+digest(read(shared),'hex'));
    }
  }
  walk('/map-stream-worker.js');
  for(const path of ['/plate/worker/map-storage.js','/plate/worker/network-receipts.js',
    '/plate/network-tariff.js','/plate/play-budget.js'])assert.ok(seen.has(path),path);
});

test('both title paths verify the classic renderer before worker control',()=>{
  const {files,startup}=JSON.parse(read('/map-stream-manifest.json'));
  for(const path of ['/index.html','/plate/index.html']){
    const html=read(path).toString();
    const scripts=[...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/g)];
    for(const name of ['/vendor/three-r128.min.js',...(path==='/index.html'?['/main.js']:[])]){
      const bytes=read(name),integrity='sha256-'+digest(bytes,'base64');
      const tags=scripts.filter(([,url])=>url.split('?')[0]===name);
      assert.equal(tags.length,1,path+' '+name);
      const [[tag,url]]=tags;
      assert.equal(url,name+'?asset='+digest(bytes,'hex'));
      assert.deepEqual([...tag.matchAll(/\bintegrity="([^"]*)"/g)].map(hit=>hit[1]),[integrity]);
      assert.doesNotMatch(tag,/\s(?:async|defer|crossorigin|type)(?=[\s=>])/);
      assert.equal(files[name].integrity,integrity);
      assert.ok(startup.includes(name));
    }
  }
});
