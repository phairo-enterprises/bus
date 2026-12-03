import {WORLD_COORDINATE_LIMIT} from '../../../plate/world-coordinates.js';
export {WORLD_COORDINATE_LIMIT};
import {compileGearProgram, stepGearDrive} from './gear-program.mjs';

// A held input lasts 350 ms on the World's 120 Hz clock.
export const WORLD_CONTROL_HOLD_TICKS = 42;

const worldComponentFields = ['name','speed','jump','gravity','color','script'];

function compileWorldCharacter(source) {
  if (!source || typeof source !== 'object' || Array.isArray(source) ||
      Object.keys(source).some(key => !worldComponentFields.includes(key)) ||
      typeof source.name !== 'string' || !source.name.trim()) throw TypeError('Invalid World component');
  const profile = {name:source.name.trim().slice(0,64)};
  for (const [key, fallback, max] of [['speed',30,300],['jump',78,450],['gravity',3,100]]) {
    const value = source[key] === undefined ? fallback : source[key];
    if (!Number.isSafeInteger(value) || value < 1 || value > max) throw RangeError('Invalid component '+key);
    profile[key] = value;
  }
  profile.color = typeof source.color === 'string' && /^#[a-fA-F0-9]{6}$/.test(source.color) ?
    source.color : '#73ecdb';
  let program = null;
  if (Object.hasOwn(source,'script')) {
    if (!Array.isArray(source.script) || source.script.length > 2 ||
        source.script.some(op => !Array.isArray(op) || !['gears','retain'].includes(op[0]))) {
      throw TypeError('Invalid World component script');
    }
    program = compileGearProgram(source.script);
    profile.script = program ? [['gears',program.gears]] : [];
    if (program?.retain) profile.script.push(['retain',program.retain]);
  }
  return {profile,program};
}

export function worldCharacterComponent(source) {
  return compileWorldCharacter(source).profile;
}

export function freeRoamMovementModel(component, {gear = 1, gravity = 1, component:authored} = {}) {
  if (authored) {
    try {
      const {profile,program} = compileWorldCharacter(authored);
      const {script,...model} = profile;
      return program ? {...model,gearProgram:program} : model;
    } catch { /* Fall back to practice settings for an invalid persisted profile. */ }
  }
  return {...component, speed:30 * gear, jump:30, gravity};
}

export function worldHorizontalMove(actor, x, z, model, tick, released=false) {
  let dx=x * model.speed, dz=z * model.speed;
  if (model.gearProgram) {
    // A release and re-press sampled together use the same admitted slot.
    // Only an actively driving body can start a new neutral interval.
    const previous=released && (x || z) && actor.drive?.driving ?
      stepGearDrive(actor.drive,model.gearProgram,model.speed,0,0,tick).drive : actor.drive;
    const step=stepGearDrive(previous,model.gearProgram,model.speed,x,z,tick);
    dx=step.dx; dz=step.dz;
    if (step.drive) actor.drive=step.drive;
    else delete actor.drive;
  }
  const nextX=actor.x+dx, nextZ=actor.z+dz;
  actor.x=Math.max(-WORLD_COORDINATE_LIMIT,Math.min(WORLD_COORDINATE_LIMIT,nextX));
  actor.z=Math.max(-WORLD_COORDINATE_LIMIT,Math.min(WORLD_COORDINATE_LIMIT,nextZ));
  if (model.gearProgram && (actor.x!==nextX || actor.z!==nextZ)) delete actor.drive;
}

export function worldMove(actor, x, z, jump, model, tick, released=false) {
  worldHorizontalMove(actor,x,z,model,tick,released);
  if (actor.y === 0 && actor.vy === 0 && jump) actor.vy = model.jump;
  actor.vy -= model.gravity;
  actor.y += actor.vy;
  if (actor.y <= 0) { actor.y = 0; actor.vy = 0; }
  actor.steps++;
}
