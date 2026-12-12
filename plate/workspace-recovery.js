// A browser can close after an owner commits but before the progress marker.
// The durable plan keeps the exact target and prior value for safe reconciliation.
// Store it once. Advancing a marker must not rewrite a 36 MB recording.
const name='max-development-restore-v1';
const busy='A workspace restore is already pending. Resume or discard the remaining steps.';
const changed='Workspace recovery changed. Reopen Saved work.';
function database(factory,create){
  return new Promise((resolve,reject)=>{
    const request=factory.open(name,1);
    let absent=false;
    request.onupgradeneeded=()=>{
      if(!create){absent=true;request.transaction.abort();return;}
      request.result.createObjectStore('restore');
    };
    request.onerror=()=>absent?resolve(null):reject(request.error);
    request.onsuccess=()=>resolve(request.result);
  });
}
export function workspaceRecovery({factory,storage}){
  function run(action,value){
    function execute(prior,read,write,remove,finish){
      if(action==='status')return finish(prior??null);
      if(action==='stage'){
        if(prior)throw Error(busy);
        write('plan',value.plan);
        write('status',value.status);
      }else if(action==='read'){
        if(!prior)throw Error('No workspace restore is pending.');
        return read('plan',plan=>finish({status:prior,plan}));
      }else{
        if(!prior || value.id!==prior.id || value.done!==prior.done)throw Error(changed);
        if(action==='advance')write('status',{...prior,done:prior.done+1});
        else {remove('status');remove('plan');}
      }
      finish();
    }
    if(!factory){
      // Local-only environments use one atomic key. A quota failure while
      // staging leaves every owner untouched.
      const state=JSON.parse(storage.getItem(name)??'{}');
      let dirty=false,result;
      execute(state.status,(key,done)=>done(state[key]),
        (key,data)=>{state[key]=data;dirty=true;},key=>{delete state[key];dirty=true;},x=>{result=x;});
      if(dirty){
        const text=JSON.stringify(state);
        storage.setItem(name,text);
        if(storage.getItem(name)!==text)throw Error('Workspace recovery was not retained.');
      }
      return result;
    }
    return database(factory,action==='stage').then(db=>new Promise((resolve,reject)=>{
      if(!db)return execute(null,null,null,null,resolve);
      const tx=db.transaction('restore',action==='read'||action==='status'?'readonly':'readwrite');
      const store=tx.objectStore('restore');
      let result,failure;
      tx.oncomplete=()=>{db.close();resolve(result);};
      tx.onabort=()=>{db.close();reject(failure??tx.error??Error('Workspace recovery interrupted.'));};
      function read(key,done){
        const request=store.get(key);
        request.onsuccess=()=>{
          try{done(request.result);}catch(error){failure=error;tx.abort();}
        };
      }
      read('status',prior=>execute(prior,read,(key,data)=>store.put(data,key),
        key=>store.delete(key),x=>{result=x;}));
    }));
  }
  return {
    status:()=>run('status'), stage:(status,plan)=>run('stage',{status,plan}),
    read:()=>run('read'), advance:status=>run('advance',status), clear:status=>run('clear',status)
  };
}

let tail=Promise.resolve();
export function withWorkspaceLock(action){
  const locks=globalThis.navigator?.locks;
  if(locks)return locks.request(name,action);
  const result=tail.then(action);
  tail=result.catch(()=>{});
  return result;
}
