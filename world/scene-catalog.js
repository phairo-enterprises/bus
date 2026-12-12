// A single transaction owns the small directory, working documents and
// immutable file sources. Listing or renaming never reads recording payloads.
const name='wf-scene-catalog-v2',directory='directory';
const title=value=>{
  const text=typeof value==='string'?value.trim():'';
  if(!text || text.length>80 || /[\x00-\x1f]/.test(text))throw Error('Enter a scene name of 1–80 characters.');
  return text;
};
function database(factory,readOnly){
  return new Promise((resolve,reject)=>{
    const request=factory.open(name,1);
    let absent=false;
    request.onupgradeneeded=()=>{
      // A workspace preview must not initialize a device catalog.
      if(readOnly){absent=true;request.transaction.abort();return;}
      request.result.createObjectStore('scenes');
    };
    request.onerror=()=>absent?resolve(null):reject(request.error);
    request.onsuccess=()=>resolve(request.result);
  });
}
export function sceneCatalog({storage,factory=globalThis.indexedDB,validate,makeId=()=>crypto.randomUUID()}){
  function access(run,readOnly=false){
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
    // An empty read-only view can show the legacy slot without migrating it.
    function local(prior){
      const data=JSON.parse(prior??'{}');
      let result,dirty=false;
      begin(data[directory],(key,done)=>done(data[key]),(key,value)=>{dirty=true;data[key]=value;},v=>{result=v;});
      if(dirty && !readOnly){
        const value=JSON.stringify(data);
        if((storage.getItem(name)??null)!==prior)throw Error('Scene catalog changed. Reopen before saving.');
        storage.setItem(name,value);
        if(storage.getItem(name)!==value)throw Error('Scene storage could not be confirmed. Reopen before saving.');
      }
      return result;
    }
    if(!factory)return local(storage.getItem(name)??null);
    return database(factory,readOnly).then(db=>new Promise((resolve,reject)=>{
      if(!db)return resolve(local(null));
      const tx=db.transaction('scenes',readOnly?'readonly':'readwrite'),store=tx.objectStore('scenes');
      let result,failure;
      tx.oncomplete=()=>{db.close();resolve(result);};
      tx.onabort=()=>{db.close();reject(failure??tx.error??Error('Scene storage interrupted.'));};
      function read(key,done){
        const request=store.get(key);
        request.onsuccess=()=>{
          try{done(request.result);}catch(error){failure=error;tx.abort();}
        };
      }
      read(directory,index=>{
        if(readOnly && !index){result=local(null);return;}
        begin(index,read,(key,value)=>store.put(value,key),v=>{result=v;});
      });
    }));
  }
  function find(index,id,version){
    const row=index.rows.find(r=>r.id===id);
    if(!row)throw Error('Saved scene unavailable. Choose a saved scene.');
    if(version!==undefined && row.version!==version)throw Error('Scene changed in another tab. Reopen before saving.');
    return row;
  }
  function advance(row){
    if(!Number.isSafeInteger(row.version) || row.version<0 || !Number.isSafeInteger(row.version+1))
      throw Error('Scene revision unavailable. Save as a new scene.');
    row.version++;
  }
  function contents(row,read,done){
    read('work/'+row.id,work=>{
      if(typeof work!=='string')throw Error('Missing working snapshot for '+row.name+'.');
      if(!row.sourceId)return done(work);
      read('original/'+row.sourceId,file=>{
        if(!file)throw Error('Missing original snapshot for '+row.name+'.');
        done(work,file);
      });
    });
  }
  return {
    list:({readOnly=false}={})=>access((index,read,write,done)=>done(index.rows),readOnly),
    open:id=>access((index,read,write,done)=>{
      const row=find(index,id??index.latest);
      contents(row,read,(work,file)=>done({...row,branch:validate(work),
        text:file?file.text:work,filename:file?file.filename:row.name+'.json'}));
    }),
    // Preserve original bytes separately from the exact, possibly edited work.
    stage:id=>access((index,read,write,done)=>{
      const row=index.rows.find(r=>r.id===id);
      if(!row)return done(null);
      contents(row,read,(work,file)=>{
        const record={id:row.id,name:row.name,version:row.version,tick:row.tick,work};
        if(file){
          record.sourceId=file.originId??row.sourceId;
          record.original={filename:file.filename,text:file.text};
        }
        done(record);
      });
    },true),
    // Add only. Recheck the target and immutable source in the same
    // transaction as both payload writes. Never update the player's latest.
    insert({id,name,version,tick,work,sourceId,original},alternateId){
      if(!id || !Number.isSafeInteger(version) || version<1 || validate(work).session.tick!==tick)
        throw Error('Invalid saved scene revision.');
      const row={id,name:title(name),tick,version};
      return access((index,read,write,done)=>{
        if(index.rows.some(r=>r.id===id))throw Error('Scene changed. Choose another copy.');
        function commit(){
          index.rows.push(row);
          write('work/'+id,work);
          write(directory,index);
          done(row);
        }
        function attach(key,alternate){
          read('original/'+key,file=>{
            if(file===undefined && !index.rows.some(r=>r.sourceId===key)){
              write('original/'+key,alternate?{...original,originId:sourceId}:original);
            }else if(!file || (file.originId??key)!==sourceId ||
                     file.filename!==original.filename || file.text!==original.text){
              if(alternate)throw Error('Scene source identity is occupied.');
              return attach(alternateId(),true);
            }
            row.sourceId=key;
            commit();
          });
        }
        read('work/'+id,prior=>{
          if(prior!==undefined)throw Error('Scene working identity is occupied.');
          if(sourceId)attach(sourceId,false);else commit();
        });
      });
    },
    save({id,version,name,text,sourceId,original,revisionOf}){
      const branch=validate(text);
      return access((index,read,write,done)=>{
        let row;
        if(id){
          row=find(index,id,version);
          if(sourceId!==undefined && (row.sourceId??null)!==sourceId)
            throw Error('Scene source changed. Reopen the original before saving.');
        }else{
          const key=makeId();
          // A selected sibling may be the only remaining reference to this original.
          if(index.rows.some(r=>r.id===key || (original && !sourceId && r.sourceId===key)))
            throw Error('Duplicate scene identity.');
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
        function commit(){
          advance(row);
          row.tick=branch.session.tick;
          index.latest=row.id;
          write('work/'+row.id,text);
          write(directory,index);
          done({...row,branch});
        }
        // A restored directory can reuse an ID and revision for a different
        // original. Match the selected file inside the same write transaction.
        if(row.sourceId && (id || sourceId)){
          read('original/'+row.sourceId,file=>{
            if(!file || typeof file.text!=='string' || typeof file.filename!=='string')
              throw Error('Missing original snapshot for '+row.name+'.');
            if(original && (file.text!==original.text || file.filename!==original.filename))
              throw Error('Original snapshot changed. Reopen the source before saving.');
            commit();
          });
        }else commit();
      });
    },
    rename:(id,name,version)=>access((index,read,write,done)=>{
      const row=find(index,id,version);
      row.name=title(name);advance(row);
      write(directory,index);
      done(row);
    })
  };
}
