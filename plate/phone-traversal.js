import {BASIS_SCALE, MOVEMENT_COMPONENTS, PLATE_HZ, PLATE_SCALE, compileMovement,
  spawnPlateBody, stepPlateBody} from './plate-movement.js';
import {unitsPerMetre} from './community-geometry.js';

const mover = compileMovement(MOVEMENT_COMPONENTS.runner);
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

// Fit the ordinary Plate Runner on an isolated level surface. Each leg has a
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

function fitSegment(samples) {
  let origin = samples[0], localX = 0, localZ = 0, maxError = 0;
  const legs = [];
  for (let i = 1; i < samples.length; i++) {
    const before = samples[i - 1], after = samples[i];
    if (after.t <= before.t) throw Error('Phone sample times must increase within each segment.');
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
    if (leg.skip || leg.breakAfter) { origin = after; localX = 0; localZ = 0; }
  }
  return {legs, count: samples.length, maxError};
}

export function readPhoneTraversal(value) {
  if (!fields(value, ['schema', 'segments', 'handoff']) || value.schema !== 'wf.phone.traversal.v1' ||
      !Array.isArray(value.segments) || !value.segments.length || value.segments.length > maxSamples)
    throw Error('Choose a derived Android traversal export.');
  const handoff = value.handoff;
  if (handoff !== undefined && (!fields(handoff, ['trip','segment','sampleMs','phoneT']) ||
      typeof handoff.trip !== 'string' || !/^[0-9a-f]{32}$/.test(handoff.trip) ||
      ![handoff.segment,handoff.sampleMs,handoff.phoneT].every(n => inRange(n, 0, Number.MAX_SAFE_INTEGER))))
    throw Error('Invalid local drive handoff.');
  let count = 0;
  const segments = value.segments.map(segment => {
    if (!fields(segment, ['samples']) || !Array.isArray(segment.samples) || !segment.samples.length ||
        (count += segment.samples.length) > maxSamples || !segment.samples.every(validPoint))
      throw Error('Invalid or oversized derived Android traversal.');
    return fitSegment(segment.samples);
  });
  return {segments, count, ...(handoff === undefined ? {} : {handoff: {...handoff}})};
}
