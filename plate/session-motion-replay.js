import {freeRoamMovementModel, worldMove as moveEquipped} from './world-movement.mjs';
import {restoreGearDrive} from './gear-program.mjs';

// A held input lasts 350 ms on the World's 120 Hz clock.
const WORLD_CONTROL_HOLD_TICKS = 42;
const WORLD_COORDINATE_LIMIT = 1_000_000_000;

export function worldMove(actor, x, z, jump, model) {
  actor.x = Math.max(-WORLD_COORDINATE_LIMIT, Math.min(WORLD_COORDINATE_LIMIT, actor.x + x * model.speed));
  actor.z = Math.max(-WORLD_COORDINATE_LIMIT, Math.min(WORLD_COORDINATE_LIMIT, actor.z + z * model.speed));
  if (actor.y === 0 && actor.vy === 0 && jump) actor.vy = model.jump;
  actor.vy -= model.gravity;
  actor.y += actor.vy;
  if (actor.y <= 0) { actor.y = 0; actor.vy = 0; }
  actor.steps++;
}


const replayWindowTicks = 30 * 120;
const replayCheckpointLimit = 192;

// Recompile the accepted profile to snapshot its table, not a mutable frame.
// The owner restores drive at the last four-tick slot, even between admissions.
function gearedCheckpoint({app, component, actor, tick}) {
  if (!app.practice?.component) return null;
  const model = freeRoamMovementModel({},app.practice);
  if (!model.gearProgram) return null;
  const fields = ['gears','at','add','limit','retain','maxSpeed','holdTicks'];
  const key = JSON.stringify(model.gearProgram,fields);
  if (key !== JSON.stringify(component.gearProgram,fields) ||
      ['name','speed','jump','gravity'].some(k => model[k] !== component[k])) return null;
  const drive = restoreGearDrive(actor.drive,model.gearProgram,tick - tick % 4);
  if (actor.drive !== undefined && !drive) return null;
  return {model,key,drive};
}

// Only the local seat's controls, physics settings and comparison poses enter this
// buffer. Replaying the 30 Hz steps is an explicit browser action.
export function createMotionReplay() {
  const checkpoints = [];
  let supported = false;

  function clear() {
    checkpoints.length = 0;
    supported = false;
  }

  function observe(frame, command = null) {
    const receipt = frame?.motionReceipt;
    if (frame?.app?.room !== 'world' || !receipt || !frame.component) { clear(); return; }
    let gear;
    if (frame.component.gearProgram) {
      gear = gearedCheckpoint(frame);
      if (!gear) { clear(); return; }
    }
    const {x, y, z, vy, steps} = frame.actor;
    const {speed, jump, gravity} = frame.component;
    const tick = frame.tick;
    const previous = checkpoints.at(-1);
    const action = command?.action || '';
    // A teleport or transfer supplies a new starting pose. A gap longer than
    // the recording window also begins a new segment.
    if (!command || !previous || tick < previous.tick || tick - previous.tick > replayWindowTicks ||
        (command.seq !== previous.receipt.seq && action && !/^(gear|gravity):\d+$/.test(action))) {
      checkpoints.length = 0;
    }
    checkpoints.push({tick, gear, pose:{x,y,z,vy,steps}, model:{speed,jump,gravity}, receipt:{...receipt},
      command:command && {seq:command.seq,x:command.x,z:command.z,jump:command.jump,action,released:command.released === true}});
    while (checkpoints.length > replayCheckpointLimit || tick - checkpoints[0].tick > replayWindowTicks) {
      checkpoints.shift();
    }
    supported = true;
  }

  function audit() {
    const result = {status:supported ? 'empty' : 'unavailable', steps:0, checkpoints:0, tick:null};
    if (checkpoints.length < 2) return result;
    const first = checkpoints[0];
    let tick = first.tick, seq = first.receipt.seq, appliedTick = first.receipt.appliedTick;
    let {x, z, until, pendingJump} = first.receipt;
    const pose = {...first.pose}, model = {...first.model};
    const gear = first.gear;
    if (gear?.drive) pose.drive = {...gear.drive};
    let released = first.receipt.released === true;
    function advance(target) {
      for (let slot = (Math.floor(tick / 4) + 1) * 4; slot <= target; slot += 4) {
        const held = slot <= until;
        if (gear) moveEquipped(pose,held ? x : 0,held ? z : 0,pendingJump,gear.model,slot,released);
        else worldMove(pose, held ? x : 0, held ? z : 0, pendingJump, model);
        released = false;
        pendingJump = false;
        result.steps++;
      }
      tick = target;
    }
    for (const next of checkpoints.slice(1)) {
      const {command, receipt} = next;
      result.status = 'mismatch';
      result.tick = next.tick;
      if (command.seq !== receipt.seq || gear?.key !== next.gear?.key) return result;
      if (command.seq !== seq) {
        if (command.seq !== seq + 1 || !Number.isSafeInteger(receipt.appliedTick) ||
            receipt.appliedTick < tick || receipt.appliedTick > next.tick) return result;
        advance(receipt.appliedTick);
        ({seq, x, z} = command);
        appliedTick = tick;
        until = appliedTick + WORLD_CONTROL_HOLD_TICKS;
        pendingJump ||= command.jump;
        if (gear) {
          released = !!(x || z) && (released || command.released);
        } else {
          if (command.action.startsWith('gear:')) model.speed = 30 * Number(command.action.slice(5));
          if (command.action.startsWith('gravity:')) model.gravity = Number(command.action.slice(8));
        }
      }
      advance(next.tick);
      if (gear && (released !== (receipt.released === true) ||
          ['speed','lastDriveTick','driving'].some(k => pose.drive?.[k] !== next.gear.drive?.[k]))) return result;
      if (receipt.appliedTick !== appliedTick || receipt.until !== until || receipt.x !== x ||
          receipt.z !== z || receipt.pendingJump !== pendingJump ||
          Object.keys(model).some(key => model[key] !== next.model[key]) ||
          Object.keys(next.pose).some(key => pose[key] !== next.pose[key])) return result;
      result.checkpoints++;
    }
    result.status = result.steps ? 'verified' : 'empty';
    result.tick = null;
    return result;
  }
  return {observe, audit, clear};
}
