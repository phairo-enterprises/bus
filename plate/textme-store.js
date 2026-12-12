// An invoice and a receipt can arrive on different devices in either order.
import {addTextMeRecord,createInvoice,createReceipt,decodeTextMe,encodeTextMe} from './textme-records.js';

import {documentHistory,historyRows,importTextMeRecords} from './textme-package.js';
import {sha256} from './source-receipt.js';

export async function draftInvoice(draft) {
  if (!draft.source && !draft.sourceHash) return null;
  const invoice=decodeTextMe(draft.source);
  if (invoice.kind!=='invoice' || encodeTextMe(invoice)!==draft.source ||
      draft.sourceHash!=='sha256:'+await sha256(draft.source))
    throw Error('Draft invoice fingerprint mismatch. Original draft retained.');
  return invoice;
}

const stores = new WeakMap();
export function textMeStore(browser = window) {
  if (stores.has(browser)) return stores.get(browser);
  let opening, memory = [];

  function open() {
    if (!opening) opening = new Promise(resolve => {
      let request, blocked=false;
      try { request = browser.indexedDB.open('textme-documents', 2); }
      catch { resolve(null); return; }
      request.onupgradeneeded = () => {
        const db=request.result;
        for (const name of ['documents','drafts','evidence','deliveries']) {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, {keyPath:'id'});
        }
      };
      request.onerror = request.onblocked = () => { blocked=true; resolve(null); };
      request.onsuccess = () => {
        const db = request.result;
        if (blocked) { db.close(); return; }
        db.onversionchange = () => { db.close(); opening = null; };
        resolve(db);
      };
    });
    const current=opening;
    return current.then(db=>{
      if (!db && current===opening) opening=null;
      return db;
    });
  }

  async function required() {
    const db=await open();
    if (!db) throw Error('Device storage unavailable.');
    return db;
  }

  function all(db, name='documents', key) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(name, 'readonly');
      const request = tx.objectStore(name).getAll(key);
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

  // A stale tab cannot overwrite a newer draft or reissue a consumed revision.
  async function changeDraft(draft,operation,document) {
    const db=await required();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(operation==='issue'?['drafts','documents']:['drafts'],'readwrite');
      const drafts=tx.objectStore('drafts'),request=drafts.get(draft.id);
      let failure,next;
      request.onsuccess=()=>{
        try {
          const prior=request.result;
          if ((prior?.revision??0)!==draft.revision || (!prior && operation!=='save'))
            throw Error('Draft changed. Reopen the saved revision.');
          if (operation==='save') {
            next={...draft,revision:draft.revision+1,updatedAt:Date.now()};
            // Verify the exact draft before commit so an inconsistent write rolls back.
            const expected=JSON.stringify(next);
            drafts.put(next);
            const check=drafts.get(next.id);
            check.onsuccess=()=>{
              try {
                if(JSON.stringify(check.result)!==expected)throw Error('Draft verification failed.');
              } catch(error){failure=error;tx.abort();}
            };
          } else {
            if (operation==='issue') {
              if (prior.source!==draft.source || prior.sourceHash!==draft.sourceHash ||
                  JSON.stringify(prior.form)!==JSON.stringify(draft.form))
                throw Error('Save the latest draft before issuing.');
              tx.objectStore('documents').add(document);
            }
            drafts.delete(draft.id);
          }
        } catch(error) { failure=error; tx.abort(); }
      };
      tx.oncomplete=()=>resolve(next??document);
      tx.onabort=()=>reject(failure||tx.error||Error('Draft transaction failed.'));
    });
  }

  // Commit the exact request and each attempt before transport. Concurrent
  // tabs cannot reuse a checked revision or replace a confirmed delivery.
  async function recordDelivery(row) {
    const db=await required();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('deliveries','readwrite'),table=tx.objectStore('deliveries');
      const request=table.get(row.id);
      let failure,next;
      request.onsuccess=()=>{
        const old=request.result;
        try {
          if ((old?.revision??0)!==row.revision || old && (old.state==='confirmed' ||
              old.requestId!==row.requestId || old.requestedAt!==row.requestedAt ||
              old.markdown!==row.markdown || old.recipientSeat!==row.recipientSeat ||
              old.target!==row.target || old.fingerprint!==row.fingerprint || old.binding && old.binding!==row.binding))
            throw Error('Delivery changed. Reopen the retained request.');
          next={...row,revision:row.revision+1,updatedAt:Date.now()};
          table.put(next);
        } catch(error) {failure=error;tx.abort();}
      };
      tx.oncomplete=()=>resolve(next);
      tx.onabort=()=>reject(failure||tx.error||Error('Delivery request could not be retained.'));
    });
  }

  const api = {
    async delivery(id) {
      const db=await required();
      return new Promise((resolve,reject)=>{
        const tx=db.transaction('deliveries','readonly');
        const request=tx.objectStore('deliveries').get(id);
        tx.oncomplete=()=>resolve(request.result);
        tx.onabort=()=>reject(tx.error||Error('Delivery request could not be read.'));
      });
    },
    async deliveries() {
      return (await all(await required(),'deliveries')).sort((a,b)=>b.updatedAt-a.updatedAt);
    },
    saveDelivery:row=>recordDelivery(structuredClone(row)),
    async history() {
      const db=await open();
      return {rows:db?await documentHistory(db):memory.flatMap(record=>historyRows(record)),persistent:!!db};
    },
    async importRecords(records) {
      const snapshot=structuredClone(records);
      return importTextMeRecords(await required(),snapshot);
    },
    async drafts(id) {
      const rows=await all(await required(),'drafts',id);
      return rows.sort((a,b)=>b.updatedAt-a.updatedAt);
    },
    async saveDraft(input) {
      const draft=structuredClone(input);
      await draftInvoice(draft);
      return changeDraft(draft,'save');
    },
    discardDraft:draft=>changeDraft(draft,'discard'),
    async issue(input) {
      const draft=structuredClone(input),invoice=await draftInvoice(draft);
      const document=invoice?await createReceipt(invoice,draft.form):createInvoice(draft.form);
      if (invoice && document.invoiceHash!==draft.sourceHash) throw Error('Invoice source changed.');
      return changeDraft(draft,'issue',document);
    },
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
