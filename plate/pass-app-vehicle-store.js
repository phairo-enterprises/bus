// One local selection per vehicle segment, independent of immutable replay pages.
let opening;
function database() {
  return opening ??= new Promise((resolve,reject)=>{
    const request = indexedDB.open('max.passapp.vehicles',1);
    request.onupgradeneeded = ()=>request.result.createObjectStore('vehicles');
    request.onerror = ()=>reject(request.error);
    request.onsuccess = ()=>{
      const db = request.result;
      db.onversionchange = ()=>{ db.close(); opening = undefined; };
      db.onclose = ()=>{ opening = undefined; };
      resolve(db);
    };
  }).catch(error=>{ opening = undefined; throw error; });
}

async function transact({trip,segment}, change, current) {
  const db = await database();
  if (current && !current()) return;
  const tx = db.transaction('vehicles', change ? 'readwrite' : 'readonly', {durability:'strict'});
  return new Promise((resolve,reject)=>{
    const store = tx.objectStore('vehicles'), key = [trip,segment];
    let result, failure;
    tx.oncomplete = ()=>resolve(result);
    tx.onabort = ()=>reject(failure || tx.error || Error('Vehicle save interrupted.'));
    const request = store.get(key);
    request.onsuccess = ()=>{
      try {
        if (current && !current()) return;
        const row = request.result ?? {revision:0};
        if (!change) { result = row; return; }
        const next = change(row);
        if (!next) return;
        result = {...next,revision:row.revision+1};
        store.put(result,key);
      } catch (error) { failure=error; tx.abort(); }
    };
  });
}

export const readVehicle = key=>transact(key);
export const updateVehicle = (key,change,current)=>transact(key,change,current);
