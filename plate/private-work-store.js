// Browser-local notebook. Index reviews independently so listing notes never
// materializes large evidence attachments or full custody histories.
function open(browser,create) {
  return new Promise((resolve,reject) => {
    if (!browser.indexedDB) throw Error('Private work storage unavailable.');
    const request = browser.indexedDB.open('max.private-work.v1',1);
    let blocked = false, absent = false;
    request.onupgradeneeded = () => {
      // A workspace preview must not initialize an empty private archive.
      if (!create) { absent = true; request.transaction.abort(); return; }
      const db = request.result;
      const index = db.createObjectStore('entries',{keyPath:'key'});
      index.createIndex('category','category');
      index.createIndex('group',['category','group']);
      db.createObjectStore('originals');
    };
    request.onerror = () => absent ? resolve(null) : reject(request.error);
    request.onblocked = () => { blocked = true; reject(Error('Close other MAX tabs and retry private work storage.')); };
    request.onsuccess = () => blocked ? request.result.close() : resolve(request.result);
  });
}

export function privateWorkStore(browser = window,{createOnRead = true} = {}) {
  async function transact(mode,execute,missing) {
    const db = await open(browser,createOnRead || mode === 'readwrite');
    if (!db) return missing;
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
        entries.index('category').getAll(category) : entries.index('group').getAll([category,group]),[]);
    },
    // A key may still be occupied outside a group, even if one half of its
    // index/attachment pair is missing. Do not load another group's bytes.
    describe(key) {
      return transact('readonly',(entries,originals) => {
        const row = entries.get(key), present = originals.getKey(key);
        return {get result() { return {entry:row.result,hasOriginal:present.result!==undefined}; }};
      });
    },
    async add(entry,original,current) {
      return transact('readwrite',(entries,originals) => {
        if (!current()) throw Error('The work page closed.');
        originals.add(original,entry.key);
        return entries.add(entry);
      });
    },
    async commitForkReplacement({head,revision,object,content,expectedParent},current) {
      if (!current()) throw Error('The work page closed.');
      const db=await open(browser,true);
      try {
        return await new Promise((resolve,reject)=>{
          const tx=db.transaction(['entries','originals'],'readwrite',{durability:'strict'});
          const entries=tx.objectStore('entries'),originals=tx.objectStore('originals');
          let failure;
          const fail=message=>{failure=Error(message);tx.abort();};
          tx.oncomplete=()=>resolve(head.replacement);
          tx.onabort=()=>reject(failure||tx.error||Error('Fork transaction interrupted.'));
          const existingHead=entries.get(head.key);
          existingHead.onsuccess=()=>{
            if(!current())return fail('The work page closed.');
            if((existingHead.result?.replacement?.revision??null)!==expectedParent)return fail('Fork changed. Reopen the current replacement.');
            const existing=entries.get(object.key);
            existing.onsuccess=()=>{
              const stored=originals.getKey(object.key);
              stored.onsuccess=()=>{
                if(!current())return fail('The work page closed.');
                const prior=existing.result;
                if(prior){if(prior.bytes!==object.bytes||prior.hash!==object.hash||stored.result===undefined)return fail('Stored object conflicts or is missing.');}
                else {if(stored.result!==undefined)return fail('Stored object index is missing.');originals.add(content,object.key);entries.add(object);}
                entries.add(revision);entries.put(head);
              };
            };
          };
        });
      } finally {db.close();}
    },
    get:key => transact('readonly',(_,originals) => originals.get(key)),
    remove:(key,current) => transact('readwrite',(entries,originals) => {
      if (!current()) throw Error('The work page closed.');
      originals.delete(key);
      return entries.delete(key);
    })
  };
}
