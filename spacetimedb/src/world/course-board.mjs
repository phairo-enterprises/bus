import proofCourseDefinition from './data/fastest-course.json' with {type:'json'};

// The installed authority uses x/y cells. Only the conversion to hosted x/z
// millimetres and the presentation name are specific to this edition.
function buildProofCourse(courseDefinition) {
  const stepMm = 30;
  const point = (column, row) => Object.freeze({x: column * stepMm, z: row * stepMm});
  const [minColumn, maxColumn, minRow, maxRow] = courseDefinition.bounds;

  return Object.freeze({
    id: courseDefinition.id + '.hosted-' + stepMm + 'mm-v1',
    sourceId: courseDefinition.id,
    name: 'World’s Fastest · Four-Gate Proof Course',
    stepMm,
    modelHz: 1000 / courseDefinition.tick_ms,
    tickMs: courseDefinition.tick_ms,
    spawn: point(...courseDefinition.start),
    bounds: Object.freeze({minX: minColumn * stepMm, maxX: maxColumn * stepMm,
      minZ: minRow * stepMm, maxZ: maxRow * stepMm}),
    gates: Object.freeze(courseDefinition.gates.map(cell => point(...cell)))
  });
}

export const PROOF_COURSE = buildProofCourse(proofCourseDefinition);

// Null marks a rejected command. A wait is a valid tick at the same position.
export function stepCourseCell(from, x, z) {
  if (!Number.isInteger(x) || !Number.isInteger(z) || Math.abs(x) + Math.abs(z) > 1) {
    return null;
  }
  const next = {x: from.x + x * PROOF_COURSE.stepMm, z: from.z + z * PROOF_COURSE.stepMm};
  const {minX, maxX, minZ, maxZ} = PROOF_COURSE.bounds;
  if (next.x < minX || next.x > maxX || next.z < minZ || next.z > maxZ) return null;
  return next;
}

// The source checks this after one accepted cardinal move and only against
// the next gate. Walking onto the gate from either side on the z axis is a miss.
export function crossesProofGate(from, to, gate) {
  return from.x < gate.x && to.x >= gate.x && to.z === gate.z;
}
