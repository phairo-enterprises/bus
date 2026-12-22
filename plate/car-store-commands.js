import qrcode from '../vendor/qrcode-generator.mjs';
import {chooseLocalPhoto, decodeLocalPhoto} from './local-photo.js';

const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const prefix = 'max.car-store.v1.';

export function storeAddress(origin, id) {
  if (!idPattern.test(id)) throw new Error('Invalid store address.');
  const url = new URL('/car-store/', origin);
  url.searchParams.set('store', id);
  return url.href;
}

export function storeQr(address) {
  const qr = qrcode(0, 'M');
  qr.addData(address, 'Byte');
  qr.make();
  return qr;
}

async function api(id, path = '', method = 'GET', data, token) {
  const headers = {};
  if (data) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = 'Bearer ' + token;
  const url = '/api/car-store/' + id + path;
  const result = await fetch(url, {method, headers, cache: 'no-store', redirect: 'error',
    body: data ? JSON.stringify(data) : undefined, signal: AbortSignal.timeout(25000)});
  if (!result.headers.get('Content-Type')?.includes('application/json')) throw new Error('Car Store service is unavailable.');
  const body = await result.json();
  if (!result.ok) throw new Error(body.error || 'Store request failed.');
  return body;
}

function ownedStores() {
  const stores = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith(prefix + 'owner.')) {
      const id = key.slice((prefix + 'owner.').length);
      const owner = idPattern.test(id) && existingOwner(id);
      if (owner && typeof owner.name === 'string') stores.push({id, name: owner.name});
    }
  }
  return stores;
}

function ownerRecord(id) {
  try { return JSON.parse(localStorage.getItem(prefix + 'owner.' + id) || 'null'); }
  catch { return null; }
}

function existingOwner(id) {
  const owner = ownerRecord(id);
  return typeof owner?.token === 'string' && /^[a-f0-9]{64}$/.test(owner.token) ? owner : null;
}

function saveOwner(id, value) {
  localStorage.setItem(prefix + 'owner.' + id, JSON.stringify(value));
}

async function savedPhotoMatches(id, photo) {
  const result = await fetch('/api/car-store/' + id + '/photo', {cache: 'no-store', redirect: 'error',
    signal: AbortSignal.timeout(25000)});
  if (!result.ok || result.headers.get('Content-Type') !== 'image/jpeg') throw new Error('Store photo retrieval failed.');
  const bytes = new Uint8Array(await result.arrayBuffer());
  if (!bytes.length) throw new Error('Store photo is empty.');
  if (!photo) return true;
  const expected = atob(photo);
  return bytes.length === expected.length && bytes.every((value, index) => value === expected.charCodeAt(index));
}

async function cameraPhoto(file) {
  if (!file || file.size > 32 * 1024 * 1024) throw new Error('Choose a photo under 32 MB.');
  const image = await decodeLocalPhoto(file);
  const scale = Math.min(1, 1280 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d');
  context.fillStyle = 'white';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  for (const quality of [.84, .65, .45, .3]) {
    const data = canvas.toDataURL('image/jpeg', quality).split(',')[1];
    if (data && data.length <= Math.ceil(320 * 1024 / 3) * 4) return data;
  }
  throw new Error('Choose a smaller photo.');
}

function preview(src, alt, width) {
  const img = document.createElement('img');
  img.src = src;
  img.alt = alt;
  img.width = width;
  Object.assign(img.style, {maxWidth: '100%', maxHeight: '25vh', objectFit: 'contain', display: 'block'});
  return img;
}

function content(...elements) {
  const area = document.createElement('div');
  for (const element of elements) if (element) area.append(element);
  return area;
}

function line(text) {
  const p = document.createElement('p');
  p.textContent = text;
  return p;
}

export function openCarStoreCommands(ctx, storeId = null) {
  let view = 0;
  const action = (id, label, run, disabled = false) => ({id, label, disabled, run: async () => {
    try { await run(); } catch (error) { ctx.toast(error.message || 'Car Store request failed.'); }
  }});
  const page = (id, title, items, back, details = {}) => {
    ctx.show({id: 'car-store-' + id, title, items, back, ...details, onClose: () => { view++; }});
  };
  const edit = (label, value, max, accept, back) => ctx.edit(label, String(value ?? ''), async text => {
    try {
      const trimmed = text.trim();
      if (!trimmed || trimmed.length > max) throw new Error('Enter 1–' + max + ' characters.');
      await accept(trimmed);
    } catch (error) { ctx.toast(error.message); }
  }, back);
  const units = (value, min) => {
    if (!/^\d{1,5}$/.test(value) || Number(value) < min) throw new Error('Enter a whole quantity from ' + min + ' to 99999.');
    return Number(value);
  };

  function home() {
    let stores, draft;
    try {
      stores = ownedStores();
      draft = JSON.parse(localStorage.getItem(prefix + 'draft') || 'null');
    } catch {
      page('unavailable', 'Car Store', [action('retry', 'Retry', home)], ctx.back,
        {description: 'Store records are unavailable in this browser.'});
      return;
    }
    const actions = [
      action('new', draft ? 'Continue store draft' : 'Create store', () => compose(draft || {})),
      action('address', 'Open store address', () => edit('Store link or ID', '', 300, value => {
        const id = idPattern.test(value) ? value : new URL(value).searchParams.get('store');
        if (!idPattern.test(id)) throw new Error('Enter a store link or store ID.');
        return visit(id);
      }, home))
    ];
    const published = stores.filter(store => store.name);
    paged('home', 'Car Store', actions, published.map(store =>
      action(store.id, store.name, () => visit(store.id))), ctx.back);
  }

  function paged(id, title, actions, rows, back, details = {}, offset = 0) {
    const next = amount => () => paged(id, title, actions, rows, back, details, offset + amount);
    const items = [...actions, ...rows.slice(offset, offset + 5)];
    if (offset) items.push(action('previous', 'Previous', next(-5)));
    if (offset + 5 < rows.length) items.push(action('next', 'Next', next(5)));
    page(id, title, items, back, details);
  }

  function selectPhoto(camera, ready) {
    chooseLocalPhoto({camera: camera ? 'environment' : undefined, onPhoto: async file => {
      try { ready(await cameraPhoto(file)); } catch (error) { ctx.toast(error.message); }
    }});
  }

  function compose(draft, existingId = null) {
    const back = existingId ? () => visit(existingId) : home;
    function change(key, value) {
      draft[key] = value;
      if (!existingId) localStorage.setItem(prefix + 'draft', JSON.stringify(draft));
      compose(draft, existingId);
    }
    const repaint = () => compose(draft, existingId);
    const source = draft.photo ? 'data:image/jpeg;base64,' + draft.photo :
      existingId ? '/api/car-store/' + existingId + '/photo' : null;
    const items = [
      action('capture', 'Take photo', () => selectPhoto(true, photo => change('photo', photo))),
      action('upload', 'Choose photo', () => selectPhoto(false, photo => change('photo', photo))),
      action('name', 'Store name', () => edit('Store name', draft.name, 80, text => change('name', text), repaint)),
      action('description', 'Store details', () => edit('Store details', draft.description, 500, text => change('description', text), repaint)),
      action('publish', existingId ? 'Save store' : 'Publish store', () => publish(draft, existingId), !(source && draft.name && draft.description))
    ];
    page('compose', existingId ? 'Edit store' : 'Create store', items, back, {
      content: content(source && preview(source, 'Selected store photo', 260), line(draft.name || ''), line(draft.description || ''))
    });
  }

  async function publish(draft, existingId) {
    const started = view;
    const id = existingId || draft.id || crypto.randomUUID();
    if (!existingId) {
      draft.id = id;
      localStorage.setItem(prefix + 'draft', JSON.stringify(draft));
    }
    let owner = ownerRecord(id);
    if (!owner) {
      const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
      owner = {token};
      saveOwner(id, owner);
    }
    const input = {name: draft.name, description: draft.description, revision: draft.revision, ...(draft.photo ? {photo: draft.photo} : {})};
    await api(id, '', existingId ? 'PATCH' : 'PUT', input, owner.token);
    let saved = await api(id);
    let matches = saved.name === input.name && saved.description === input.description && await savedPhotoMatches(id, draft.photo);
    // A timed-out first publication may already exist. Reconcile the draft only
    // while that first published revision is still current.
    if (!existingId && !matches) {
      await api(id, '', 'PATCH', {...input, revision: 1}, owner.token);
      saved = await api(id);
      matches = saved.name === input.name && saved.description === input.description && await savedPhotoMatches(id, draft.photo);
    }
    if (!matches) throw new Error('Published photo or details changed. Reopen the store to review.');
    saveOwner(id, {token: owner.token, name: saved.name});
    if (!existingId) localStorage.removeItem(prefix + 'draft');
    if (view === started) {
      await visit(id, saved);
      ctx.toast(existingId ? 'Store saved.' : 'Store published.');
    }
  }

  async function visit(id, cached) {
    const started = view;
    const store = cached || await api(id);
    if (view !== started) return;
    const owner = existingOwner(id);
    const reload = () => visit(id);
    const actions = [
      action('share', 'Store link and QR', () => share(id, reload)),
      action('pickup', 'Request pickup', () => request(id, null, null, reload)),
      action('refresh', 'Refresh store', reload)
    ];
    if (owner) actions.push(
      action('edit', 'Edit store', () => compose({name: store.name, description: store.description, revision: store.revision}, id)),
      action('stock', 'Manage inventory', () => stockMenu(id, store.inventory, reload)),
      action('inbox', 'Owner inbox', () => inbox(id, reload))
    );
    const items = store.inventory.map(item => action(item.id, item.name + ' · ' + item.available,
      () => request(id, item, null, reload), item.available === 0 && !pendingRequest(id, item)));
    paged('visit', store.name, actions, items, home, {content: content(
      preview('/api/car-store/' + id + '/photo', store.name + ' photo', 260), line(store.description))});
  }

  function share(id, back) {
    const address = storeAddress(location.origin, id);
    const qr = storeQr(address);
    const img = preview(qr.createDataURL(5, 20), 'QR code for ' + address, 200);
    img.style.imageRendering = 'pixelated';
    const items = [action('copy', 'Copy link', async () => { await navigator.clipboard.writeText(address); ctx.toast('Store link copied.'); })];
    if (navigator.share) items.push(action('share-link', 'Share link', () => navigator.share({url: address})));
    page('share', 'Store link and QR', items, back, {content: content(img, line(address))});
  }

  function stockMenu(id, inventory, back) {
    const menu = () => stockMenu(id, inventory, back);
    const rows = inventory.map(item => action(item.id, item.name + ' · ' + item.available, () => stock(id, {...item}, menu)));
    paged('stock', 'Manage inventory', [action('new-item', 'Add item', () => stock(id, {id: crypto.randomUUID(), revision: 0}, menu))], rows, back);
  }

  function stock(id, draft, back) {
    const repaint = () => stock(id, draft, back);
    const items = [
      action('name', 'Item name', () => edit('Item name', draft.name, 80, text => { draft.name = text; repaint(); }, repaint)),
      action('count', 'Available quantity', () => edit('Available quantity', draft.available, 5, text => { draft.available = units(text, 0); repaint(); }, repaint)),
      action('save', 'Save inventory', async () => {
        await api(id, '/inventory', 'PUT', draft, ownerRecord(id).token);
        await visit(id);
      }, !draft.name || draft.available === undefined)
    ];
    page('item', draft.name || 'New inventory item', items, back, {description: 'Available quantity · ' + (draft.available ?? '—')});
  }

  function requestKey(id, item) {
    return prefix + 'request.' + id + '.' + (item?.id || 'pickup');
  }

  function pendingRequest(id, item) {
    try { return JSON.parse(sessionStorage.getItem(requestKey(id, item)) || 'null'); }
    catch { return null; }
  }

  function request(id, item, draft, back) {
    draft ??= pendingRequest(id, item) || {};
    draft.id ??= crypto.randomUUID();
    const repaint = () => request(id, item, draft, back);
    const items = [];
    if (item) items.push(action('units', 'Quantity', () => edit('Quantity', draft.units ?? 1, 5, text => {
      draft.units = units(text, 1); repaint();
    }, repaint)));
    items.push(
      action('contact', 'Contact', () => edit('Contact for the store owner', draft.contact, 160, text => { draft.contact = text; repaint(); }, repaint)),
      action('detail', item ? 'Order notes' : 'Pickup details', () => edit(item ? 'Order notes' : 'Pickup location and time',
        draft.detail, 500, text => { draft.detail = text; repaint(); }, repaint)),
      action('send', item ? 'Place order' : 'Send pickup', async () => {
        const started = view;
        sessionStorage.setItem(requestKey(id, item), JSON.stringify(draft));
        const result = await api(id, '/requests', 'POST', {id: draft.id, kind: item ? 'order' : 'pickup',
          item: item?.id, units: draft.units ?? 1, contact: draft.contact, detail: draft.detail || 'Order for ' + item.name});
        sessionStorage.removeItem(requestKey(id, item));
        if (view !== started) return;
        page('received', item ? 'Order received' : 'Pickup received', [action('store', 'Open store', back)], back, {
          description: 'Owner inbox reference · ' + result.received
        });
      }, !draft.contact || (!item && !draft.detail))
    );
    const summary = [item && item.name + ' × ' + (draft.units ?? 1), draft.contact, draft.detail].filter(Boolean).join(' · ');
    page('request', item ? 'Order ' + item.name : 'Pickup request', items, back, {description: summary});
  }

  async function inbox(id, back, before) {
    const started = view;
    const path = '/requests' + (before ? '?before=' + before : '');
    const token = existingOwner(id)?.token;
    const denied = () => {
      home();
      ctx.toast('Owner access is required.');
    };
    if (!token) return denied();
    const list = await api(id, path, 'GET', undefined, token);
    if (view !== started) return;
    if (existingOwner(id)?.token !== token) return denied();
    const reload = () => inbox(id, back, before);
    const rows = list.requests.map(row => action(row.id, (row.completed ? 'Done · ' : '') +
      (row.kind === 'order' ? row.itemName + ' × ' + row.units : 'Pickup') + ' · ' + row.contact, () => {
        if (existingOwner(id)?.token !== token) return denied();
        const items = row.completed ? [] : [action('complete', 'Mark complete', async () => {
          if (existingOwner(id)?.token !== token) return denied();
          const current = ctx.currentVisit();
          const result = await api(id, '/complete', 'POST', {id: row.id}, token);
          if (!current()) return;
          if (result.completed !== true) throw new Error('Completion unconfirmed. Refresh the inbox.');
          await reload();
        })];
        page('request-detail', row.kind === 'order' ? 'Order details' : 'Pickup details', items, reload, {
          content: content(line('Reference · ' + row.id),
            line(row.itemName ? row.itemName + ' × ' + row.units : 'Pickup request'), line(row.contact), line(row.detail),
            line(new Date(row.created).toLocaleString()), line(row.completed ? 'Completed' : 'Received'))
        });
      }));
    const actions = [action('refresh', 'Refresh inbox', () => inbox(id, back))];
    if (list.before) actions.push(action('older', 'Older requests', () => inbox(id, back, list.before)));
    paged('inbox', 'Owner inbox', actions, rows, back, {description: rows.length ? '' : 'No requests received.'});
  }

  if (storeId && idPattern.test(storeId)) {
    page('opening', 'Opening store', [action('reload', 'Reload store', () => visit(storeId))], home);
    return visit(storeId).catch(error => {
      page('unavailable', 'Store unavailable', [action('retry', 'Retry', () => visit(storeId))], home, {description: error.message});
    });
  }
  home();
}
