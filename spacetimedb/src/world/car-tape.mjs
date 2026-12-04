import {CAR_MODEL, carPose, stepCar, validateCarControl, validateCarState} from './car-movement.mjs';

// One minute of 120 Hz controls. Validate the entire budget before advancing
// even one tick, including on stale/retried submissions.
export const carReplayLimits = Object.freeze({ticks:7200, runs:2048, bytes:96 * 1024});
const envelopeKeys = ['model', 'seed', 'runs'];

export function replayCarTape(tape, onTick) {
  if (!tape || typeof tape !== 'object' || Array.isArray(tape) ||
      Object.keys(tape).length !== envelopeKeys.length || !envelopeKeys.every(k => Object.hasOwn(tape,k)) ||
      tape.model !== CAR_MODEL) throw Error('Unknown car replay format or movement model.');
  validateCarState(tape.seed);
  if (!Array.isArray(tape.runs) || !tape.runs.length || tape.runs.length > carReplayLimits.runs)
    throw Error('Invalid car replay run count.');

  let ticks = 0;
  const controls = [];
  for (const run of tape.runs) {
    if (!Array.isArray(run) || run.length !== 4) throw Error('Invalid car replay input run.');
    const [duration, drive, brake, steer] = run;
    if (!Number.isSafeInteger(duration) || duration < 1 || duration > carReplayLimits.ticks - ticks)
      throw Error('Invalid car replay tick count.');
    ticks += duration;
    const control = {drive, brake, steer};
    validateCarControl(control);
    controls.push({duration,control});
  }

  let state = {...tape.seed};
  let tick = 0;
  if (onTick) onTick({...state}, tick);
  for (const {duration,control} of controls) {
    for (let j = 0; j < duration; j++) {
      state = stepCar(state, control);
      tick++;
      if (onTick) onTick({...state}, tick);
    }
  }
  return {ticks, end:carPose(state)};
}
