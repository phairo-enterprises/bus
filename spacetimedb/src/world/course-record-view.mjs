import { PROOF_COURSE, stepCourseCell, crossesProofGate } from './course-board.mjs';

export const courseMoveLimit = 2048;
const courseTickStride = 128;

export function courseResultValid(record) {
  if (record?.courseId !== PROOF_COURSE.id || !Number.isSafeInteger(record.elapsedTicks) ||
      !Array.isArray(record.splits) || record.splits.length !== PROOF_COURSE.gates.length) return false;
  let last = 0;
  for (const tick of record.splits) {
    if (!Number.isSafeInteger(tick) || tick <= last) return false;
    last = tick;
  }
  return last === record.elapsedTicks;
}

// The 13 by 5 cell rectangle fits in seven bits. A changed cell plus its
// server tick reconstructs the exact pose at every slot, including long waits.
const courseWidth = (PROOF_COURSE.bounds.maxX-PROOF_COURSE.bounds.minX)/PROOF_COURSE.stepMm+1;
export function packCourseMove(tick, pose) {
  const col = (pose.x-PROOF_COURSE.bounds.minX)/PROOF_COURSE.stepMm;
  const row = (pose.z-PROOF_COURSE.bounds.minZ)/PROOF_COURSE.stepMm;
  return tick*courseTickStride + row*courseWidth + col;
}

function unpackCourseMove(entry) {
  const cell = entry%courseTickStride;
  return {x:PROOF_COURSE.bounds.minX+(cell%courseWidth)*PROOF_COURSE.stepMm,
    z:PROOF_COURSE.bounds.minZ+Math.floor(cell/courseWidth)*PROOF_COURSE.stepMm};
}

export function readCourseRecordPose(record, tick) {
  const moves=record.moves;
  let first=0, end=moves.length;
  while (first<end) {
    const mid=Math.floor((first+end)/2);
    if (Math.floor(moves[mid]/courseTickStride)<=tick) first=mid+1;
    else end=mid;
  }
  return first ? unpackCourseMove(moves[first-1]) : {...PROOF_COURSE.spawn};
}

export function courseRecordValid(record) {
  if (!courseResultValid(record) || record.encoding!=='cell7-tick-v1' ||
      !Array.isArray(record.moves) || record.moves.length>courseMoveLimit) return false;
  let pose=PROOF_COURSE.spawn, lastTick=0, gate=0;
  for (const entry of record.moves) {
    if (!Number.isSafeInteger(entry)) return false;
    const tick=Math.floor(entry/courseTickStride);
    if (tick<=lastTick || tick>record.elapsedTicks || gate===PROOF_COURSE.gates.length) return false;
    const next=unpackCourseMove(entry), dx=next.x-pose.x, dz=next.z-pose.z;
    if (Math.abs(dx)+Math.abs(dz)!==PROOF_COURSE.stepMm ||
        !stepCourseCell(pose,dx/PROOF_COURSE.stepMm,dz/PROOF_COURSE.stepMm)) return false;
    if (crossesProofGate(pose,next,PROOF_COURSE.gates[gate]) && record.splits[gate++]!==tick) return false;
    pose=next; lastTick=tick;
  }
  return gate===PROOF_COURSE.gates.length;
}

export function createCourseDemo(record) {
  if (!courseRecordValid(record)) return null;
  const {elapsedTicks} = record;
  const splits = [...record.splits];
  const captured = {moves:[...record.moves]};
  const {tickMs} = PROOF_COURSE;
  // Slot zero is the spawn. Give the finish slot the same duration as every move.
  const loopMs = (elapsedTicks + 1) * tickMs;
  function at(elapsedMs) {
    const time = Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0;
    const tick = Math.floor((time % loopMs) / tickMs);
    const pose = readCourseRecordPose(captured, tick);
    let gate = 0;
    while (gate < splits.length && splits[gate] <= tick) gate++;
    return {actor:{x:pose.x, y:0, z:pose.z}, gate, tick, elapsedMs:tick*tickMs, finished:tick === elapsedTicks};
  }
  return {course:PROOF_COURSE, at};
}
