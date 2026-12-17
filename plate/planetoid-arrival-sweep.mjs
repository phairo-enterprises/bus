// Sweep real, saved native exit checkpoints. Every lane is an authored
// ordered set of neighboring arrivals in speed/angle space, with the same
// exit, piece revision, movement revision, and categorical movement state.
// Do not connect separate lanes, or interpolate checkpoints across them.
import {fluidAtCrossing} from './planetoid-joins.mjs';

function outcome(result) {
  if(result?.kind==='exit'&&result.exitId!=null&&result.arrivalBand!=null)
    return JSON.stringify(['exit',result.exitId,result.arrivalBand]);
  if(result?.kind==='landing'&&result.terminal===true&&result.exitId!=null&&result.arrivalBand!=null)
    return JSON.stringify(['landing',result.exitId,result.arrivalBand]);
  return null;
}

export async function sweepPlanetoidArrivals({lanes,inputSequence,replay,coarseCount=5,maxProbesPerLane=32}) {
  if(!Number.isInteger(coarseCount)||coarseCount<2||
    !Number.isInteger(maxProbesPerLane)||maxProbesPerLane<coarseCount ||
    !Array.isArray(inputSequence)||typeof replay!=='function')
    throw Error('Invalid planetoid sweep inputs.');
  const reports=[];
  const inputs=structuredClone(inputSequence);
  for(const lane of lanes) {
    const {id,captures}=lane, seen=new Map(),last=captures.length-1;
    const first=captures[0];
    if(first&&(!first.pieceRevision||!first.movementRevision||
      captures.some(c=>c.pieceRevision!==first.pieceRevision||c.movementRevision!==first.movementRevision||
        c.exitId!==first.exitId||c.stateClass!==first.stateClass||c.exitId==null||c.stateClass==null||
        c.nativeCheckpoint==null||!Number.isInteger(c.crossingTick)||c.crossingTick<0||
        !Number.isFinite(c.speed)||!Number.isFinite(c.heading))))
      throw Error('Arrival lane mixes revisions or is missing native checkpoint data: '+id);
    async function probe(index) {
      if(seen.has(index)||seen.size>=maxProbesPerLane)return;
      const capture=captures[index];
      // The adapter starts from the exact checkpoint (including input state
      // and active fluid) at its crossing tick; both this and the input rows
      // are cloned so no probe can change the next one's starting data.
      const result=await replay({capture:structuredClone(capture),
        inputs:structuredClone(inputs),fluidAtCrossing});
      const landing=outcome(result);
      seen.set(index,{index,result:result??{kind:'replay-no-result'},landing});
    }
    const n=Math.min(coarseCount,captures.length);
    for(let i=0;i<n;i++)await probe(n===1?0:Math.round(i*last/(n-1)));
    let changed=true;
    while(changed&&seen.size<maxProbesPerLane) {
      changed=false;
      const observed=[...seen.values()].sort((a,b)=>a.index-b.index);
      for(let i=1;i<observed.length&&seen.size<maxProbesPerLane;i++) {
        const [a,b]=[observed[i-1],observed[i]];
        if(b.index-a.index<=1||a.landing===b.landing)continue;
        await probe(Math.floor((a.index+b.index)/2));
        changed=true;
      }
    }
    const observed=[...seen.values()].sort((a,b)=>a.index-b.index);
    const bands=[], unresolved=[], failures=[];
    let band=null, prior=null;
    for(const sample of observed) {
      const skip=prior&&sample.index-prior.index>1;
      if(skip)unresolved.push({after:prior.index,before:sample.index,
        kind:prior.landing===sample.landing?'unsampled-interior':'unresolved-boundary'});
      if(!sample.landing) {
        const {kind,reason,candidateIds}=sample.result;
        failures.push({index:sample.index,kind,reason,candidateIds});
        band=null;
      } else {
        if(!band||skip||band.landing!==sample.landing) {
          band={landing:sample.landing,indices:[]};
          bands.push(band);
        }
        band.indices.push(sample.index);
      }
      prior=sample;
    }
    for(const band of bands) {
      const b=band.indices.map(i=>captures[i]);
      band.usableObservedRange=b.length>1&&new Set(b.map(c=>c.speed)).size>1&&
        new Set(b.map(c=>c.heading)).size>1;
      band.ordinaryNpc=band.usableObservedRange&&lane.precision!==true;
    }
    reports.push({id,observed,failures,unresolved,bands});
  }
  return reports;
}
