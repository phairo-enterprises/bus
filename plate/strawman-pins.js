// Counts and insertion share one IndexedDB write transaction across browser tabs.
export function createPinStore(browser){
  let connection;
  function database(){
    if(!connection)connection=new Promise((resolve,reject)=>{
      const open=browser.indexedDB.open('wf-strawman-pins',1);
      open.onupgradeneeded=()=>{
        const pins=open.result.createObjectStore('pins',{keyPath:['room','author.id','key']});
        pins.createIndex('room','room');pins.createIndex('owner',['room','author.id']);
      };
      open.onsuccess=()=>resolve(open.result);open.onerror=()=>reject(open.error);
    }).catch(error=>{connection=null;throw error;});
    return connection;
  }
  async function load(room){
    const db=await database();
    return new Promise((resolve,reject)=>{
      const request=db.transaction('pins').objectStore('pins').index('room').getAll(room,128);
      request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
    });
  }
  async function add(room,entry){
    const db=await database();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('pins','readwrite'),store=tx.objectStore('pins');
      const existing=store.get([room,entry.author.id,entry.key]);
      const total=store.index('room').count(room),owned=store.index('owner').count([room,entry.author.id]);
      let result,failure;
      owned.onsuccess=()=>{
        if(existing.result){result=existing.result;return;}
        if(total.result>=128||owned.result>=32){
          failure=Error('Room pin capacity reached.');tx.abort();return;
        }
        result={...entry,room};store.add(result);
      };
      tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(failure??tx.error);
    });
  }
  return {load,add};
}
