// node tools/benchmark-car-replay.mjs capture-path.json [--window-ms 5000] [--diagnostics] [--seed-grades grades.json]
// Accept a single contiguous original Comma segment archive or a JSON array
// in local forward/right/up millimetres with tMs and body yawMrad. A measured
// signed speedMmps can seed each window and guide equivalent input selection.
/*
 * Reference recording: commaai/comma2k19, revision 4c7f1a6e1957745beadc1def0e7225f559b09a2a.
 * Example_1/b0c9d2329ad1606b|2018-08-02--08-34-47/40/global_pose.
 * From that directory, this Python/NumPy recipe writes the measured input.
 * F is the camera-forward axis rotated into ECEF. Speed is horizontal magnitude
 * on this forward-only clip. The original arrays remain outside the game.
 *
 * import json, numpy as np
 * t,p,v,q = [np.load('frame_'+key) for key in ('times','positions','velocities','orientations')]
 * w,x,y,z = q.T
 * F = np.column_stack((1-2*(y*y+z*z),2*(x*y+w*z),2*(x*z-w*y)))
 * X,Y,Z = p[0]
 * lon,r = np.arctan2(Y,X),np.hypot(X,Y)
 * f = 1/298.257223563
 * e2 = f*(2-f)
 * lat = np.arctan2(Z,r*(1-e2))
 * for _ in range(8):
 *     lat = np.arctan2(Z+e2*6378137*np.sin(lat)/np.sqrt(1-e2*np.sin(lat)**2),r)
 * up = np.array([np.cos(lat)*np.cos(lon),np.cos(lat)*np.sin(lon),np.sin(lat)])
 * fw = F[0]-(F[0]@up)*up
 * fw /= np.linalg.norm(fw)
 * right = np.cross(fw,up)
 * local = (p-p[0]) @ np.column_stack((fw,right,up))
 * rows = np.column_stack((t-t[0],local,np.arctan2(F@right,F@fw),np.hypot(v@fw,v@right)))
 * keys = ('tMs','xMm','yMm','zMm','yawMrad','speedMmps')
 * with open('path.json','w') as out:
 *     json.dump([dict(zip(keys,row)) for row in np.floor(1000*rows+.5).astype('int64').tolist()],out)
 */
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {fitCarPath} from '../plate/car-input-fit.js';
import {estimateCarRoadProfile} from '../plate/car-road-profile.js';
import {measuredCarPoint,fitMeasuredClip} from '../plate/comma-car-fit.js';
import {parseTrailChunk} from '../plate/comma-trail-store.js';
import {CAR_LIMITS, carPose, stepCar} from '../spacetimedb/src/world/car-movement.mjs';

const tolerances = {horizontalMm:75, verticalMm:50, headingMrad:4};
const maxWindowMs = 60_000;
const hz = CAR_LIMITS.tickHz;
const circle = Math.PI * 2000;
const wrap = value => value - Math.floor(value / circle + 0.5) * circle;
const decimal = value => Math.round(value * 1000) / 1000;
const elapsed = points => points.at(-1).tMs - points[0].tMs;

function distribution(numbers) {
  if (!numbers.length) return null;
  const sorted = numbers.slice().sort((a,b) => a-b);
  const percentile = probability => decimal(sorted[Math.ceil(sorted.length * probability)-1]);
  return {count:sorted.length, p50:percentile(0.5), p95:percentile(0.95), max:decimal(sorted.at(-1))};
}

function parseArgs(args) {
  const [path, ...flags] = args;
  if (!path || path.startsWith('--'))
    throw Error('Usage: node tools/benchmark-car-replay.mjs path.json [--window-ms 5000] [--diagnostics] [--seed-grades grades.json]');
  let windowMs = 5000, diagnostics = false, seedGrades;
  for (let i = 0; i < flags.length; i++) {
    if (flags[i] === '--diagnostics') diagnostics = true;
    else if (flags[i] === '--window-ms') windowMs = Number(flags[++i]);
    else if (flags[i] === '--seed-grades') {
      seedGrades=flags[++i];
      if (!seedGrades || seedGrades.startsWith('--')) throw Error('Expected timestamped seed-grade file.');
    }
    else throw Error('Unknown benchmark option ' + flags[i]);
  }
  if (!Number.isInteger(windowMs) || windowMs < 1 || windowMs > maxWindowMs)
    throw Error('Choose a window between 1 and 60000 ms.');
  return {path, windowMs, diagnostics,seedGrades};
}

function checkPath(points) {
  if (!Array.isArray(points) || points.length < 2) throw Error('At least two timed positions are required.');
  for (const [i, point] of points.entries()) {
    if (!point || !['tMs','xMm','yMm','zMm','yawMrad'].every(k => Number.isSafeInteger(point[k])) ||
        (point.speedMmps !== undefined && !Number.isSafeInteger(point.speedMmps)))
      throw Error('Invalid measurement at index ' + i);
    if (i && point.tMs <= points[i-1].tMs) throw Error('Non-increasing clock at index ' + i);
  }
}

// Every interval belongs to exactly one window. Adjacent windows share only
// the measured initial pose. A window benchmark makes no whole-drive claim.
function *windows(points, windowMs) {
  for (let i = 0; i < points.length-1;) {
    let end = i+1;
    while (end+1 < points.length && points[end+1].tMs-points[i].tMs <= windowMs) end++;
    yield points.slice(i,end+1);
    i = end;
  }
}

// Independent evaluator: advance only the transported tape, then observe at
// the original timestamps, including those between two 120-Hz steps.
function measure(tape, points) {
  let state = tape.seed;
  const poses = [carPose(state)];
  for (const [ticks, drive, brake, steer] of tape.runs) {
    for (let i = 0; i < ticks; i++) {
      state = stepCar(state, {drive, brake, steer});
      poses.push(carPose(state));
    }
  }
  if (poses.length !== 1 + Math.ceil(elapsed(points)*hz/1000))
    throw Error('Transported tape does not span the measurement clock.');
  const values = {horizontalMm:[], verticalMm:[], headingMrad:[]};
  for (const p of points.slice(1)) {
    const ticks = (p.tMs-points[0].tMs)*hz;
    const a = poses[Math.floor(ticks/1000)], b = poses[Math.ceil(ticks/1000)];
    const f = ticks%1000/1000;
    const lerp = key => a[key] + (b[key]-a[key])*f;
    values.horizontalMm.push(Math.hypot(lerp('xMm')-p.xMm, lerp('yMm')-p.yMm));
    values.verticalMm.push(Math.abs(lerp('zMm')-p.zMm));
    values.headingMrad.push(Math.abs(wrap(a.yawMrad + f*wrap(b.yawMrad-a.yawMrad) - p.yawMrad)));
  }
  return values;
}

function benchmark(points, windowMs, profileForWindow, solve=fitCarPath) {
  let admittedMs = 0, totalWindows = 0, admittedWindows = 0, attempts = 0, simulatedTicks = 0;
  let firstRejection = null, admittedRuns = 0, admittedIntervals = 0;
  const times = [], reasons = {}, admittedRoadSources = {}, errors = {horizontalMm:[], verticalMm:[], headingMrad:[]};
  const attemptedAt = performance.now();
  for (const group of windows(points,windowMs)) {
    totalWindows++;
    const options = {tolerances,...profileForWindow?.(group)};
    if (group[0].speedMmps !== undefined) options.initialSpeedMmps = group[0].speedMmps;
    const start = performance.now();
    const result = solve(group,options);
    times.push(performance.now()-start);
    attempts += result.stats.attempts;
    simulatedTicks += result.stats.simulatedTicks;
    if (!result.ok) {
      reasons[result.reason] = (reasons[result.reason] ?? 0) + 1;
      firstRejection ??= {windowStartMs:group[0].tMs, windowEndMs:group.at(-1).tMs,
        measurementMs:group[result.index]?.tMs ?? null, reason:result.reason,
        residual:result.error ?? (Number.isFinite(result.verticalMm) ? {verticalMm:result.verticalMm} : null)};
      continue;
    }
    const observed = measure(JSON.parse(JSON.stringify(result.tape)),group);
    for (const key of Object.keys(observed)) {
      for (const value of observed[key]) {
        if (value > tolerances[key]+1e-8)
          throw Error('Admitted tape exceeds independent '+key+' tolerance at window '+group[0].tMs);
        errors[key].push(value);
      }
    }
    admittedMs += elapsed(group);
    admittedIntervals += group.length-1;
    admittedRuns += result.tape.runs.length;
    if (result.gradeSource) admittedRoadSources[result.gradeSource]=(admittedRoadSources[result.gradeSource]??0)+1;
    admittedWindows++;
  }
  return {firstMs:points[0].tMs, lastMs:points.at(-1).tMs, totalMs:elapsed(points),
    admittedMs, admittedIntervals, totalIntervals:points.length-1, admittedWindows, totalWindows,
    firstRejection, rejectedWindowReasons:reasons, admittedRuns, admittedRoadSources,
    admittedObservationErrors:Object.fromEntries(Object.entries(errors).map(([k,v])=>[k,distribution(v)])),
    candidateAttempts:attempts, simulatedCandidateTicks:simulatedTicks,
    fitMillisecondsPerWindow:distribution(times), elapsedMillisecondsIncludingVerification:decimal(performance.now()-attemptedAt)};
}

// A single constant grade fitted to all elevation samples in one window.
// This offline diagnostic uses held-out heading calibration, but grade is
// estimated in-sample. It provides no proof of an independently known road.
const measuredGrade=points=>estimateCarRoadProfile(points,{curved:false});
const measuredCurve=points=>estimateCarRoadProfile(points);

// A constant mounting-angle diagnostic is calibrated only on the initial
// tenth of elapsed time and evaluated on later intervals. Heading from the
// forward axis and direction of travel can diverge during real motion.
function fitMountOffset(points) {
  const cutoff = points[0].tMs + elapsed(points)/10;
  const firstHeldOut = points.findIndex(p => p.tMs >= cutoff);
  const differences = [];
  for (let i = 1; i < firstHeldOut; i++) {
    const a = points[i-1], b = points[i];
    if (Math.min(a.speedMmps ?? 0,b.speedMmps ?? 0) < 2000) continue;
    const dx = b.xMm-a.xMm, dy = b.yMm-a.yMm;
    if (!dx && !dy) continue;
    const heading = a.yawMrad + wrap(b.yawMrad-a.yawMrad)/2;
    differences.push(wrap(1000*Math.atan2(dy,dx)-heading));
  }
  if (differences.length < 5 || points.length-firstHeldOut < 2) return null;
  differences.sort((a,b) => a-b);
  return {firstHeldOut, calibrationIntervals:differences.length,
    offsetMrad:Math.round(differences[Math.floor(differences.length/2)])};
}

const args = parseArgs(process.argv.slice(2));
const bytes = await readFile(args.path);
const data = JSON.parse(bytes.toString('utf8'));
let points;
if (Array.isArray(data)) points=data;
else {
  const chunks=data.schema==='wf.comma.archive.v1' ? data.chunks : [data];
  if (!Array.isArray(chunks) || !chunks.length) throw Error('An original Comma capture or path array is required.');
  const first=parseTrailChunk(chunks[0]);
  points=[];
  for (const raw of chunks) {
    const chunk=parseTrailChunk(raw);
    if (chunk.trip!==first.trip || chunk.segment!==first.segment || chunk.start!==first.start+points.length)
      throw Error('Choose a single contiguous Comma segment for this benchmark.');
    points.push(...chunk.samples.map(measuredCarPoint));
  }
}
checkPath(points);
const tuples=points.map(p=>[p.tMs,p.xMm,p.yMm,p.zMm,p.yawMrad,p.speedMmps??null]);
const report = {pathSha256:createHash('sha256').update(JSON.stringify(tuples)).digest('hex'), windowMs:args.windowMs,
  measuredSpeedSamples:points.filter(p=>p.speedMmps!==undefined).length,
  tolerances, original3D:benchmark(points,args.windowMs)};
let measuredStartGrade;
if (args.seedGrades) {
  const rows=JSON.parse(await readFile(args.seedGrades,'utf8'));
  if (!Array.isArray(rows) || rows.length!==points.length || rows.some((row,i)=>
    row?.tMs!==points[i].tMs || !Number.isInteger(row.gradePermille) || Math.abs(row.gradePermille)>CAR_LIMITS.maxGradePermille))
    throw Error('Seed grades must correspond one-to-one to the original measurement times.');
  const grades=new Map(rows.map(row=>[row.tMs,row.gradePermille]));
  measuredStartGrade=group=>({gradePermille:grades.get(group[0].tMs)});
  report.measuredSeedGrade3D=benchmark(points,args.windowMs,measuredStartGrade);
}
if (elapsed(points) <= maxWindowMs && args.windowMs < elapsed(points))
  report.continuousOriginal3D = benchmark(points,maxWindowMs);
if (!Array.isArray(data)) {
  report.capturePipeline3D=benchmark(points,args.windowMs,undefined,fitMeasuredClip);
  if (elapsed(points)<=maxWindowMs) report.continuousCapturePipeline3D=benchmark(points,maxWindowMs,undefined,fitMeasuredClip);
}
if (args.diagnostics) {
  const planar = points.map(p => ({...p, zMm:0}));
  report.planarDiagnostic = benchmark(planar,args.windowMs);
  const calibration = fitMountOffset(points);
  if (calibration) {
    const {firstHeldOut,calibrationIntervals,offsetMrad} = calibration;
    const heldOut = planar.slice(firstHeldOut);
    const corrected = heldOut.map(p => ({...p, yawMrad:Math.round(wrap(p.yawMrad+offsetMrad))}));
    report.planarMountDiagnostic = {calibrationIntervals, calibrationLastMs:points[firstHeldOut-1].tMs,
      offsetMrad, heldOutOriginalHeading:benchmark(heldOut,args.windowMs), heldOutCorrectedHeading:benchmark(corrected,args.windowMs)};
    const corrected3D=points.slice(firstHeldOut).map((p,i)=>({...p,yawMrad:corrected[i].yawMrad}));
    if (measuredStartGrade)
      report.measuredSeedGradeCalibrated=benchmark(corrected3D,args.windowMs,measuredStartGrade);
    const indexByTime=new Map(points.map((p,i)=>[p.tMs,i]));
    const prior=(durationMs,curved)=>group=>{
      const end=indexByTime.get(group[0].tMs);
      let start=end;
      while (start>0 && points[end].tMs-points[start-1].tMs<=durationMs) start--;
      return estimateCarRoadProfile(points.slice(start,end+1),{anchor:'last',curved});
    };
    report.fixedGradeDiagnostic = {originalHeading:benchmark(points,args.windowMs,measuredGrade),
      heldOutCorrectedHeading:benchmark(corrected3D,args.windowMs,measuredGrade),
      heldOutCorrectedHeadingPrior500msGrade:benchmark(corrected3D,args.windowMs,prior(500,false))};
    const curvedRoad={
      windowedOriginalHeadingRetrospective:benchmark(points,args.windowMs,measuredCurve),
      windowedCalibratedRetrospective:benchmark(corrected3D,args.windowMs,measuredCurve),
      windowedCalibratedPrior2000ms:benchmark(corrected3D,args.windowMs,prior(2000,true))};
    if (elapsed(points)<=maxWindowMs) {
      curvedRoad.continuousOriginalHeadingRetrospective=benchmark(points,maxWindowMs,measuredCurve);
      curvedRoad.continuousCalibratedRetrospective=benchmark(corrected3D,maxWindowMs,measuredCurve);
      curvedRoad.continuousCalibratedPrior2000ms=benchmark(corrected3D,maxWindowMs,prior(2000,true));
    }
    report.curvedGradeDiagnostic=curvedRoad;
  }
}
process.stdout.write(JSON.stringify(report,null,2)+'\n');
