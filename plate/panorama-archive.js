// Pixels evicted from the graphics cache belong to this open map. Request
// deletion while the connection is open: IndexedDB performs it when the last
// connection closes, including when the document exits without a shutdown event.
export function createPanoramaArchive() {
  const records=new Map();
  let opening=null, generation=0;
  function database() {
    if(opening)return opening;
    opening=new Promise((resolve,reject)=>{
      const name='plate-far-'+crypto.randomUUID();
      const request=indexedDB.open(name,1);
      request.onupgradeneeded=()=>request.result.createObjectStore('faces');
      request.onerror=()=>reject(request.error);
      request.onsuccess=()=>{
        const db=request.result;
        indexedDB.deleteDatabase(name);
        resolve(db);
      };
    });
    return opening;
  }
  function put(key,value) {
    const record={}, epoch=generation;
    records.set(key,record);
    // An asynchronous encoder may finish after a newer version of the same
    // face. Only the latest eviction may write that face's pixels.
    record.ready=Promise.all([database(),value]).then(([db,data])=>{
      if(epoch!==generation || records.get(key)!==record)return;
      return new Promise((resolve,reject)=>{
        const tx=db.transaction('faces','readwrite');
        tx.oncomplete=resolve;
        tx.onabort=()=>reject(tx.error);
        tx.objectStore('faces').put(data,key);
      });
    }).then(()=>true,()=>{
      if(records.get(key)===record)records.delete(key);
      return false;
    });
  }
  function restore(key,callback) {
    const record=records.get(key), epoch=generation;
    if(!record){callback(null);return;}
    Promise.resolve(record.ready).then(async ready=>{
      if(!ready || epoch!==generation || records.get(key)!==record)return null;
      const db=await database();
      return new Promise((resolve,reject)=>{
        const request=db.transaction('faces').objectStore('faces').get(key);
        request.onsuccess=()=>resolve(request.result ?? null);
        request.onerror=()=>reject(request.error);
      });
    }).catch(()=>null).then(value=>{
      if(epoch!==generation)return;
      if(!value && records.get(key)===record)records.delete(key);
      callback(value);
    });
  }
  return {put,restore,has:key=>records.has(key),forget:key=>records.delete(key),get size(){return records.size;},
    clear(){
      generation++;records.clear();
      opening?.then(db=>db.close(),()=>{});
      opening=null;
    }
  };
}
