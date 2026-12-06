import {peerRewindSlots} from '../../../plate/strawman-turn.js';
// An admitted race already has two ordered seats. The gateway keeps each seat's
// script private until both have locked it, including during retries and polls.
const denied=error=>({status:409,error});
const slots=value=>Number.isSafeInteger(value) && value>=0;
const axis=value=>[-1,0,1].includes(value);
function validPlan(p) {
  return p && axis(p.x) && axis(p.z) && typeof p.jump==='boolean' &&
    ['continue','stop','reverse'].includes(p.reaction) && ['continue','stop','reverse'].includes(p.landing) && [15,30].includes(p.length);
}
export function raceTurnView(link,index) {
  const round=link.turn;
  if(!round)return null;
  const released=round.plans.every(Boolean), locked=round.holds.every(slots);
  return {round:round.id,source:round.source,previousResume:round.previousResume,held:slots(round.holds[index]),submitted:Boolean(round.plans[index]),
    seam:locked?Math.min(...round.holds):null,done:round.done[index]!==null,dispute:round.dispute??null,
    plans:released?round.plans:null,complete:round.complete===true,resume:round.resume===true,
    ...(round.recovery?{recovery:round.recovery}:{})};
}
export function advanceRaceTurn(link,index,m) {
  if(link.kind!=='race' || !link.turns || (link.phase!=='open' && !link.turn))return denied('Pressure turns are unavailable.');
  let r=link.turn;
  if(!Number.isSafeInteger(m.round) || m.round<1)return denied('Invalid turn.');
  if(m.op==='turnHold' && m.recoveryTotal!==undefined && ![5,10,20].includes(m.recoveryTotal))return denied('Invalid rendering horizon.');
  if(!r?.dispute && m.op==='turnHold' && (!r || r.complete) && m.round===(r?.id??0)+1){
    if(!slots(m.slot) || !['rendering','network'].includes(m.source))return denied('Invalid turn boundary.');
    const prior=r?.recovery;
    const recovery=prior && prior.index<prior.total?{index:prior.index+1,total:prior.total}:null;
    link.turn=r={id:m.round,source:m.source,previousResume:r?.resume===true,holds:[null,null],plans:[null,null],done:[null,null]};
    if(recovery){r.recovery=recovery;r.source='rendering';}
  }
  if(!r || r.id!==m.round)return denied('Turn has changed.');
  if(r.dispute)return {ok:true,turn:raceTurnView(link,index)};
  if(m.op==='turnHold'){
    if(!slots(m.slot) || r.holds[index]!==null && r.holds[index]!==m.slot)return denied('Turn boundary already set.');
    if(m.recoveryTotal && !r.holds.every(slots) && (!r.recovery || r.recovery.index===1)){
      r.recovery={index:1,total:Math.max(m.recoveryTotal,r.recovery?.total??0)};
      r.source='rendering';
    }
    r.holds[index]=m.slot;
    if(r.holds.every(slots) && Math.abs(r.holds[0]-r.holds[1])>=peerRewindSlots)r.dispute={reason:'history'};
  } else if(m.op==='turnMissingBoundary'){
    if(!r.holds.every(slots))return denied('Turn boundary is still pending.');
    r.dispute={reason:'history'};
  } else if(m.op==='turnPlan'){
    if(!r.holds.every(slots) || !validPlan(m.plan))return denied('Invalid turn script.');
    const {x,z,jump,reaction,landing,length}=m.plan,plan={x,z,jump,reaction,landing,length};
    if(r.plans[index] && JSON.stringify(r.plans[index])!==JSON.stringify(plan))return denied('Turn already submitted.');
    r.plans[index]=plan;
  } else if(m.op==='turnDone'){
    if(!r.plans.every(Boolean) || typeof m.healthy!=='boolean' || !Array.isArray(m.end) || m.end.length!==8 || !m.end.every(Number.isSafeInteger))return denied('Invalid turn receipt.');
    if(r.done[index] && JSON.stringify(r.done[index].end)!==JSON.stringify(m.end))return denied('Receipt already submitted.');
    r.done[index]??={end:m.end,healthy:m.healthy};
    if(r.done.every(Boolean)){
      if(JSON.stringify(r.done[0].end)!==JSON.stringify(r.done[1].end))r.dispute={reason:'replay',ends:r.done.map(d=>d.end)};
      else {r.complete=true;r.resume=(!r.recovery || r.recovery.index===r.recovery.total) && r.done.every(d=>d.healthy);}
    }
  } else return denied('Unknown turn operation.');
  return {ok:true,turn:raceTurnView(link,index)};
}
