const recent=new Map();
let opening;
function database() {
  if(!opening) opening=new Promise((resolve,reject)=>{
    const request=indexedDB.open('max-gravy-runs',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('runs',{keyPath:'id'}).createIndex('finished','at');
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>resolve(request.result);
  });
  return opening;
}
export async function keepGlobSet(record) {
  // Keep a usable current session even when device storage is unavailable.
  recent.set(record.id,record);
  if(recent.size>16) recent.delete(recent.keys().next().value);
  try {
    const db=await database();
    await new Promise((resolve,reject)=>{
      const tx=db.transaction('runs','readwrite');tx.objectStore('runs').put(record);
      tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);
    });
    return true;
  } catch {return false;}
}
export async function latestGlobSets() {
  try {
    const db=await database();
    const saved=await new Promise((resolve,reject)=>{
      const records=[];
      const cursor=db.transaction('runs').objectStore('runs').index('finished').openCursor(null,'prev');
      cursor.onsuccess=()=>{if(!cursor.result || records.length===12) resolve(records);
        else {records.push(cursor.result.value);cursor.result.continue();}};
      cursor.onerror=()=>reject(cursor.error);
    });
    return [...new Map([...saved,...recent.values()].map(r=>[r.id,r])).values()].sort((a,b)=>b.at-a.at).slice(0,12);
  } catch {return Array.from(recent.values()).sort((a,b)=>b.at-a.at).slice(0,12);}
}
