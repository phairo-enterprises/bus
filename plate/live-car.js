import {deliverCommaInput,latestCommaInput,verifiedCommaInput} from './comma-input.js';

// One input path for the title and mounted game. Only an advancing observation
// can renew the live interval. Stored drives never enter this clock.
const lifetime=1500,feeds=new WeakMap();
export function watchLiveCar(browser,initial={}){
  if(feeds.has(browser))return feeds.get(browser);
  const doc=browser.document,now=()=>browser.Date?.now()??Date.now();
  const native=browser===browser.top && browser.location.origin==='https://appassets.androidplatform.net'
    && browser.maxAndroid?.directCar===true ? browser.maxAndroid : null;
  let enabled=initial.enabled!==false,details=initial.details===true;
  let input=null,last=null,state='idle',timer,expiry=0,cursor=null;
  const signal=()=>doc.dispatchEvent(new Event('max-car-state'));
  function lose(reason){
    browser.clearTimeout(timer);input=null;
    if(state===reason)return;
    state=reason;signal();
  }
  function stale(reason){
    doc.dispatchEvent(new CustomEvent('wf-comma-stale',{detail:{reason}}));
  }
  function check(){
    if(!input)return;
    const remaining=expiry-now();
    if(remaining<=0 || remaining>lifetime)stale('stale');
    else timer=browser.setTimeout(check,remaining);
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
    input=reading;expiry=stamp+lifetime;state='live';check();signal();
  });
  function configure(){
    if(native)native.send('car.watch',{enabled:enabled&&!doc.hidden,details});
    if(!enabled){cursor=null;last=null;lose('idle');}
    else if(doc.hidden&&input)stale('stale');
  }
  doc.addEventListener('wf-comma-config',({detail:config})=>{
    const next=config.enabled!==false,more=config.details===true;
    if(enabled===next && details===more)return;
    enabled=next;details=more;configure();
  });
  doc.addEventListener('visibilitychange',configure);
  if(native){
    browser.addEventListener('max-android-car',({detail:data})=>{
      if(!enabled || doc.hidden)return;
      if(data?.state!=='frame'){
        if(data?.state==='disconnected' && state==='idle')return;
        if(['disconnected','permission','waiting','stale'].includes(data?.state))stale(data.state);
        return;
      }
      try{
        const age=now()-data.observedAtMs;
        if(!Number.isSafeInteger(data.observedAtMs)||age<0||age>=lifetime)return stale('stale');
        const result=latestCommaInput(data.frame,cursor);
        if(result.waiting)return stale('waiting');
        if(!result.input)return;
        cursor=result.cursor;
        deliverCommaInput(doc,{...result.input,observedAtMs:data.observedAtMs});
      }catch{stale('stale');}
    });
  }
  const feed={
    get state(){return state;},
    get current(){
      if(!input)return null;
      const remaining=expiry-now();
      return remaining>0 && remaining<=lifetime?input:null;
    },
    get active(){return enabled;},
    authorize(){native?.send('car.permission');}
  };
  feeds.set(browser,feed);
  configure();
  return feed;
}

export function carSignalText(state){
  switch(state){
    case 'live':return 'Live · Local origin';
    case 'stale':return 'Stale · Last measured position';
    case 'disconnected':return 'Comma disconnected';
    case 'waiting':return 'Waiting for live motion';
    case 'permission':return 'Wi-Fi permission required';
    default:return '';
  }
}

// The signed Android title can receive an observation before the engine loads.
// Keep normal web visits free of local-network probes and startup work.
export function mountCarEntry(browser,enter){
  const doc=browser.document;
  let preferences;
  try{preferences=JSON.parse(browser.localStorage.getItem('max-level-madness.plate.v1'))?.driving;}catch{}
  const feed=watchLiveCar(browser,{enabled:preferences?.car,details:preferences?.details});
  const box=doc.createElement('div'),action=doc.createElement('button'),status=doc.createElement('span');
  box.id='live-car-entry';box.hidden=true;action.type='button';status.setAttribute('role','status');
  box.append(action,status);doc.body.append(box);
  action.onclick=()=>{
    if(feed.state==='permission')feed.authorize();
    else if(feed.current)enter();
  };
  function draw(){
    const state=feed.state;
    box.hidden=state==='idle';
    action.hidden=state!=='live' && state!=='permission';
    const label=state==='permission'?'Allow Comma Wi-Fi':'View Car';
    if(action.textContent!==label)action.textContent=label;
    const text=carSignalText(state);
    if(status.textContent!==text)status.textContent=text;
  }
  doc.addEventListener('max-car-state',draw);draw();
}
