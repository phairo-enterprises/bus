import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import test from 'node:test';
import worker, {CarStore} from '../edge/car-store.mjs';
import {storeAddress, storeQr} from '../plate/car-store-commands.js';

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
