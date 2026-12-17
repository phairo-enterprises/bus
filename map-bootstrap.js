// The title and in-world materials share the saved presentation on first paint.
try {
  // Only known look IDs have CSS rules. An unrecognized old value uses the
  // default Tesseract surfaces just as it does in the scene.
  document.documentElement.dataset.arcadeLook=localStorage.getItem('backup-strats.arcade-look') || 'tesseract';
} catch {}

// The comma serves this same game over a local HTTP link. Browsers expose
// getRandomValues there, while reserving the randomUUID shortcut for HTTPS.
if (location.protocol === 'http:' && !globalThis.isSecureContext &&
    globalThis.crypto?.getRandomValues && !crypto.randomUUID) {
  Object.defineProperty(crypto, 'randomUUID', {configurable:true, writable:true, value() {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
  }});
}

globalThis.mapStreamReady=(async function verifyMapStream(){
  // Native shells use the same release check and content-addressed cache as the site.
  const denied=error=>['SecurityError','NotAllowedError','NotSupportedError'].includes(error?.name);
  let service,registration;
  try{
    service=navigator.serviceWorker;
    if(!service || !isSecureContext)return;
    registration=await service.getRegistration('/');
  }catch(error){if(denied(error))return;throw error;}
  const initiallyActive=registration?.active;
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
  async function registerRelease(release){
    const script=new URL('/map-stream-worker.js',location.origin);
    const register=()=>service.register(script.href,{scope:'/',type:'module',updateViaCache:'none'});
    if(!release)return register();
    script.searchParams.set('release',release);
    try{
      const next=await register();
      if(previous || next.active)return next;
      const first=next.installing || next.waiting;
      if(first?.state==='installing')await settled(first);
      if((first && first.state!=='redundant') || next.active)return next;
    }catch(error){
      if(denied(error))throw error;
    }
    // A CDN can return an older worker even at the release-specific URL.
    // Change only the cache key; the worker must still verify the same release.
    script.searchParams.set('retry',crypto.randomUUID());
    return register();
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
  // An existing tab can outlive a deployment. Use the browser's own
  // installation events and natural returns to the title. No interval or
  // command from a Worker, frame, page or URL can force a reload.
  let notifyTitle;
  async function followPublications(){
    if(!service.addEventListener || !document.addEventListener ||
       !['/','/index.html'].includes(location.pathname))return;
    if(document.readyState==='loading')
      await new Promise(done=>document.addEventListener('DOMContentLoaded',done,{once:true}));
    const player=document.getElementById('game-player');
    const current=document.body?.dataset?.titleBuild;
    if(!player||!current||globalThis.top!==globalThis.self)return;
    const stamp=worker=>{
      if(!worker?.scriptURL)return;
      const url=new URL(worker.scriptURL),id=url.searchParams.get('release');
      if(url.origin===location.origin&&url.pathname==='/map-stream-worker.js'&&/^[a-f0-9]{64}$/.test(id))return id;
    };
    const initial=previous??service.controller,bareURL=location.origin+'/map-stream-worker.js';
    let entered=stamp(initial);
    // A controller change is the public site's only completion signal.
    // Activation of the existing retained-document worker pins busy games.
    let reading=false,queued=false,done=false,timer,retry=0;
    const safe=()=>{
      if(document.hidden||navigator.onLine===false||!player.hidden)return false;
      const classes=document.body.classList;
      if(['playing','loading-game','paused','qwerty-visible','cave-debug'].some(name=>classes.contains(name)))return false;
      if(document.activeElement?.closest?.('input,textarea,select,[contenteditable]'))return false;
      const mounted=document.getElementById('plate');
      return !mounted||mounted.canRefreshGame?.()===true;
    };
    const verify=(worker,release)=>askWorker(worker,{type:'map-stream:confirm-publication',release},9000);
    function later(){
      // Only a known new publication may have a propagation delay. Bound
      // retries to this event. Resume on the next real lifecycle change.
      if(done||timer||retry>=3)return;
      timer=setTimeout(()=>{timer=null;check();},[1500,5000,15000][retry++]);
    }
    async function check(){
      if(done)return;
      if(reading||!safe()){queued=true;return;}
      reading=true;queued=false;
      try{
        const worker=service.controller;
        let active=stamp(worker);
        // A first install without the marker uses the bare worker URL.
        // Ask that exact controller for its digest, as at cold launch.
        if(!active&&worker?.scriptURL===bareURL){
          active=await askWorker(worker,'map-stream:release',500);
          if(worker!==service.controller||typeof active!=='string'||!/^[a-f0-9]{64}$/.test(active))return;
          if(worker===initial)entered??=active;
          if(!safe()){queued=true;return;}
        }
        if(!active)return;
        const release=await publishedRelease();
        if(!release){if(active!==entered)later();return;}
        if(release===entered){
          if(active!==entered)later();
          return;
        }
        if(worker!==service.controller){queued=true;return;}
        if(!safe()){queued=true;return;}
        const title=await verify(worker,release);
        if(!title){later();return;}
        if(worker!==service.controller){queued=true;return;}
        if(!safe()){queued=true;return;}
        if(active!==release){
          // A replacement can win the race with the first bare-worker reply.
          // If the site still names this page, wait instead of reinstalling it.
          if(!entered&&initial?.scriptURL===bareURL&&title===current){later();return;}
          const next=await registerRelease(release);
          const incoming=next.installing||next.waiting;
          if(incoming?.state==='installing')await settled(incoming);
          if(stamp(service.controller)===release)queued=true;
          else if(!incoming||incoming.state==='redundant')later();
          // Only the new controller can confirm its own completed cache.
          return;
        }
        if(title===current){
          // A fresh title can acquire an older bare worker while the marker
          // is missing. Its replacement retains that tab's original game.
          if(initial?.scriptURL!==bareURL||worker===initial)return;
          const pinned=await askWorker(worker,'map-stream:document-release',1000);
          if(worker!==service.controller||!safe()){queued=true;return;}
          if(typeof pinned!=='string'||!/^[a-f0-9]{64}$/.test(pinned)||pinned===release)return;
        }
        const applied='map-stream:applied';
        if(sessionStorage.getItem(applied)===release)return;
        sessionStorage.setItem(applied,release);
        done=true;clearTimeout(timer);
        location.reload();
      }catch{later();}
      finally{
        reading=false;
        if(queued&&!timer&&safe()&&!done)void check();
      }
    }
    function wake(){
      if(done)return;
      if(!reading&&!timer)retry=0;
      if(!timer)void check();
    }
    notifyTitle=wake;
    service.addEventListener('message',event=>{
      if(!event.isTrusted||event.origin!==location.origin||event.source!==service.controller||
        event.data?.type!=='map-stream:installed'||event.data.release!==stamp(service.controller)||
        event.data.release===entered)return;
      wake();
    });
    service.addEventListener('controllerchange',()=>{
      if(stamp(service.controller)!==entered)wake();
    });
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)wake();});
    document.addEventListener('shellstatechange',()=>{if(player.hidden)wake();});
    globalThis.addEventListener('online',wake);
    globalThis.addEventListener('pageshow',event=>{if(event.persisted)wake();});
    if(stamp(service.controller)!==entered)wake();
  }
  // A warm title can open the installed game while a replacement is downloading.
  // Switch the displayed title once safe, including when the player returns from a game.
  async function followDeferredInstallation(registrationPromise){
    const next=await registrationPromise;
    const worker=next.installing || next.waiting || next.active;
    if(!worker || worker===previous)return;
    if(worker.state==='installing')await settled(worker);
    if(worker.state==='redundant')return;
    if(document.readyState==='loading')await new Promise(done=>document.addEventListener('DOMContentLoaded',done,{once:true}));
    if(!document.getElementById('game-player'))return;
    let asking=false,finished=false;
    const changes=new MutationObserver(check);
    function stop(){
      finished=true;changes.disconnect();
      service.removeEventListener('controllerchange',check);
      worker.removeEventListener('statechange',check);
      document.removeEventListener('visibilitychange',check);
    }
    function check(){
      if(finished)return;
      if(worker.state==='redundant'){stop();return;}
      if(document.body.classList.contains('loading-game') || document.body.classList.contains('playing'))return;
      if(service.controller && service.controller!==previous){
        stop();
        if(notifyTitle)notifyTitle();else location.reload();
        return;
      }
      if(worker.state==='installed' && !asking){
        asking=true;
        askWorker(worker,'map-stream:activate-at-boot',1500).catch(()=>{}).finally(()=>{asking=false;});
      }
    }
    service.addEventListener('controllerchange',check);
    worker.addEventListener('statechange',check);
    document.addEventListener('visibilitychange',check);
    changes.observe(document.body,{attributes:true,attributeFilter:['class']});
    check();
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
    // A hard refresh can have an active predecessor but no controller.
    // The replacement pins that open document to the predecessor's bytes.
    if(!previous && (!initiallyActive || initiallyActive===worker) && service.controller===worker)return;
    const key='map-stream:recover-control', attempt=location.href+' '+worker.scriptURL;
    if(!service.controller && sessionStorage.getItem(key)===attempt)throw Error('The game release is not controlling this page.');
    sessionStorage.setItem(key,attempt);
    // A pending entrance is waiting for mapStreamReady. Preserve a single
    // explicit press only for this tab's verified controller transition.
    if(document.body?.classList?.contains('loading-game') ||
        document.getElementById?.('immersion-prompt')?.dataset?.playRequested==='true'){
      sessionStorage.setItem('map-stream:pending-play',attempt);
    }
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
    // A hard refresh may have no controller but still have the recovered active registration.
    // Let registerRelease observe pending first installs so a rejection can take the fresh path.
    const registered=registration?.active;
    const registeredURL=registered?.scriptURL && new URL(registered.scriptURL);
    const hasRelease=release && registeredURL?.pathname==='/map-stream-worker.js' &&
      registeredURL.searchParams.get('release')===release && registered.state!=='redundant';
    if((release && !hasRelease) || !registration){
      try {
        const pending=registerRelease(release);
        const next=await duringBoot(pending);
        if(next===timedOut){void followDeferredInstallation(pending).catch(()=>{});return;}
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
      if(candidate.state==='installing' && await duringBoot(settled(candidate))===timedOut){
        void followDeferredInstallation(registration).catch(()=>{});
        return;
      }
      if(candidate.state==='installed' && registration.active &&
        await askWorker(candidate,'map-stream:activate-at-boot',1500)!==true){
        if(!service.controller)return await reloadOnControl(registration.active);
        void followDeferredInstallation(registration).catch(()=>{});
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
  }catch(error){
    // Only explicit Play may restart an exhausted first installation.
    // Keep the original promise rejected until then, including for preloads.
    if(!previous && !registration?.active && !service.controller){
      globalThis.retryFailedMapStream=()=>{
        delete globalThis.retryFailedMapStream;
        globalThis.mapStreamReady=verifyMapStream();
      };
    }
    throw error;
  }finally{
    service.controller?.postMessage('map-stream:prepare-offline');
    if(!globalThis.retryFailedMapStream)void followPublications().catch(()=>{});
  }
})();
