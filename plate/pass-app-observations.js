// Original samples have an independent lifetime from inverse-fit replay pages.
// The same capture can arrive from a live handoff and a later archive.
let opening;
function database(){
  if(!opening)opening=new Promise((resolve,reject)=>{
    const request=indexedDB.open('max.passapp.observations',1);
    request.onupgradeneeded=()=>{
      request.result.createObjectStore('segments',{keyPath:['trip','segment']});
      request.result.createObjectStore('samples');
    };
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result;
      db.onversionchange=()=>{db.close();opening=undefined;};
      db.onclose=()=>{opening=undefined;};resolve(db);
    };
  }).catch(error=>{opening=undefined;throw error;});
  return opening;
}

export async function retainDriveObservations(chunks,source){
  const db=await database(),tx=db.transaction(['samples','segments'],'readwrite',{durability:'strict'});
  const samples=tx.objectStore('samples'),segments=tx.objectStore('segments');
  await new Promise((resolve,reject)=>{
    tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Observation storage interrupted.'));
    let index=0;
    function next(){
      if(index===chunks.length)return;
      const {trip,segment,start,samples:points}=chunks[index++],key=[trip,segment],end=start+points.length;
      const segmentRequest=segments.get(key);
      segmentRequest.onsuccess=()=>{
        const previous=segmentRequest.result;
        const observed=samples.getAll(IDBKeyRange.bound([...key,start],[...key,end-1]));
        observed.onsuccess=()=>{
          const existing=new Map(observed.result.map(row=>[row.index,row]));
          for(let i=0;i<points.length;i++){
            const offset=start+i,prior=existing.get(offset),point=points[i];
            if(prior){
              // Fitting can fail after raw admission. Retain competing evidence
              // and let the independently committed replay validate a retry.
              const value=JSON.stringify(point);
              if(JSON.stringify(prior.point)!==value && !prior.alternatives?.some(p=>JSON.stringify(p.point)===value)){
                samples.put({...prior,alternatives:[...(prior.alternatives??[]),{point,source}]},[...key,offset]);
              }
            }else samples.put({index:offset,point,source},[...key,offset]);
          }
          segments.put({trip,segment,count:(previous?.count??0)+points.length-existing.size,
            firstIndex:Math.min(previous?.firstIndex??start,start),lastIndex:Math.max(previous?.lastIndex??0,end-1),
            firstMs:Math.min(previous?.firstMs??Infinity,points[0].tMs),lastMs:Math.max(previous?.lastMs??0,points.at(-1).tMs),
            sources:[...new Set([...(previous?.sources??[]),source])]});
          next();
        };
      };
    }
    next();
  });
}

function result(request){
  return new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
}
export async function listDriveObservations(){
  const db=await database();
  return result(db.transaction('segments').objectStore('segments').getAll());
}
export async function readDriveObservations(trip,segment,start,count){
  const db=await database();
  return result(db.transaction('samples').objectStore('samples').getAll(
    IDBKeyRange.bound([trip,segment,start],[trip,segment,start+count-1])));
}
