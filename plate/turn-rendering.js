// A turn owns the displayed image until playback. Capture in the same callback
// as the paint, before WebGL is allowed to discard its presentation buffer.
export function createTurnRendering(renderer,onForecast){
  const source=renderer.frameSource(),doc=source.ownerDocument,view=doc.defaultView;
  const still=doc.createElement('canvas');
  still.className='play-turn-frame';
  still.setAttribute('aria-hidden','true');
  let holding=false,opacity='',pending=null,forecast=null,point=null,lastMap=null,savedMap=null;
  let paintedCameraRevision=null;
  let serial=null,revision=null,preparationRound=null,lastYaw=null,lastPitch=null,lastTime=null;
  const preparedViews=new Map();
  let forecastDone=false,viewIndex=0;
  let startX=0,startY=0,startZ=0;
  let previousX=0,previousY=0,previousZ=0,movingUntil=0;
  let yawLead=0,pitchLead=0,lookUntil=0;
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
  function cancel(){
    if(pending!==null){
      if(view.requestIdleCallback)view.cancelIdleCallback(pending);
      else view.clearTimeout(pending);
      pending=null;
    }
    forecast=null;point=null;forecastDone=false;viewIndex=0;preparedViews.clear();
  }
  function reset(){
    release();cancel();lastMap=savedMap=null;lastTime=null;lookUntil=movingUntil=0;
    if(still.width!==1 || still.height!==1){still.width=1;still.height=1;}
  }
  function prepare(state,time,game){
    const turn=game.playTurn;
    const {actor}=state,[,yaw,pitch]=renderer.viewAngles();
    const changedMap=lastMap!==state.map;
    if(changedMap){reset();lastMap=state.map;}
    if(!changedMap && lastTime!==null && time>lastTime){
      const elapsed=time-lastTime;
      // Campaign bodies publish accepted chart poses at their walking/riding
      // cadence. Between inputs several display frames see the same pose.
      if(actor.vx==null && actor.vz==null){
        const distance=Math.hypot(actor.x-previousX,actor.y-previousY,(actor.z??0)-previousZ);
        if(elapsed>=150 || distance>32)movingUntil=0;
        else if(distance>=1)movingUntil=time+280;
      }
      const delta=Math.atan2(Math.sin(yaw-lastYaw),Math.cos(yaw-lastYaw));
      const dp=pitch-lastPitch;
      if(elapsed<150 && Math.hypot(delta,dp)/elapsed>.0006){
        const lead=140/elapsed;
        yawLead=Math.max(-.65,Math.min(.65,delta*lead));
        pitchLead=Math.max(-.35,Math.min(.35,dp*lead));
        lookUntil=time+180;
      }
    }
    const gap=lastTime===null?0:time-lastTime;
    lastTime=time;lastYaw=yaw;lastPitch=pitch;
    previousX=actor.x;previousY=actor.y;previousZ=actor.z??0;
    const holdingTurn=turn?.phase==='planning' || turn?.phase==='waiting';
    const thaw=holding && !holdingTurn;
    // Looking changes presentation immediately, even when the turn clock
    // has suspended movement. Restore opacity before painting the new still.
    const cameraChanged=renderer.cameraInputRevision!==paintedCameraRevision;
    if(thaw || serial!==turn?.serial || (holdingTurn && cameraChanged))release();
    if(holdingTurn && !holding && !cameraChanged && savedMap===state.map &&
        still.width===source.width && still.height===source.height)showStill();
    const moved=Math.hypot(actor.x-startX,actor.y-startY,(actor.z??0)-startZ)>120;
    const recoveryRound=turn?.recovery?turn.round:null;
    if(changedMap || moved || revision!==game.predictionRevision || serial!==turn?.serial || preparationRound!==recoveryRound){
      cancel();revision=game.predictionRevision;serial=turn?.serial;preparationRound=recoveryRound;
      startX=actor.x;startY=actor.y;startZ=actor.z??0;
    }
    const looking=time<lookUntil,moving=time<movingUntil || Math.hypot(actor.vx??0,actor.vy??0,actor.vz??0)>=1;
    if((!holdingTurn && (gap>45 || !moving && !looking)) || doc.hidden){
      cancel();
    }else if(pending===null){
      const work=idle=>{
        pending=null;
        if(doc.hidden || state.map!==lastMap || game.predictionRevision!==revision ||
            game.playTurn?.serial!==serial || game.playTurn?.round!==turn?.round)return;
        const localPreparation=turn?.recovery?.local && turn.phase==='planning';
        const preparing=holdingTurn && turn?.recovery?.planningMs===30000;
        const budget=preparing?8:holdingTurn?4:2;
        const slack=idle?Math.min(budget,Math.max(holdingTurn && idle.didTimeout?1:0,idle.timeRemaining())):holdingTurn?budget:1;
        if(slack<.5)return;
        const deadline=performance.now()+slack;
        forecast??=game.turnPredictions();
        // Advance through short batches of simulated ticks. The forecast yields
        // positions without ticking the live map or committing a player input.
        while(!forecastDone && performance.now()<deadline){
          const next=forecast.next();
          if(next.done){forecastDone=true;break;}
          if(next.value){
            point=next.value;
            if(preparing)preparedViews.set(point.choice+'/'+Math.ceil(point.seconds),point);
            onForecast?.(point,game.playTurn);
            if(game.playTurn?.source!=='network')game.warmTerrain?.(point);
            // The chosen movement is the first forecast at each time step.
            // Resume after warming the visible path through the upcoming turn.
            if(localPreparation && point.seconds>=turn.turnSizeMs/1000)forecastDone=true;
            break;
          }
        }
        if(performance.now()<deadline){
          let predicted=point??actor;
          if(preparing && forecastDone && !localPreparation){
            const poses=[actor,...preparedViews.values()];
            const index=viewIndex++;
            const yaw=[0,-0.35,0.35][Math.floor(index/poses.length)%3];
            predicted={...poses[index%poses.length],yawDelta:yaw};
          }
          const ready=renderer.warmView(looking?{...predicted,yawDelta:yawLead,pitchDelta:pitchLead}:predicted,actor,deadline);
          if(localPreparation && forecastDone && ready && !game.preparingTerrain)game.finishPreparation(turn.round);
        }
      };
      pending=view.requestIdleCallback?view.requestIdleCallback(work,holdingTurn?{timeout:120}:undefined):view.setTimeout(()=>work(null),0);
    }
    return {hold:holdingTurn,paint:holdingTurn?!holding:thaw};
  }
  return {prepare,painted,reset,get holding(){return holding;}};
}
