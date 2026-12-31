/* Virtual expiration contract, no real charge, deletion, or admission.
 * Input rules and event receipts come from the existing network authority.
 * Keep every accepted event rather than replacing the prior state.
 */
const requireThat=(condition,message)=>{if(!condition)throw Error(message)};
const isId=x=>typeof x==='string'&&x.length>0&&x.length<=256;
const units=x=>{requireThat(typeof x==='string'&&/^(0|[1-9][0-9]*)$/.test(x),'Exact virtual amount required');return BigInt(x)};
const instant=x=>Number.isSafeInteger(x)&&x>=0;
const snapshot=x=>JSON.parse(JSON.stringify(x));
// One fork, one membership or stored object. External proof validation must
// authorize the event before it is applied; never infer identities or prices.
export function replayExpiration(events){
  let state=null;const seen=new Map(),evidence=[];
  for(const e of events){
    requireThat(isId(e?.id)&&isId(e.fork)&&isId(e.subject)&&isId(e.actor)&&instant(e.at),'Invalid event identity');
    const fingerprint=JSON.stringify(e);
    if(seen.has(e.id)){requireThat(seen.get(e.id)===fingerprint,'Conflicting event ID');continue}
    requireThat(!state||e.fork===state.fork&&e.subject===state.subject&&e.at>=state.lastAt,'Cross-fork or out-of-order event');
    if(e.type==='subscribe'){
      requireThat(!state&&instant(e.paidThrough)&&e.paidThrough>e.at&&isId(e.unit),'Invalid subscription');
      const paid=units(e.virtualPaid),reserve=units(e.deletionReserve);
      requireThat(reserve>0n&&reserve<=paid,'Deletion fee must be reserved from virtual payment');
      state={fork:e.fork,subject:e.subject,member:e.actor,unit:e.unit,paidThrough:e.paidThrough,totalVirtualPaid:paid.toString(),reservedDeletion:reserve.toString(),status:'active',job:null};
    }else if(e.type==='renew'){
      requireThat(state?.status==='active'&&e.actor===state.member&&e.at<state.paidThrough&&e.unit===state.unit&&instant(e.paidThrough)&&e.paidThrough>state.paidThrough,'Renewal unavailable');
      const paid=units(e.virtualPaid),extra=units(e.additionalDeletionReserve);
      requireThat(paid>0n&&extra<=paid,'Invalid virtual renewal fee');
      state={...state,paidThrough:e.paidThrough,totalVirtualPaid:(units(state.totalVirtualPaid)+paid).toString(),reservedDeletion:(units(state.reservedDeletion)+extra).toString()};
    }else if(e.type==='expire'){
      requireThat(state?.status==='active'&&e.at>=state.paidThrough,'Not expired');
      state={...state,status:'deletion-pending',job:{id:e.id,virtualFee:state.reservedDeletion,unit:state.unit,assignedTo:null,evidenceRetained:true}};
    }else if(e.type==='assign-deletion'){
      requireThat(state?.status==='deletion-pending'&&e.jobId===state.job.id&&state.job.assignedTo===null&&e.actor!==state.member,'Deletion job requires a different participant');
      state={...state,job:{...state.job,assignedTo:e.actor}};
    }else throw Error('Unsupported virtual expiration event');
    state={...state,lastAt:e.at};
    seen.set(e.id,fingerprint);evidence.push(snapshot(e));
  }
  return {state:snapshot(state),evidence};
// No handler here performs deletion, moves funds, or grants membership.
}
