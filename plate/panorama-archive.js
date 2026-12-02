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

// Only authored, immutable imagery enters this archive. Transient observers,
// video, peers and moving objects stay in the map-scoped cache above.
const diskBudget=64*1024*1024;
let staticStore;
const pendingWrites=new Map();
function openStaticStore(){
  if(!staticStore)staticStore=new Promise((resolve,reject)=>{
    const request=indexedDB.open('plate-static-panoramas-v1',1);
    request.onupgradeneeded=()=>{
      const db=request.result;
      db.createObjectStore('tiles').createIndex('creation','created');
      db.createObjectStore('usage');
    };
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result;
      db.onversionchange=()=>{db.close();staticStore=null;};
      resolve(db);
    };
  });
  return staticStore;
}
export function createStaticPanoramaArchive(format){
  let layout=null,generation=0;
  const address=(area,key)=>JSON.stringify([format,area,key]);
  function lookup(key,callback){
    if(layout===null){callback(null);return;}
    const id=address(layout,key), epoch=generation;
    const pending=pendingWrites.get(id);
    const read=pending ? pending.value : openStaticStore().then(db=>new Promise((resolve,reject)=>{
      const request=db.transaction('tiles').objectStore('tiles').get(id);
      request.onsuccess=()=>resolve(request.result?.value ?? null);
      request.onerror=()=>reject(request.error);
    }));
    read.catch(()=>null).then(value=>{if(epoch===generation)callback(value);});
  }
  function put(key,input){
    if(layout===null)return;
    const id=address(layout,key);
    const pending={value:Promise.resolve(input)};
    pendingWrites.set(id,pending);
    Promise.all([openStaticStore(),pending.value]).then(([db,value])=>new Promise((resolve,reject)=>{
      const metadata=JSON.stringify({...value,blob:undefined});
      const size=(value.blob?.size ?? 0)+2*(id.length+metadata.length)+1024;
      if(size>diskBudget){resolve();return;}
      const tx=db.transaction(['tiles','usage'],'readwrite');
      tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
      const tiles=tx.objectStore('tiles'),usage=tx.objectStore('usage'), exists=tiles.getKey(id);
      exists.onsuccess=()=>{
        if(exists.result!==undefined)return;
        const used=usage.get('bytes');
        used.onsuccess=()=>{
          let total=(used.result ?? 0)+size;
          function save(){
            tiles.put({value,size,created:Date.now()},id);
            usage.put(total,'bytes');
          }
          if(total<=diskBudget){save();return;}
          const cursor=tiles.index('creation').openCursor();
          cursor.onsuccess=()=>{
            const oldest=cursor.result;
            if(!oldest || total<=diskBudget){save();return;}
            total-=oldest.value.size;
            oldest.delete();oldest.continue();
          };
        };
      };
    })).catch(()=>{}).finally(()=>{if(pendingWrites.get(id)===pending)pendingWrites.delete(id);});
  }
  return {lookup,put,activate(key){generation++;layout=key??null;},close(){generation++;layout=null;}};
}
