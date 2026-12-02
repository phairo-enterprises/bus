// Speeds use the component's native units per admitted movement step. Time is
// always measured on the 120 Hz simulation clock, including between admissions.
const gearMaxSpeed = 300;
const gearMaxHoldTicks = 3600;
const gearMaxBands = 8;

// Provisional Gravy Guy tuning. The plate supplies its existing base stride 42.
export const GRAVY_GEAR_SCRIPT = Object.freeze([
  Object.freeze(['gears', Object.freeze([
    Object.freeze({at:0, add:2, limit:54}),
    Object.freeze({at:54, add:4, limit:78})
  ])]),
  Object.freeze(['retain', Object.freeze({maxSpeed:54, holdTicks:24})])
]);

function gearInteger(value, min, max) {
  return Number.isSafeInteger(value) && value >= min && value <= max;
}

function gearRecord(value, fields) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  if (proto !== null && Object.getPrototypeOf(proto) !== null) return false;
  return Reflect.ownKeys(value).length === fields.length && fields.every(field =>
    Object.hasOwn(Object.getOwnPropertyDescriptor(value, field) ?? {}, 'value'));
}

export function compileGearProgram(script) {
  if (!Array.isArray(script) || script.length > 8) throw TypeError('Invalid movement script');
  let gears = null, retain = null;
  for (const instruction of script) {
    if (!Array.isArray(instruction) || instruction.length !== 2 || typeof instruction[0] !== 'string') {
      throw TypeError('Invalid movement instruction');
    }
    const [op, arg] = instruction;
    if (typeof arg === 'function') throw TypeError('Movement operands must be data');
    if (op === 'gears') {
      if (gears || !Array.isArray(arg) || arg.length < 1 || arg.length > gearMaxBands) {
        throw RangeError('Expected one table of 1 to 8 gears');
      }
      gears = [];
      for (const row of arg) {
        if (!gearRecord(row, ['at','add','limit']) || !gearInteger(row.at, 0, gearMaxSpeed) ||
            !gearInteger(row.add, 0, gearMaxSpeed) || !gearInteger(row.limit, Math.max(1,row.at), gearMaxSpeed)) {
          throw RangeError('Invalid gear speed or gain');
        }
        const previous = gears.at(-1);
        if (!previous && row.at !== 0) throw RangeError('The first gear must start at zero');
        if (previous && (row.at <= previous.at || row.at > previous.limit ||
            row.limit < previous.limit || previous.add === 0)) {
          throw RangeError('Gear thresholds must rise and be reachable');
        }
        if (row.add === 0 && arg.length > 1 && row.limit !== row.at) {
          throw RangeError('A stationary gain cannot reach a higher limit');
        }
        gears.push(Object.freeze({at:row.at, add:row.add, limit:row.limit}));
      }
    } else if (op === 'retain') {
      if (retain || !gearRecord(arg, ['maxSpeed','holdTicks']) ||
          !gearInteger(arg.maxSpeed, 0, gearMaxSpeed) || !gearInteger(arg.holdTicks, 0, gearMaxHoldTicks)) {
        throw RangeError('Invalid gear retention');
      }
      retain = Object.freeze({maxSpeed:arg.maxSpeed, holdTicks:arg.holdTicks});
    }
    // The enclosing movement compiler validates the plate or World opcodes.
  }
  if (!gears && !retain) return null;
  if (!gears || (retain && retain.maxSpeed > gears.at(-1).limit)) throw RangeError('Retention exceeds the gear table');
  return Object.freeze({gears:Object.freeze(gears), retain});
}

function gearNeutralAge(drive, tick) {
  // At the first neutral observation N, lastDriveTick becomes N-1, the final
  // simulation instant still held. A resume at R has R-N neutral ticks even
  // when inputs are admitted only every fourth (or still sparser) clock tick.
  return tick - drive.lastDriveTick - 1;
}

export function restoreGearDrive(value, program, nowTick) {
  if (!program || !Number.isSafeInteger(nowTick) || !gearRecord(value, ['speed','lastDriveTick','driving']) ||
      typeof value.driving !== 'boolean' || !gearInteger(value.speed, 0, program.gears.at(-1).limit) ||
      !gearInteger(value.lastDriveTick, 0, nowTick)) return null;
  if (!value.driving && (!program.retain?.holdTicks ||
      !gearInteger(gearNeutralAge(value,nowTick), 0, program.retain.holdTicks))) return null;
  return {speed:value.speed, lastDriveTick:value.lastDriveTick, driving:value.driving};
}

export function stepGearDrive(previous, program, baseSpeed, x, z, tick) {
  if (!gearInteger(baseSpeed, 0, gearMaxSpeed) || !gearInteger(x,-1,1) || !gearInteger(z,-1,1) ||
      !Number.isSafeInteger(tick) || tick < 0) throw RangeError('Invalid movement step');
  if (!x && !z) {
    let drive = null;
    if (previous && program?.retain?.holdTicks) {
      const stopped = previous.driving ? {speed:previous.speed, lastDriveTick:tick-1, driving:false} : previous;
      if (gearNeutralAge(stopped, tick) <= program.retain.holdTicks) drive = stopped;
    }
    return {dx:0, dz:0, drive};
  }
  let speed = baseSpeed;
  if (program) {
    speed = Math.min(baseSpeed, program.gears.at(-1).limit);
    if (previous?.driving) {
      const row = program.gears.findLast(row => previous.speed >= row.at);
      speed = Math.min(previous.speed + row.add, row.limit);
    } else if (previous && program.retain?.holdTicks && gearNeutralAge(previous, tick) <= program.retain.holdTicks) {
      speed = Math.min(previous.speed, program.retain.maxSpeed);
    }
  }
  let dx = x * speed, dz = z * speed;
  if (x && z) {
    const shorter = Math.floor(speed / Math.SQRT2);
    const longer = Math.floor(Math.sqrt(speed*speed - shorter*shorter));
    // Alternate which axis receives the rounding remainder at a fixed cadence.
    // A unit stride can still make progress on a diagonal without spending two.
    const interval = previous?.driving ? Math.max(1,tick-previous.lastDriveTick) : 1;
    const swap = Math.floor(tick / interval) % 2 === 1;
    dx = x * (swap ? shorter : longer);
    dz = z * (swap ? longer : shorter);
  }
  const drive = program ? {speed, lastDriveTick:tick, driving:true} : null;
  return {dx:dx || 0, dz:dz || 0, drive};
}
