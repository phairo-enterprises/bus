// A single transaction owns the small directory, working documents and
// immutable file sources. Listing or renaming never reads recording payloads.
const name='wf-scene-catalog-v2',directory='directory';
const title=value=>{
  const text=typeof value==='string'?value.trim():'';
  if(!text || text.length>80 || /[\x00-\x1f]/.test(text))throw Error('Enter a scene name of 1–80 characters.');
  return text;
};
function database(factory){
  return new Promise((resolve,reject)=>{
    const request=factory.open(name,1);
    request.onupgradeneeded=()=>request.result.createObjectStore('scenes');
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>resolve(request.result);
  });
}
export function sceneCatalog({storage,factory=globalThis.indexedDB,validate,makeId=()=>crypto.randomUUID()}){
  function access(run){
    function begin(index,read,write,finish){
      if(!index){
        index={rows:[],latest:null};
        const legacy=storage?.getItem('wf-local-save-v1');
        if(legacy){
          // Preserve the v1 key, including unreadable data. Migration never
          // overwrites a later working revision with the single-slot copy.
          let scene;
          try{scene=validate(legacy);}catch{}
          if(scene){
            index.rows.push({id:'legacy',name:'Device save',tick:scene.session.tick,version:1});
            index.latest='legacy';
            write('work/legacy',legacy);
          }
        }
        write(directory,index);
      }
      if(!Array.isArray(index.rows))throw Error('Unreadable scene catalog.');
      run(index,read,write,finish);
    }
    if(!factory){
      // Storage-only environments commit one complete value or leave the old
      // catalog intact. The browser normally uses IndexedDB for large scenes.
      const data=JSON.parse(storage.getItem(name)??'{}');
      let result,dirty=false;
      begin(data[directory],(key,done)=>done(data[key]),(key,value)=>{dirty=true;data[key]=value;},v=>{result=v;});
      if(dirty){
        const value=JSON.stringify(data);
        storage.setItem(name,value);
        if(storage.getItem(name)!==value)throw Error('Scene storage could not be confirmed. Reopen before saving.');
      }
      return result;
    }
    return database(factory).then(db=>new Promise((resolve,reject)=>{
      const tx=db.transaction('scenes','readwrite'),store=tx.objectStore('scenes');
      let result,failure;
      tx.oncomplete=()=>{db.close();resolve(result);};
      tx.onabort=()=>{db.close();reject(failure??tx.error??Error('Scene storage interrupted.'));};
      function read(key,done){
        const request=store.get(key);
        request.onsuccess=()=>{
          try{done(request.result);}catch(error){failure=error;tx.abort();}
        };
      }
      read(directory,index=>begin(index,read,(key,value)=>store.put(value,key),v=>{result=v;}));
    }));
  }
  function find(index,id,version){
    const row=index.rows.find(r=>r.id===id);
    if(!row)throw Error('Saved scene unavailable. Choose a saved scene.');
    if(version!==undefined && row.version!==version)throw Error('Scene changed in another tab. Reopen before saving.');
    return row;
  }
  return {
    list:()=>access((index,read,write,done)=>done(index.rows)),
    open:id=>access((index,read,write,done)=>{
      const row=find(index,id??index.latest);
      read('work/'+row.id,text=>{
        const branch=validate(text);
        if(!row.sourceId)return done({...row,text,filename:row.name+'.json',branch});
        read('original/'+row.sourceId,original=>{
          if(!original)throw Error('Missing original snapshot for '+row.name+'.');
          done({...row,...original,branch});
        });
      });
    }),
    save({id,version,name,text,sourceId,original,revisionOf}){
      const branch=validate(text);
      return access((index,read,write,done)=>{
        let row;
        if(id)row=find(index,id,version);
        else{
          const key=makeId();
          if(index.rows.some(r=>r.id===key))throw Error('Duplicate scene identity.');
          // Keep the prior working document addressable. The version check and
          // the fork share a transaction, including for imported originals.
          const prior=revisionOf && find(index,revisionOf.id,revisionOf.version);
          if(prior && (!Number.isSafeInteger(prior.version+1) || revisionOf.version!==prior.version ||
              prior.sourceId!==sourceId || (!sourceId && !original)))throw Error('Reopen the source scene before saving a revision.');
          row={id:key,name:title(name),version:prior?.version??0};
          if(sourceId)row.sourceId=sourceId;
          else if(original){
            row.sourceId=key;
            write('original/'+key,{filename:original.filename,text:original.text});
          }
          index.rows.push(row);
        }
        row.tick=branch.session.tick;
        row.version++;
        index.latest=row.id;
        write('work/'+row.id,text);
        write(directory,index);
        done({...row,branch});
      });
    },
    rename:(id,name,version)=>access((index,read,write,done)=>{
      const row=find(index,id,version);
      row.name=title(name);row.version++;
      write(directory,index);
      done(row);
    })
  };
}
