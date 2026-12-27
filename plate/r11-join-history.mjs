import {nativeMovementHistory} from './native-movement-history.js';
import {nativeReplayIdentity} from './native-exact-replay.js';

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

// Detached, in-memory observation for one fresh local World join. The owner
// supplies its running recorder and verified origin. No wire or save writes.
export function beginR11JoinHistory(local,requestTick){
  const prefix=local.save();
  if(!Number.isSafeInteger(requestTick) || requestTick<1 ||
     prefix.details.length!==requestTick || prefix.exact?.steps?.length!==requestTick ||
     !same(prefix.exact.identity,nativeReplayIdentity()))
    throw Error('Fresh current World history required.');
  let copy=nativeMovementHistory(prefix),pending=null,last=requestTick;
  function cancel(){copy=null;pending=null;}
  function gap(){cancel();throw Error('Discontinuous native Free Spawn history.');}
  function prepare(body,plan,map,limit,skills,basis,frame,tick){
    if(!copy || pending || frame!==last || tick!==last+1 || body.logicTick!==frame ||
       map.id!=='backup-strats' || map.surveyRevision!==11 || plan.id!=='gravy')gap();
    pending=copy.prepare(body,plan,map,limit,skills,basis,frame,tick);
    if(!pending?.geometry || pending.boundary)gap();
    return pending;
  }
  function record(tick,body,input,sample){
    if(!copy || !pending || sample!==pending || tick!==last+1 || body.logicTick!==tick)gap();
    copy.record(tick,body,input,pending);
    pending=null;last=tick;
  }
  // The existing connection validates its own first sync before this handoff.
  function finish(current,ackTick,origin,acknowledgedSeatId){
    if(!copy || pending || current!==local || local.latest!==requestTick ||
       typeof acknowledgedSeatId!=='string' || acknowledgedSeatId!==origin?.seatId ||
       !Number.isSafeInteger(ackTick) || ackTick!==last)gap();
    const history=copy;
    cancel();
    const saved=history.save(),steps=saved.exact.steps;
    const first=saved.exact.collisions.find(x=>x.digest===steps[0]?.collision)?.data;
    if(steps.length!==last || saved.details.length!==last || origin?.tick!==0 || origin.frame!==0 ||
       origin.world!=='backup-strats' || origin.surveyRevision!==11 || first?.surveyRevision!==11 ||
       first.maxX!==origin.limit || !same(steps[0]?.seed,origin.body))gap();
    for(let i=0;i<last;i++){
      const s=steps[i];
      if(s.tick!==i+1 || s.frame!==i || s.worldTick!==i+1 || saved.details[i][0]!==i+1 ||
         s.boundary || s.component || !!s.seed!==(i===0 || i===requestTick))gap();
    }
    // Reopening a stock recording creates a genuine new seed on first append.
    // Keep it and require equality to the exact end of the earlier interval.
    const left=history.replay(requestTick);
    if(left?.start!==1 || !left.body || (last>requestTick &&
       !same(steps[requestTick].seed,left.body)))gap();
    const right=history.replay(last);
    if(!right?.body || right.start!==(last>requestTick?requestTick+1:1))gap();
    return saved;
  }
  return {prepare,record,finish,cancel};
}
