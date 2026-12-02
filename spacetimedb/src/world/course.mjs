import recordedRun from './data/authority-run.json' with {type:'json'};
import { PROOF_COURSE, stepCourseCell, crossesProofGate } from './course-board.mjs';

export const WORLD_COURSE = PROOF_COURSE;
export const stepCourse = stepCourseCell;
export const crossesGate = crossesProofGate;

// Replay the archived controls through the live movement and gate rules.
// Check the recovered owner's observations before serving a reference ghost.
function recordedReference() {
  const directions = {forward:[1,0],back:[-1,0],up:[0,-1],down:[0,1],wait:[0,0]};
  const poses = [WORLD_COURSE.spawn], splits = [];
  for (const input of recordedRun.inputs) {
    const tick = poses.length;
    if (input.seq !== tick || !Object.hasOwn(directions,input.command))
      throw Error('Invalid reference input at tick ' + tick);
    const from = poses.at(-1);
    const to = stepCourse(from, ...directions[input.command]);
    const observed = recordedRun.ghost[tick];
    if (!to || observed?.tick !== tick || to.x !== observed.x*WORLD_COURSE.stepMm || to.z !== observed.y*WORLD_COURSE.stepMm)
      throw Error('Reference pose differs at tick ' + tick);
    const gate = WORLD_COURSE.gates[splits.length];
    if (gate && crossesGate(from,to,gate)) {
      if (recordedRun.crossings[splits.length]?.tick !== tick) throw Error('Reference crossing differs at tick ' + tick);
      splits.push(tick);
    }
    poses.push(Object.freeze(to));
  }
  const elapsedTicks = poses.length-1;
  if (!recordedRun.finished || splits.length !== WORLD_COURSE.gates.length ||
      elapsedTicks*WORLD_COURSE.tickMs !== recordedRun.elapsed_simulation_ms)
    throw Error('Reference finish differs from the source course');
  return Object.freeze({elapsedTicks,splits:Object.freeze(splits),poses:Object.freeze(poses)});
}

export const WORLD_REFERENCE = recordedReference();
