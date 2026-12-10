import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test from 'node:test';
import {readMapResource} from '../plate/map-storage.js';
import {readNetworkReceipts} from '../plate/network-receipts.js';

const realFetch=globalThis.fetch.bind(globalThis);
const origin='https://example.test';
const body='current release';
const integrity='sha256-'+createHash('sha256').update(body).digest('base64');
const asset={integrity,bytes:Buffer.byteLength(body)};

function network(t,path,replies) {
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    const attempt=calls.length;
    calls.push(new URL(url));
    assert.equal(url.origin,origin);
    assert.equal(url.pathname,path);
    assert.deepEqual(options,{integrity,cache:'no-store',credentials:'same-origin',redirect:'error'});
    assert.ok(attempt<replies.length,'unexpected network request');
    const reply=replies[attempt];
    if(typeof reply==='number')return new Response('missing',{status:reply});
    // The native fetch implementation enforces SRI locally on these bytes.
    return realFetch('data:text/plain,'+encodeURIComponent(reply),options);
  });
  const calls=[];
  return calls;
}
globalThis.location=new URL(origin);

test('correct first response needs one request and one terminal receipt',async t=>{
  const path='/first.js',calls=network(t,path,[body]);
  assert.equal(await (await readMapResource(path,asset)).text(),body);
  assert.equal(calls.length,1);
  assert.ok(calls[0].searchParams.has('asset'));
  assert.equal(calls[0].searchParams.has('retry'),false);
  const rows=(await readNetworkReceipts()).rows.filter(row=>row.resource===path);
  assert.equal(rows.length,1);
  assert.equal(rows[0].outcome,'ok');
  assert.equal(rows[0].responseBytes,asset.bytes);
});

for(const [label,stale] of [['HTTP 404',404],['mismatched digest','stale release']]) {
  test(label+' retries once with identical integrity and independent receipts',async t=>{
    const path=typeof stale==='number'?'/missing.js':'/stale.js';
    const calls=network(t,path,[stale,body]);
    const results=await Promise.all([readMapResource(path,asset),readMapResource(path,asset)]);
    for(const result of results)assert.equal(await result.text(),body);
    assert.equal(calls.length,2);
    assert.equal(calls[0].searchParams.has('retry'),false);
    assert.ok(calls[1].searchParams.get('retry'));
    calls[1].searchParams.delete('retry');
    assert.equal(calls[1].href,calls[0].href);
    const rows=(await readNetworkReceipts()).rows.filter(row=>row.resource===path);
    assert.equal(new Set(rows.map(row=>row.id)).size,2);
    assert.deepEqual(rows.map(row=>row.outcome).sort(),['failed','ok']);
    const failed=rows.find(row=>row.outcome==='failed');
    assert.equal(failed.status,typeof stale==='number'?404:null);
    assert.equal(failed.responseBytes,typeof stale==='number'?7:null);
    assert.equal(rows.find(row=>row.outcome==='ok').responseBytes,asset.bytes);
  });
}

test('a second bad digest still rejects and preserves a versioned manifest key',async t=>{
  const calls=network(t,'/manifest.json',['stale','still stale']);
  await assert.rejects(readMapResource('/manifest.json?v=abc',asset),TypeError);
  assert.equal(calls.length,2);
  assert.equal(calls[1].searchParams.get('v'),'abc');
  assert.equal(calls[1].searchParams.has('asset'),false);
  assert.ok(calls[1].searchParams.get('retry'));
});

test('the HTTP status from a failed retry reaches the caller',async t=>{
  const calls=network(t,'/gone.js',[404,410]);
  await assert.rejects(readMapResource('/gone.js',asset),/Map resource returned 410/);
  assert.equal(calls.length,2);
});
