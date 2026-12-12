// Private annotations have a separate lifetime and never enter observation or
// prediction archives. A transaction reads the current segment before changing it.
let opening;
function database() {
  return opening ??= new Promise((resolve,reject)=>{
    const request=indexedDB.open('max.passapp.library',1);
    request.onupgradeneeded=()=>{
      for (const name of ['labels','marks','comparisons','itineraries','checkpoints'])
        request.result.createObjectStore(name);
    };
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result;
      db.onversionchange=()=>{ db.close(); opening=undefined; };
      db.onclose=()=>{ opening=undefined; };
      resolve(db);
    };
  }).catch(error=>{ opening=undefined; throw error; });
}

export async function library(table,key,update,current=()=>true) {
  const db=await database();
  if (!current()) return;
  const tx=db.transaction(table,update?'readwrite':'readonly',{durability:'strict'});
  return new Promise((resolve,reject)=>{
    let result,failure;
    tx.onabort=()=>reject(failure || tx.error || Error('Device library unavailable.'));
    tx.oncomplete=()=>resolve(result);
    const store=tx.objectStore(table);
    const request=key===null?store.getAll():store.get(key);
    request.onsuccess=()=>{
      try {
        if (!current()) return;
        if (!update) { result=request.result; return; }
        result=update(request.result);
        if (result===null) store.delete(key);
        else store.put(result,key);
      } catch (error) { failure=error; tx.abort(); }
    };
  });
}

export function labelDrive({trip,segment},field,value,current) {
  if (!['name','notes'].includes(field)) throw Error('Unknown annotation.');
  const limit=field==='name'?80:1200;
  if (value.trim().length>limit) throw Error('Maximum '+limit+' characters.');
  return library('labels',[trip,segment],row=>({trip,segment,...row,[field]:value.trim()}),current);
}

export function coverage({observed,replay}) {
  const sources=[observed,replay].filter(Boolean);
  return [Math.min(...sources.map(s=>s.firstMs)),Math.max(...sources.map(s=>s.lastMs))];
}

// at:100..250 is a segment envelope overlap in local milliseconds. Search
// observed and fitted envelopes separately, without guessing continuity.
export function matchDrive(query) {
  const predicates=query.toLowerCase().trim().split(/\s+/).filter(Boolean).map(term=>{
    if (term.startsWith('at:')) {
      const parts=/^at:(\d+)(?:\.\.(\d+))?$/.exec(term);
      const start=Number(parts?.[1]),end=Number(parts?.[2]??start);
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || end<start)
        throw Error('Enter at:100 or at:100..250 in increasing local milliseconds.');
      return ({observed,replay})=>[observed,replay].some(s=>s && s.firstMs<=end && s.lastMs>=start);
    }
    if (term.startsWith('source:')) return ({observed,replay})=>
      [observed && 'observed',replay && 'fitted',...observed?.sources??[]]
        .some(s=>s && String(s).toLowerCase().includes(term.slice(7)));
    if (term.startsWith('segment:')) return group=>String((group.observed??group.replay).segment)===term.slice(8);
    return (group,text)=>text.includes(term);
  });
  return group=>{
    if (!predicates.length) return true;
    const text=JSON.stringify(group).toLowerCase();
    return predicates.every(test=>test(group,text));
  };
}
