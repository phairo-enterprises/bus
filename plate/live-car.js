import {createPhoneGhost} from './phone-ghost.js';
import {COMMA_LIVE_MS as lifetime,commaObservedAt,deliverCommaInput,latestCommaInput,verifiedCommaInput} from './comma-input.js';

// One input path for the title and mounted game. Only an advancing observation
// can renew the live interval. Stored drives never enter this clock.
const feeds=new WeakMap(),phones=new WeakMap(),ghosts=new WeakMap();
export function phoneGhost(browser){
  const ghost=ghosts.get(browser);
  return ghost?.supported?ghost:null;
}
// Session-local copy choice only. A prior reply can never grant travel or refresh a sample.
const familiar=new WeakSet();

// WebView.postWebMessage transfers a port from native code to the top-level
// document. No UA flag, URL parameter or public window property grants access.
export function acceptAndroidPort(browser,event){
  if(browser!==browser.top || browser.location.origin!=='https://backupstrats.com' ||
     !['/','/index.html'].includes(browser.location.pathname) || browser.maxAndroid ||
     !event.isTrusted || event.source!==null || event.data!=='max.android.v1' || event.ports?.length!==1)return false;
  const [port]=event.ports;
  const ghost=createPhoneGhost(browser,port);
  const doc=browser.document;
  let current={},wanted='',active='',visit=0,owner;
  // Keep sensitive snapshots out of the title and unrelated gameplay. Scope
  // every response to one visit, including a return to the same native view.
  function sync(){
    const body=doc.body?.classList;
    const next=!doc.hidden && body?.contains('playing') && !body.contains('paused') ? wanted : '';
    if(next===active)return;
    active=next;
    current={};
    port.postMessage(JSON.stringify({action:'native.view',args:{panel:active},visit:++visit}));
  }
  doc.addEventListener('shellstatechange',sync);
  doc.addEventListener('visibilitychange',sync);
  const bridge=Object.freeze({
    directCar:true,
    get state(){return current;},
    observe(panel){
      if(panel!=='recorder' && panel!=='atlas')return;
      const token=owner=Symbol();
      wanted=panel;sync();
      // The keyboard closes a page just before mounting a replacement.
      // Keep one subscription across synchronous redraws and text editors.
      return ()=>queueMicrotask(()=>{
        if(owner!==token)return;
        owner=null;wanted='';sync();
      });
    },
    send(action,args={}){
      if(action==='ghost.visit')return;
      if(action==='car.watch' || action==='car.permission')port.postMessage(JSON.stringify({action,args}));
      else if(active && action!=='native.view' && action.startsWith('atlas.')===(active==='atlas'))
        port.postMessage(JSON.stringify({action,args,visit}));
    }
  });
  port.onmessage=({data})=>{
    const next=JSON.parse(data);
    if(next.ghostReady===true || next.ghost){ghost.receive(next);return;}
    if(next.car){
      // Older detailed replies can carry a private cabin annotation. The
      // transferred JSON is a local copy. No recorder data is rewritten.
      const rows=next.car.frame?.chunk?.samples;
      if(Array.isArray(rows))for(const row of rows)if(row?.telemetry)delete row.telemetry.cabin;
      // Only the transferred port feeds the measurement clock. Preserve
      // notifications for listeners without accepting page events as input.
      feeds.get(browser)?.receive(next.car);
      browser.dispatchEvent(new CustomEvent('max-android-car',{detail:next.car}));
      return;
    }
    if(!active || next.visit!==visit || !next[active])return;
    current={[active]:next[active]};
    browser.dispatchEvent(new CustomEvent('max-android-state',{detail:current}));
  };
  Object.defineProperty(browser,'maxAndroid',{value:bridge});
  phones.set(browser,bridge);
  ghosts.set(browser,ghost.control);
  port.postMessage('ready');
  // A fast Initiate press can mount the game before onPageFinished.
  feeds.get(browser)?.connect();
  browser.dispatchEvent(new Event('max-android-ready'));
  return true;
}

export function watchLiveCar(browser,initial={}){
  if(feeds.has(browser))return feeds.get(browser).feed;
  const doc=browser.document,now=()=>browser.Date?.now()??Date.now();
  let native=null;
  let enabled=initial.enabled!==false,details=initial.details===true;
  let input=null,last=null,state='idle',timer,expiry=0,confirmedUntil=0,cursor=null;
  const signal=()=>doc.dispatchEvent(new Event('max-car-state'));
  function lose(reason){
    browser.clearTimeout(timer);input=null;confirmedUntil=0;
    if(state===reason)return;
    state=reason;signal();
  }
  function stale(reason){
    doc.dispatchEvent(new CustomEvent('wf-comma-stale',{detail:{reason}}));
  }
  function confirmed(){
    const remaining=confirmedUntil-now();
    return state==='parked' && remaining>0 && remaining<=lifetime;
  }
  function check(schedule=true){
    if(state==='parked'){
      if(!confirmed())lose('disconnected');
      else if(schedule)timer=browser.setTimeout(check,confirmedUntil-now());
      return;
    }
    if(!input)return;
    const remaining=expiry-now();
    if(remaining<=0 || remaining>lifetime)stale('stale');
    else if(schedule)timer=browser.setTimeout(check,remaining);
  }
  doc.addEventListener('wf-comma-stale',event=>{
    if(!enabled)return lose('idle');
    const reason=event.detail?.reason;
    lose(reason==='disconnected'?'disconnected':reason==='permission'?'permission':last?'stale':'waiting');
  });
  doc.addEventListener('wf-comma-input',event=>{
    if(!enabled || doc.hidden || !verifiedCommaInput(event))return;
    const reading=event.detail,{trip,segment,sample,observedAtMs}=reading;
    const received=now(),stamp=observedAtMs??received;
    if(!Number.isSafeInteger(stamp)||stamp>received||received-stamp>=lifetime)return;
    if(last?.trip===trip && (segment<last.segment || (segment===last.segment && sample.tMs<=last.time)))return;
    last={trip,segment,time:sample.tMs};
    browser.clearTimeout(timer);
    confirmedUntil=0;input=reading;expiry=stamp+lifetime;state='live';check();signal();
  });
  function configure(){
    if(native)native.send('car.watch',{enabled:enabled&&!doc.hidden,details});
    if(!enabled){cursor=null;last=null;lose('idle');}
    else if(doc.hidden&&state==='parked')lose('idle');
    else if(doc.hidden&&(input||state==='connecting'))stale('stale');
  }
  doc.addEventListener('wf-comma-config',({detail:config})=>{
    const next=config.enabled!==false,more=config.details===true;
    if(enabled===next && details===more)return;
    enabled=next;details=more;configure();
  });
  doc.addEventListener('visibilitychange',configure);
  function connect(){
    if(native || !phones.has(browser))return;
    native=phones.get(browser);
    configure();
  }
  function receive(data){
    if(!enabled || doc.hidden)return;
    if(data?.state!=='frame'){
      if(data?.state==='disconnected' && state==='idle')return;
      // CommaReader sends waiting only after discovery and a valid live
      // endpoint reply. Permission timeouts and old packets cannot park a car.
      if(data?.state==='waiting' && !last){
        // The signed reader polls an idle source every 500 ms. Only another
        // authenticated reply renews this offer. No motion timestamp is implied.
        familiar.add(browser);
        const renewal=confirmed();
        browser.clearTimeout(timer);
        confirmedUntil=now()+lifetime;
        state='parked';check();
        if(!renewal)signal();
        return;
      }
      if(['disconnected','permission','waiting','stale'].includes(data?.state))stale(data.state);
      return;
    }
    try{
      const observedAtMs=commaObservedAt(data.observedAtMs,data.frame?.ageMs,now());
      if(observedAtMs===null)return stale('stale');
      const result=latestCommaInput(data.frame,cursor);
      if(result.waiting)return stale('waiting');
      if(!result.input)return;
      cursor=result.cursor;
      familiar.add(browser);
      deliverCommaInput(doc,{...result.input,observedAtMs});
    }catch{stale('stale');}
  }
  const feed={
    // A frame can run before the queued timeout. Reuse its deadline without
    // moving the clock or scheduling a second notification.
    expireIfDue(){check(false);},
    get state(){
      if(state==='parked' && !confirmed())return 'disconnected';
      return state==='live' && !this.current?'stale':state;
    },
    get canView(){return confirmed()||Boolean(this.current);},
    connecting(){
      if(!enabled || doc.hidden || this.canView)return;
      lose('connecting');
      // A history-only bridge can acknowledge a connection indefinitely.
      // Acknowledgements never extend the 1.5 second measurement window.
      timer=browser.setTimeout(()=>{
        if(state==='connecting')lose('waiting');
      },lifetime);
    },
    disconnected(){if(enabled)stale('disconnected');},
    get current(){
      if(!input)return null;
      const remaining=expiry-now();
      return remaining>0 && remaining<=lifetime?input:null;
    },
    get signalAgeMs(){
      if(input?.recorderAgeMs==null)return null;
      // Expiry already includes recorder age and delivery. Replayed chunks
      // cannot refresh the clock without an advancing measurement.
      const age=lifetime-(expiry-now());
      return age>=0 && age<lifetime ? age : null;
    },
    get active(){return enabled;},
    get direct(){return Boolean(native);},
    authorize(){native?.send('car.permission');}
  };
  feeds.set(browser,{feed,connect,receive});
  if(phones.has(browser))connect();
  else configure();
  return feed;
}

// Both connection panels use the same native status. The Android shell
// stays on the public origin, so the browser-only page QR is unnecessary.
export function directCarGuidance(browser){
  const feed=feeds.get(browser)?.feed;
  if(!feed?.direct)return '';
  if(!feed.active)return 'Car input off · Enable Car mode in MAX.';
  const status=carSignalText(feed.state);
  if(status && feed.state!=='disconnected')return status;
  const join=familiar.has(browser)?'While parked, join the network saved for Comma in phone Wi-Fi settings.':
    'While parked, join the network in phone Wi-Fi settings. First setup only · Join trail Wi-Fi on Comma.';
  return (status?status+'. ':'')+join+' Return to MAX.';
}

export function carSignalText(state){
  switch(state){
    case 'parked':return 'Connected · Local origin · Waiting for live motion';
    case 'live':return 'Live · Local origin';
    case 'stale':return 'Stale · Last measured position';
    case 'disconnected':return 'Offline · Comma disconnected';
    case 'connecting':return 'Connecting to Comma';
    case 'waiting':return 'Waiting for a live connection';
    case 'permission':return 'Wi-Fi permission required';
    default:return '';
  }
}

// Share a one-key view of the ordinary command board across the title and MAX.
// A saved pairing, a request for permission, or an old reading cannot open it.
const shortcuts=new WeakMap();
export function carShortcut(browser,feed){
  if(shortcuts.has(browser))return shortcuts.get(browser);
  const doc=browser.document;
  let keyboard,entry,game,taken=false;
  const offer={
    title(run){entry=run;draw();},
    mounted(run,visible){game={run,visible};draw();},
    taken(){taken=true;draw();},
    draw
  };
  function target(){
    if(doc.hidden || !feed.canView || taken)return;
    const modes=doc.body.classList;
    if(modes.contains('loading-game'))return;
    // main.js can mount the world behind the title well before Initiate.
    // Mounting does not transfer the title's car action to the hidden game.
    if(!game || modes.contains('paused') || (modes.contains('single-shell') && !modes.contains('playing')))return entry;
    return game.visible()?game.run:undefined;
  }
  const command={id:'app.car.visit',label:'View Car · LA VT',title:'Teleport to LA VT cabinet',run(){
    const action=target();
    if(!action)return;
    if(action===entry)keyboard.show(null);
    action();
  }};
  function draw(){
    if(!feed.canView)taken=false;
    if(!target()){keyboard?.show(null);return;}
    if(!keyboard){
      keyboard=browser.MAXCommandBoard?.spawnTrimmed(doc.body,'Space');
      if(!keyboard)return;
      keyboard.panel.id='live-car-entry';
      keyboard.panel.setAttribute('aria-label',command.title);
    }
    keyboard.show(command);
  }
  shortcuts.set(browser,offer);
  for(const name of ['max-car-state','shellstatechange','visibilitychange'])doc.addEventListener(name,draw);
  return offer;
}

export function mountCarEntry(browser,enter){
  let preferences;
  try{preferences=JSON.parse(browser.localStorage.getItem('max-level-madness.plate.v1'))?.driving;}catch{}
  const feed=watchLiveCar(browser,{enabled:preferences?.car,details:preferences?.details});
  carShortcut(browser,feed).title(enter);
}
