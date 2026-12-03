import assert from 'node:assert/strict';
import test from 'node:test';
import {acceptsChunk, localPair} from '../plate/comma-trail-panel.js';

test('only the paired local Wi-Fi page and its exact opening window can post a run', () => {
  const pair = '12ab'.repeat(8), opener = {}, origin = 'http://192.168.44.12:12783';
  const fragment = address => '#'+new URLSearchParams({source:address,pair});
  const link = localPair(fragment(origin), opener);
  assert.deepEqual(link, {pair,origin,opener});
  const event = {origin,source:opener,data:{pair,type:'wf.comma.chunk'}};
  assert.equal(acceptsChunk(link,event), true);
  for (const invalid of [{...event,source:{}},{...event,origin:'https://backupstrats.com'},
    {...event,data:{pair,type:'wf.comma.ready'}},{...event,data:{type:'wf.comma.chunk'}}])
    assert.equal(acceptsChunk(link,invalid), false);
  assert.equal(localPair(fragment(origin),null), null);
  for (const address of ['http://example.com:12783','http://8.8.8.8:12783','http://127.0.0.1:12783',
    'http://172.32.0.1:12783','http://192.168.44.12:80','http://user@192.168.44.12:12783',
    'http://192.168.44.12:12783/path','null']) assert.equal(localPair(fragment(address),opener), null);
});
