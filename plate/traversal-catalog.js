import {decodePhoneSource} from './phone-traversal-commands.js';

let opening;
function database() {
  if (!opening) opening=new Promise((resolve,reject)=>{
    const request=indexedDB.open('max-vector-traversal',1);
    let blocked=false;
    request.onupgradeneeded=()=>{
      for(const store of ['sources','routes'])request.result.createObjectStore(store,{keyPath:'id'});
    };
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>{blocked=true;reject(Error('Close the other traversal tab to open saved routes.'));};
    request.onsuccess=()=>{
      const db=request.result;
      if(blocked){db.close();return;}
      db.onversionchange=()=>{db.close();opening=null;};
      db.onclose=()=>{opening=null;};
      resolve(db);
    };
  }).catch(error=>{opening=null;throw error;});
  return opening;
}
// Keep unfinished observations out of the named route index. Compare the
// capture revision inside the write transaction, including during promotion.
export const draftKey='capture:browser';
export async function retainCapture(points,previous){
  const db=await database(),revision=crypto.randomUUID();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('sources','readwrite',{durability:'strict'});
    const sources=tx.objectStore('sources'),get=sources.get(draftKey);
    tx.oncomplete=()=>resolve(revision);
    tx.onabort=()=>reject(tx.error || Error('Draft write failed.'));
    get.onsuccess=()=>{
      if(get.result?.revision!==previous){
        reject(Error('Draft changed in a separate tab. Save the current route separately.'));
        tx.abort();return;
      }
      try{sources.put({id:draftKey,revision,points});}
      catch(error){tx.abort();reject(error);}
    };
  });
}
export async function storeTraversal(record,consumeRevision) {
  const db=await database();
  const {source,bytes,...summary}=record;
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(['routes','sources'],'readwrite',{durability:'strict'});
    const routes=tx.objectStore('routes');
    let saved=summary;
    tx.oncomplete=()=>resolve(saved);
    tx.onabort=()=>reject(tx.error || Error('Route storage failed.'));
    function write(){
      try {
        routes.put(summary);
        const sources=tx.objectStore('sources');
        sources.put({id:record.id,source,...(bytes?{bytes}:{})});
        if(consumeRevision){
          const draft=sources.get(draftKey);
          draft.onsuccess=()=>{
            if(draft.result?.revision===consumeRevision)sources.delete(draftKey);
          };
        }
      } catch(error) {tx.abort();reject(error);}
    }
    if(summary.kind!=='phone')return write();
    // Serialize duplicate imports across tabs. The first filename and date belong to the original.
    const previous=routes.get(summary.id);
    previous.onsuccess=()=>{
      if(previous.result)saved=previous.result;
      else write();
    };
  });
}
export async function readRouteEntry(store,id) {
  const db=await database();
  return new Promise((resolve,reject)=>{
    const table=db.transaction(store).objectStore(store);
    const request=id ? table.get(id) : table.getAll();
    request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
  });
}

export async function listPhoneRoutes(){
  // Only the original single-frame walk/run format supplies fitted legs.
  return (await readRouteEntry('routes')).filter(row=>row.kind==='phone' && !row.combined);
}

export async function readPhoneRoute(id){
  if(!/^phone:[a-f0-9]{64}$/.test(id))throw Error('A retained phone recording ID is required.');
  const row=await readRouteEntry('sources',id);
  if(!row)throw Error('Phone recording unavailable.');
  const recording=await decodePhoneSource(row.source,id);
  if(recording.combined)throw Error('Open combined recordings in Vector Traversal.');
  return recording;
}
