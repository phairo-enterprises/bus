import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createServer} from 'node:http';
import test from 'node:test';
import {setImmediate as settle} from 'node:timers/promises';
import {createLocalDemoHandler} from '../local-world/demo-api.mjs';

const website = 'https://backupstrats.com';
const engine = 'http://127.0.0.1:3180';
const database = engine + '/v1/database/backup-strats-world';
const identity = 'a'.repeat(64);
const token = 'fixture.' + Buffer.from(JSON.stringify({hex_identity:identity})).toString('base64url') + '.signature';
const credentials = {identity, token};
const read = JSON.stringify(['0', '']);

async function fixture(t, upstream, records = new Map()) {
  const writes = [], calls = [];
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => {
    server.close(resolve);
    server.closeAllConnections();
  }));
  const game = 'http://127.0.0.1:' + server.address().port;
  const options = {
    game, server:engine, base:database,
    async readRecord(name, missing) { return records.has(name) ? records.get(name) : missing; },
    async writeRecord(name, value) { writes.push(name); records.set(name, structuredClone(value)); },
    async fetchLocal(url, init) {
      const call = {url, method:init.method, authorization:new Headers(init.headers).get('authorization'),
        args:init.body && JSON.parse(init.body)};
      calls.push(call);
      return upstream(call);
    },
  };
  let handler = createLocalDemoHandler(options);
  server.on('request', (req, res) => handler(req, res));
  async function request(origin, body = read, init = {}) {
    const headers = {'Content-Type':'application/json', ...init.headers};
    if (origin) headers.Origin = origin;
    const response = await fetch(game + '/api/local-demo', {method:'POST', body, ...init, headers});
    const text = await response.text();
    assert.ok(!JSON.stringify([...response.headers]).includes(token) && !text.includes(token),
      'The native demo bearer must remain inside the launcher');
    return {status:response.status, headers:response.headers, value:text && JSON.parse(text)};
  }
  return {game, server, request, records, writes, calls, restart() { handler = createLocalDemoHandler(options); }};
}

test('both title origins share one persisted demo identity and recover the winning checkpoint', async t => {
  let checkpoint = '', revision = '0';
  const bothReading = Promise.withResolvers();
  const api = await fixture(t, async call => {
    if (call.url === engine + '/v1/identity') {
      await bothReading.promise;
      await settle();
      return Response.json(credentials);
    }
    const [expected, proposed] = call.args;
    const conflict = Boolean(proposed) && expected !== revision;
    if (proposed && !conflict) {
      checkpoint = proposed;
      revision = String(Number(revision) + 1);
    }
    // Native procedures return an encoded receipt. Extra upstream fields must
    // never be copied to a browser response.
    return Response.json(JSON.stringify({checkpoint, revision, conflict, token}));
  });
  let reads = 0;
  api.server.on('request', req => req.once('end', () => {
    if (++reads === 2) bothReading.resolve();
  }));
  const [local, publicTitle] = await Promise.all([api.request(api.game), api.request(website)]);
  for (const [result, origin] of [[local, api.game], [publicTitle, website]]) {
    assert.equal(result.status, 200);
    assert.equal(result.headers.get('access-control-allow-origin'), origin);
    assert.deepEqual(result.value, {revision:'0', checkpoint:''});
  }

  const saved = '{"room":"courtyard","tick":57}';
  const updated = await api.request(website, JSON.stringify(['0', saved]));
  assert.equal(updated.status, 200);
  assert.deepEqual(updated.value, {revision:'1', checkpoint:saved});
  api.restart();
  const restored = await api.request(api.game);
  assert.deepEqual(restored.value, updated.value);
  const stale = await api.request(website, JSON.stringify(['0', '{"tick":12}']));
  assert.equal(stale.status, 200);
  assert.deepEqual(stale.value, {...updated.value, conflict:true});

  assert.deepEqual(api.writes, ['demo-identity.json']);
  assert.deepEqual(api.records.get('demo-identity.json'), credentials);
  assert.deepEqual(api.calls.map(call => call.url), [
    engine + '/v1/identity', ...Array(5).fill(database + '/call/world_local_demo'),
  ], 'One identity mint and five checkpoint calls, with no player seat operations');
  assert.equal(api.calls[0].authorization, null);
  assert.ok(api.calls.every(call => call.method === 'POST'));
  assert.ok(api.calls.slice(1).every(call => call.authorization === 'Bearer ' + token));
});

test('preflight and rejected browser requests never reach SpacetimeDB', async t => {
  const api = await fixture(t, () => { throw new Error('unexpected upstream request'); });
  const preflight = await api.request(website, undefined, {method:'OPTIONS', body:undefined, headers:{
    'Access-Control-Request-Method':'POST', 'Access-Control-Request-Headers':'content-type',
    'Access-Control-Request-Private-Network':'true',
  }});
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), website);
  assert.equal(preflight.headers.get('access-control-allow-private-network'), 'true');
  for (const origin of [undefined, 'https://example.org']) {
    const denied = await api.request(origin);
    assert.equal(denied.status, 403);
    assert.equal(denied.headers.get('access-control-allow-origin'), null);
  }
  assert.equal((await api.request(api.game, undefined, {method:'GET', body:undefined})).status, 405);
  assert.equal((await api.request(api.game, read, {headers:{'Content-Type':'text/plain'}})).status, 415);
  for (const malformed of ['{', '{}', '["0"]', '[0,""]']) {
    assert.equal((await api.request(api.game, malformed)).status, 400);
  }
  assert.deepEqual(api.calls, []);
  assert.deepEqual(api.writes, []);
});

test('a malformed persisted identity cannot acquire a replacement or a player seat', async t => {
  const records = new Map();
  const api = await fixture(t, () => { throw new Error('unexpected upstream request'); }, records);
  for (const invalid of [null, {identity, token:'incomplete'}, {identity:'b'.repeat(64), token}]) {
    records.set('demo-identity.json', invalid);
    api.restart();
    const result = await api.request(api.game);
    assert.equal(result.status, 503);
    assert.equal(records.get('demo-identity.json'), invalid);
  }
  assert.deepEqual(api.calls, []);
  assert.deepEqual(api.writes, []);
});

test('a declined persisted bearer stays private and is never silently replaced', async t => {
  const api = await fixture(t, () => new Response('Declined Bearer ' + token, {status:401}),
    new Map([['demo-identity.json', credentials]]));
  const result = await api.request(website);
  assert.equal(result.status, 401);
  assert.deepEqual(api.calls.map(call => call.url), [database + '/call/world_local_demo']);
  assert.deepEqual(api.writes, []);
});
