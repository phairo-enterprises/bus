// A turn owns the displayed image until playback. Capture in the same callback
// as the paint, before WebGL is allowed to discard its presentation buffer.
export function createTurnRendering(renderer,onForecast){
  const source=renderer.frameSource(),doc=source.ownerDocument,view=doc.defaultView;
  const still=doc.createElement('canvas');
  still.className='play-turn-frame';
  still.setAttribute('aria-hidden','true');
  let holding=false,opacity='',pending=null,forecast=null,point=null,lastMap=null,savedMap=null;
  let serial=null,revision=null,lastYaw=null,lastPitch=null,lastTime=null;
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
    const ctx=still.getContext('2d',{alpha:false});
    if(!ctx)return;
    try{ctx.drawImage(source,0,0);}catch{return;}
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
  function painted(map,hold,cost,gap){
    savedMap=null;
    // A slow paint frequently triggers the turn on the following animation
    // callback. Keep its exact pixels now so that callback can skip the draw.
    if(hold || cost>=50 || gap>=150)remember(map);
    if(hold)showStill();
  }
  function cancel(){
    if(pending!==null){
      if(view.requestIdleCallback)view.cancelIdleCallback(pending);
      else view.clearTimeout(pending);
      pending=null;
    }
    forecast=null;point=null;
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
    if(thaw || serial!==turn?.serial)release();
    if(holdingTurn && !holding && savedMap===state.map &&
        still.width===source.width && still.height===source.height)showStill();
    const moved=Math.hypot(actor.x-startX,actor.y-startY,(actor.z??0)-startZ)>120;
    if(changedMap || moved || revision!==game.predictionRevision || serial!==turn?.serial){
      cancel();revision=game.predictionRevision;serial=turn?.serial;
      startX=actor.x;startY=actor.y;startZ=actor.z??0;
    }
    const looking=time<lookUntil,moving=time<movingUntil || Math.hypot(actor.vx??0,actor.vy??0,actor.vz??0)>=1;
    if((!holdingTurn && (gap>45 || !moving && !looking)) || doc.hidden){
      cancel();
    }else if(pending===null){
      const work=idle=>{
        pending=null;
        if(doc.hidden || state.map!==lastMap || game.predictionRevision!==revision ||
            game.playTurn?.serial!==serial)return;
        const slack=idle?Math.min(holdingTurn?4:2,Math.max(holdingTurn && idle.didTimeout?1:0,idle.timeRemaining())):holdingTurn?3:1;
        if(slack<.5)return;
        const deadline=performance.now()+slack;
        forecast??=game.turnPredictions();
        // Advance through short batches of simulated ticks. The forecast yields
        // positions without ticking the live map or committing a player input.
        do{
          const next=forecast.next();
          if(next.done)break;
          if(next.value){
            point=next.value;
            onForecast?.(point,game.playTurn);
            if(game.playTurn?.source!=='network')game.warmTerrain?.(point);
            break;
          }
        }while(performance.now()<deadline);
        if(performance.now()<deadline){
          const predicted=point??actor;
          renderer.warmView(looking?{...predicted,yawDelta:yawLead,pitchDelta:pitchLead}:predicted,actor,deadline);
        }
      };
      pending=view.requestIdleCallback?view.requestIdleCallback(work,holdingTurn?{timeout:120}:undefined):view.setTimeout(()=>work(null),0);
    }
    return {hold:holdingTurn,paint:holdingTurn?!holding:thaw};
  }
  return {prepare,painted,reset,get holding(){return holding;}};
}
