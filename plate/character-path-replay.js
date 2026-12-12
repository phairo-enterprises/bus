import {canonicalJson} from '../local-world/cards/referee/state/canonical-json.js';
import {replayDigest} from './replay-digest.js';

// A longitudinal speed governor, a yaw-rate steering control, front/rear
// steering trim (the course can differ slightly from the body's heading), and
// road grade. Coordinates are forward/right/up in the segment's local frame.
// Only the initial state and virtual controls enter a portable replay.
const schema = 'wf.character-replay-page.v1';
const model = 'wf.ground-vehicle.v1';
const gears = [1024,4096,16384,32768,65536,131072,204800]; // mm/s at full throttle
const turns = [64,256,1024,4096]; // calibrated steering authority in mrad/s
const thrust = 20; // mm/s of velocity change per millisecond
const maxGapMs = 1250, maxPage = 512, maxTrimMrad = 175, maxGrade = 1000;
export {maxGapMs as maximumReplayIntervalMs};
export const replayFitLimits = Object.freeze({horizontalMm:75, verticalMm:50, headingMrad:4});

// Q15 quarter sine at 64 equal intervals. Fixed table and integer interpolation
// make replay independent of the host's transcendental math implementation.
const quarter = 1570796, half = 2*quarter, circle = 4*quarter, unit = 32768;
const sineQuarter = [
  0,804,1608,2411,3212,4011,4808,5602,6393,7180,7962,8740,9512,10279,11039,11793,
  12540,13279,14010,14733,15447,16151,16846,17531,18205,18868,19520,20160,20788,21403,22006,22595,
  23170,23732,24279,24812,25330,25833,26320,26791,27246,27684,28106,28511,28899,29269,29622,29957,
  30274,30572,30853,31114,31357,31581,31786,31972,32138,32286,32413,32522,32610,32679,32729,32758,32768
];
const round = (numerator, denominator) => Math.round(numerator/denominator) || 0;
const clamp = (n, min, max) => Math.max(min,Math.min(max,n));
const wrap = angle => ((angle+half)%circle+circle)%circle-half;
function sine(angle) {
  const wrapped = wrap(angle), magnitude = Math.abs(wrapped);
  const scaled = Math.min(magnitude,half-magnitude)*64;
  const i = Math.floor(scaled/quarter), remainder = scaled%quarter;
  const sample = i === 64 ? unit : sineQuarter[i]+round((sineQuarter[i+1]-sineQuarter[i])*remainder,quarter);
  return Math.sign(wrapped)*sample;
}
const cosine = angle => sine(angle+quarter);
const project = (x,y,angle) => round(x*cosine(angle)+y*sine(angle),unit);

function direction(x,y) {
  if (!x && !y) return 0;
  let lo=0, hi=quarter;
  const ax=Math.abs(x), ay=Math.abs(y);
  while (hi-lo>1) {
    const mid=Math.floor((lo+hi)/2);
    if (ax*sine(mid)<ay*cosine(mid)) lo=mid;
    else hi=mid;
  }
  const angle = x < 0 ? half-hi : hi;
  return y < 0 ? -angle : angle;
}

function integer(n,lo,hi,name) {
  if (!Number.isSafeInteger(n) || n < lo || n > hi) throw Error('Invalid character replay '+name+'.');
  return n;
}
function exactKeys(object,keys) {
  if (!object || typeof object !== 'object' || Array.isArray(object) ||
      Object.keys(object).length !== keys.length || !keys.every(k=>Object.hasOwn(object,k)))
    throw Error('Invalid character replay structure.');
}
function observation(p) {
  integer(p?.tMs,0,Number.MAX_SAFE_INTEGER,'time');
  for (const k of ['xMm','yMm','zMm']) integer(p[k],-2147483648,2147483647,'coordinate');
  integer(p.yawMrad,-3142,3142,'heading');
  return p;
}

function initialState(p) {
  return {time:p.tMs, x:p.xMm*1000, y:p.yMm*1000, z:p.zMm*1000, yaw:wrap(p.yawMrad*1000),
    speed:null, topGear:0, turnBand:0};
}

function validateState(s) {
  exactKeys(s,['time','x','y','z','yaw','speed','topGear','turnBand']);
  integer(s.time,0,Number.MAX_SAFE_INTEGER,'seed time');
  for (const k of ['x','y','z']) integer(s[k],-2147483648*1000-499,2147483647*1000+499,'seed coordinate');
  integer(s.yaw,-half,half-1,'seed heading');
  if (s.speed !== null) integer(s.speed,-gears.at(-1),gears.at(-1),'seed speed');
  integer(s.topGear,0,gears.length,'seed gear');integer(s.turnBand,0,turns.length-1,'seed steering band');
}
const pose = s => ({tMs:s.time,xMm:round(s.x,1000),yMm:round(s.y,1000),zMm:round(s.z,1000),yawMrad:round(s.yaw,1000)});

// Integrate a speed target with a bounded rate of change. This is the exact
// sum of integer 1-ms steps, including the first step that reaches the target.
function travel(speed,target,ms,gain=thrust) {
  if (speed === null) return target*ms; // capture may begin in motion
  const change=target-speed, steps=Math.min(ms,Math.floor(Math.abs(change)/gain));
  return steps*speed + Math.sign(change)*gain*steps*(steps+1)/2 + (ms-steps)*target;
}
function velocity(speed,target,ms,gain) {
  return speed === null ? target : speed+clamp(target-speed,-gain*ms,gain*ms);
}
function steeringBand(rate) {
  return turns.findIndex(limit=>Math.abs(rate)<=limit);
}
function validateInput(input) {
  if (!Array.isArray(input) || input.length!==6) throw Error('Invalid character replay input.');
  const [ms,gear,throttle,steer,trim,grade] = input;
  integer(ms,1,maxGapMs,'control duration');integer(gear,-gears.length,gears.length,'gear');
  integer(throttle,0,1024,'throttle');integer(steer,-turns.at(-1),turns.at(-1),'steering');
  integer(trim,-maxTrimMrad,maxTrimMrad,'steering trim');integer(grade,-maxGrade,maxGrade,'road grade');
  if ((!gear)!==(!throttle)) throw Error('Invalid character replay neutral input.');
}
function parameters(end) {
  return {kind:model,gearLimitsMmps:gears.slice(0,end.topGear),steeringLimitMradps:turns[end.turnBand],accelerationMmps2:thrust*1000};
}
const fittingVehicle=parameters({topGear:gears.length,turnBand:turns.length-1});
function validateComponent(c) {
  exactKeys(c,['kind','gearLimitsMmps','steeringLimitMradps','accelerationMmps2']);
  if (c.kind!==model || c.accelerationMmps2!==thrust*1000 || !turns.includes(c.steeringLimitMradps) ||
      !Array.isArray(c.gearLimitsMmps) || c.gearLimitsMmps.length>gears.length ||
      !Array.from(c.gearLimitsMmps).every((v,i)=>v===gears[i])) throw Error('Invalid fitted character component.');
}
function simulate(s,input,component=fittingVehicle) {
  const [ms,gear,throttle,steer,trim,grade]=input;
  if (Math.abs(gear)>component.gearLimitsMmps.length || Math.abs(steer)>component.steeringLimitMradps)
    throw Error('Control exceeds fitted character authority.');
  const target=gear ? Math.sign(gear)*round(component.gearLimitsMmps[Math.abs(gear)-1]*throttle,1024) : 0;
  const gain=component.accelerationMmps2/1000;
  const end={...s, time:s.time+ms,topGear:Math.max(s.topGear,Math.abs(gear)),
    turnBand:Math.max(s.turnBand,steeringBand(steer))};
  // Orientation substeps are aligned to the engine's 120 Hz clock. A sample
  // on a partial tick retains its exact millisecond timestamp.
  for (let elapsed=0; elapsed<ms;) {
    const phase=((s.time%25+elapsed)%25)*3%25;
    const dt=Math.min(ms-elapsed,Math.ceil((25-phase)/3));
    const distance=travel(end.speed,target,dt,gain);
    const middle=end.yaw+round(steer*dt,2)+trim*1000;
    end.x+=round(distance*cosine(middle),unit);
    end.y+=round(distance*sine(middle),unit);
    end.z+=round(distance*grade,1000);
    end.speed=velocity(end.speed,target,dt,gain);
    end.yaw=wrap(end.yaw+steer*dt);
    elapsed+=dt;
  }
  validateState(end);
  return end;
}

function speedTarget(speed,wantedDistance,ms) {
  const limit=gears.at(-1);
  const slowest=speed===null ? -limit : Math.max(-limit,speed-thrust*ms);
  let lo=slowest, hi=speed===null ? limit : Math.min(limit,speed+thrust*ms);
  // Choose the smallest command that reaches the requested distance. A flat
  // part of the response curve means the governor is already at full slew.
  while (lo<hi) {
    const mid=Math.floor((lo+hi)/2);
    if (travel(speed,mid,ms)<wantedDistance) lo=mid+1;
    else hi=mid;
  }
  if (lo>slowest && Math.abs(travel(speed,lo-1,ms)-wantedDistance)<Math.abs(travel(speed,lo,ms)-wantedDistance)) lo--;
  return lo;
}
function driveControl(speed) {
  if (!speed) return [0,0];
  const i=gears.findIndex(top=>top>=Math.abs(speed));
  return [Math.sign(speed)*(i+1),Math.max(1,round(Math.abs(speed)*1024,gears[i]))];
}
function residual(s,p) {
  return replayResidual(pose(s),p);
}
// Inspection uses the same integer error convention as the fitter. A missing
// measurement makes only the corresponding diagnostic unavailable.
export function replayResidual(q,p) {
  if (!q || !p || p.tMs!==q.tMs) return null;
  const dx=q.xMm-p.xMm, dy=q.yMm-p.yMm;
  const horizontal=Math.ceil(Math.sqrt(dx*dx+dy*dy));
  return {horizontalMm:Number.isFinite(p.xMm) && Number.isFinite(p.yMm)?horizontal:null,
    verticalMm:Number.isFinite(p.zMm)?Math.abs(q.zMm-p.zMm):null,
    headingMrad:Number.isFinite(p.yawMrad)?round(Math.abs(wrap((q.yawMrad-p.yawMrad)*1000)),1000):null};
}
function admit(s,p) {
  const e=residual(s,p);
  if (Object.keys(e).some(k=>e[k]>replayFitLimits[k]))
    throw Error('Character replay alignment failed at '+p.tMs+' ms (horizontal '+e.horizontalMm+
      ' mm, height '+e.verticalMm+' mm, heading '+e.headingMrad+' mrad).');
}
function infer(s,p) {
  const ms=p.tMs-s.time;
  integer(ms,1,maxGapMs,'observation interval');
  const dx=p.xMm*1000-s.x, dy=p.yMm*1000-s.y, dz=p.zMm*1000-s.z;
  const bound=gears.at(-1)*ms+100000;
  if ([dx,dy,dz].some(n=>Math.abs(n)>bound)) throw Error('Observed path exceeds character travel limits.');
  const yawChange=wrap(p.yawMrad*1000-s.yaw), steer=clamp(round(yawChange,ms),-turns.at(-1),turns.at(-1));
  const midYaw=s.yaw+round(steer*ms,2);
  const sign=project(dx,dy,midYaw)<0 ? -1 : 1;
  const course=direction(dx,dy), chord=project(dx,dy,course)*sign;
  let desired=chord;
  // On a bend the chord is shorter than the distance the wheels travel.
  // A first simulation measures that effect at the actual speed/steering.
  let input, end;
  for (let pass=0;pass<2;pass++) {
    const [gear,throttle]=driveControl(speedTarget(s.speed,desired,ms));
    input=[ms,gear,throttle,steer,0,0];
    const straight=simulate(s,input);
    const sx=straight.x-s.x, sy=straight.y-s.y, predictedCourse=direction(sx,sy);
    const actualChord=project(sx,sy,predictedCourse);
    if (pass===0 && actualChord>1000 && Math.abs(chord)>1000) {
      const target=gear ? Math.sign(gear)*round(gears[Math.abs(gear)-1]*throttle,1024) : 0;
      const arc=travel(s.speed,target,ms);
      // Millimetres keep the ratio's numerator below the exact integer limit.
      desired=round(Math.abs(chord)*round(Math.abs(arc),1000),Math.max(1,round(actualChord,1000)))*sign;
      continue;
    }
    input[4]=actualChord && chord ? clamp(round(wrap(course-predictedCourse),1000),-maxTrimMrad,maxTrimMrad) : 0;
    const target=gear ? Math.sign(gear)*round(gears[Math.abs(gear)-1]*throttle,1024) : 0;
    const distance=travel(s.speed,target,ms);
    input[5]=distance ? clamp(round(dz*1000,distance),-maxGrade,maxGrade) : 0;
    end=simulate(s,input);
    break;
  }
  admit(end,p);
  return {input,end};
}

function seal(seed,parentHash,inputs,end) {
  const body={schema,component:parameters(end),seed,parentHash,inputs};
  return {...body,hash:replayDigest(canonicalJson(body))};
}
function verify(page,states) {
  exactKeys(page,['schema','component','seed','parentHash','inputs','hash']);
  const {hash,...body}=page;
  const digest=value=>typeof value==='string' && /^[a-f0-9]{64}$/.test(value);
  if (page.schema!==schema || !digest(hash) || (page.parentHash!==null && !digest(page.parentHash)))
    throw Error('Invalid character replay identity.');
  validateState(page.seed);
  validateComponent(page.component);
  if (page.parentHash===null && (page.seed.speed!==null || page.seed.topGear!==0 || page.seed.turnBand!==0))
    throw Error('Invalid character replay initial state.');
  if (!Array.isArray(page.inputs)) throw Error('Invalid character replay controls.');
  const first=page.parentHash===null;
  integer(page.inputs.length+(first?1:0),1,maxPage,'page length');
  for (const input of page.inputs) validateInput(input);
  if (hash!==replayDigest(canonicalJson(body))) throw Error('Character replay hash mismatch.');
  let end=page.seed;
  const samples=first ? [pose(end)] : [];
  if (states) states.push(end);
  for (const input of page.inputs) {
    end=simulate(end,input,page.component);
    samples.push(pose(end));
    if (states) states.push(end);
  }
  if (canonicalJson(page.component)!==canonicalJson(parameters(end))) throw Error('Invalid fitted character component.');
  return {end,samples};
}
function append(seed,parentHash,previous,end,points) {
  if (!Array.isArray(points)) throw Error('Invalid character replay observations.');
  integer(previous.length+points.length+(parentHash===null?1:0),1,maxPage,'page length');
  const inputs=previous.slice();
  for (const p of points) {
    const step=infer(end,observation(p));
    inputs.push(step.input);
    end=step.end;
  }
  return seal(seed,parentHash,inputs,end);
}

export function fitReplayPage(samples,previousPage=null) {
  if (!Array.isArray(samples) || !samples.length) throw Error('Character replay requires an observation.');
  if (previousPage) {
    const {end}=verify(previousPage);
    return append(end,previousPage.hash,[],end,samples);
  }
  const seed=initialState(observation(samples[0]));
  return append(seed,null,[],seed,samples.slice(1));
}
export function extendReplayPage(page,additionalSamples) {
  const {end}=verify(page);
  return append(page.seed,page.parentHash,page.inputs,end,additionalSamples);
}
export function prefixReplayPage(page,count) {
  const {samples}=verify(page);
  integer(count,1,samples.length,'prefix count');
  const inputs=page.inputs.slice(0,count-(page.parentHash===null?1:0));
  const end=inputs.reduce((s,input)=>simulate(s,input,page.component),page.seed);
  return seal(page.seed,page.parentHash,inputs,end);
}
export function verifyReplayContinuation(page,previousPage=null) {
  verify(page);
  if (page.parentHash!==(previousPage?.hash??null) || previousPage &&
      canonicalJson(page.seed)!==canonicalJson(verify(previousPage).end))
    throw Error('Character replay page does not continue the preceding movement state.');
  return true;
}
export function replayPage(page) { return verify(page).samples; }

// A trip-local behavior provider can propose new controls only after the last
// recorded input. The car still uses its verified movement component.
export function forecastReplayPage(page,driver,horizonMs){
  return createForecastSampler(page,driver,horizonMs)?.forecast ?? null;
}

export function createForecastSampler(page,driver,horizonMs){
  integer(horizonMs,1,maxGapMs,'forecast horizon');
  const {end}=verify(page);
  const proposed=driver.propose(page.inputs.map(row=>row.slice()),horizonMs);
  if(!proposed)return null;
  return sampleProposal(page,end,driver.id,horizonMs,proposed);
}

// Historical playback uses the admitted command directly. No provider code runs.
export function replayForecast(page,provider,horizonMs,proposed) {
  integer(horizonMs,1,maxGapMs,'forecast horizon');
  return sampleProposal(page,verify(page).end,provider,horizonMs,proposed);
}

function sampleProposal(page,end,provider,horizonMs,proposed) {
  validateInput(proposed);
  if(proposed[0]!==horizonMs)throw Error('Driver control duration must match the forecast horizon.');
  const input=proposed.slice(), component={...page.component,gearLimitsMmps:page.component.gearLimitsMmps.slice()};
  const forecast={provider,component:component.kind,sourcePage:page.hash,fromMs:end.time,
    input:input.slice(),predicted:pose(simulate(end,input,component))};
  return {forecast,seed:{...end},returned:proposed.slice(),at(tMs){
    if(!Number.isFinite(tMs) || tMs<end.time || tMs>forecast.predicted.tMs)return null;
    const elapsed=Math.floor(tMs)-end.time;
    if(!elapsed)return pose(end);
    if(elapsed===input[0])return forecast.predicted;
    const partial=input.slice();
    partial[0]=elapsed;
    return pose(simulate(end,partial,component));
  }};
}

// Seek from the last complete input. A partial control follows the identical
// governor and turning program used for the full command. Copy commands once
// so later mutation of a caller's page cannot alter an already verified run.
export function createReplaySampler(page) {
  const states=[], {samples}=verify(page,states);
  const seed={...states[0]}, inputs=page.inputs.map(row=>row.slice());
  const component={...page.component,gearLimitsMmps:page.component.gearLimitsMmps.slice()};
  states[0]=seed;
  function at(tMs) {
    if (!Number.isFinite(tMs)) throw Error('Invalid character replay seek time.');
    const time=clamp(Math.floor(tMs),seed.time,states.at(-1).time);
    let lo=0, hi=states.length;
    while (hi-lo>1) {
      const mid=Math.floor((lo+hi)/2);
      if (states[mid].time<=time) lo=mid;
      else hi=mid;
    }
    const start=states[lo], ms=time-start.time;
    if (!ms) return pose(start);
    const input=inputs[lo].slice();
    input[0]=ms;
    return pose(simulate(start,input,component));
  }
  return {samples,at};
}

// Fit diagnostics belong to the capture that supplied the evidence. Never
// correct the endpoint to make a round trip appear to close.
export function measureReplayAlignment(page,observed,offset=0) {
  const {samples}=verify(page);
  integer(offset,0,samples.length-1,'observation offset');
  if (!Array.isArray(observed) || observed.length!==samples.length-offset) throw Error('Mismatched replay observations.');
  const maximum={horizontalMm:0,verticalMm:0,headingMrad:0};
  for (let i=0;i<observed.length;i++) {
    const p=observation(observed[i]), q=samples[offset+i];
    if (p.tMs!==q.tMs) throw Error('Mismatched replay observation clock.');
    const e=residual(initialState(q),p);
    for (const key of Object.keys(e)) maximum[key]=Math.max(maximum[key],e[key]);
  }
  const last=samples.at(-1), target=observed.at(-1);
  return {maximum, endpointErrorMm:[last.xMm-target.xMm,last.yMm-target.yMm,last.zMm-target.zMm]};
}
