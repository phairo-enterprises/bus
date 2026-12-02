// The title and in-world materials share the saved presentation on first paint.
try {
  document.documentElement.dataset.arcadeLook=localStorage.getItem('backup-strats.arcade-look')==='vanilla'?'vanilla':'tesseract';
} catch {}
// Install the authored map stream before the game starts importing terrain.
// Embedded clients without worker support use the same verified chunk reader.
globalThis.mapStreamReady=(async()=>{
  const service=navigator.serviceWorker;
  if(!service || !isSecureContext)return;
  let registration;
  try {
    registration=await service.register('/map-stream-worker.js',{scope:'/',type:'module',updateViaCache:'none'});
  } catch {return;}
  if(!registration)return;
  try {
    if(service.controller){
      if(registration.waiting){
        const prior=service.controller, channel=new MessageChannel();
        const accepted=await new Promise(resolve=>{
          const timer=setTimeout(()=>resolve(false),1500);
          channel.port1.onmessage=e=>{clearTimeout(timer);resolve(e.data===true);};
          registration.waiting.postMessage('map-stream:activate-at-boot',[channel.port2]);
        });
        channel.port1.close();
        if(accepted){
          if(service.controller===prior)
            await new Promise(resolve=>service.addEventListener('controllerchange',resolve,{once:true}));
          location.reload();
          // The replacement document mounts the new release's complete module graph.
          return new Promise(()=>{});
        }
      }
      if(!registration.installing && !registration.waiting)registration.update().catch(()=>{});
      return;
    }
    const worker=registration.active || registration.installing || registration.waiting;
    if(!worker)throw new Error('No verified game release is available.');
    await new Promise(resolve=>{
      function state(){
        if(worker.state==='activated' || worker.state==='redundant'){
          worker.removeEventListener('statechange',state);resolve();
        }
      }
      worker.addEventListener('statechange',state);state();
    });
    if(!service.controller) {
      if(worker.state==='redundant')throw new Error('The game release could not be verified.');
      // A hard refresh can bypass an already active worker. An ordinary
      // navigation to the same URL restores the installed release's controller.
      // Limit the recovery to once when browser settings force every reload off-worker.
      const recovery='map-stream:recover-control';
      if(sessionStorage.getItem(recovery)===location.href)throw new Error('The game release is not controlling this page.');
      sessionStorage.setItem(recovery,location.href);
      location.reload();
      return new Promise(()=>{});
    }
  } finally {
    // Let the controller finish the offline release across page navigation.
    // The current game requests still go through its pinned integrity manifest.
    if(service.controller){
      try{sessionStorage.removeItem('map-stream:recover-control');}catch{}
      service.controller.postMessage('map-stream:prepare-offline');
    }
  }
})();
