const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const root = '/api/car-store/';
const maxPhotoBytes = 320 * 1024;

function response(data, status = 200) {
  return Response.json(data, {status, headers: {'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'}});
}

function reject(message, status = 400) {
  throw Object.assign(new Error(message), {status});
}

function field(value, label, max) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) {
    reject(label + ' must contain 1–' + max + ' characters.');
  }
  return value.trim();
}

function quantity(value, minimum) {
  if (!Number.isSafeInteger(value) || value < minimum || value > 99999) reject('Enter a valid whole quantity.');
  return value;
}

function identifier(value) {
  if (typeof value !== 'string' || !uuid.test(value)) reject('Invalid record identifier.');
  return value;
}

function photoBytes(value) {
  if (typeof value !== 'string' || value.length > Math.ceil(maxPhotoBytes / 3) * 4) reject('Photo is too large.');
  let bytes;
  try { bytes = Uint8Array.from(atob(value), c => c.charCodeAt(0)); }
  catch { reject('Invalid photo encoding.'); }
  if (bytes.length < 4 || bytes.length > maxPhotoBytes || bytes[0] !== 255 || bytes[1] !== 216 ||
      bytes.at(-2) !== 255 || bytes.at(-1) !== 217) reject('A JPEG photo is required.');
  return bytes.buffer;
}

async function packet(request, limit) {
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') reject('Send JSON.', 415);
  const reader = request.body?.getReader();
  if (!reader) reject('Missing request.');
  let size = 0;
  const chunks = [];
  for (;;) {
    const {done, value} = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) { await reader.cancel(); reject('Request is too large.', 413); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  try {
    const data = JSON.parse(new TextDecoder().decode(bytes));
    if (data && typeof data === 'object' && !Array.isArray(data)) return data;
  } catch { /* Malformed or missing JSON. */ }
  reject('Invalid request.');
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith(root)) return response({error: 'Unknown store route.'}, 404);
    const [id] = url.pathname.slice(root.length).split('/');
    if (!uuid.test(id)) return response({error: 'Invalid store address.'}, 404);
    if ((request.headers.has('Origin') && request.headers.get('Origin') !== url.origin) ||
        (request.method !== 'GET' && request.headers.get('Sec-Fetch-Site') === 'cross-site')) {
      return response({error: 'Store requests must use the store origin.'}, 403);
    }
    return env.CAR_STORES.get(env.CAR_STORES.idFromName(id)).fetch(request);
  }
};

export class CarStore {
  constructor(state) {
    this.storage = state.storage;
    this.sql = state.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS store (id INTEGER PRIMARY KEY, owner TEXT, name TEXT, description TEXT, photo BLOB);
      CREATE TABLE IF NOT EXISTS store_revision (id INTEGER PRIMARY KEY, revision INTEGER);
      CREATE TABLE IF NOT EXISTS inventory (id TEXT PRIMARY KEY, name TEXT, available INTEGER, revision INTEGER);
      CREATE TABLE IF NOT EXISTS inbox (id TEXT PRIMARY KEY, kind TEXT, item TEXT, itemName TEXT, units INTEGER,
        contact TEXT, detail TEXT, created INTEGER, completed INTEGER);`);
  }

  async fetch(request) {
    try {
      const url = new URL(request.url);
      const [, ...segments] = url.pathname.slice(root.length).split('/');
      const path = segments.join('/');
      const method = request.method;
      const credential = request.headers.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
      const hash = credential ? await crypto.subtle.digest('SHA-256', new TextEncoder().encode(credential)) : null;
      const owner = hash ? Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('') : null;
      const data = ['PUT', 'PATCH', 'POST'].includes(method) ? await packet(request,
        path === '' ? Math.ceil(maxPhotoBytes / 3) * 4 + 2000 : 6000) : {};
      return this.storage.transactionSync(() => this.handle(path, method, data, owner, url));
    } catch (error) {
      if (error.status) return response({error: error.message}, error.status);
      throw error;
    }
  }

  handle(path, method, data, owner, url) {
    const sql = this.sql;
    const [store] = sql.exec('SELECT name,description,owner,COALESCE((SELECT revision FROM store_revision WHERE id=1),1) AS revision FROM store WHERE id=1').toArray();
    const owned = Boolean(owner && owner === store?.owner);
    if (!path && method === 'PUT') {
      if (!owner) reject('An owner credential is required.', 401);
      if (store && !owned) reject('Store address is already in use.', 409);
      if (!store) {
        sql.exec('INSERT INTO store VALUES (1,?,?,?,?)', owner, field(data.name, 'Store name', 80),
          field(data.description, 'Store details', 500), photoBytes(data.photo));
      }
      return response({published: true}, store ? 200 : 201);
    }
    if (!store) reject('Store has not been published.', 404);
    if (!path && method === 'GET') {
      const inventory = sql.exec('SELECT * FROM inventory ORDER BY name,id').toArray();
      return response({name: store.name, description: store.description, revision: store.revision, inventory});
    }
    if (path === 'photo' && method === 'GET') {
      return new Response(sql.exec('SELECT photo FROM store WHERE id=1').one().photo, {
        headers: {'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store'}
      });
    }
    if (path === 'requests' && method === 'POST') return this.accept(data);
    if (!owned) reject('Owner access is required.', 403);
    if (!path && method === 'PATCH') {
      const name = field(data.name, 'Store name', 80), description = field(data.description, 'Store details', 500);
      const photo = data.photo !== undefined ? photoBytes(data.photo) : null;
      if (store.name === name && store.description === description &&
          (!photo || sql.exec('SELECT id FROM store WHERE id=1 AND photo=?', photo).toArray().length)) return response({saved: true});
      if (data.revision !== store.revision) reject('Store changed. Reopen the store before editing.', 409);
      sql.exec('UPDATE store SET name=?,description=? WHERE id=1', name, description);
      if (photo) sql.exec('UPDATE store SET photo=? WHERE id=1', photo);
      sql.exec('INSERT OR REPLACE INTO store_revision VALUES (1,?)', store.revision + 1);
      return response({saved: true});
    }
    if (path === 'inventory' && method === 'PUT') {
      const id = identifier(data.id), name = field(data.name, 'Item name', 80), available = quantity(data.available, 0);
      const [before] = sql.exec('SELECT * FROM inventory WHERE id=?', id).toArray();
      if (before && before.name === name && before.available === available) return response(before);
      if ((before?.revision ?? 0) !== data.revision) reject('Inventory changed. Reopen the item to edit current stock.', 409);
      if (!before && sql.exec('SELECT COUNT(*) AS total FROM inventory').one().total >= 60) reject('Store holds up to 60 items.');
      sql.exec('INSERT OR REPLACE INTO inventory VALUES (?,?,?,?)', id, name, available, data.revision + 1);
      return response({saved: true});
    }
    if (path === 'requests' && method === 'GET') {
      const cursor = Number(url.searchParams.get('before') || Number.MAX_SAFE_INTEGER);
      if (!Number.isSafeInteger(cursor) || cursor < 1) reject('Invalid inbox page.');
      const rows = sql.exec('SELECT rowid AS cursor,* FROM inbox WHERE rowid<? ORDER BY rowid DESC LIMIT 20', cursor).toArray();
      return response({requests: rows, before: rows.length === 20 ? rows.at(-1).cursor : null});
    }
    if (path === 'complete' && method === 'POST') {
      const id = identifier(data.id);
      if (!sql.exec('SELECT id FROM inbox WHERE id=?', id).toArray().length) reject('Unknown request.', 404);
      sql.exec('UPDATE inbox SET completed=COALESCE(completed,?) WHERE id=?', Date.now(), id);
      return response({completed: true});
    }
    reject('Unknown store operation.', 404);
  }

  accept(data) {
    const id = identifier(data.id);
    const kind = data.kind;
    if (kind !== 'order' && kind !== 'pickup') reject('Choose an order or pickup.');
    const contact = field(data.contact, 'Contact', 160);
    const detail = field(data.detail, 'Request details', 500);
    const item = kind === 'order' ? identifier(data.item) : '';
    const units = kind === 'order' ? quantity(data.units, 1) : 0;
    const [previous] = this.sql.exec('SELECT * FROM inbox WHERE id=?', id).toArray();
    if (previous) {
      if (previous.kind !== kind || previous.item !== item || previous.units !== units ||
          previous.contact !== contact || previous.detail !== detail) reject('Request identifier is already in use.', 409);
      return response({received: id});
    }
    let itemName = '';
    if (kind === 'order') {
      const [stock] = this.sql.exec('SELECT * FROM inventory WHERE id=?', item).toArray();
      if (!stock || stock.available < units) reject('Insufficient stock. Refresh the store for current availability.', 409);
      itemName = stock.name;
      this.sql.exec('UPDATE inventory SET available=available-?,revision=revision+1 WHERE id=?', units, item);
    }
    this.sql.exec('INSERT INTO inbox VALUES (?,?,?,?,?,?,?,?,NULL)', id, kind, item, itemName, units, contact, detail, Date.now());
    return response({received: id}, 201);
  }
}
