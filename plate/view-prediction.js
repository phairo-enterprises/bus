// Predict only the view used for idle geometry work. The camera never reads
// these estimates. Keep the existing look-ahead and angular limits in radians.
export const VIEW_LEAD_MS=140;
const names=['hold','rate','filtered','damped','trend'];
const models=names.length,stride=1+2*models,capacity=48;
const clamp=(n,limit)=>Math.max(-limit,Math.min(limit,n));
function wrap(angle){
  return Math.abs(angle)<=Math.PI?angle:Math.atan2(Math.sin(angle),Math.cos(angle));
}

function axis(){
  return {rate:0,filtered:0,streak:0,best:1,error:new Float64Array(models)};
}
function score(axis,history,offset,actual,weight){
  for(let i=0;i<models;i++){
    const error=Math.abs(wrap(actual-history[offset+i]));
    axis.error[i]+=weight*(error-axis.error[i]);
  }
  // Retain the current model on ties, notably during a steady pan.
  for(let i=0;i<models;i++)if(axis.error[i]+1e-12<axis.error[axis.best])axis.best=i;
}
function project(axis,history,offset,angle,delta,elapsed,limit){
  const rate=delta/elapsed;
  const reversed=rate*axis.rate<0;
  // A new stroke or a reversal of a sustained pan starts at the new rate.
  // Keep the filter live across isolated sign changes from noisy input.
  const starting=!rate || !axis.rate || (reversed && axis.streak>=3);
  axis.streak=!rate?0:reversed?1:Math.min(3,axis.streak+1);
  const lag=45;
  const smooth=starting?rate:axis.filtered+(rate-axis.filtered)*elapsed/(lag+elapsed);
  // A completed acceleration leaves a residual in the filter. Do not
  // extrapolate the residual once the measured rate has levelled off.
  const change=rate-axis.rate;
  const acceleration=change*(rate-smooth)>0?clamp((rate-smooth)/lag,Math.abs(change)/elapsed):0;
  const trend=rate+acceleration*(VIEW_LEAD_MS+elapsed)/2;
  axis.rate=rate;axis.filtered=smooth;
  history[offset]=angle;
  history[offset+1]=angle+clamp(rate*VIEW_LEAD_MS,limit);
  history[offset+2]=angle+clamp(smooth*VIEW_LEAD_MS,limit);
  history[offset+3]=angle+clamp(smooth*VIEW_LEAD_MS/2,limit);
  history[offset+4]=angle+(trend*rate>0?clamp(trend*VIEW_LEAD_MS,limit):0);
  return history[offset+(starting?1:axis.best)]-angle;
}

export function createViewPrediction(){
  // Fixed-size ring of absolute target angles. One spare row holds the newest
  // projection when the display produces more than 48 samples in 140 ms.
  const history=new Float64Array((capacity+1)*stride);
  const yaw=axis(),pitch=axis();
  let time=null,lastYaw=0,lastPitch=0,first=0,count=0,evaluated=0,scoredAt=0;
  const still={yaw:0,pitch:0,active:false};
  function reset(){
    time=null;first=count=evaluated=0;
    for(const a of [yaw,pitch]){a.rate=a.filtered=a.streak=0;a.best=1;a.error.fill(0);}
  }
  function observe(now,y,p){
    if(!Number.isFinite(now) || !Number.isFinite(y) || !Number.isFinite(p)){
      reset();return still;
    }
    const elapsed=now-time,dy=wrap(y-lastYaw),dp=wrap(p-lastPitch);
    // A discontinuity is not evidence of camera velocity. Separate both
    // axes even for a single-axis jump so no old score crosses a cut.
    if(time===null || elapsed<=0 || elapsed>=150 || Math.abs(dy)>.65 || Math.abs(dp)>.35){
      if(time!==null)reset();
      time=now;lastYaw=y;lastPitch=p;
      return still;
    }
    while(count && history[first*stride]<=now){
      const offset=first*stride,due=history[offset];
      // Evaluate at the original target instant, not at the late sample.
      // Linear interpolation follows the short arc through +/- pi.
      const fraction=(due-time)/elapsed;
      const weight=evaluated ? (due-scoredAt)/(240+due-scoredAt) : 1;
      score(yaw,history,offset+1,lastYaw+fraction*dy,weight);
      score(pitch,history,offset+1+models,lastPitch+fraction*dp,weight);
      scoredAt=due;evaluated++;first=(first+1)%capacity;count--;
    }
    time=now;lastYaw=y;lastPitch=p;
    if(Math.hypot(dy,dp)<=.0006*elapsed){
      // Tiny pointer steps can continue after every earlier projection
      // has matured. Keep the scores, but start the next stroke at its
      // measured speed instead of blending in a long-finished pan.
      if((!dy && !dp) || !count)yaw.rate=yaw.filtered=yaw.streak=pitch.rate=pitch.filtered=pitch.streak=0;
      return still;
    }
    const offset=(count<capacity?(first+count)%capacity:capacity)*stride;
    history[offset]=now+VIEW_LEAD_MS;
    if(count<capacity)count++;
    return {active:true,
      yaw:project(yaw,history,offset+1,y,dy,elapsed,.65),
      pitch:project(pitch,history,offset+1+models,p,dp,elapsed,.35)};
  }
  function inspect(){
    const status=a=>({winner:names[a.best],errors:Array.from(a.error)});
    return {pending:count,evaluated,yaw:status(yaw),pitch:status(pitch)};
  }
  return {observe,reset,inspect};
}
