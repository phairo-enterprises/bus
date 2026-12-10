// Ordinary Gravy helpers from plate/plate-movement.js at 29d910a7 (revision 14).
// The foundation uses the full-traction, flat-floor subset of that ruleset.
export const PLATE_SCALE = 4096;
export const PLATE_HZ = 120;
export const BASIS_SCALE = 1024;
export const scriptUnit = PLATE_SCALE / 16;
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

export const gravyPlan = Object.freeze({
  stride: 3,
  leap: 108 * scriptUnit,
  gravity: 3 * scriptUnit,
  gears: Object.freeze([
    Object.freeze({at:0,  add:1, every:2, limit:30,  coast:5,  brake:8}),
    Object.freeze({at:30, add:1, every:2, limit:62,  coast:9,  brake:13}),
    Object.freeze({at:62, add:2, every:1, limit:108, coast:15, brake:18})
  ]),
  handling: Object.freeze({turnTicks:12}),
  retain: Object.freeze({maxSpeed:62, holdTicks:24})
});

export function newMotion() {
  return {speed:0, gainBlend:0, gear:1, retainedSpeed:0, retainedGear:0, retentionTicks:0,
    dirX:0, dirZ:0, remainderX:0, remainderZ:0, samples:[], pending:[], followup:[],
    sampleStick:null, activeStick:null,
    scanLength:0, scanStartup:false, startup:true, activeCode:0, steering:false,
    retainUntil:0, nextAdmission:0, blendLength:0};
}

function heading(side, depth, basis) {
  const rightX = basis?.rightX ?? BASIS_SCALE, rightZ = basis?.rightZ ?? 0;
  const divisor = side && depth ? 1448 : BASIS_SCALE;
  if(basis?.invertedPitch)depth=-depth;
  return [Math.round((side*rightX-depth*rightZ)*BASIS_SCALE/divisor),
    Math.round((side*rightZ+depth*rightX)*BASIS_SCALE/divisor)];
}

function stickHeading(stick, basis) {
  const rightX=basis?.rightX ?? BASIS_SCALE, rightZ=basis?.rightZ ?? 0;
  const depth=basis?.invertedPitch?-stick.z:stick.z;
  return [Math.round((stick.x*rightX-depth*rightZ)/BASIS_SCALE),
    Math.round((stick.x*rightZ+depth*rightX)/BASIS_SCALE)];
}

const stickCode = 10;
function commandHeading(code, stick, basis) {
  return stick ? stickHeading(stick,basis) : heading((code-1)%3-1,Math.floor((code-1)/3)-1,basis);
}

export const gearAt = (rows, speed) => 1 + rows.findLastIndex(row => speed >= row.at);

// Digital input votes over the preceding blend, with the latest sample
// breaking ties. The startup lookup also recognizes one precise tap from rest.
function votedCode(samples) {
  const votes = Array(stickCode+1).fill(0);
  for (const code of samples) votes[code]++;
  const count = Math.max(...votes);
  return samples.findLast(code => votes[code] === count);
}

const inputDelay = 3;
function startupFollowup(effectStart) {
  const remaining = PLATE_HZ - effectStart % PLATE_HZ;
  if (remaining === 8) return [2,2];
  if (remaining === 9) return [2,3];
  // Ten ticks also aligns exactly. At every other phase a 4+(2|3)+(2|3)
  // sequence cannot end at this boundary. Use the ordinary two threes as
  // provisional behavior, preserving the global clock and all input samples.
  return [3,3];
}

function sampleBlend(motion, code, tick, stick) {
  if (!motion.scanLength) {
    if (motion.startup && !code && !motion.followup.length) return;
    motion.scanStartup = motion.startup && Boolean(code);
    if (motion.scanStartup) {
      motion.scanLength = 4;
      motion.followup = startupFollowup(tick + inputDelay);
      motion.startup = false;
    } else motion.scanLength = motion.followup.shift() ?? 3;
  }
  motion.samples.push(code);
  if (stick) motion.sampleStick=stick;
  if (motion.samples.length !== motion.scanLength) return;
  const voted = votedCode(motion.samples);
  const selected = motion.scanStartup && !voted ? motion.samples.find(Boolean) ?? 0 : voted;
  motion.pending.push({at:tick+1-motion.scanLength+inputDelay, code:selected, length:motion.scanLength,
    stick:selected===stickCode ? motion.sampleStick : null});
  if (!motion.samples.some(Boolean)) motion.startup = true;
  motion.samples = []; motion.sampleStick=null;
  motion.scanLength = 0;
}

export function gearEffort(body, side, depth, basis, plan, tick, stick, turnTicks) {
  const motion = body.motion ??= newMotion();
  const raw = stick ? stickCode : side || depth ? 1 + (depth+1)*3 + side+1 : 0;
  sampleBlend(motion,raw,tick,stick);
  const command = motion.pending[0]?.at === tick ? motion.pending.shift() : null;
  motion.retentionTicks = Math.max(0, motion.retainUntil-tick);
  if (command || tick >= motion.nextAdmission) {
    const code = command?.code ?? 0;
    const resume = code && !motion.activeCode && motion.retentionTicks > 0;
    if (!code && motion.activeCode && motion.gear > 1 && plan.retain?.holdTicks) {
      motion.retainedSpeed = Math.min(motion.speed, plan.retain.maxSpeed);
      motion.retainedGear = gearAt(plan.gears, motion.retainedSpeed);
      motion.retentionTicks = plan.retain.holdTicks;
      motion.retainUntil = tick + motion.retentionTicks;
    }
    motion.activeCode = code;
    motion.activeStick = command?.stick ?? null;
    motion.blendLength = command?.length ?? 3;
    motion.nextAdmission = tick + motion.blendLength;
    const row = plan.gears[motion.gear - 1];
    motion.steering = false;
    if (!code) {
      motion.gainBlend=0;
      motion.speed = Math.max(0, motion.speed - row.coast);
    } else {
      const [dx,dz]=commandHeading(code,motion.activeStick,basis);
      const dot = motion.dirX*dx + motion.dirZ*dz;
      if (motion.speed && dot < -BASIS_SCALE*BASIS_SCALE/2) {
        // Reversal first spends the old momentum. The following admission
        // can set the new heading once the previous travel has run out.
        motion.speed = Math.max(0, motion.speed - row.brake);
        motion.gainBlend=0;
      } else {
        const topSpeed=plan.gears.at(-1).limit;
        const stickLimit=motion.activeStick ?
          Math.round(topSpeed*motion.activeStick.strength/BASIS_SCALE) : topSpeed;
        if (motion.speed > stickLimit) motion.speed=Math.max(stickLimit,motion.speed-row.coast);
        else if (resume && motion.retentionTicks) motion.speed=Math.min(motion.retainedSpeed,stickLimit);
        else if (!motion.speed) {
          const stride=plan.handling && motion.activeStick ? Math.ceil(plan.stride*motion.activeStick.strength/BASIS_SCALE) : plan.stride;
          motion.speed=Math.min(stride,plan.gears[0].limit,stickLimit);
        }
        else {
          const interval=row.every*BASIS_SCALE;
          motion.gainBlend=(motion.gainBlend??0)+(plan.handling && motion.activeStick ? motion.activeStick.strength : BASIS_SCALE);
          if (motion.gainBlend>=interval) {
            motion.gainBlend-=interval;
            motion.speed=Math.min(row.limit,stickLimit,motion.speed+row.add);
          }
          if (plan.retain && dot < BASIS_SCALE*BASIS_SCALE/2) {
            motion.speed = Math.min(motion.speed, plan.retain.maxSpeed);
          }
        }
        // A retained corner takes the newly admitted heading immediately.
        // A held turn keeps lateral velocity until the heading settles.
        if (plan.handling && (resume || (!body.vx && !body.vz))) {
          motion.dirX=dx;motion.dirZ=dz;
        }
        motion.steering = true;
      }
      if (resume) { motion.retentionTicks = 0; motion.retainUntil = 0; }
    }
    motion.gear = gearAt(plan.gears, motion.speed);
  }
  if (!motion.retentionTicks) { motion.retainedGear = 0; motion.retainedSpeed = 0; }
  if (motion.steering) {
    const [x,z]=commandHeading(motion.activeCode,motion.activeStick,basis);
    if (turnTicks>1) {
      const turnStep=Math.ceil(BASIS_SCALE/turnTicks);
      motion.dirX+=clamp(x-motion.dirX,-turnStep,turnStep);
      motion.dirZ+=clamp(z-motion.dirZ,-turnStep,turnStep);
    } else { motion.dirX=x;motion.dirZ=z; }
  }
  // Keep the signed rounding residue across ticks. Diagonal steps near rest
  // can then travel less than one position subunit on either axis on average.
  const divisor = 3*BASIS_SCALE;
  const paceUnit=(scriptUnit/8)*(plan.paceEighths??8);
  motion.remainderX += motion.speed*motion.dirX*paceUnit;
  motion.remainderZ += motion.speed*motion.dirZ*paceUnit;
  const x=Math.trunc(motion.remainderX/divisor), z=Math.trunc(motion.remainderZ/divisor);
  motion.remainderX -= x*divisor;
  motion.remainderZ -= z*divisor;
  return [x,z];
}

// Character programs request a planar velocity. Contact or the surrounding
// fluid supplies the turning response and the fraction of that change per tick.
// Unspecified fields preserve the handling of existing maps and saved scripts.
export function respondToEffort(prior, target, traction) {
  if (traction===BASIS_SCALE) return target;
  const change=target-prior;
  return prior+Math.sign(change)*Math.ceil(Math.abs(change)*traction/BASIS_SCALE);
}
