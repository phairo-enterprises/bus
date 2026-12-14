import {BASIS_SCALE, PLATE_HZ, PLATE_SCALE,
  spawnPlateBody, stepPlateBody} from './plate-movement.js';
import {unitsPerMetre} from './community-geometry.js';

// Read-only fit for historical phone recordings on the original level plane.
import {recordedRunner as mover} from './archived-runner.js';
const fixedPerMm = unitsPerMetre * PLATE_SCALE / 1000;
const modes = new Set(['unknown', 'still', 'walk', 'run', 'vehicle']);
export const maxPhoneFileBytes = 32 * 1024 * 1024;
const maxSamples = 150000;
const maxMm = 50000000000;
const maxTime = 2 ** 40;
const plane = {
  platforms: [[-1000000, 0, 2000000]],
  space: {minX: -1000000, minZ: -1000000, maxZ: 1000000, radius: 0, spawnZ: 0, floor: 0, solids: []}
};
const inRange = (n, low, high) => Number.isSafeInteger(n) && n >= low && n <= high;
const fields = (value, allowed) => value !== null && typeof value === 'object' &&
  !Array.isArray(value) && Object.keys(value).every(key => allowed.includes(key));

function validPoint(row) {
  return fields(row, ['t', 'x', 'z', 'mode', 'uncertaintyMm']) && inRange(row.t, 0, maxTime) &&
    inRange(row.x, -maxMm, maxMm) && inRange(row.z, -maxMm, maxMm) && modes.has(row.mode) &&
    (row.uncertaintyMm === undefined || inRange(row.uncertaintyMm, 0, maxMm));
}

// Fit the recorded stride on an isolated level surface. Each leg has a
// constant analog command. Full traction makes every step repeat its first
// native displacement. This holds only for this level, unobstructed replay.
function fitInput(dx, dz, ticks) {
  const length = Math.hypot(dx, dz);
  if (!length) return {stick: null, vx: 0, vz: 0};
  const pace = mover.stride * (PLATE_SCALE / 16);
  const stick = {
    x: Math.round(dx / length * BASIS_SCALE), z: Math.round(dz / length * BASIS_SCALE),
    strength: Math.min(BASIS_SCALE, Math.round(length / ticks / pace * BASIS_SCALE))
  };
  const body = spawnPlateBody(0, 0, plane);
  stepPlateBody(body, {stick}, mover, plane, 1000000 * PLATE_SCALE);
  return {stick, vx: body.x, vz: body.z};
}

// A checkpoint carries native integer displacements and the last break's
// original index. Reconstructing this state from displayed millimetres would
// change subsequent rounding, especially across a sub-tick gap.
export function fitPhoneLegs(samples,first,end,prior) {
  let {originIndex=0,localX=0,localZ=0,maxError=0}=prior??{};
  let origin=samples[originIndex];
  const legs = [];
  for (let i = first; i < end; i++) {
    const before = samples[i - 1], after = samples[i];
    const ticks = Math.round((after.t - origin.t) * PLATE_HZ / 1000) -
      Math.round((before.t - origin.t) * PLATE_HZ / 1000);
    const lengthMm = Math.hypot(after.x - before.x, after.z - before.z);
    const leg = {t: before.t, end: after.t, ticks, mode: after.mode, lengthMm,
      xMm: origin.x - samples[0].x + localX / fixedPerMm,
      zMm: origin.z - samples[0].z + localZ / fixedPerMm,
      uncertaintyMm: after.uncertaintyMm ?? null};
    const parkedTransition = before.mode === 'vehicle' && ['still','unknown'].includes(after.mode);
    if (after.mode === 'vehicle' || parkedTransition || !ticks) {
      leg.skip = after.mode === 'vehicle' ? 'Car component' :
        parkedTransition ? 'Waiting for foot movement after drive' : 'Below one engine tick';
    } else {
      const targetX = Math.round((after.x - origin.x) * fixedPerMm);
      const targetZ = Math.round((after.z - origin.z) * fixedPerMm);
      const {stick, vx, vz} = fitInput(targetX - localX, targetZ - localZ, ticks);
      leg.stick = stick;
      leg.dxMm = vx * ticks / fixedPerMm;
      leg.dzMm = vz * ticks / fixedPerMm;
      localX += vx * ticks;
      localZ += vz * ticks;
      leg.errorMm = Math.hypot(targetX - localX, targetZ - localZ) / fixedPerMm;
      maxError = Math.max(maxError, leg.errorMm);
      // A measured speed beyond the component's capacity cannot be explained
      // by delayed acceleration on the next leg. Preserve the break explicitly.
      if (lengthMm > (mover.stride * PLATE_SCALE / 16 * ticks + ticks) / fixedPerMm + 1)
        leg.breakAfter = true;
    }
    legs.push(leg);
    if (leg.skip || leg.breakAfter) { originIndex=i; origin = after; localX = 0; localZ = 0; }
  }
  return {legs,cursor:{originIndex,localX,localZ,maxError}};
}

export function phoneFitParameters(){
  return {component:mover,plane:structuredClone(plane),fixedPerMm,unitsPerMetre,PLATE_SCALE,BASIS_SCALE,PLATE_HZ};
}

// Archived MAX driving inputs reconstruct positions in the vehicle frame.
// Read at most one verified sample per index probe; old uncooked archives stay
// on the normal driving import/migration path instead of blocking this panel.
export async function lookupDriveAnchor(handoff, listSegments, readSamples) {
  const row = (await listSegments()).find(r => r.trip === handoff.trip && r.segment === handoff.segment);
  if (!row || !row.next || handoff.sampleMs < row.firstMs || handoff.sampleMs > row.lastMs)
    return {state:'missing'};
  if (!inRange(row.next,1,0xffffffff)) throw Error('Invalid local drive sample count.');
  if (row.replayNext !== row.next) return {state:'legacy'};
  let left=0, right=row.next-1;
  if (handoff.sampleMs===row.lastMs) left=right;
  else if (handoff.sampleMs===row.firstMs) right=0;
  while (left<=right) {
    const index=Math.floor((left+right)/2);
    const [point]=await readSamples(handoff.trip,handoff.segment,index,1);
    if (!point) return {state:'missing'};
    if (point.tMs===handoff.sampleMs)
      return {state:'match',index,count:row.next,t:point.tMs,forward:point.xMm,right:point.yMm,up:point.zMm};
    if (point.tMs<handoff.sampleMs) left=index+1; else right=index-1;
  }
  return {state:'missing'};
}

export function preparePhoneTraversal(value) {
  if (!fields(value, ['schema', 'segments', 'handoff']) || value.schema !== 'wf.phone.traversal.v1' ||
      !Array.isArray(value.segments) || !value.segments.length || value.segments.length > maxSamples)
    throw Error('Choose a derived Android traversal export.');
  const handoff = value.handoff;
  if (handoff !== undefined && (!fields(handoff, ['trip','segment','sampleMs','phoneT']) ||
      typeof handoff.trip !== 'string' || !/^[0-9a-f]{32}$/.test(handoff.trip) ||
      !inRange(handoff.segment,0,0xffffffff) || !inRange(handoff.sampleMs,0,Number.MAX_SAFE_INTEGER) ||
      !inRange(handoff.phoneT,0,maxTime)))
    throw Error('Invalid local drive handoff.');
  let count = 0, phoneAnchor = null, matches = 0;
  const segments = value.segments.map((segment,segmentIndex) => {
    if (!fields(segment, ['samples']) || !Array.isArray(segment.samples) || !segment.samples.length ||
        (count += segment.samples.length) > maxSamples || !segment.samples.every(validPoint))
      throw Error('Invalid or oversized derived Android traversal.');
    const {samples}=segment;
    for(let i=1;i<samples.length;i++){
      if(samples[i].t<=samples[i-1].t)throw Error('Phone sample times must increase within each segment.');
    }
    if (handoff) {
      const i=segment.samples.findIndex(p=>p.t===handoff.phoneT);
      if (i>=0) {
        const p=segment.samples[i];
        phoneAnchor={segmentIndex,index:i,t:p.t,east:p.x,south:p.z,mode:p.mode};
        matches++;
      }
    }
    return {legs:[],firstT:samples[0].t,lastT:samples.at(-1).t,count:samples.length,maxError:0};
  });
  return {segments, count, ...(handoff === undefined ? {} : {handoff: {...handoff},phoneAnchor:matches===1?phoneAnchor:null})};
}

export function readPhoneTraversal(value) {
  const fit=preparePhoneTraversal(value);
  for(const [index,{samples}] of value.segments.entries()){
    const {legs,cursor}=fitPhoneLegs(samples,1,samples.length);
    fit.segments[index].legs=legs;
    fit.segments[index].maxError=cursor.maxError;
  }
  return fit;
}
