// Install the authored map stream before the game starts importing terrain.
// Embedded clients without worker support use the same verified chunk reader.
globalThis.mapStreamReady=(async()=>{
  const service=navigator.serviceWorker;
  if(!service || !isSecureContext)return;
  try {
    const registration=await service.register('/map-stream-worker.js',{scope:'/',type:'module',updateViaCache:'none'});
    if(service.controller || registration.active){
      if(registration.waiting && service.controller){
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
    const worker=registration.installing || registration.waiting;
    if(!worker)return;
    await new Promise(resolve=>{
      function state(){
        if(worker.state==='activated' || worker.state==='redundant'){
          worker.removeEventListener('statechange',state);resolve();
        }
      }
      worker.addEventListener('statechange',state);state();
    });
  } catch {}
})();
