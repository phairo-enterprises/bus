// A second expensive draw in the same scene starts a finite recovery run.
// Use measured paint cost here. Network receipts and idle frame gaps supply
// no evidence about the cost of drawing the scene.
export function createRenderPressureHistory() {
  let previous=null,pending=null,lastPaint=null,healthySince=null,episode=false,active=true,scene=null;
  function clearSamples(){previous=pending=lastPaint=healthySince=null;}
  function sample(now,cost) {
    if(!Number.isFinite(now) || !Number.isFinite(cost) || cost<50)return;
    if(previous && now>previous.time && now-previous.time<=10000){
      const worst=Math.max(previous.cost,cost);
      const total=worst>=500?20:worst>=200?10:5;
      pending={time:now,total:Math.max(total,pending && now-pending.time<=3000?pending.total:0)};
    }
    previous={time:now,cost};
  }
  function note(now,cost,gap=0,overBudget=false,changed=true,sceneId=null) {
    if(scene!==sceneId){
      if(scene!==null){clearSamples();episode=false;}
      scene=sceneId;
    }
    active=changed;
    if(!active || !Number.isFinite(now) || !Number.isFinite(cost) || cost<0){clearSamples();return;}
    // WebGL can submit a costly frame before the GPU finishes. Count that
    // frame once, only if drawing exceeded its geometry/effect budget and
    // the very next display callback was delayed.
    const delayed=lastPaint?.overBudget && lastPaint.cost<50 && gap>=50 && Math.abs(now-lastPaint.time-gap)<2;
    if(delayed)sample(lastPaint.time,gap);
    sample(now,cost);
    // Only a continuous interval of healthy, changing real-time views can
    // end this episode. A still frame or a planning pause earns no credit.
    if(episode){
      if(delayed || cost>=50 || overBudget && gap>=50)healthySince=null;
      else{
        if(!lastPaint || now-lastPaint.time>100)healthySince=null;
        healthySince??=now;
        if(now-healthySince>=10000){episode=false;previous=pending=null;}
      }
    }
    lastPaint={time:now,cost,overBudget};
  }
  function take(now) {
    const total=pending && now-pending.time<=3000?pending.total:0;
    if(total){
      const continuation=episode;
      episode=true;clearSamples();
      return {total,continuation};
    }
    pending=null;
    return null;
  }
  return {note,take,get allowFallback(){return active && !episode;},get preparationPending(){return Boolean(pending && !episode);},
    held(recovery){if(recovery)episode=true;clearSamples();},
    reset(){active=true;episode=false;scene=null;clearSamples();}};
}

export function renderRecovery(total,index=1,continuation=false) {
  return {total,index,size:total===5?500:1000,planningMs:index===1 && !continuation?30000:1500};
}
