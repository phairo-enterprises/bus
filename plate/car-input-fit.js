import {CAR_LIMITS, CAR_MODEL, carPose, createCarState, stepCar} from '../spacetimedb/src/world/car-movement.mjs';

const hz = CAR_LIMITS.tickHz;
const maxTicks = 7200;
const maxRuns = 2048;
const maxGapMs = 1250;
const maxSearchTicks = 800000;
const defaults = {horizontalMm:75, verticalMm:50, headingMrad:4};
const zero = {drive:0, brake:0, steer:0};
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const quantize = (n, lo = -1000) => clamp(Math.round(n), lo, 1000) || 0;
const boundedInteger = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;
const wrap = angle => angle - Math.round(angle / (2 * Math.PI * 1000)) * (2 * Math.PI * 1000);

// Project the chord onto the middle body heading, retaining reverse motion.
// A circular arc has chord/arc = sinc(half the heading change).
function signedArc(from, to) {
  const half = wrap(to.yawMrad - from.yawMrad) / 2000;
  const direction = from.yawMrad / 1000 + half;
  const chord = (to.xMm-from.xMm)*Math.cos(direction) + (to.yMm-from.yMm)*Math.sin(direction);
  return Math.abs(half) < 1e-6 ? chord : chord*half/Math.sin(half);
}

function initialSpeed(points) {
  const [a,b,c] = points;
  const ab = b.tMs-a.tMs;
  const first = signedArc(a,b)*1000/ab;
  if (!c) return Math.round(first);
  const bc = c.tMs-b.tMs;
  const second = signedArc(b,c)*1000/bc;
  // Segment averages occur half a sample interval from either end. Limit
  // extrapolation across a change of manoeuvre to the car's braking authority.
  const change = (second-first)*ab/(ab+bc);
  const limit = CAR_LIMITS.brakeMmps2*ab/2000;
  return Math.round(first-clamp(change,-limit,limit));
}

function difference(point, before, after, fraction) {
  const sample = key => before[key]+(after[key]-before[key])*fraction;
  const yaw = before.yawMrad+wrap(after.yawMrad-before.yawMrad)*fraction;
  return {horizontalMm:Math.hypot(sample('xMm')-point.xMm, sample('yMm')-point.yMm),
    verticalMm:Math.abs(sample('zMm')-point.zMm), headingMrad:Math.abs(wrap(yaw-point.yawMrad))};
}

const emptyError = () => ({horizontalMm:0,verticalMm:0,headingMrad:0});
function include(peak, e) {
  peak.horizontalMm = Math.max(peak.horizontalMm,e.horizontalMm);
  peak.verticalMm = Math.max(peak.verticalMm,e.verticalMm);
  peak.headingMrad = Math.max(peak.headingMrad,e.headingMrad);
}
function record(stats, peak) {
  stats.maxHorizontalMm = Math.max(stats.maxHorizontalMm,peak.horizontalMm);
  stats.maxVerticalMm = Math.max(stats.maxVerticalMm,peak.verticalMm);
  stats.maxHeadingMrad = Math.max(stats.maxHeadingMrad,peak.headingMrad);
}

// Adjacent chord speeds constrain the otherwise hidden end velocity. A soft
// preference prevents a quantized position match from producing a large
// velocity error on the next interval. Admission still uses only actual poses.
function velocityHint(points,index) {
  if (!index) return null;
  const a=points[index-1], b=points[index];
  if (boundedInteger(b.speedMmps,-CAR_LIMITS.reverseMmps,CAR_LIMITS.forwardMmps)) {
    return {speed:b.speedMmps,horizon:Math.min(.2,2*(b.tMs-a.tMs)/1000)};
  }
  if (index+1>=points.length) return null;
  const c=points[index+1];
  const dt1=b.tMs-a.tMs, dt2=c.tMs-b.tMs;
  if (Math.min(dt1,dt2)<8) return null;
  const v1=signedArc(a,b)*1000/dt1, v2=signedArc(b,c)*1000/dt2;
  return {speed:(dt2*v1+dt1*v2)/(dt1+dt2),horizon:Math.min(.045,1.5*Math.min(dt1,dt2)/1000)};
}

function candidateInputs(state, target, seconds, previous, hint) {
  const pose = carPose(state), distance = signedArc(pose,target);
  const acceleration = 2*(distance-pose.speedMmps*seconds)/(seconds*seconds);
  const authority = acceleration >= 0 ? CAR_LIMITS.driveForwardMmps2 : CAR_LIMITS.driveReverseMmps2;
  const drive = quantize(1000*acceleration/authority);
  const steer = Math.abs(distance)<0.5 ? previous.steer :
    quantize(1e6*wrap(target.yawMrad-pose.yawMrad)/(distance*CAR_LIMITS.curvatureMradPerM));
  const brake = quantize(-Math.sign(pose.speedMmps)*acceleration*1000/CAR_LIMITS.brakeMmps2,0);
  const candidates = [previous,{drive,brake:0,steer},{drive:0,brake,steer},{drive:0,brake:0,steer}];
  if (hint) {
    const dv=(hint.speed-pose.speedMmps)/seconds;
    const limit=dv>=0?CAR_LIMITS.driveForwardMmps2:CAR_LIMITS.driveReverseMmps2;
    candidates.push({drive:quantize(1000*dv/limit),brake:0,steer},
      {drive:0,brake:quantize(-Math.sign(pose.speedMmps)*1000*dv/CAR_LIMITS.brakeMmps2,0),steer});
  }
  if (brake && distance*pose.speedMmps>0) {
    const stop = quantize(pose.speedMmps**2*1000/(2*Math.abs(distance)*CAR_LIMITS.brakeMmps2),0);
    candidates.push({drive:0,brake:stop,steer});
  }
  return candidates;
}

// Every attempted forward tick, including a failed bounded proposal, spends
// the same global budget. Branches can never publish an overflowing state.
function advance(state,ticks,input,stats) {
  let next=state, before=state;
  stats.attempts++;
  for (let i=0;i<ticks;i++) {
    before=next;
    stats.simulatedTicks++;
    try {
      next=stepCar(next,input);
    } catch (error) {
      if (!(error instanceof RangeError) || !error.message.includes('coordinate range')) throw error;
      return null;
    }
  }
  return {before,next};
}

// Compare the source clock with adjacent full simulation ticks. Multiple
// observations inside one tick share the same command and tick endpoints.
function fitInterval(state, ticks, group, previous, tolerances, stats, hint, collect=false) {
  const cache = new Map();
  let best, budgetHit = false;
  function evaluate(input) {
    const key = [input.drive,input.brake,input.steer].join(',');
    if (cache.has(key)) return;
    if (stats.simulatedTicks+ticks>maxSearchTicks) { budgetHit=true; return; }
    const result=advance(state,ticks,input,stats);
    if (!result) { cache.set(key,null); return; }
    const {before,next}=result;
    const a=carPose(before), b=carPose(next), peak=emptyError();
    let sum=0;
    for (const {point,fraction} of group) {
      const e=difference(point,a,b,fraction);
      include(peak,e);
      for (const k of Object.keys(defaults)) sum+=(e[k]/(tolerances[k]||1))**2;
    }
    // A zero tolerance requires exact agreement in the corresponding axis.
    let violation=0, cost=0;
    for (const k of Object.keys(defaults)) {
      if (peak[k]>tolerances[k]) violation++;
      cost=Math.max(cost,peak[k]/(tolerances[k]||1));
    }
    const change=Math.abs(input.drive-previous.drive)+Math.abs(input.brake-previous.brake)+Math.abs(input.steer-previous.steer);
    if (hint) {
      const speed=a.speedMmps+(b.speedMmps-a.speedMmps)*group.at(-1).fraction;
      const projectedErrorMm=(speed-hint.speed)*hint.horizon;
      cost=Math.hypot(cost,projectedErrorMm/(tolerances.horizontalMm||1));
    }
    const rank=[violation===0?0:1,cost,sum,change,Math.abs(input.drive)+input.brake+Math.abs(input.steer)];
    const candidate={input,next,peak,rank};
    cache.set(key,candidate);
    if (!best || less(rank,best.rank)) best=candidate;
  }
  const last=group.at(-1);
  const seconds=(ticks-1+last.fraction)/hz;
  const seeds=candidateInputs(state,last.point,seconds,previous,hint);
  for (const input of seeds) {
    evaluate(input);
    if (!collect && best?.rank[1]===0) return {best,budgetHit};
  }
  // An arc through zero speed can have the same net travel as braking or
  // coasting, but a different lateral endpoint. Search both control families
  // if the analytic inverse missed. All proposals run through the real step.
  if (collect || !best || best.rank[0]!==0) {
    const steer=seeds[1].steer;
    for (const amount of [-1000,-500,0,500,1000]) {
      for (const s of new Set([steer,previous.steer,0,-1000,1000])) {
        evaluate({drive:amount,brake:0,steer:s});
        if (amount>0) evaluate({drive:0,brake:amount,steer:s});
      }
    }
  }
  for (const stride of [128,32,8,2,1]) {
    if (!best || best.rank[1]===0 || budgetHit) break;
    const center=best.input;
    for (const delta of [-stride,stride]) {
      evaluate({...center,steer:quantize(center.steer+delta)});
      if (!center.brake) evaluate({...center,drive:quantize(center.drive+delta)});
      if (!center.drive) evaluate({...center,brake:quantize(center.brake+delta,0)});
    }
  }
  if (!collect) return {best,budgetHit};
  // Bounded, distinct terminal velocities provide alternative entries into
  // the next interval, all still satisfying the previous pose observations.
  const byVelocity=new Map();
  for (const option of cache.values()) {
    if (!option || option.rank[0]!==0) continue;
    const bucket=Math.round(carPose(option.next).speedMmps/10);
    if (!byVelocity.has(bucket) || less(option.rank,byVelocity.get(bucket).rank)) byVelocity.set(bucket,option);
  }
  const ordered=[...byVelocity.values()].sort((a,b)=>carPose(a.next).speedMmps-carPose(b.next).speedMmps);
  const alternatives=ordered.length<=8 ? ordered : Array.from({length:8},(_,i)=>ordered[Math.round(i*(ordered.length-1)/7)]);
  return {best,budgetHit,alternatives};
}
function less(a,b) {
  for (let i=0;i<a.length;i++) if (a[i]!==b[i]) return a[i]<b[i];
  return false;
}

// A sparse interval may contain an entry and an exit turn, even with identical
// endpoint headings. Estimate a middle heading from the chord, then verify two
// held commands at the real observations. No intermediate pose is admitted.
function splitInterval(state,ticks,items,previous,tolerances,stats,hint) {
  if (ticks<12) return {};
  const firstTicks=Math.floor(ticks/2), start=carPose(state), last=items.at(-1);
  const target=last.point, seconds=(ticks-1+last.fraction)/hz, midSeconds=firstTicks/hz;
  const distance=signedArc(start,target);
  if (Math.abs(distance)<1) return {};
  const acceleration=2*(distance-start.speedMmps*seconds)/(seconds*seconds);
  const firstDistance=midSeconds*(start.speedMmps+acceleration*midSeconds/2);
  if (Math.abs(firstDistance)<1) return {};
  const course=Math.atan2(target.yMm-start.yMm,target.xMm-start.xMm)*1000-(distance<0?Math.PI*1000:0);
  const endYaw=wrap(target.yawMrad-start.yawMrad);
  const midYaw=2*wrap(course-start.yawMrad)-(1-firstDistance/distance)*endYaw;
  const steer=quantize(midYaw*1e6/(firstDistance*CAR_LIMITS.curvatureMradPerM));
  const seeds=candidateInputs(state,target,seconds,previous,hint), tried=new Set();
  for (const proposal of [seeds[1],seeds[2],previous,zero]) {
    const input={...proposal,steer}, key=[input.drive,input.brake].join(',');
    if (tried.has(key)) continue;
    tried.add(key);
    if (stats.simulatedTicks+firstTicks>maxSearchTicks) return {budgetHit:true};
    const mid=advance(state,firstTicks,input,stats);
    if (!mid) continue;
    const result=fitInterval(mid.next,ticks-firstTicks,items,input,tolerances,stats,hint);
    if (result.best?.rank[0]===0) return {first:{ticks:firstTicks,input},best:result.best};
    if (result.budgetHit) return {budgetHit:true};
  }
  return {};
}

function appendRun(runs,ticks,input) {
  const {drive,brake,steer}=input, last=runs.at(-1);
  if (last && last[1]===drive && last[2]===brake && last[3]===steer) last[0]+=ticks;
  else runs.push([ticks,drive,brake,steer]);
}

export function fitCarPath(points,options={}) {
  const stats={attempts:0,simulatedTicks:0,reopenedIntervals:0,recoveredIntervals:0,splitIntervals:0,observations:0,totalTicks:0,
    maxHorizontalMm:0,maxVerticalMm:0,maxHeadingMrad:0};
  const fail=(reason,detail={})=>({ok:false,reason,...detail,stats});
  if (!Array.isArray(points) || points.length<2 || points.length>60001) return fail('observation-count');
  if (!options || typeof options!=='object' || Array.isArray(options)) return fail('invalid-options');
  const tolerances={...defaults,...options.tolerances};
  if (Object.keys(defaults).some(k=>!Number.isFinite(tolerances[k]) || tolerances[k]<0)) return fail('invalid-tolerance');
  stats.observations=points.length;
  const groups=[];
  for (let i=0;i<points.length;i++) {
    const p=points[i];
    if (!p || !boundedInteger(p.tMs,0,Number.MAX_SAFE_INTEGER) ||
        ['xMm','yMm','zMm'].some(k=>!boundedInteger(p[k],-2147483648,2147483647)) ||
        !boundedInteger(p.yawMrad,-3142,3142)) return fail('invalid-observation',{index:i});
    if (!i) continue;
    const gap=p.tMs-points[i-1].tMs;
    if (gap<=0 || gap>maxGapMs) return fail('observation-gap',{index:i});
    const elapsed=p.tMs-points[0].tMs;
    if (elapsed>maxTicks*1000/hz) return fail('tick-limit',{index:i});
    const tick=Math.ceil(elapsed*hz/1000);
    const fraction=(elapsed*hz-(tick-1)*1000)/1000;
    if (tick!==groups.at(-1)?.tick) groups.push({tick,items:[]});
    groups.at(-1).items.push({point:p,fraction,index:i});
  }
  stats.totalTicks=groups.at(-1).tick;
  const explicit=options.initialSpeedMmps??points[0].speedMmps;
  const inferred=explicit===undefined;
  const speed=inferred?clamp(initialSpeed(points),-CAR_LIMITS.reverseMmps,CAR_LIMITS.forwardMmps):explicit;
  if (!boundedInteger(speed,-CAR_LIMITS.reverseMmps,CAR_LIMITS.forwardMmps)) return fail('initial-speed');
  const p=points[0], gradePermille=options.gradePermille??0, gradeChangePer100m=options.gradeChangePer100m??0;
  if (!boundedInteger(gradePermille,-CAR_LIMITS.maxGradePermille,CAR_LIMITS.maxGradePermille)) return fail('unsupported-grade');
  if (!boundedInteger(gradeChangePer100m,-CAR_LIMITS.maxGradeChangePer100m,CAR_LIMITS.maxGradeChangePer100m)) return fail('unsupported-grade-change');
  const seed=createCarState({xMm:p.xMm,yMm:p.yMm,zMm:p.zMm,yawMrad:p.yawMrad,speedMmps:speed,gradePermille,gradeChangePer100m});
  const first=carPose(seed), seedError=difference(p,first,first,0);
  record(stats,seedError);
  if (seedError.headingMrad>tolerances.headingMrad) return fail('initial-heading',{index:0,error:seedError});
  stats.initialSpeedSource=inferred?'estimated':'supplied';
  let state=seed, beforeTick=0, previous=zero, prior=null;
  const runs=[];
  for (const {tick,items} of groups) {
    const ticks=tick-beforeTick;
    for (const {point,index} of items) {
      const verticalMm=Math.abs(point.zMm-p.zMm);
      if (gradePermille===0 && gradeChangePer100m===0 && verticalMm>tolerances.verticalMm) {
        stats.maxVerticalMm=Math.max(stats.maxVerticalMm,verticalMm);
        return fail('unsupported-elevation',{index,verticalMm});
      }
    }
    const hint=velocityHint(points,items.at(-1).index);
    let {best,budgetHit}=fitInterval(state,ticks,items,previous,tolerances,stats,hint);
    if (prior && best?.rank[0]!==0 && !budgetHit) {
      // A local miss can be caused by an earlier input which reached its pose
      // with the wrong speed. Reopen exactly one accepted interval on demand.
      stats.reopenedIntervals++;
      const retry=fitInterval(prior.state,prior.ticks,prior.items,prior.previous,tolerances,stats,prior.hint,true);
      for (const alt of retry.alternatives) {
        const next=fitInterval(alt.next,ticks,items,alt.input,tolerances,stats,hint);
        budgetHit ||= next.budgetHit;
        if (next.best?.rank[0]!==0) continue;
        runs.at(-1)[0]-=prior.ticks;
        if (!runs.at(-1)[0]) runs.pop();
        appendRun(runs,prior.ticks,alt.input);
        Object.assign(stats,prior.peaksBefore);
        record(stats,alt.peak);
        state=alt.next;
        previous=alt.input;
        best=next.best;
        stats.recoveredIntervals++;
        break;
      }
      budgetHit ||= retry.budgetHit;
    }
    let firstHalf;
    if (best?.rank[0]!==0 && !budgetHit) {
      const split=splitInterval(state,ticks,items,previous,tolerances,stats,hint);
      if (split.best) { best=split.best; firstHalf=split.first; stats.splitIntervals++; }
      budgetHit ||= split.budgetHit;
    }
    if (!best) return fail(budgetHit?'search-budget':'segment-coordinate-range',{index:items[0].index});
    const peaksBefore={maxHorizontalMm:stats.maxHorizontalMm,maxVerticalMm:stats.maxVerticalMm,maxHeadingMrad:stats.maxHeadingMrad};
    record(stats,best.peak);
    if (best.rank[0]!==0) return fail(budgetHit?'search-budget':'fit-residual',
      {index:items[0].index,throughIndex:items.at(-1).index,error:best.peak,
        exceeded:Object.keys(defaults).filter(k=>best.peak[k]>tolerances[k])});
    if (firstHalf) appendRun(runs,firstHalf.ticks,firstHalf.input);
    appendRun(runs,ticks-(firstHalf?.ticks??0),best.input);
    if (runs.length>maxRuns) return fail('run-limit',{index:items[0].index});
    prior=firstHalf?null:{state,previous,ticks,items,hint,peaksBefore};
    previous=best.input;
    state=best.next;
    beforeTick=tick;
  }
  return {ok:true,tape:{model:CAR_MODEL,seed,runs},stats};
}
