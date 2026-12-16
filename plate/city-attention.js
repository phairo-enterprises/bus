const databaseName='max-city-attention-v1';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const validKey=s=>typeof s==='string' && s.length>0 && s.length<=192 && s===s.trim() && !/[\u0000-\u001f\u007f]/u.test(s);
const empty=id=>({id,subscribers:0,usage:0,subscribed:false});
const unknown=id=>({id,subscribers:null,usage:null,subscribed:null,scope:'unavailable'});
const validCount=n=>Number.isSafeInteger(n)&&n>=0;

// Direct phone/Comma HTTP origins can expose getRandomValues without randomUUID.
export function cityReceiptId(browser=globalThis){
  if(browser.crypto.randomUUID)return browser.crypto.randomUUID();
  const bytes=browser.crypto.getRandomValues(new Uint8Array(16));
  bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
  const hex=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
}

function openDatabase(browser) {
  return new Promise((resolve,reject)=>{
    const request=browser.indexedDB.open(databaseName,1);
    request.onupgradeneeded=()=>{
      request.result.createObjectStore('rows',{keyPath:'id'});
      request.result.createObjectStore('receipts',{keyPath:'id'});
    };
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
}

function readLocal(db,ids) {
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('rows','readonly'), store=tx.objectStore('rows');
    const reads=ids.map(id=>store.get(id));
    tx.oncomplete=()=>resolve(reads.map((req,i)=>req.result??empty(ids[i])));
    tx.onabort=()=>reject(tx.error||Error('Device compilation counts could not be read.'));
  });
}

// A device has one local participant. Check the receipt and update both the
// counters and the immutable response in one IndexedDB transaction across tabs.
function writeLocal(db,packet) {
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(['rows','receipts'],'readwrite');
    const rows=tx.objectStore('rows'),receipts=tx.objectStore('receipts');
    const prior=receipts.get(packet.id),read=rows.get(packet.compilationId);
    const signature=JSON.stringify(packet);
    let response,failure,changed=false;
    read.onsuccess=()=>{
      try {
        if (prior.result) {
          if(prior.result.signature!==signature)throw Error('The city receipt identifies a different action.');
          response=prior.result.response;
          return;
        }
        const row=read.result??empty(packet.compilationId);
        if(packet.type==='cityVisit'){
          if(!Number.isSafeInteger(row.usage+1))throw Error('The device visit count is full.');
          row.usage++;changed=true;
        }else if(row.subscribed!==packet.enabled){
          row.subscribed=packet.enabled;row.subscribers=Number(packet.enabled);changed=true;
        }
        if(changed)rows.put(row);
        response={ok:true,scope:'device',rows:[row]};
        receipts.add({id:packet.id,signature,response});
      }catch(error){failure=error;tx.abort();}
    };
    tx.oncomplete=()=>resolve({response,changed});
    tx.onabort=()=>reject(failure||tx.error||Error('The device compilation action could not be saved.'));
  });
}

export function createCityAttention({callShared,getScope=()=>null,browser=globalThis}={}) {
  let database=null,channel=null,closed=false;
  const listeners=new Set();
  function notify(){
    for(const listener of listeners)try{listener();}catch(error){browser.reportError?.(error);}
  }
  function device(){
    if(closed)throw Error('The compilation store is closed.');
    if(!database){
      database=openDatabase(browser).then(db=>{
        if(closed){db.close();throw Error('The compilation store is closed.');}
        db.onversionchange=()=>{db.close();database=null;};
        if(!channel && browser.BroadcastChannel)try{
          channel=new browser.BroadcastChannel(databaseName);
          channel.onmessage=()=>{if(!getScope())notify();};
        }catch{}
        return db;
      }).catch(error=>{database=null;throw error;});
    }
    return database;
  }
  const requireScope=origin=>{if(closed || origin!==getScope())throw Error('The session changed during the compilation action.');};
  async function send(packet,origin){
    requireScope(origin);
    let response;
    try {response=await callShared(packet);}
    catch(error){
      // A lost response can follow a committed action. Retry on the same host
      // with the same receipt. Reads need no second call on an older host.
      requireScope(origin);
      if(!packet.id)throw error;
      response=await callShared(packet);
    }
    requireScope(origin);
    if(response?.scope!=='shared' || response.error)throw Error(response?.error??'Shared compilation counts are unavailable.');
    return response;
  }
  function unpack(rows,ids,scope){
    if(!Array.isArray(rows)||rows.length>ids.length)throw Error('Invalid compilation counts.');
    const result=new Map();
    for(const row of rows){
      if(!ids.includes(row?.id)||result.has(row.id)||!validCount(row.subscribers)||!validCount(row.usage)||
          typeof row.subscribed!=='boolean')throw Error('Invalid compilation counts.');
      result.set(row.id,{id:row.id,subscribers:row.subscribers,usage:row.usage,subscribed:row.subscribed,scope});
    }
    for(const id of ids)if(!result.has(id))result.set(id,unknown(id));
    return result;
  }
  async function read(list){
    if(!Array.isArray(list)||!list.every(validKey))throw Error('Invalid compilation selection.');
    const ids=[...new Set(list)],origin=getScope(),out=new Map();
    for(let i=0;i<ids.length;i+=32){
      const page=ids.slice(i,i+32);
      try{
        const rows=origin?(await send({type:'cityAttention',compilationIds:page},origin)).rows:await readLocal(await device(),page);
        requireScope(origin);
        for(const [id,row] of unpack(rows,page,origin?'shared':'device'))out.set(id,row);
      }catch(error){
        requireScope(origin);
        for(const id of page)out.set(id,unknown(id));
      }
    }
    return out;
  }
  async function write(packet){
    if(!validKey(packet.compilationId)||!uuid.test(packet.id))throw Error('Invalid compilation action or receipt.');
    const origin=getScope();
    if(origin){
      const result=await send(packet,origin);
      if(!result.ok)throw Error('The shared compilation action was declined.');
      notify();return result;
    }
    const db=await device();
    requireScope(origin);
    const {response,changed}=await writeLocal(db,packet);
    if(changed){try{channel?.postMessage('changed');}catch{} if(!getScope())notify();}
    return response;
  }
  return {
    read,
    subscribe(compilationId,enabled,id=cityReceiptId(browser)){
      if(typeof enabled!=='boolean')throw Error('Choose a subscription state.');
      return write({type:'citySubscribe',compilationId,enabled,id});
    },
    visit(compilationId,destination,id){
      if(!validKey(destination))throw Error('Choose a completed destination.');
      return write({type:'cityVisit',compilationId,destination,id});
    },
    onChange(fn){listeners.add(fn);return ()=>listeners.delete(fn);},
    close(){closed=true;listeners.clear();channel?.close();database?.then(db=>db.close(),()=>{});}
  };
}
