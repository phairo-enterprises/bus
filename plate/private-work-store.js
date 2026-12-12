// Browser-local notebook. Index reviews independently so listing notes never
// materializes large evidence attachments or full custody histories.
function open(browser) {
  return new Promise((resolve,reject) => {
    if (!browser.indexedDB) throw Error('Private work storage unavailable.');
    const request = browser.indexedDB.open('max.private-work.v1',1);
    let blocked = false;
    request.onupgradeneeded = () => {
      const db = request.result;
      const index = db.createObjectStore('entries',{keyPath:'key'});
      index.createIndex('category','category');
      index.createIndex('group',['category','group']);
      db.createObjectStore('originals');
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => { blocked = true; reject(Error('Close other MAX tabs and retry private work storage.')); };
    request.onsuccess = () => blocked ? request.result.close() : resolve(request.result);
  });
}

export function privateWorkStore(browser = window) {
  async function transact(mode,execute) {
    const db = await open(browser);
    try {
      return await new Promise((resolve,reject) => {
        const tx = db.transaction(['entries','originals'],mode,mode === 'readwrite' ? {durability:'strict'} : undefined);
        let request;
        tx.oncomplete = () => resolve(request.result);
        tx.onabort = () => reject(tx.error || Error('Private work transaction interrupted.'));
        try {
          request = execute(tx.objectStore('entries'),tx.objectStore('originals'));
        } catch (error) {
          tx.abort();
          reject(error);
        }
      });
    } finally { db.close(); }
  }
  return {
    list(category,group) {
      return transact('readonly',entries => group == null ?
        entries.index('category').getAll(category) : entries.index('group').getAll([category,group]));
    },
    async add(entry,original,current) {
      return transact('readwrite',(entries,originals) => {
        if (!current()) throw Error('The work page closed.');
        originals.add(original,entry.key);
        return entries.add(entry);
      });
    },
    get:key => transact('readonly',(_,originals) => originals.get(key)),
    remove:(key,current) => transact('readwrite',(entries,originals) => {
      if (!current()) throw Error('The work page closed.');
      originals.delete(key);
      return entries.delete(key);
    })
  };
}
