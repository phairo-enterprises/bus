import {createViewPrediction,VIEW_LEAD_MS} from './view-prediction.js';
import {PLATE_HZ} from './plate-movement.js';

// A turn owns the displayed image until playback. Capture in the same callback
// as the paint, before WebGL is allowed to discard its presentation buffer.
export function createTurnRendering(renderer,onForecast){
  const source=renderer.frameSource(),doc=source.ownerDocument,view=doc.defaultView;
  const still=doc.createElement('canvas');
  still.className='play-turn-frame';
  still.setAttribute('aria-hidden','true');
  let holding=false,opacity='',pending=null,forecast=null,point=null,lastMap=null,savedMap=null;
  let paintedCameraRevision=null;
  let savedWidth,savedHeight,savedRatio;
  let serial=null,revision=null,round=null,phase=null,lastTime=null;
  let lastGame,lastMode,lastArrival,lastWarp;
  const prediction=createViewPrediction(),upcoming=[];
  let choice,originTime,originTick,terrain;
  const preparedViews=new Map();
  let forecastDone=false,viewIndex=0;
  let startX=0,startY=0,startZ=0;
  let previousX=0,previousY=0,previousZ=0,movingUntil=0;
  function release(){
    if(!holding)return;
    holding=false;
    if(still.parentNode){
      still.remove();
      source.style.opacity=opacity;
    }
  }
  function remember(map){
    savedMap=null;
    savedWidth=source.clientWidth;savedHeight=source.clientHeight;savedRatio=view.devicePixelRatio;
    if(!source.width || !source.height)return;
    if(still.width!==source.width)still.width=source.width;
    if(still.height!==source.height)still.height=source.height;
    const ctx=still.getContext('2d');
    if(!ctx)return;
    try{ctx.clearRect(0,0,still.width,still.height);ctx.drawImage(source,0,0);}catch{return;}
    savedMap=map;still.style.opacity=source.style.opacity;
  }
  function showStill(){
    holding=true;
    if(savedMap){
      opacity=source.style.opacity;
      source.after(still);
      source.style.opacity='0';
    }
  }
  function painted(map,hold,preparationPending){
    paintedCameraRevision=renderer.cameraInputRevision;
    savedMap=null;
    // Read pixels only for an actual hold or an imminent preparation.
    if(hold || preparationPending)remember(map);
    if(hold)showStill();
  }
  function discardPath(){
    forecast=null;point=null;forecastDone=false;viewIndex=0;preparedViews.clear();
    choice=terrain=undefined;upcoming.length=0;
  }
  function cancel(){
    if(pending!==null){
      if(view.requestIdleCallback)view.cancelIdleCallback(pending.id);
      else view.clearTimeout(pending.id);
      pending=null;
    }
    discardPath();
  }
  function reset(){
    release();cancel();lastMap=savedMap=null;lastTime=null;movingUntil=0;
    prediction.reset();lastGame=null;
    if(still.width!==1 || still.height!==1){still.width=1;still.height=1;}
  }
  function schedule(job){
    pending=job;
    job.id=view.requestIdleCallback?view.requestIdleCallback(idle=>work(job,idle),job.holdingTurn?{timeout:120}:undefined):
      view.setTimeout(()=>work(job,null),0);
  }
  function work(job,idle){
    // Cancellation can race an already-dispatched callback. Only the owner
    // may clear the pending slot. The most recent display sample wins.
    if(job!==pending)return;
    pending=null;
    const {state,game,turn,holdingTurn,stamp,cameraRevision}=job;
    const valid=()=>{
      const active=game.playTurn;
      return !doc.hidden && state.map===lastMap && game===lastGame &&
        game.predictionRevision===revision && active?.serial===serial &&
        active?.round===round && active?.phase===phase && cameraRevision===renderer.cameraInputRevision;
    };
    if(!valid() || (!holdingTurn && performance.now()-stamp>VIEW_LEAD_MS))return;
    const localPreparation=turn?.recovery?.local && turn.phase==='planning';
    const preparing=holdingTurn && turn?.recovery?.planningMs===30000;
    const budget=preparing?8:holdingTurn?4:2;
    const slack=idle?Math.min(budget,Math.max(holdingTurn && idle.didTimeout?1:0,idle.timeRemaining())):holdingTurn?budget:1;
    // A spent grant must not drop the sole continuation of a held local
    // turn. Wait for another grant without starting work in the spent one.
    const done=slack>=.5 && advance(job,valid,localPreparation,preparing,performance.now()+slack);
    // With a still covering the scene, the next animation frame can be
    // delayed even while the main thread is idle. Continue only incomplete
    // local work and give each scheduled slice a fresh cancellation token.
    if(localPreparation && !done && !pending && view.requestIdleCallback && valid())schedule({...job});
  }
  function advance(job,valid,localPreparation,preparing,deadline){
    const {state,time,game,turn,holdingTurn,moving,lead}=job;
    const {actor}=state;
    // Simulation ticks, rather than display time, age a moving path. Planning
    // holds the simulation still. Cabinet views can lack a local tick.
    let age=!forecast || holdingTurn?0:Number.isFinite(state.tick) && Number.isFinite(originTick)
      ? (state.tick-originTick)/PLATE_HZ : (time-originTime)/1000;
    while(upcoming.length && upcoming[0].seconds<=age)upcoming.shift();
    if(!holdingTurn && (!moving || age<0 || !upcoming.length && (forecastDone || age>=VIEW_LEAD_MS/1000))){
      discardPath();age=0;
    }
    // A generator or observer may spend the last fraction of a slice.
    // Resume the deferred tile request before advancing the selected route.
    if(terrain){
      if(performance.now()>=deadline)return;
      if(holdingTurn || terrain.seconds>age)game.warmTerrain?.(terrain);
      terrain=undefined;
      if(!valid())return;
    }
    // The first path is the requested command. Simulate alternatives for
    // observers, but never let a later reverse/stop sample replace the view
    // being approached. Bound speculative travel to the next half-second.
    const full=!holdingTurn && (upcoming.length>=12 || upcoming.at(-1)?.seconds>=age+.5);
    if((holdingTurn || moving) && !full && !forecastDone && performance.now()<deadline){
      if(!forecast){forecast=game.turnPredictions();originTime=time;originTick=state.tick;}
      while(performance.now()<deadline){
        const next=forecast.next();
        if(next.done){forecastDone=true;break;}
        const pose=next.value;
        if(!pose)continue;
        choice??=pose.choice;
        const primary=pose.choice===choice;
        if(!holdingTurn && pose.seconds<=age)continue;
        if(preparing)preparedViews.set(pose.choice+'/'+Math.ceil(pose.seconds),pose);
        if(primary){
          if(holdingTurn){
            if(!point || point.seconds<turn.turnSizeMs/1000)point=pose;
            if(localPreparation && pose.seconds>=turn.turnSizeMs/1000)forecastDone=true;
          }else upcoming.push(pose);
        }
        onForecast?.(pose,game.playTurn);
        if(!valid())return;
        if(turn?.source!=='network' && (primary || holdingTurn && !localPreparation)){
          if(performance.now()>=deadline){terrain=pose;return;}
          game.warmTerrain?.(pose);
          if(!valid())return;
        }
        // A held local path has a finite target. Continue to that sample
        // within this idle grant without changing live or shared forecasts.
        if(!localPreparation || forecastDone)break;
      }
    }
    if(performance.now()>=deadline || !valid())return;
    let predicted=point??actor;
    if(!holdingTurn){
      const target=age+VIEW_LEAD_MS/1000;
      for(const pose of upcoming){
        if(predicted===actor || Math.abs(pose.seconds-target)<Math.abs(predicted.seconds-target))predicted=pose;
      }
    }else if(preparing && forecastDone && !localPreparation){
      const poses=[actor,...preparedViews.values()];
      const index=viewIndex++;
      const yaw=[0,-0.35,0.35][Math.floor(index/poses.length)%3];
      predicted={...poses[index%poses.length],yawDelta:yaw};
    }
    // Positive orbit pitch looks down. The speculative camera's local
    // rotateX operation looks up for a positive angle.
    const aim=lead.active?{...predicted,yawDelta:lead.yaw,pitchDelta:-lead.pitch}:predicted;
    const finishing=localPreparation && forecastDone;
    const ready=renderer.warmView(aim,actor,deadline,finishing);
    if(finishing && ready && !game.preparingTerrain && valid())game.finishPreparation(turn.round);
    return finishing && ready;
  }
  function prepare(state,time,game){
    const turn=game.playTurn;
    const {actor}=state,[mode,yaw,pitch]=renderer.viewAngles();
    const changedMap=lastMap!==state.map || lastGame!==game;
    if(changedMap){reset();lastMap=state.map;lastGame=game;}
    const distance=Math.hypot(actor.x-previousX,actor.y-previousY,(actor.z??0)-previousZ);
    const cut=lastTime!==null && (lastMode!==mode || state.arrival!==lastArrival ||
      state.warpSequence!==lastWarp || distance>120 || time<lastTime);
    if(cut){prediction.reset();movingUntil=0;}
    const lead=prediction.observe(time,yaw,pitch);
    if(!cut && lastTime!==null && time>lastTime){
      const elapsed=time-lastTime;
      // Campaign bodies publish accepted chart poses at their walking/riding
      // cadence. Between inputs several display frames see the same pose.
      if(actor.vx==null && actor.vz==null){
        if(elapsed>=150 || distance>32)movingUntil=0;
        else if(distance>=1)movingUntil=time+280;
      }
    }
    const gap=lastTime===null?0:time-lastTime;
    lastTime=time;lastMode=mode;lastArrival=state.arrival;lastWarp=state.warpSequence;
    previousX=actor.x;previousY=actor.y;previousZ=actor.z??0;
    const holdingTurn=turn?.phase==='planning' || turn?.phase==='waiting';
    const thaw=holding && !holdingTurn;
    // Looking changes presentation immediately, even when the turn clock
    // has suspended movement. Restore opacity before painting the new still.
    const cameraChanged=renderer.cameraInputRevision!==paintedCameraRevision;
    // The drawing buffer still has its old size until the next paint.
    // Compare the displayed rectangle before reusing a held image.
    const resized=holdingTurn && (holding || savedMap) && (savedWidth!==source.clientWidth ||
      savedHeight!==source.clientHeight || savedRatio!==view.devicePixelRatio);
    if(resized)savedMap=null;
    if(thaw || serial!==turn?.serial || resized || (holdingTurn && cameraChanged))release();
    if(holdingTurn && !holding && !cameraChanged && savedMap===state.map &&
        still.width===source.width && still.height===source.height)showStill();
    const moved=Math.hypot(actor.x-startX,actor.y-startY,(actor.z??0)-startZ)>120;
    if(changedMap || moved || cut || revision!==game.predictionRevision ||
        serial!==turn?.serial || round!==turn?.round || phase!==turn?.phase){
      cancel();revision=game.predictionRevision;serial=turn?.serial;round=turn?.round;phase=turn?.phase;
      startX=actor.x;startY=actor.y;startZ=actor.z??0;
    }
    const moving=time<movingUntil || Math.hypot(actor.vx??0,actor.vy??0,actor.vz??0)>=1;
    if((!holdingTurn && (gap>45 || !moving && !lead.active)) || doc.hidden){
      cancel();
    }else{
      const job=pending??{};
      Object.assign(job,{state,time,game,turn,holdingTurn,moving,lead,stamp:performance.now(),cameraRevision:renderer.cameraInputRevision});
      if(!pending)schedule(job);
    }
    return {hold:holdingTurn,paint:holdingTurn?!holding:thaw};
  }
  return {prepare,painted,reset,get holding(){return holding;}};
}
