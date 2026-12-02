// An invoice and a receipt can arrive on different devices in either order.
import {addTextMeRecord} from './textme-records.js';

const stores = new WeakMap();
export function textMeStore(browser = window) {
  if (stores.has(browser)) return stores.get(browser);
  let opening, memory = [];

  function open() {
    if (!opening) opening = new Promise(resolve => {
      let request;
      try { request = browser.indexedDB.open('textme-documents', 1); }
      catch { resolve(null); return; }
      request.onupgradeneeded = () => request.result.createObjectStore('documents', {keyPath:'id'});
      request.onerror = request.onblocked = () => resolve(null);
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); opening = null; };
        resolve(db);
      };
    });
    return opening;
  }

  function all(db) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction('documents', 'readonly');
      const request = tx.objectStore('documents').getAll();
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error || Error('The document history could not be read.'));
    });
  }

  function append(db, record) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction('documents', 'readwrite');
      const documents = tx.objectStore('documents'), request = documents.get(record.id);
      let added = false, failure;
      request.onsuccess = () => {
        try {
          const existing = request.result ? [request.result] : [];
          const next = addTextMeRecord(existing, record);
          if (next.length > existing.length) { documents.add(next[0]); added = true; }
        } catch (error) { failure = error; tx.abort(); }
      };
      tx.oncomplete = () => resolve({added,persistent:true});
      tx.onabort = () => reject(failure || tx.error || Error('The document could not be saved on this device.'));
    });
  }

  const api = {
    async read() {
      const db = await open();
      return {records:db ? await all(db) : [...memory], persistent:!!db};
    },
    async add(record) {
      const db = await open();
      if (db) return append(db, record);
      const next = addTextMeRecord(memory, record);
      const added = next.length !== memory.length;
      memory = next;
      return {added,persistent:false};
    }
  };
  stores.set(browser, api);
  return api;
}
