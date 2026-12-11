import {decodeLocalPhoto} from './local-photo.js';

// This database belongs only to the evidence controls. Admission needs only a
// primary-key lookup, so ordinary scenario entry never reads photograph bytes.
const databaseName = 'max.private-game-copy-evidence';
const storeName = 'photos';

function openDatabase(browser) {
  return new Promise((resolve, reject) => {
    if (!browser.indexedDB) throw new Error('Private photograph storage is unavailable.');
    const request = browser.indexedDB.open(databaseName, 1);
    let blocked = false;
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onblocked = () => {
      blocked = true;
      reject(new Error('Close other game windows and retry private photograph storage.'));
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      if (blocked) request.result.close();
      else resolve(request.result);
    };
  });
}

function gameKey(id) {
  if (typeof id !== 'string' || !id.trim()) throw new Error('Choose a source game.');
  return id;
}

function photoFilename(gameId, type) {
  const title = gameId.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 120);
  const subtype = type.split('/')[1] || '';
  const extension = subtype === 'jpeg' ? 'jpg' : subtype.match(/^[a-z0-9-]+$/i)?.[0] || 'image';
  return 'Game copy - ' + title + '.' + extension;
}

export function createCopyEvidenceStore(browser = globalThis) {
  function changes() {
    try { return new browser.BroadcastChannel(databaseName); }
    catch { return null; }
  }

  // Invalidate only the companion window's display of this game. Send no
  // record or photo over the same-origin channel.
  function changed(gameId) {
    const channel = changes();
    try { channel?.postMessage(gameId); }
    catch { /* A closing window may lose its notification after the database commit. */ }
    finally { channel?.close(); }
  }

  async function transact(mode, operation) {
    const db = await openDatabase(browser);
    try {
      return await new Promise((resolve, reject) => {
        const options = mode === 'readwrite' ? {durability: 'strict'} : undefined;
        const tx = db.transaction(storeName, mode, options);
        const request = operation(tx.objectStore(storeName));
        tx.oncomplete = () => resolve(request.result);
        tx.onabort = () => reject(tx.error || new Error('Private photograph storage was interrupted.'));
      });
    } finally {
      db.close();
    }
  }

  async function reopen(gameId) {
    const key = gameKey(gameId);
    return await transact('readonly', store => store.get(key)) ?? null;
  }

  return {
    watch(gameId, refresh) {
      const channel = changes();
      if (channel) channel.onmessage = event => { if (event.data === gameId) refresh(); };
      return () => channel?.close();
    },
    listGameIds: () => transact('readonly', store => store.getAllKeys()),
    async has(gameId) {
      const key = gameKey(gameId);
      return await transact('readonly', store => store.getKey(key)) !== undefined;
    },
    async save(gameId, photo) {
      if (photo == null) return false;
      const key = gameKey(gameId);
      if (!photo.size || typeof photo.slice !== 'function' ||
          (photo.type && (!photo.type.startsWith('image/') || photo.type.startsWith('image/svg')))) {
        throw new Error('Choose a photograph from the camera or an image file.');
      }
      // Drop the original filename; retain the original bytes and media type.
      const blob = photo.slice(0, photo.size, photo.type);
      try {
        await decodeLocalPhoto(blob, browser);
      } catch {
        throw new Error('The selected photograph could not be opened.');
      }
      // Replace the old Blob in a single write. No separate checkbox can
      // survive an aborted write or a later removal.
      await transact('readwrite', store => store.put(blob, key));
      changed(key);
      return true;
    },
    reopen,
    async exportPhoto(gameId) {
      const blob = await reopen(gameId);
      return blob ? {blob, filename: photoFilename(gameId, blob.type)} : null;
    },
    async remove(gameId) {
      const key = gameKey(gameId);
      await transact('readwrite', store => store.delete(key));
      changed(key);
    }
  };
}
