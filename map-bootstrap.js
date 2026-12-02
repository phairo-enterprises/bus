// The title and in-world materials share the saved presentation on first paint.
try {
  document.documentElement.dataset.arcadeLook=localStorage.getItem('backup-strats.arcade-look')==='vanilla'?'vanilla':'tesseract';
} catch {}

globalThis.mapStreamReady=(async()=>{
  const denied=error=>['SecurityError','NotAllowedError','NotSupportedError'].includes(error?.name);
  let service,registration;
  try{
    service=navigator.serviceWorker;
    if(!service || !isSecureContext)return;
    registration=await service.getRegistration('/');
  }catch(error){if(denied(error))return;throw error;}
  const previous=service.controller,deadline=Date.now()+8000,timedOut=Symbol();
  async function duringBoot(promise){
    if(!previous)return promise;
    let timer;
    try{
      return await Promise.race([promise,new Promise(resolve=>{
        timer=setTimeout(()=>resolve(timedOut),Math.max(0,deadline-Date.now()));
      })]);
    }finally{clearTimeout(timer);}
  }
  async function publishedRelease(){
    if(navigator.onLine===false)return null;
    const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),4000);
    try {
      // A CDN can keep the bare marker long after a new release reaches the origin.
      const url=new URL('/map-stream-version.js',location.origin);
      url.searchParams.set('release-check',crypto.randomUUID());
      const response=await fetch(url,{cache:'no-store',signal:abort.signal,redirect:'error'});
      const match=response.ok && /export const version="([0-9a-f]{64})";/.exec(await response.text());
      return match?match[1]:null;
    } catch {return null;} finally {clearTimeout(timer);}
  }
  function settled(worker){
    return new Promise(resolve=>{
      function check(){
        if(['installed','activated','redundant'].includes(worker.state)){
          worker.removeEventListener('statechange',check);resolve();
        }
      }
      worker.addEventListener('statechange',check);check();
    });
  }
  async function askWorker(worker,message,timeout){
    const channel=new MessageChannel();
    try{
      return await new Promise(resolve=>{
        const timer=setTimeout(()=>resolve(null),timeout);
        channel.port1.onmessage=e=>{clearTimeout(timer);resolve(e.data);};
        worker.postMessage(message,[channel.port2]);
      });
    }finally{channel.port1.close();}
  }
  async function reloadOnControl(worker){
    // Wait for the new controller before fetching the complete document again.
    // A normal navigation also restores control after a browser hard refresh.
    if(service.controller!==worker)await new Promise(resolve=>{
      const done=()=>{clearTimeout(timer);service.removeEventListener('controllerchange',changed);resolve();};
      const changed=()=>{if(service.controller===worker)done();};
      const timer=setTimeout(done,1500);
      service.addEventListener('controllerchange',changed);changed();
    });
    // The first worker claims the existing title. Its pending Play click then
    // mounts the game shell through the verified worker on the same document.
    if(!previous && service.controller===worker)return;
    const key='map-stream:recover-control', attempt=location.href+' '+worker.scriptURL;
    if(!service.controller && sessionStorage.getItem(key)===attempt)throw Error('The game release is not controlling this page.');
    sessionStorage.setItem(key,attempt);
    location.reload();
    return new Promise(()=>{});
  }

  try{
    const release=await publishedRelease();
    if(previous && release && previous.scriptURL){
      const url=new URL(previous.scriptURL);
      if(url.pathname==='/map-stream-worker.js' && (url.searchParams.get('release')===release ||
        (!url.search && await askWorker(previous,'map-stream:release',500)===release)))return;
    }
    if(release || !registration){
      const script=new URL('/map-stream-worker.js',location.origin);
      if(release)script.searchParams.set('release',release);
      try {
        const next=await duringBoot(service.register(script.href,{scope:'/',type:'module',updateViaCache:'none'}));
        if(next===timedOut)return;
        registration=next;
      }catch(error){
        if(denied(error))return;
        if(!registration?.active && !previous)throw error;
      }
    }
    if(!registration)return;
    const candidate=registration.installing || registration.waiting;
    if(candidate){
      // Keep a working session playable on a slow or disconnected network.
      // The install itself continues; a later boot may activate it.
      if(candidate.state==='installing' && await duringBoot(settled(candidate))===timedOut)return;
      if(candidate.state==='installed' && registration.active &&
        await askWorker(candidate,'map-stream:activate-at-boot',1500)!==true){
        if(!service.controller)return await reloadOnControl(registration.active);
        return;
      }
      if(candidate.state==='redundant'){
        if(previous || registration.active)return;
        throw Error('The game release could not be verified.');
      }
      if(candidate!==previous)return await reloadOnControl(candidate);
    }
    if(registration.active && registration.active!==previous)return await reloadOnControl(registration.active);
    if(!previous && !registration.active)throw Error('No verified game release is available.');
    if(previous)sessionStorage.removeItem('map-stream:recover-control');
  }finally{
    service.controller?.postMessage('map-stream:prepare-offline');
  }
})();
