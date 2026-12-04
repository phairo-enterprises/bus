import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {existsSync} from 'node:fs';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';

const runtime = fileURLToPath(new URL('../local-world/runtime/', import.meta.url));
const binary = path.join(runtime, 'spacetimedb-standalone' + (process.platform === 'win32' ? '.exe' : ''));
const bundle = path.join(runtime, 'world.js');
const prepared = existsSync(binary) && existsSync(bundle);
const required = process.env.GITHUB_WORKFLOW === 'Windows native world verification';

async function availablePort() {
  const guard = createServer();
  guard.listen(0, '127.0.0.1');
  await once(guard, 'listening');
  const {port} = guard.address();
  await new Promise((resolve, reject) => guard.close(error => error ? reject(error) : resolve()));
  return port;
}

async function startNative(t, dir) {
  const port = await availablePort(), address = '127.0.0.1:' + port, origin = 'http://' + address;
  const child = spawn(binary, ['start', '--listen-addr', address, '--data-dir', path.join(dir, 'database'),
    '--jwt-key-dir', dir, '--non-interactive'], {stdio: 'ignore', windowsHide: true});
  let failure;
  const stopped = new Promise(resolve => {
    child.once('error', error => { failure = error; resolve(); });
    child.once('exit', code => { failure = new Error('Isolated SpacetimeDB stopped with code ' + code); resolve(); });
  });
  t.after(async () => {
    child.kill();
    await stopped;
    assert.equal(path.dirname(dir), path.resolve(tmpdir()));
    await rm(dir, {recursive: true, force: true, maxRetries: 5, retryDelay: 250});
  });
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    if (failure) throw failure;
    const response = await fetch(origin + '/v1/identity/public-key', {signal: AbortSignal.timeout(1000)}).catch(() => null);
    if (response) {
      assert.equal(response.ok, true);
      const normalize = key => key.trim().replaceAll('\r\n', '\n');
      const fileKey = await readFile(path.join(dir, 'id_ecdsa.pub'), 'utf8');
      assert.equal(normalize(await response.text()), normalize(fileKey));
      return origin;
    }
    await delay(100);
  }
  throw Error('Isolated SpacetimeDB did not become ready');
}

test('native World prices one committed admission and restricts the sponsor invoice', {
  skip: !prepared && !required && 'requires the prepared standalone binary and World module', timeout: 120000
}, async t => {
  assert.ok(prepared, 'native verification requires local-world/start.ps1 -PrepareOnly');
  const dir = await mkdtemp(path.join(path.resolve(tmpdir()), 'max-cost-native-'));
  const origin = await startNative(t, dir);
  const database = '/v1/database/host-cost-test';
  async function request(endpoint, method, token, body, type) {
    const headers = {};
    if (token) headers.Authorization = 'Bearer ' + token;
    if (type) headers['Content-Type'] = type;
    const response = await fetch(origin + endpoint, {method, headers, body, redirect: 'error', signal: AbortSignal.timeout(20000)});
    if (!response.ok) {
      let detail = await response.text();
      if (token) detail = detail.replaceAll(token, '[redacted]');
      detail = detail.replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[redacted]');
      assert.fail(method + ' ' + endpoint + ' returned ' + response.status + ' ' + detail.slice(0, 500));
    }
    return response.json();
  }
  const owner = await request('/v1/identity', 'POST'), player = await request('/v1/identity', 'POST');
  const publish = await request(database + '?host_type=Js', 'PUT', owner.token, await readFile(bundle), 'application/octet-stream');
  assert.ok(publish.Success?.database_identity);
  const terms = {id: 'native-v1', effectiveFrom: '2000-01-01T00:00:00.000Z', issuer: 'native-host',
    payer: 'native-sponsor', unit: 'test-units', decimals: 0, seatSubunits: '3', seatByteSubunits: '2'};
  async function configure(value) {
    const endpoint = database + '/environment';
    const metadata = await request(endpoint, 'GET', owner.token);
    assert.ok(typeof metadata.module_hash === 'string' && metadata.module_hash.length > 0);
    return request(endpoint + '?' + new URLSearchParams({expected_module_hash: metadata.module_hash}), 'PUT', owner.token,
      JSON.stringify({HOST_COST_TERMS: JSON.stringify(value), HOST_COST_READER: owner.identity}), 'application/json');
  }
  await configure(terms);
  const call = async (name, token, args) => JSON.parse(await request(database + '/call/' + name, 'POST', token,
    JSON.stringify(args), 'application/json'));
  const args = ['Béa', randomUUID(), ''];
  const joined = await call('world_join', player.token, args);
  assert.match(joined.id, /^[0-9a-f]{16}$/);
  const sql = await request(database + '/sql', 'POST', owner.token, 'SELECT body FROM world_seat', 'text/plain');
  assert.equal(sql[0].rows.length, 1);
  const body = sql[0].rows[0][0], bytes = Buffer.byteLength(body, 'utf8');
  assert.ok(bytes > body.length);
  const lookup = [JSON.stringify({eventId: 'admission/' + joined.id})];
  const invoice = (token, query) => call('world_host_cost_invoice', token, query);
  assert.equal((await invoice(player.token, lookup)).status, 403);
  const first = await invoice(owner.token, lookup);
  assert.equal(first.event.payer, terms.payer);
  assert.equal(first.event.seatStateBytes, bytes);
  assert.equal(first.event.subunits, (3n + 2n * BigInt(bytes)).toString());

  await configure({...terms, id: 'native-v2', payer: 'other-sponsor', seatSubunits: '99'});
  assert.equal((await call('world_join', player.token, args)).id, joined.id);
  assert.deepEqual(await invoice(owner.token, lookup), first);
  const account = {month: first.event.month, issuer: terms.issuer, payer: terms.payer, unit: terms.unit, decimals: terms.decimals};
  const statement = await invoice(owner.token, [JSON.stringify(account)]);
  assert.equal(statement.count, '1');
  assert.equal(statement.totalSubunits, first.event.subunits);
});
