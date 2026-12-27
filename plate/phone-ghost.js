// Private native capability. Only the accepted Android title port supplies
// samples. The game gets a short-lived gait, never a frame, step count or fix.
const captions={
  idle:'Enter World’s Fastest locally to use a phone ghost.',
  starting:'Starting phone ghost…',
  permission:'Physical activity permission requested.',
  denied:'Physical activity permission needed. Motion unknown.',
  busy:'Another recorder is in use. Phone ghost inactive.',
  unavailable:'Motion sources or recorder unavailable. Motion unknown.',
  stopping:'Stopping phone ghost…',
  off:'Phone ghost off. Your recordings stay on the phone.'
};

export function createPhoneGhost(browser,port){
  let supported=false,enabled=false,active=false,visit=0,status='idle',gait='unknown',until=0,deadline=0;
  let shown=false,syncMs=0,pair=null;
  const listeners=new Set();
  function reading(key){
    if(!shown || !active || status!=='recording' || !pair)return null;
    const sample=pair[key];
    const age=sample?.ageMs,delay=sample?.delayMs,wall=browser.Date.now()-pair.aligned;
    const elapsed=Math.max(wall,browser.performance.now()-pair.entered);
    if(!Number.isSafeInteger(age)||age<0||!Number.isSafeInteger(delay)||delay<0||delay>age)
      return {mode:sample?.mode==='unavailable'?'unavailable':'unknown',delay:null,late:false};
    const late=wall<0 || age+elapsed>=1500 || sample.late===true;
    const value=['walk','run','other','still'].includes(sample.mode)?sample.mode:'unknown';
    const score=sample.confidence;
    const confidence=key==='google' && Number.isInteger(score) && score>=0 && score<=100?score:null;
    return {mode:late?'unknown':value,delay,late,confidence};
  }
  const clear=()=>{gait='unknown';until=deadline=0;};
  function mode(){
    const remaining=until-browser.Date.now();
    if(!(active && status==='recording' && remaining>0 && remaining<=1500 &&
      browser.performance.now()<deadline))clear();
    return gait;
  }
  function request(next,enabled){
    if(!supported || (enabled===undefined && next===active))return;
    clear();pair=null;active=next;
    status=!active?'idle':enabled===false?'stopping':'starting';
    port.postMessage(JSON.stringify({action:'ghost.visit',visit:++visit,args:{active,enabled}}));
  }
  const control=Object.freeze({
    get supported(){return supported;},
    get enabled(){return enabled;},
    get active(){return active;},
    get status(){return status;},
    get interval(){return syncMs;},
    get shown(){return shown;},
    get sources(){
      if(!shown || !active || status!=='recording' || !pair)return null;
      const steps=reading('steps'),google=reading('google'),gait=mode();
      const conflict=pair.basis==='conflict' && !steps.late && !google.late;
      const basis=gait!=='unknown' || conflict ? pair.basis:'unknown';
      return {steps,google,basis,mode:gait};
    },
    compare(strawmen,interval){
      if(!active || !syncMs || typeof strawmen!=='boolean' || ![200,500,1000].includes(interval))return;
      port.postMessage(JSON.stringify({action:'ghost.visit',visit,args:{active:true,strawmen,syncMs:interval}}));
    },
    get description(){
      return status==='recording'?'Recording on this phone · '+({walk:'Walking',run:'Running',unknown:'Motion unknown'})[mode()]:captions[status];
    },
    mode,
    watch(listener){listeners.add(listener);return ()=>listeners.delete(listener);},
    visit(next){request(next);},
    enable(value){if(active && typeof value==='boolean')request(true,value);}
  });
  function receive(data){
    if(data.ghostReady===true){
      supported=true;enabled=data.enabled===true;
      syncMs=[200,500,1000].includes(data.syncMs)?data.syncMs:0;
      shown=!!syncMs && data.strawmen===true;
      pair=null;
      for(const listener of [...listeners])listener(control,status);
      return;
    }
    if(!supported || !active || data.visit!==visit || !data.ghost)return;
    const {status:next,mode:sample,until:end}=data.ghost;
    const before=status,previous=gait;
    clear();
    status=['permission','denied','off','busy','unavailable','starting','recording'].includes(next)?next:'unavailable';
    enabled=status!=='off';
    const frame=data.ghost.pair;
    const lag=browser.Date.now()-frame?.aligned;
    pair=shown && status==='recording' && Number.isSafeInteger(frame?.aligned) && lag>=0 && lag<1500?
      {aligned:frame.aligned,entered:browser.performance.now()-lag,steps:frame.steps,google:frame.google,basis:frame.basis}:null;
    const remaining=end-browser.Date.now();
    if(status==='recording' && (sample==='walk'||sample==='run') && Number.isSafeInteger(end) &&
        remaining>0 && remaining<=1500){
      gait=sample;until=end;deadline=browser.performance.now()+remaining;
    }
    if(before!==status || previous!==gait)for(const listener of [...listeners])listener(control,before);
  }
  return {control,receive};
}
