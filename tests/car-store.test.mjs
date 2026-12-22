import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import test from 'node:test';
import worker, {CarStore} from '../edge/car-store.mjs';
import {openCarStoreCommands, storeAddress, storeQr} from '../plate/car-store-commands.js';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {shopper} from '../prototypes/car-store-web/shopper.mjs';

function service() {
  const sql = new DatabaseSync(':memory:');
  const storage = {
    sql: {exec(query, ...params) {
      if (query.trim().startsWith('CREATE TABLE')) { sql.exec(query); return; }
      const statement = sql.prepare(query);
      if (query.startsWith('SELECT')) {
        const rows = statement.all(...params).map(row => ({...row}));
        return {toArray: () => rows, one: () => rows[0]};
      }
      statement.run(...params);
    }},
    transactionSync(callback) {
      sql.exec('BEGIN');
      try { const result = callback(); sql.exec('COMMIT'); return result; }
      catch (error) { sql.exec('ROLLBACK'); throw error; }
    }
  };
  const DO = new CarStore({storage});
  return {CAR_STORES: {idFromName: id => id, get: () => DO}, close: () => sql.close()};
}

test('Car Store retains the uploaded bytes, enforces owner access and reserves stock once per accepted request', async () => {
  const env = service();
  try {
    const id = crypto.randomUUID(), token = 'de'.repeat(32);
    const url = 'https://backupstrats.com/api/car-store/' + id;
    async function send(path = '', method = 'GET', body, owner, more = {}) {
      const headers = {...more, ...(body ? {'Content-Type': 'application/json'} : {}), ...(owner ? {Authorization: 'Bearer ' + owner} : {})};
      return worker.fetch(new Request(url + path, {method, headers, body: body && JSON.stringify(body)}), env);
    }
    const photo = Buffer.from([255,216,255,224,0,16,74,70,73,70,255,217]);
    const store = {name: 'Morning motor', description: 'West lot', photo: photo.toString('base64')};
    assert.equal((await send()).status, 404);
    assert.equal((await send('', 'PUT', store, token)).status, 201);
    assert.equal((await send('', 'PUT', store, token)).status, 200);
    assert.equal((await send('', 'PUT', store, '12'.repeat(32))).status, 409);
    assert.deepEqual(await (await send()).json(), {name: store.name, description: store.description, revision: 1, inventory: []});
    assert.deepEqual(Buffer.from(await (await send('/photo')).arrayBuffer()), photo);
    assert.equal((await send('/requests')).status, 403);
    assert.equal((await send('', 'PATCH', {...store, name:'Bad edit'})).status, 403);
    assert.equal((await send('', 'PATCH', {...store, name:'Changed'}, token, {Origin:'https://other.example'})).status, 403);
    assert.equal((await send('', 'PATCH', {...store, name:'Changed', photo:'no photo'}, token)).status, 400);
    assert.equal((await (await send()).json()).name, store.name);
    const edit = {...store, name:'Updated', revision:1};
    assert.equal((await send('', 'PATCH', edit, token)).status, 200);
    assert.equal((await send('', 'PATCH', edit, token)).status, 200);
    assert.equal((await send('', 'PATCH', {...edit, name:'Stale'}, token)).status, 409);
    const item = {id: crypto.randomUUID(), revision: 0, name:'Mirror', available: 1};
    assert.equal((await send('/inventory', 'PUT', item, token)).status, 200);
    const intent = {id: crypto.randomUUID(), kind:'order', item:item.id, units:1, contact:'Bay four', detail:'Saturday'};
    const order = () => send('/requests','POST',intent);
    const attempts = await Promise.all([order(),order()]);
    assert.deepEqual(attempts.map(r=>r.status).sort(), [200,201]);
    assert.equal((await send('/requests','POST',{...intent, id:crypto.randomUUID()})).status, 409);
    assert.equal((await send('/requests','POST',{...intent, contact:'Changed'})).status, 409);
    assert.equal((await send('/requests','POST',{...intent, kind:'pickup', id:crypto.randomUUID()})).status, 201);
    const stock = await (await send()).json();
    assert.equal(stock.inventory[0].available, 0);
    assert.equal((await send('/inventory', 'PUT', {...item,available:4}, token)).status, 409);
    const inbox = await (await send('/requests', 'GET', undefined, token)).json();
    assert.equal(inbox.requests.length, 2);
    assert.equal(inbox.requests[1].contact, intent.contact);
    assert.equal((await send('/complete','POST',{id:intent.id},token)).status, 200);
    const finished = await (await send('/requests','GET',undefined,token)).json();
    assert.ok(finished.requests[1].completed);
    assert.equal(finished.requests[0].kind, 'pickup');
  } finally { env.close(); }
});

test('store QR uses the standalone customer address without owner credentials', () => {
  const id = crypto.randomUUID();
  const url = storeAddress('https://backupstrats.com/plate/', id);
  assert.equal(url, 'https://backupstrats.com/car-store/?store=' + id);
  assert.ok(storeQr(url).getModuleCount() > 0);
  assert.throws(() => storeAddress('https://backupstrats.com', 'unknown'));
});

function memory() {
  const values = new Map();
  return {
    get length() { return values.size; },
    key: i => [...values.keys()][i],
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key)
  };
}

test('React shopper client → Worker → MAX owned store → inbox → completion', async t => {
  const env = service();
  t.after(() => env.close());
  function fixture(name, value) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, {configurable: true, value});
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original);
      else delete globalThis[name];
    });
  }
  const origin = 'https://fixture.invalid';
  const id = crypto.randomUUID();
  const base = '/api/car-store/' + id;
  const ownerKey = 'max.car-store.v1.owner.' + id;
  const token = crypto.getRandomValues(Buffer.alloc(32)).toString('hex');
  const name = 'Fixture garage';
  const send = (path, options) => worker.fetch(new Request(origin + base + path, options), env);
  const seed = (path, body) => send(path, {
    method: 'PUT', headers: {Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'},
    body: JSON.stringify(body)
  });
  assert.equal((await seed('', {name, description: 'Fixture only', photo: '/9j/2Q=='})).status, 201);
  assert.equal((await seed('/inventory', {
    id: crypto.randomUUID(), name: 'Test wheel', available: 3, revision: 0
  })).status, 200);
  const owners = memory(), session = memory();
  fixture('localStorage', owners);
  fixture('sessionStorage', session);
  let lose = '/requests', mismatch = false;
  const attempts = [];
  let completions = 0;
  fixture('fetch', async (url, options) => {
    assert.ok(url === base || url.startsWith(base + '/'));
    const path = url.slice(base.length);
    if (options.method === 'POST' && path === '/requests') {
      assert.equal(new Headers(options.headers).has('Authorization'), false);
      attempts.push(options.body);
    }
    if (path === '/complete') completions++;
    const response = await send(path, options);
    if (options.method === 'POST' && path === lose && response.ok) {
      lose = null;
      throw new Error('Fixture dropped the reply after commit.');
    }
    if (mismatch && path === '/requests' && options.method === 'POST') {
      mismatch = false;
      return Response.json({received: crypto.randomUUID()});
    }
    return response;
  });

  // Use MAX's real feature controller. Only the DOM nodes and physical deck are fixtures.
  const doc = {createElement: () => ({
    style: {}, children: [], append(child) { this.children.push(child); },
    get childElementCount() { return this.children.length; }, remove() {}, setAttribute() {}
  })};
  fixture('document', doc);
  fixture('location', {origin});
  let page;
  const deck = {
    get pageId() { return page?.id; },
    openPage(next) { page?.onClose(); page = next; },
    openApps() { page?.onClose(); page = null; }
  };
  const messages = [];
  const toast = message => messages.push(message);
  const keyboard = createFeatureKeyboard({ownerDocument: doc, append() {}}, () => deck, toast);
  const open = store => openCarStoreCommands({...keyboard.begin('Car Store'), toast}, store);
  const command = key => page.items.find(row => row.id === key);
  const press = key => {
    const row = command(key);
    assert.ok(row && !row.disabled, 'Missing action ' + key + ' on ' + page.id);
    return row.run();
  };
  const detail = (reference, status) => {
    assert.equal(page.id, 'car-store-request-detail');
    assert.equal(page.content.children[0].textContent, 'Reference · ' + reference);
    assert.equal(page.content.children.at(-1).textContent, status);
  };
  assert.equal(shopper('../other'), null);
  owners.setItem(ownerKey, '{');
  await open();
  assert.equal(command(id), undefined);
  await open(id);
  assert.equal(command('inbox'), undefined);
  owners.setItem(ownerKey, JSON.stringify({name, token}));
  await open();
  await press(id);
  const fields = new FormData();
  fields.set('contact', 'Fixture');
  fields.set('detail', 'Test bay');
  fields.set('units', '2');
  await press('share');
  const address = page.content.children[1].textContent;
  assert.equal(address, origin + '/car-store/?store=' + id);
  await page.back();
  const client = shopper(new URL(address).searchParams.get('store'));
  const [item] = (await client.catalog()).inventory;
  assert.equal((await fetch(client.photo, {})).headers.get('Content-Type'), 'image/jpeg');
  await assert.rejects(client.submit(item, fields), /dropped/);
  const retry = shopper(id);
  const pending = retry.pending();
  assert.equal((await retry.catalog()).inventory[0].available, 1);
  await assert.rejects(retry.submit(null, fields), /Pending request changed/);
  const order = await retry.submit(null, new FormData(), pending.id);
  assert.equal(order, pending.id);
  assert.equal(attempts[0], attempts[1]);
  assert.equal(retry.pending(), null);
  assert.equal((await retry.catalog()).inventory[0].available, 1);
  await assert.rejects(retry.submit(item, fields), {status: 409});
  assert.equal(retry.pending(), null);
  mismatch = true;
  await assert.rejects(retry.submit(null, fields), /Unconfirmed receipt/);
  const pickup = await retry.submit(null, fields, retry.pending().id);
  assert.equal(attempts.at(-1), attempts.at(-2));
  assert.notEqual(order, pickup);
  t.diagnostic('Order ' + order + ' reserved 3 → 1. Identical retry kept 1. Pickup ' + pickup);
  assert.equal((await send('/requests')).status, 403);
  assert.equal((await send('/complete', {method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({id: order})})).status, 403);

  await press('inbox');
  await press('refresh');
  assert.deepEqual(page.items.map(row => row.id), ['refresh', pickup, order]);
  await press(order);
  detail(order, 'Received');
  lose = '/complete';
  await press('complete');
  assert.match(messages.pop(), /dropped/);
  const snapshot = async () => (await (await send('/requests', {
    headers: {Authorization: 'Bearer ' + token}
  })).json()).requests;
  const stamp = (await snapshot())[1].completed;
  assert.ok(stamp);
  await press('complete');
  assert.equal((await snapshot())[1].completed, stamp);
  await press(order);
  detail(order, 'Completed');
  assert.equal(command('complete'), undefined);
  await page.back();
  await press(pickup);
  detail(pickup, 'Received');
  t.diagnostic('MAX matched both IDs. Order Received → Completed, second completion preserved timestamp. Pickup Received.');

  owners.removeItem(ownerKey);
  await press('complete');
  assert.equal(completions, 2);
  assert.equal(page.id, 'car-store-home');
  assert.equal(command(id), undefined);
  assert.match(messages.pop(), /Owner access/);
  assert.equal((await snapshot())[0].completed, null);

  owners.setItem(ownerKey, JSON.stringify({name, token}));
  for (let i = 0; i < 19; i++) await retry.submit(null, fields);
  await open();
  await press(id);
  await press('inbox');
  await press('older');
  await press(order);
  detail(order, 'Completed');
  await page.back();
  await press('refresh');
  assert.ok(command('older'));
  assert.equal(command(order), undefined);
  const newest = JSON.parse(attempts.at(-1)).id;
  await press(newest);
  const finishing = press('complete');
  deck.openApps();
  await finishing;
  assert.equal(page, null, 'late completion must not reopen a closed MAX command page');
  assert.ok((await snapshot())[0].completed);
  session.setItem('car-store.web.pending.' + id, '{');
  const attemptCount = attempts.length;
  await assert.rejects(retry.submit(null, fields), /Cannot read/);
  assert.equal(attempts.length, attemptCount);
  Object.defineProperty(owners, 'length', {get() { throw new Error('Fixture storage blocked'); }});
  await open();
  assert.equal(page.id, 'car-store-unavailable');
  assert.equal(command(id), undefined);
  assert.deepEqual(messages, []);
  t.diagnostic('Missing ownership blocked completion. Older found the original order. Refresh restored newest page.');
});
