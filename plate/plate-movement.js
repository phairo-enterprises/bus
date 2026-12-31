import {airJumpBudget} from './zero-jumps.js';
import {courseDepthSlice,courseHalfWidth} from './course-depth.js';
import {wallProfiles,slideWalls,wallsAt} from './chamber-collision.js';
import {platesAtFixed,plateFloorAtFixed,plateContains,platesInBounds,solidsInBounds,boardEdges} from './tectonic-plates.js';
import {workshopVerticalSpan,slideWorkshopShape,workshopWireContact} from './workshop-contacts.js';
import {catchNookEntry,stepNookRide} from './nook-ride.js';

// Each pixel contains 16 subpixels, each split twice more into sixteenths.
// Coordinates are integer lattice positions. The simulation advances 120 times
// per second. Its only pose-writing primitive accepts absolute integer positions.
export const PLATE_SCALE = 4096;
export const PLATE_HZ = 120;
export const BASIS_SCALE = 1024;
const scale = PLATE_SCALE;
// Portable movement scripts retain the original sixteenth-pixel unit.
const scriptUnit=scale/16;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const bodyHeight = 32;
const plateHeight=(plate,x,z)=>plateFloorAtFixed(plate,x,z,scale);

// An overpass and its lower path can occupy the same map cell. Find the first
// floor at or below these feet, including a floor at the exact contact height.
function floorBeneath(map,x,y,z) {
  let best=null, nearest=Infinity;
  for(const plate of platesAtFixed(map,x,z,scale)){
    const top=plateHeight(plate,x,z);
    if(top>=y && top<nearest){best=plate;nearest=top;}
  }
  return best;
}
// A surveyed lower chamber shares the normal world fluid. The exterior
// keeps its own lower surface. Membership uses the fixed-point foot center.
function fluidBottom(fluid,x,z){
  const c=fluid.chamber;
  if(!c)return fluid.bottom*scale;
  let bottom=plateContains(c,x,z,scale)?c.bottom:fluid.bottom;
  // Overlapping survey regions share the deeper limit. No collision surface
  // or reset is created at the fluid boundary.
  if(c.extensions)for(const part of c.extensions){
    if(part.bottom>bottom && plateContains(part,x,z,scale))bottom=part.bottom;
  }
  return bottom*scale;
}

export function bodyInVoid(map, body, below) {
  if (!Array.isArray(map.space?.plates)) return false;
  const fluid=map.space.gravityFluid;
  if (fluid===null) return !body.grounded;
  if (fluid) return !body.grounded && body.y>fluidBottom(fluid,body.x,body.z);
  if (body.inVoid) return true;
  return !(below===undefined ? floorBeneath(map,body.x,body.y,body.z) : below);
}

// One second of admitted movement at full speed, tagged by world tick so
// throttled scenes can rewind to a recent sample as well. Discontinuous travel
// starts a new trail. All samples are actual integer simulation coordinates.
function rememberVoidPose(body, tick) {
  const capacity=PLATE_HZ+1;
  const trail=body.voidTrail ??= {samples:new Float64Array(capacity*4),first:0,count:0};
  while (trail.count>1 && (trail.count===capacity || trail.samples[trail.first*4]<tick-PLATE_HZ)) {
    trail.first=(trail.first+1)%capacity;
    trail.count--;
  }
  const i=((trail.first+trail.count++)%capacity)*4;
  trail.samples[i]=tick;
  trail.samples[i+1]=body.x; trail.samples[i+2]=body.y; trail.samples[i+3]=body.z;
}

function recallVoidPose(body, map) {
  const trail=body.voidTrail;
  if (trail) {
    const i=trail.first*4;
    teleportBody(body,trail.samples[i+1],trail.samples[i+2]);
    body.z=trail.samples[i+3];
  }
  resetPlateMotion(body);
  body.vy=0; body.coyote=0; body.airDashing=false;
  body.airJumpSpent=false; body.airJumpsUsed=0; body.airDashSpent=false; body.voidTrail=null;
  body.grounded=restsOnSurface(map,body);
  body.inVoid=map.space.gravityFluid ? bodyInVoid(map,body) : !body.grounded;
}

// Playtest tuning. Magnitudes are sixteenth-pixels per normal three-tick
// input blend. Gain, coast and brake are changes per admitted blend.
const originalGears = [
  {at:0, add:2, limit:30, coast:5, brake:8},
  {at:30, add:3, limit:62, coast:10, brake:15},
  {at:62, add:5, limit:108, coast:18, brake:24}
];

// Early gears accumulate a whole script unit over two input blends.
const gravyGears = [
  {at:0, add:1, every:2, limit:30, coast:5, brake:8},
  {at:30, add:1, every:2, limit:62, coast:9, brake:13},
  {at:62, add:2, limit:108, coast:15, brake:18}
];
export const DIRECTIONAL_DASH_REVISION=14;
export const GRAVY_PHYSICS_REVISION=DIRECTIONAL_DASH_REVISION;

// Movement programs consist of data and a small, fixed instruction vocabulary.
// A different game can install a new validated program without modifying the body.
const gravyScript=[
    ['stride', 3], ['leap', 108], ['gravity', 3], ['blink', 96],
    ['gears', gravyGears], ['retain', {maxSpeed:62, holdTicks:24}],
    ['handling', {turnTicks:12, carryDescent:true,ledgeSpeed:3,clutch:true}]
];
export const MOVEMENT_COMPONENTS = Object.freeze({
  gravy: {id:'gravy', name:'Gravy Guy', script:gravyScript},
  janky: {id:'janky', name:'Janky Jai', color:'#ca99dc', script:[...gravyScript,['pace',12]]},
  dicey: {id:'dicey', name:'Dicey Dive', color:'#82bde6', script:[...gravyScript,['puffs',10]]},
  spring: {id:'spring', name:'Spring Step', script:[
    ['stride', 38], ['leap', 118], ['gravity', 3], ['blink', 80]
  ]},
  teleport: {id:'teleport', name:'Teleport Only', script:[]}
});

// Untagged archived tapes and saved partial submissions used the original profile.
export function gravyReplayPlan(revision) {
  if (Number.isInteger(revision) && revision>=2 && revision<=GRAVY_PHYSICS_REVISION) {
    const plan=compileMovement({...MOVEMENT_COMPONENTS.gravy});
    if(revision>=DIRECTIONAL_DASH_REVISION)return plan;
    if(revision===13)return Object.freeze({...plan,replayFacingDash:true});
    const {clutch,ledgeSpeed,...handling}=plan.handling;
    if(revision>=9)handling.ledgeSpeed=ledgeSpeed;
    return Object.freeze({...plan,handling:Object.freeze(handling),replayFacingDash:true});
  }
  if (revision!==1) throw new RangeError('Unknown Gravy physics revision');
  const original=compileMovement({id:'gravy',name:'Gravy Guy',script:[
    ['stride',3],['leap',108],['gravity',3],['blink',96],['gears',originalGears],
    ['retain',{maxSpeed:62,holdTicks:24}]
  ]});
  return Object.freeze({...original,replayFacingDash:true});
}

const limits = {stride:[1,300], lift:[1,300], leap:[1,450], gravity:[1,100], blink:[16,160]};
const inRange = (n, low, high) => Number.isSafeInteger(n) && n >= low && n <= high;
function compileGears(rows) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 8) throw new RangeError('Invalid gear table');
  return Object.freeze(rows.map((row, index) => {
    const previous = rows[index - 1];
    if (!row || !inRange(row.at, 0, 300) || !inRange(row.add, 0, 300) ||
        !inRange(row.limit, Math.max(1, row.at), 300) ||
        (index === 0 ? row.at !== 0 : row.at <= previous.at || row.at > previous.limit ||
          row.limit < previous.limit || !previous.add)) throw new RangeError('Invalid gear thresholds');
    // Older portable gear files specify three columns. Derive release and
    // reverse responses for those files; newly authored profiles can set both.
    const coast = row.coast ?? Math.max(1, 2 * row.add);
    const brake = row.brake ?? Math.max(1, 3 * row.add);
    if (!inRange(coast, 1, 900) || !inRange(brake, 1, 900)) throw new RangeError('Invalid gear response');
    const every=row.every??1;
    if(!inRange(every,1,120))throw new RangeError('Invalid gear gain interval');
    return Object.freeze({at:row.at, add:row.add, limit:row.limit, coast, brake,every});
  }));
}
// The old preset can still occur in saved equipment or downloaded files.
// Keep the reserved identity out of new movement programs and libraries.
export function retiredRunner(source) {
  return source==='runner' || source?.id==='runner' ||
    (typeof source?.name==='string' && source.name.trim().toLowerCase()==='plate runner');
}
// Reuse the immutable built-in plan. Imported and historical scripts still
// go through their own validation and never alias the World component.
let stockGravy;
export function compileMovement(component) {
  if(component===MOVEMENT_COMPONENTS.gravy && stockGravy)return stockGravy;
  if(retiredRunner(component))throw new TypeError('Retired movement component.');
  if (!component || typeof component !== 'object' || Array.isArray(component) ||
      typeof component.name !== 'string' || !component.name.trim()) throw new TypeError('Movement needs a name');
  const tint=typeof component.color==='string' && /^#[0-9a-f]{6}$/i.test(component.color)
    ? Number.parseInt(component.color.slice(1),16) : undefined;
  // Accept files exported by the existing World's Fastest character component panel.
  if ((!Object.hasOwn(component,'script') || !Object.hasOwn(component,'id')) &&
      ['speed','jump','gravity'].some(key=>Object.hasOwn(component,key))) {
    const extra = component.script ?? [];
    if (!Array.isArray(extra)) throw new TypeError('Invalid movement script');
    component = {id:'imported',name:component.name,script:[
      ['stride',component.speed??30],['leap',component.jump??78],['gravity',component.gravity??3],...extra
    ]};
  }
  if (typeof component.id !== 'string' || !component.id.trim() ||
      !Array.isArray(component.script) || component.script.length > 8) {
    throw new TypeError('Invalid movement component');
  }
  const plan = {id:component.id.slice(0,64), name:component.name.trim().slice(0,64), stride:0, leap:0, gravity:0, blink:80};
  // Only the built-in sphere uses the World gearbox. Authored components,
  // story proofs and historical replays retain their own tables.
  if(component===MOVEMENT_COMPONENTS.gravy)plan.worldDrive=true;
  if(tint!==undefined)plan.color=tint;
  const used = new Set();
  for (const instruction of component.script) {
    if (!Array.isArray(instruction) || instruction.length !== 2) throw new TypeError('Invalid movement instruction');
    const [op, arg] = instruction;
    if (used.has(op)) throw new RangeError('Duplicate movement instruction');
    if (op === 'gears') plan.gears = compileGears(arg);
    else if(op==='pace' && inRange(arg,1,32))plan.paceEighths=arg;
    else if(op==='puffs' && inRange(arg,1,100))plan.puffCharges=arg;
    else if (op === 'handling') {
      if (!arg || !inRange(arg.turnTicks,1,120) || typeof arg.carryDescent!=='boolean')
        throw new RangeError('Invalid movement handling');
      if(arg.ledgeSpeed!==undefined && !inRange(arg.ledgeSpeed,1,300))throw new RangeError('Invalid ledge launch speed');
      if(arg.clutch!==undefined && typeof arg.clutch!=='boolean')throw new RangeError('Invalid clutch setting');
      plan.handling=Object.freeze({turnTicks:arg.turnTicks,carryDescent:arg.carryDescent,
        ...(arg.ledgeSpeed!==undefined?{ledgeSpeed:arg.ledgeSpeed}:{}),...(arg.clutch?{clutch:true}:{})});
    } else if (op === 'retain') {
      if (!arg || !inRange(arg.maxSpeed,0,300) || !inRange(arg.holdTicks,0,3600)) throw new RangeError('Invalid gear retention');
      plan.retain = Object.freeze({maxSpeed:arg.maxSpeed, holdTicks:arg.holdTicks});
    } else {
      if (!Object.hasOwn(limits, op) || !inRange(arg, ...limits[op])) throw new RangeError('Invalid movement operand');
      plan[op] = op==='gravity' || op==='leap' ? arg*scriptUnit : arg;
    }
    used.add(op);
  }
  if (plan.retain && (!plan.gears || plan.retain.maxSpeed > plan.gears.at(-1).limit)) throw new RangeError('Retention exceeds gear table');
  if(component===MOVEMENT_COMPONENTS.gravy)stockGravy=Object.freeze(plan);
  return Object.freeze(plan);
}

export function teleportBody(body, x, y) {
  if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y)) throw new RangeError('Pose must be integer');
  body.x = x;
  body.y = y;
}

export function resetPlateMotion(body) {
  delete body.nookRide;
  delete body.nookCatch;
  body.motion = null;
  body.freeDrift=false;
  body.clutchActive=false;
  body.rollRemainderX=0;
  body.rollRemainderZ=0;
  body.lipJump = false;
  body.pendingLip = null;
  body.dashTicks = 0;
  body.dashDescending = false;
  body.vx = 0;
  body.vz = 0;
}

// Scripts own the forced request independently of the physical button.
export function setPlateClutchForced(body,forced) {
  if(typeof forced!=='boolean')throw new TypeError('Forced clutch must be boolean');
  body.clutchForced=forced;
}

function newMotion() {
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

const gearAt = (rows, speed) => 1 + rows.findLastIndex(row => speed >= row.at);

// Digital input votes over the preceding blend, with the latest sample
// breaking ties. The startup lookup also recognizes one precise tap from rest.
function votedCode(samples) {
  const votes = Array(stickCode+1).fill(0);
  for (const code of samples) votes[code]++;
  const count = Math.max(...votes);
  return samples.findLast(code => votes[code] === count);
}

const inputDelay = 3;

// A fresh scan reaches worldShift after inputDelay ticks. An earlier scan
// would spend the queued press during a dash that cannot yet turn or brake.
export function canAdmitDirection(body) {
  return body.dashTicks<=inputDelay;
}

// The title stick uses world axes. Discard buffered samples before switching
// to camera-relative steering. Leave the physical heading,
// blend deadline, gear, spin, dash and signed position residues intact.
export function releasePlateSteering(body) {
  const m=body.motion;
  if(!m)return;
  m.samples.length=m.pending.length=m.followup.length=0;
  m.sampleStick=m.activeStick=null;
  m.scanLength=m.activeCode=0;
  m.scanStartup=m.steering=false;
  // Wait for fresh input. Sampling a new neutral blend immediately would
  // charge drag again before the next scheduled coast step.
  m.startup=true;
}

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

// One speed unit is 1/16 world pixel per ordinary three-scan blend.
// The former 8 px/tick burst becomes a velocity, never an additive offset.
export const WORLD_DASH_SPEED=8*3*16;
export const WORLD_TOP_SPEED=WORLD_DASH_SPEED+gravyGears.at(-1).limit;
export const usesWorldDrive=(plan,map)=>plan.worldDrive && map.id==='backup-strats';
const crawlSpeed=6, secondSpeed=16, thirdSpeed=30, fourthSpeed=62;
const straightRun=32*scale;
const straightCosine=946; // cos(22.5 degrees) in the fixed heading basis
const aligned=(x,z,u,v)=>x*u+z*v>=BASIS_SCALE*straightCosine;

// Steering advances along a chord. Use the length of that chord's current
// heading both to classify reversals and to resolve physical travel. Keep an
// extra basis of precision for short headings. Unit vectors need no search.
function worldHeadingLength(x,z){
  const square=x*x+z*z;
  if(!square || Math.abs(square-BASIS_SCALE*BASIS_SCALE)<=2*BASIS_SCALE)return BASIS_SCALE;
  const precision=square<=Number.MAX_SAFE_INTEGER/(BASIS_SCALE*BASIS_SCALE)?BASIS_SCALE:1;
  return planarSpeed(x*precision,z*precision)/precision;
}

function worldShift(m,code,basis,crawl,burst,coasting,continuous=false){
  const speed=m.speed,gear=m.gear;
  if(burst)return;
  m.launchSpin=false;
  const [x,z]=code?commandHeading(code,m.activeStick,basis):[0,0];
  const span=code && speed ? worldHeadingLength(m.dirX,m.dirZ) : BASIS_SCALE;
  const dot=x*m.dirX+z*m.dirZ;
  const reverse=code && speed && dot < -span*BASIS_SCALE/2;
  if(!code || reverse){
    m.straight=0;
    // Release coasts. A reversal spends momentum, then the next accepted
    // direction launches in second. No clock or held-key repeat earns credit.
    if(reverse && gear<=2){
      m.speed=0;
      m.reversing=gear===2;
    }else{
      const coast=gear===4?36:gear===3?15:gear===2?9:6;
      const cost=reverse?(gear===4?48:18):coast;
      const next=Math.max(0,speed-cost);
      m.speed=speed>WORLD_DASH_SPEED?Math.max(WORLD_DASH_SPEED,next):next;
      if(gear===3)m.speed=Math.min(m.speed,thirdSpeed-1);
      if(!code)m.reversing=false;
    }
    if(!m.speed)m.gear=1;
    else if(m.speed<thirdSpeed)m.gear=m.speed<=crawlSpeed?1:2;
    else if(gear!==4)m.gear=3;
    return;
  }
  const strength=m.activeStick?.strength??BASIS_SCALE;
  const limit=continuous && !m.activeStick && gear===4 && !crawl ? Infinity : Math.round((speed>=WORLD_DASH_SPEED?WORLD_TOP_SPEED:gravyGears.at(-1).limit)*strength/BASIS_SCALE);
  if(!speed || m.lineX===undefined || !aligned(m.lineX,m.lineZ,x,z)){
    m.lineX=x;m.lineZ=z;m.straight=0;
  }
  const turn=speed && dot<span*straightCosine;
  if(!speed || gear<=2){m.dirX=x;m.dirZ=z;}
  if(crawl || (!speed && !m.reversing)){
    m.gear=1;m.speed=Math.ceil(crawlSpeed*strength/BASIS_SCALE);m.straight=0;
  }else if(gear===1 || (gear===3 && turn)){
    m.gear=2;m.speed=Math.min(limit,gear===1?secondSpeed:thirdSpeed-1);
  }else{
    const gain=gear===2?2:gear===3?3:5;
    const ceiling=speed>=WORLD_DASH_SPEED?limit:gear===2?thirdSpeed:gear===3?fourthSpeed:limit;
    // Crossing below the dash threshold removes boost. A fresh direction
    // can arrive inside an already-paid coast blend. Do not charge drag twice.
    if(speed>limit){
      if(!coasting)m.speed=Math.max(limit,speed-15);
    }
    else m.speed=Math.min(limit,ceiling,speed+gain);
    if(gear===2 && m.speed>=thirdSpeed)m.gear=3;
  }
  m.steering=true;m.reversing=false;
}

function gearEffort(body, side, depth, basis, plan, tick, stick, turnTicks,world,crawl) {
  const motion = body.motion ??= newMotion();
  const raw = stick ? stickCode : side || depth ? 1 + (depth+1)*3 + side+1 : 0;
  sampleBlend(motion,raw,tick,stick);
  const command = motion.pending[0]?.at === tick ? motion.pending.shift() : null;
  motion.retentionTicks = Math.max(0, motion.retainUntil-tick);
  if (command || tick >= motion.nextAdmission) {
    const code = command?.code ?? 0;
    // A slope changes actual speed on every supported tick. A fresh
    // powered blend starts from its own requested gear speed. Feeding
    // the penalty back into that request makes even the starting T stall.
    // On release the ordinary coast spends the actual remaining speed.
    if(motion.gradeTarget!==undefined){
      if(code && motion.steering && body.grounded && !body.clutchActive && !body.dashTicks)
        motion.speed=motion.gradeTarget;
      delete motion.gradeTarget;
    }
    const coasting=world && !motion.activeCode && tick<motion.nextAdmission;
    const resume = code && !motion.activeCode && motion.retentionTicks > 0;
    if (!world && !code && motion.activeCode && motion.gear > 1 && plan.retain?.holdTicks) {
      motion.retainedSpeed = Math.min(motion.speed, plan.retain.maxSpeed);
      motion.retainedGear = gearAt(plan.gears, motion.retainedSpeed);
      motion.retentionTicks = plan.retain.holdTicks;
      motion.retainUntil = tick + motion.retentionTicks;
    }
    motion.activeCode = code;
    motion.activeStick = command?.stick ?? null;
    motion.blendLength = command?.length ?? 3;
    motion.nextAdmission = tick + motion.blendLength;
    const row = world ? null : plan.gears[motion.gear - 1];
    motion.steering = false;
    if(world)worldShift(motion,code,basis,crawl,body.dashTicks,coasting,plan.worldAccelerationRevision===1);
    else if (!code) {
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
    if(!world)motion.gear = gearAt(plan.gears, motion.speed);
  }
  if (!motion.retentionTicks) { motion.retainedGear = 0; motion.retainedSpeed = 0; }
  if(world && crawl && !body.dashTicks && motion.speed>crawlSpeed){
    motion.speed=crawlSpeed;motion.gear=1;motion.straight=0;
  }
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
  let dx=motion.dirX,dz=motion.dirZ;
  const length=world && motion.speed ? worldHeadingLength(dx,dz) : BASIS_SCALE;
  if(length!==BASIS_SCALE){
    // Project velocity onto the circle without disturbing steering phase
    // or signed travel residues, even on a release in the middle of a turn.
    dx=Math.round(dx*BASIS_SCALE/length);
    dz=Math.round(dz*BASIS_SCALE/length);
  }
  motion.remainderX += motion.speed*dx*paceUnit;
  motion.remainderZ += motion.speed*dz*paceUnit;
  const x=Math.trunc(motion.remainderX/divisor), z=Math.trunc(motion.remainderZ/divisor);
  motion.remainderX -= x*divisor;
  motion.remainderZ -= z*divisor;
  return [x,z];
}

function accountTravel(m,dx,dz){
  // Count actual forward displacement after collision, never wall time.
  const lx=m.lineX??0,lz=m.lineZ??0;
  const along=dx*lx+dz*lz;
  // Exact comparison for the continued-speed plan: avoid misclassifying a
  // near-boundary heading when squared fixed-point products exceed 53 bits.
  const a2=along*along,b2=(dx*dx+dz*dz)*straightCosine*straightCosine;
  let straight=along>0 && a2>=b2;
  if(!Number.isSafeInteger(a2) || !Number.isSafeInteger(b2)){
    if(![dx,dz,lx,lz].every(Number.isSafeInteger))throw RangeError('Invalid travel lattice');
    const x=BigInt(dx),z=BigInt(dz),dot=x*BigInt(lx)+z*BigInt(lz),cos=BigInt(straightCosine);
    straight=dot>0n && dot*dot>=(x*x+z*z)*cos*cos;
  }
  if((m.steering || m.launchSpin) && straight){
    m.straight=Math.min(straightRun,(m.straight??0)+Math.floor(along/BASIS_SCALE));
    if(m.straight>=straightRun && m.speed>=fourthSpeed)m.gear=4;
  }else m.straight=0;
  // Angle is an integer rolling distance divided by the sphere radius.
  // A braking blend at the dash boundary is stationary before the downshift.
  if(m.speed>WORLD_DASH_SPEED || (m.speed===WORLD_DASH_SPEED && (m.launchSpin || m.steering))){
    m.spinTravel=(m.spinTravel??0)+planarSpeed(dx,dz);
  }
}

// Advance only the World gearbox on a previously measured full-traction
// route. No gravity, position integration, collision or award in this path.
export function forecastWorldDrive(body,plan,basis,stick,tick,dx,dz){
  gearEffort(body,0,0,basis,plan,tick,stick,plan.handling.turnTicks,true,false);
  accountTravel(body.motion,dx,dz);
}

// Character programs request a planar velocity. Contact or the surrounding
// fluid supplies the turning response and the fraction of that change per tick.
// Unspecified fields preserve the handling of existing maps and saved scripts.
function respondToEffort(prior, target, traction) {
  if (traction===BASIS_SCALE) return target;
  const change=target-prior;
  return prior+Math.sign(change)*Math.ceil(Math.abs(change)*traction/BASIS_SCALE);
}

// Integer length, including ledge launches, spin travel and turn headings.
function planarSpeed(x,z) {
  const square=x*x+z*z;
  let low=Math.max(Math.abs(x),Math.abs(z)),high=Math.abs(x)+Math.abs(z);
  if(!Number.isSafeInteger(square)){
    if(![x,z].every(Number.isSafeInteger))throw RangeError('Invalid velocity lattice');
    const a=BigInt(x),b=BigInt(z),q=a*a+b*b;
    let l=BigInt(low),h=(a<0n?-a:a)+(b<0n?-b:b);
    while(l<h){const mid=l+(h-l+1n)/2n;if(mid*mid<=q)l=mid;else h=mid-1n;}
    if(l>BigInt(Number.MAX_SAFE_INTEGER))throw RangeError('Velocity magnitude exceeds exact lattice');
    return Number(l);
  }
  while(low<high) {
    const mid=low+Math.ceil((high-low)/2);
    if(mid*mid<=square)low=mid;
    else high=mid-1;
  }
  return low;
}

// Convert an authored height difference to the same fixed slope on either axis.
// For y=h(x,z) (positive down), the horizontal components of tangent gravity
// are g * grad(h) / (1 + |grad(h)|²). The rolling model is a uniform solid
// sphere: I/(m*r²)=2/5, giving 5/7 of the sliding acceleration. Carry fractions
// of one velocity unit so a shallow grade can start a stationary body.
function fixedGrade(rise,span) {
  return rise ? Math.trunc(Math.round(rise*scale)*scale/Math.round(span*scale)) : 0;
}
function applyRollGravity(body,plate,slope,gravity) {
  if(!gravity || (!slope && !plate?.gradeX && !plate?.gradeZ))return;
  const gx=slope ? fixedGrade(slope[3]-slope[1],slope[2]) : fixedGrade(plate.gradeX,plate.maxX-plate.minX);
  const gz=slope ? 0 : fixedGrade(plate.gradeZ,plate.maxZ-plate.minZ);
  rollFromGrade(body,gx,gz,gravity);
}
function rollFromGrade(body,gx,gz,gravity){
  const divisor=7*(scale*scale+gx*gx+gz*gz);
  const component=grade=>{
    const numerator=5*gravity*grade*scale*scale;
    if(Number.isSafeInteger(numerator) && Number.isSafeInteger(divisor))return Math.trunc(numerator/divisor);
    const x=BigInt(gx),z=BigInt(gz),unit=BigInt(scale);
    return Number(5n*BigInt(gravity)*BigInt(grade)*unit*unit/(7n*(unit*unit+x*x+z*z)));
  };
  const rx=(body.rollRemainderX??0)+component(gx),rz=(body.rollRemainderZ??0)+component(gz);
  const ax=Math.trunc(rx/scale),az=Math.trunc(rz/scale);
  body.rollRemainderX=rx-ax*scale;body.rollRemainderZ=rz-az*scale;
  body.vx+=ax;body.vz+=az;
}

// The drivetrain can add thrust with the brakes released. A slower target
// speed, including zero, cannot scrub off downhill or sideways momentum.
function applyRollThrust(body,tx,tz,traction,plan) {
  const target=planarSpeed(tx,tz);
  if(!target)return;
  const along=Math.trunc((body.vx*tx+body.vz*tz)/target);
  const thrust=Math.min(target-Math.max(0,along),Math.ceil(plan.stride*scriptUnit/3));
  if(thrust<=0)return;
  body.vx+=respondToEffort(0,Math.round(thrust*tx/target),traction);
  body.vz+=respondToEffort(0,Math.round(thrust*tz/target),traction);
}

// Keep the existing integer speed on a turn. Round the major axis
// outward only when nearest rounding falls below the same speed band.
function steerRoll(body,x,z,speed){
  if(!speed || (!x && !z))return;
  const length=Math.hypot(x,z);
  let vx=Math.round(x*speed/length),vz=Math.round(z*speed/length);
  if(vx*vx+vz*vz<speed*speed){
    if(Math.abs(vx)>=Math.abs(vz))vx+=Math.sign(vx);
    else vz+=Math.sign(vz);
  }
  body.vx=vx;body.vz=vz;
}

export function spawnPlateBody(x, y, map) {
  return initializePlateBody({},x,y,map);
}

// Reuse the player object on a local course transfer. No launch, pending
// chord, void trail or spent jump from the previous surface carries over.
export function initializePlateBody(body,x,y,map,z=map.space?.spawnZ??18) {
  for(const key of Object.keys(body))delete body[key];
  Object.assign(body,{x:0,y:0,z:map.space?z*scale:0,vx:0,vy:0,vz:0,
    facing:1, lookX:map.space ? 0 : 1, lookZ:map.space ? -BASIS_SCALE : 0, grounded:false, coyote:0,
    clutchActive:false,clutchForced:false,rollRemainderX:0,rollRemainderZ:0,
    motion:null, airJumpSpent:false, airDashSpent:false, dashTicks:0});
  teleportBody(body, x * scale, y * scale);
  body.grounded = restsOnSurface(map,body);
  return body;
}

// Slide along a cabinet face one axis at a time. Clamp the whole segment so
// even a large blink cannot pass through a device and end inside another.
function slide(from,to,cross,axis,other,solids,y,radius) {
  const extent=axis==='x'?'halfWidth':'halfDepth', crossExtent=axis==='x'?'halfDepth':'halfWidth';
  for (const solid of solids) {
    if (y<=solid.top*scale || Math.abs(cross-solid[other]*scale)>=(solid[crossExtent]+radius)*scale) continue;
    const low=(solid[axis]-solid[extent]-radius)*scale, high=(solid[axis]+solid[extent]+radius)*scale;
    if (from<=low && to>low) to=low;
    else if (from>=high && to<high) to=high;
  }
  return to;
}

function matchingPlateSeam(from,to,x,z) {
  if(!from || !to)return false;
  return x>=Math.max(from.minX,to.minX)*scale && x<=Math.min(from.maxX,to.maxX)*scale &&
    z>=Math.max(from.minZ,to.minZ)*scale && z<=Math.min(from.maxZ,to.maxZ)*scale &&
    plateHeight(from,x,z)===plateHeight(to,x,z);
}
// Compare travel time to the X and Z rims without dividing by velocity.
// The steeper component of a plane need not point toward the approached rim.
function firstPlateRimAxis(p,x,z,dx,dz) {
  if(!dx)return 'z';
  if(!dz)return 'x';
  const xGap=Math.abs(Math.round((dx>0?p.maxX:p.minX)*scale)-x);
  const zGap=Math.abs(Math.round((dz>0?p.maxZ:p.minZ)*scale)-z);
  return xGap*Math.abs(dz)<=zGap*Math.abs(dx)?'x':'z';
}
// Board ends can be diagonal. A switch joins only half of the wider edge.
// Compare the actual shared interval at the common elevation before rounding
// the foot position to a fixed point on either side of the join.
function crossesNookJoin(outgoing,incoming,x,z,nextX,nextZ) {
  if(outgoing.nookTrack.to[1]!==incoming.nookTrack.from[1])return false;
  const [,a,b]=outgoing.corners,[c,,,d]=incoming.corners;
  const ex=b[0]-a[0],ez=b[1]-a[1];
  const side=(u,v)=>ex*(v-a[1]*scale)-ez*(u-a[0]*scale);
  if(side(c[0]*scale,c[1]*scale) || side(d[0]*scale,d[1]*scale))return false;
  const before=side(x,z),after=side(nextX,nextZ);
  if(before && Math.sign(before)===Math.sign(after))return false;
  const axis=Math.abs(ex)>=Math.abs(ez)?0:1;
  const low=Math.max(Math.min(a[axis],b[axis]),Math.min(c[axis],d[axis]))*scale;
  const high=Math.min(Math.max(a[axis],b[axis]),Math.max(c[axis],d[axis]))*scale;
  if(low>=high)return false;
  const start=axis?z:x,end=axis?nextZ:nextX;
  if(!before && !after)return Math.min(start,end)<=high && Math.max(start,end)>=low;
  const hit=start+(end-start)*before/(before-after);
  return hit>=low && hit<=high;
}
function linkedNookJoin(from,to,x,z,nextX,nextZ) {
  if(!from.corners || !to.corners)return null;
  if(from.nookTrack.next?.includes(to.id))return crossesNookJoin(from,to,x,z,nextX,nextZ);
  if(to.nookTrack.next?.includes(from.id))return crossesNookJoin(to,from,x,z,nextX,nextZ);
  return null;
}
function walkAcrossSeam(from,to,x,z,nextX,nextZ) {
  if(!from || !to)return false;
  if(from===to)return true;
  if(from.nookTrack && to.nookTrack){
    const joined=linkedNookJoin(from,to,x,z,nextX,nextZ);
    if(joined!==null)return joined;
  }
  const dx=nextX-x,dz=nextZ-z;
  const tx=dx ? ((dx>0?from.maxX:from.minX)*scale-x)/dx : Infinity;
  const tz=dz ? ((dz>0?from.maxZ:from.minZ)*scale-z)/dz : Infinity;
  const exit=Math.min(1,tx,tz);
  return matchingPlateSeam(from,to,Math.round(x+dx*exit),Math.round(z+dz*exit));
}
function slidePlateRims(from,to,cross,axis,other,plates,y,radius,support,otherEnd) {
  const reach=radius*scale;
  for (const plate of plates) {
    // Cabinet projections can straddle fixed-point units. Use the same rounded
    // bounds as platesAtFixed on both axes so sliding along a rim stays clear.
    if (cross<=Math.round(plate['min'+other]*scale)-reach ||
        cross>=Math.round(plate['max'+other]*scale)+reach) continue;
    const edges=plate.corners?boardEdges(plate,cross,axis,scale):null;
    if(plate.corners && !edges)continue;
    const lowerEdge=edges?edges[0]:Math.round(plate['min'+axis]*scale);
    const upperEdge=edges?edges[1]:Math.round(plate['max'+axis]*scale);
    const low=lowerEdge-reach, high=upperEdge+reach;
    const forward=from<lowerEdge && to>from && to>low, backward=from>upperEdge && to<from && to<high;
    if(!forward && !backward)continue;
    const edge=forward?lowerEdge:upperEdge;
    const x=axis==='X'?edge:cross,z=axis==='Z'?edge:cross,top=plateHeight(plate,x,z);
    if(y<=top || y>=top+(plate.thickness+bodyHeight)*scale || matchingPlateSeam(support,plate,x,z))continue;
    // A radius test along one axis can hit the extended part of a split lip
    // even as the full step crosses the shared part into the next board.
    if(support?.nookTrack && plate.nookTrack){
      const nextX=axis==='X'?to:cross,nextZ=axis==='X'?otherEnd:to;
      if(plateContains(plate,nextX,nextZ,scale) && linkedNookJoin(support,plate,
          axis==='X'?from:otherEnd,axis==='X'?cross:from,nextX,nextZ))continue;
    }
    to=forward?Math.max(from,low):Math.min(from,high);
  }
  return to;
}

// The rim of a surveyed block can round to the foot's horizontal
// coordinate before the side has a vertical span. Cross that rim only
// when the original face still supports the step at the same edge height.
function followsSurveyCrest(side,contacts,body,x,z,reach){
  if(side.shape!=='triangle' || typeof side.owner!=='string' || !side.owner.startsWith('s9-') || side.drifting ||
     workshopVerticalSpan(side,body.x,body.z,reach,scale))return false;
  const rim=workshopVerticalSpan(side,x,z,reach,scale);
  if(!rim)return false;
  return contacts.some(face=>{
    if(face===side || face.shape!=='triangle' || face.owner!==side.owner || face.drifting)return false;
    // A native collision window serializes each face separately. Compare
    // integer corners on the same block, even after a JSON round trip.
    const edge=side.vertices.filter(v=>face.vertices.some(p=>v[0]===p[0] && v[1]===p[1] && v[2]===p[2]));
    return edge.length===2 && edge.every(v=>v[1]<side.bottom && v[1]<face.bottom) &&
      workshopVerticalSpan(face,body.x,body.z,reach,scale)?.top===body.y &&
      workshopVerticalSpan(face,x,z,0,scale) &&
      workshopVerticalSpan(face,x,z,reach,scale)?.top===rim.top;
  });
}

// Resolve the actual supporting face at the previous pose, in native order.
function standingFace(map,body) {
  const {roundSolids,radius}=map.space;
  if(!roundSolids)return;
  const x=body.x/scale,z=body.z/scale;
  for(const f of solidsInBounds(map,x-radius,x+radius,z-radius,z+radius,roundSolids)){
    if(f.shape!=='triangle' || f.drifting || body.y<f.top*scale || body.y>f.bottom*scale)continue;
    if(workshopVerticalSpan(f,body.x,body.z,radius*scale,scale)?.top===body.y)return f;
  }
}

// Resolve the signed rises directly from the two edges in MAX's Y-down
// coordinates. Use the same fixed grades and rounding as a compound ramp.
function compoundStep(dx,dz,gx,gz) {
  return Math.round((dx*gx+dz*gz)/scale);
}
function faceGrades(face) {
  const [a,b,c]=face.vertices;
  const u=b[0]-a[0],v=b[1]-a[1],w=b[2]-a[2];
  const p=c[0]-a[0],q=c[1]-a[1],r=c[2]-a[2];
  const span=u*r-w*p;
  return span ? [fixedGrade(v*r-w*q,span),fixedGrade(u*q-v*p,span)] : [0,0];
}
function faceStep(face,dx,dz) {
  return compoundStep(dx,dz,...faceGrades(face));
}

// The footprint must leave a real rim. A shared triangle edge or a
// continuing contact at the same height cannot grant a second jump.
function continuesFace(face,contacts,reach,x0,z0,x1,z1,landing) {
  const reaches=f=>{
    const span=workshopVerticalSpan(f,x1,z1,reach,scale);
    return span && (landing===undefined || span.top===landing);
  };
  if(reaches(face))return true;
  const prior=workshopVerticalSpan(face,x0,z0,reach,scale);
  if(!prior)return false;
  return contacts.some(other=>{
    if(other===face || other.shape!=='triangle' || other.drifting || !reaches(other))return false;
    if(workshopVerticalSpan(other,x0,z0,reach,scale)?.top===prior.top)return true;
    return face.vertices.filter(v=>other.vertices.some(p=>p[0]===v[0] && p[1]===v[1] && p[2]===v[2])).length===2;
  });
}

// Spend the signed jump term once on completed ground travel. Keep the
// existing steering, throttle and brake rules, including unpowered coasting.
function applyGroundStep(body,gradeStep,clutch,world,plan) {
  const speed=planarSpeed(body.vx,body.vz);
  if(!speed)return;
  const next=Math.max(0,speed+gradeStep);
  body.vx=Math.round(body.vx*next/speed);
  body.vz=Math.round(body.vz*next/speed);
  if(!clutch && body.motion){
    // Return to the same gear units used when releasing Clutch.
    const change=Math.round(gradeStep*24/(scriptUnit*(plan.paceEighths??8)));
    const cap=world?WORLD_TOP_SPEED:plan.gears.at(-1).limit;
    if(body.motion.steering && body.motion.activeCode)body.motion.gradeTarget??=body.motion.speed;
    body.motion.speed=clamp(body.motion.speed+change,0,Math.max(cap,body.motion.speed));
  }
}

function slopeHeight(slope,x) {
  const [left,start,width,end]=slope;
  return start*scale+Math.round((x-left*scale)*(end-start)/width);
}
const onSlope=(slope,x)=>x>=slope[0]*scale && x<=(slope[0]+slope[2])*scale;
// A grounded body can traverse a joined course ramp even when the previous
// tick's feet were a fraction lower than the next flat. Require both actual
// footprints at the swept seam and equal heights there; gaps keep their lips.
function courseJoinHeight(map,from,destination,oldX,x,oldZ,z,rolling=false) {
  if(!from || oldX===x || (!rolling && (!map.depthCourse ||
     Math.max(Math.abs(oldZ),Math.abs(z))<=courseHalfWidth*scale)))return null;
  const edge=(from[0]+(x>oldX?from[2]:0))*scale;
  if((x>oldX && (oldX>edge || x<edge)) || (x<oldX && (oldX<edge || x>edge)))return null;
  const seamZ=oldZ+Math.round((z-oldZ)*(edge-oldX)/(x-oldX));
  const seam=courseDepthSlice(map,seamZ,scale);
  const height=(surface,at)=>surface.length===3?surface[1]*scale:slopeHeight(surface,at);
  const atSeam=from.length===3?seam.platforms:seam.slopes;
  const source=atSeam?.find(p=>p===from || (p.length===from.length && p.every((value,i)=>value===from[i])));
  if(!source)return null;
  const elevation=height(source,edge);
  for(const kind of ['platforms','slopes'])for(const to of destination[kind]??[]){
    if(to===source || !onSlope(to,x) || !onSlope(to,edge) || height(to,edge)!==elevation ||
        !seam[kind]?.includes(to))continue;
    return height(to,x);
  }
  return null;
}

export function restsOnSurface(map,body) {
  const x=body.x/scale, y=body.y/scale, z=body.z/scale;
  if (map.space?.plates) {
    const plate=floorBeneath(map,body.x,body.y,body.z);
    if (plate && plateHeight(plate,body.x,body.z)===body.y) return true;
    const radius=map.space.radius;
    if(map.space.roundSolids)for(const s of solidsInBounds(map,x-radius,x+radius,z-radius,z+radius,map.space.roundSolids)){
      if(s.shape==='triangle' && (body.y<s.top*scale || body.y>s.bottom*scale))continue;
      if(workshopVerticalSpan(s,body.x,body.z,radius*scale,scale)?.top===body.y)return true;
    }
    const walls=wallProfiles(map.space,scale);
    if(walls)for(const w of wallsAt(walls,body.x,body.z))if(body.y===w.top)return true;
    for (const solid of solidsInBounds(map,x-radius,x+radius,z-radius,z+radius)) {
      if (solid.top===y && Math.abs(x-solid.x)<solid.halfWidth+radius &&
          Math.abs(z-solid.z)<solid.halfDepth+radius) return true;
    }
    return false;
  }
  const slice=map.depthCourse ? courseDepthSlice(map,body.z,scale) : map;
  return slice.platforms.some(([left,top,width])=>y===top && x>=left && x<=left+width) ||
    Boolean(slice.slopes?.some(s=>onSlope(s,body.x) && slopeHeight(s,body.x)===body.y));
}

// World axes round toward positive infinity at exactly half a millimetre.
// Plate Y runs in the opposite direction. Recover integral thousandths
// before splitting the cell so a floating-point tie cannot change its ID.
function wireBounds(center,half,down=false){
  const lo=Math.round((center-half)*1000)/1000,hi=Math.round((center+half)*1000)/1000;
  return down?[Math.floor(lo)+1,Math.floor(hi)]:[Math.ceil(lo),Math.ceil(hi)-1];
}
function* nearestLattice(center,lo,hi){
  if(lo>hi)return;
  const mid=Math.min(hi,Math.max(lo,center));
  yield mid;
  for(let d=1;mid-d>=lo || mid+d<=hi;d++){
    if(mid-d>=lo)yield mid-d;
    if(mid+d<=hi)yield mid+d;
  }
}
// A nook board has two planar triangles separated by AC. The height
// changes perpendicular to BC or AD. Bound the change over the whole
// saved cell using the steeper plane, including a crossing of AC.
function boardHeightReach(p,radius){
  const [a,b,c,d]=p.corners,dx=c[0]-a[0],dz=c[1]-a[1];
  const gradient=([x1,z1],[x2,z2])=>(Math.abs(x2-x1)+Math.abs(z2-z1))/
    Math.abs(dx*(z2-z1)-dz*(x2-x1));
  const rise=Math.abs(p.nookTrack.to[1]-p.nookTrack.from[1]);
  return Math.ceil(rise*radius*Math.max(gradient(b,c),gradient(a,d)))+1;
}
// A legitimate contact can be recovered only inside the encoded cell.
export function wireSlopeContact(map,pose,pitch){
  const x=Math.round(pose.x*scale),z=Math.round(pose.z*scale);
  const y=pose.y*scale,half=pitch*scale/2;
  const [lx,hx]=wireBounds(pose.x*scale,half),[lz,hz]=wireBounds(pose.z*scale,half);
  const [ly,hy]=wireBounds(y,half,true);
  if(map.space?.roundSolids){
    const radius=map.space.radius,reach=radius+pitch/2;
    for(const solid of solidsInBounds(map,pose.x-reach,pose.x+reach,pose.z-reach,pose.z+reach,map.space.roundSolids)){
      const contact=workshopWireContact(solid,pose,radius*scale,scale,half);
      if(contact && contact.x>=lx && contact.x<=hx && contact.y>=ly && contact.y<=hy &&
          contact.z>=lz && contact.z<=hz)return contact;
    }
  }
  for(const p of platesAtFixed(map,x,z,scale)){
    // A flat landing above or below the courtyard can also lie between
    // whole wire millimetres, and the centre can round past a flat rim.
    const top=plateHeight(p,x,z);
    if(top>=ly && top<=hy)return {x,y:top,z};
  }
  // A rounded centre can miss a narrow edge entirely. Crooked boards
  // can also rise along both axes, with a different grade on either side
  // of the diagonal. Search the clipped cell only after a centre miss.
  for(const p of platesInBounds(map,lx/scale,hx/scale,lz/scale,hz/scale)){
    const left=Math.max(lx,Math.round(p.minX*scale)),right=Math.min(hx,Math.round(p.maxX*scale));
    const near=Math.max(lz,Math.round(p.minZ*scale)),far=Math.min(hz,Math.round(p.maxZ*scale));
    if(p.nookTrack){
      const {from,to}=p.nookTrack;
      if(Math.min(from[1],to[1])*scale>hy || Math.max(from[1],to[1])*scale<ly)continue;
      if(p.corners && Math.abs(plateHeight(p,x,z)-y)>half+boardHeightReach(p,Math.ceil(half)))continue;
    }else if(plateHeight(p,p.gradeX<0?right:left,p.gradeZ<0?far:near)>hy ||
             plateHeight(p,p.gradeX<0?left:right,p.gradeZ<0?near:far)<ly)continue;
    for(const sx of nearestLattice(x,left,right)){
      const span=p.corners?boardEdges(p,sx,'Z',scale):[near,far];
      if(!span)continue;
      const lo=Math.max(near,span[0]),hi=Math.min(far,span[1]);
      for(const sz of nearestLattice(z,lo,hi)){
        const sy=plateHeight(p,sx,sz);
        if(sy>=ly && sy<=hy && plateContains(p,sx,sz,scale))return {x:sx,y:sy,z:sz};
      }
    }
  }
  return null;
}

// An ability object is the earned loadout of this particular character.
// A boolean retains the original stride-component calling convention.
export function stepPlateBody(body, input, plan, map, maxX, abilities = false, basis = null, tick = body.logicTick ?? 0, worldTick = tick, outcome=null) {
  // A parked avatar may return many global ticks later. Buffered directions
  // belonged to its old interval; fresh input starts at the current phase.
  if (body.logicTick !== undefined && body.logicTick !== tick) resetPlateMotion(body);
  body.logicTick = tick+1;
  body.flatLaunch=false;
  const previousY = body.y, previousZ=body.z;
  const wasClutched=body.clutchActive;
  const clutch=plan.id==='gravy' && plan.handling?.clutch===true && (input.clutch===true || body.clutchForced===true);
  // Registered routes use the original v14 drive. A signed recording or
  // a scripted Clutch exercise selects the surveyed slope response.
  const nativeDrive=plan.worldDrive && plan!==archivedWorldDrive;
  const liveDrive=plan===signedWorldDrive ||
    (nativeDrive && [1,2,3].includes(plan.handling?.clutchMode));
  const mode=clutch && liveDrive ? plan.handling.clutchMode : undefined;
  if(mode===3)input={...input,left:false,right:false,forward:false,backward:false,stick:null,crawl:false};
  // A steering command can have a target speed even at rest. Never
  // release that buffered target as powered travel after free rolling.
  if(wasClutched && !clutch && liveDrive && !body.vx && !body.vz &&
      [2,3].includes(plan.handling?.clutchMode))body.motion=null;
  body.clutchActive=clutch;
  if(!clutch && wasClutched){body.rollRemainderX=0;body.rollRemainderZ=0;}
  const plates=map.space?.plates;
  const previousPlate=plates ? floorBeneath(map,body.x,previousY,previousZ) : null;
  const support=body.grounded && previousPlate && previousY===plateHeight(previousPlate,body.x,previousZ) ? previousPlate : null;
  // Only the live built-in program on surveyed courses. Archived Gravy
  // plans and other games retain their own movement and replay rules.
  const surveyed=liveDrive && map.surveyRevision>=8 && !!plates;
  const face=surveyed && body.grounded && !support && !input.teleport && standingFace(map,body);
  const departure=map.depthCourse ? courseDepthSlice(map,previousZ,scale) : map;
  const slope=body.grounded && !face && departure.slopes?.find(s=>onSlope(s,body.x) && slopeHeight(s,body.x)===previousY);
  const fluid=map.space?.gravityFluid;
  const belowFluid=fluid===null || (fluid && previousY>fluidBottom(fluid,body.x,previousZ));
  const wasVoid=bodyInVoid(map,body,previousPlate);
  if (wasVoid) {
    if (fluid!==null) rememberVoidPose(body,worldTick);
    else body.voidTrail=null;
    if (input.teleport) {
      recallVoidPose(body,map);
      return;
    }
  } else body.voidTrail=null;
  const sign = Number(!!input.right) - Number(!!input.left);
  const spatial=map.space || map.depthCourse;
  const depthSign = spatial ? Number(!!input.backward)-Number(!!input.forward) : 0;
  const hasDigital=input.left || input.right || input.forward || input.backward;
  const stick=map.space && !hasDigital ? input.stick : null;
  let moveX=0, moveZ=0;
  if (spatial) {
    if (stick) [moveX,moveZ]=stickHeading(stick,basis);
    else if (sign || depthSign) [moveX,moveZ]=heading(sign,depthSign,basis);
    if (basis) {
      const {rightX=BASIS_SCALE,rightZ=0}=basis;
      body.lookX=rightZ || 0;
      body.lookZ=-rightX || 0;
    } else if (stick || sign || depthSign) {
      body.lookX=moveX;
      body.lookZ=moveZ;
    }
  } else if (sign) {
    body.lookX=sign;
  }
  if (body.lookX) body.facing=Math.sign(body.lookX);
  const gravity=fluid?.acceleration??plan.gravity;
  const canRide=plates && plan.handling?.clutch && plan.id==='gravy' && fluid!==null && gravity>0 &&
    !input.jump && !input.teleport && !input.dash;
  if(canRide){
    const entry=catchNookEntry(map,body,support,input.nookEngage??input.clutch,tick,scale,bodyHeight*scale,PLATE_HZ/3);
    if((entry || body.nookRide) && stepNookRide(body,entry,map,scale,moveX,moveZ,gravity,teleportBody))return;
  }else if(body.nookRide || body.nookCatch){delete body.nookRide;delete body.nookCatch;}
  const world=usesWorldDrive(plan,map);
  const entryVx=body.vx,entryVz=body.vz;
  const medium=body.grounded ? support?.contact ?? map.space?.contact : fluid;
  const traction=plan.lift ? BASIS_SCALE : wasVoid ? 0 : clamp(Math.trunc(medium?.traction??BASIS_SCALE),0,BASIS_SCALE);
  if (traction) {
    let targetX,targetZ;
    if (plan.gears) {
      if((body.freeDrift || (wasClutched && !clutch)) && (entryVx || entryVz)) {
        const speed=planarSpeed(entryVx,entryVz),m=body.motion=newMotion();
        m.dirX=Math.round(entryVx*BASIS_SCALE/speed);m.dirZ=Math.round(entryVz*BASIS_SCALE/speed);
        m.speed=Math.round(speed*24/(scriptUnit*(plan.paceEighths??8)));
        if(!wasClutched)m.speed=Math.min(world?WORLD_TOP_SPEED:plan.gears.at(-1).limit,m.speed);
        m.gear=world?(m.speed>=fourthSpeed?4:m.speed>=thirdSpeed?3:m.speed>crawlSpeed?2:1):gearAt(plan.gears,m.speed);
      }
      const turnTicks=medium?.turnTicks ?? plan.handling?.turnTicks ?? 1;
      [targetX,targetZ]=gearEffort(body,sign,depthSign,map.space ? basis : null,plan,tick,stick,turnTicks,world,input.crawl);
    } else {
      const pace=plan.stride*scriptUnit;
      const speed=stick ? Math.round(pace*stick.strength/BASIS_SCALE) : pace;
      targetX=spatial ? Math.round(moveX*speed/BASIS_SCALE) : sign*speed;
      targetZ=spatial ? Math.round(moveZ*speed/BASIS_SCALE) : 0;
    }
    if(clutch){
      if(mode!==3 && (hasDigital || stick) && body.motion?.steering){
        const speed=planarSpeed(body.vx,body.vz);
        if(mode===2)steerRoll(body,body.motion.dirX,body.motion.dirZ,speed);
        else{
          applyRollThrust(body,targetX,targetZ,traction,plan);
          if(liveDrive && planarSpeed(body.vx,body.vz)<speed){
            if(body.vx || body.vz)steerRoll(body,body.vx,body.vz,speed);
            else {body.vx=entryVx;body.vz=entryVz;}
          }
        }
      }
    }else{
      body.vx=respondToEffort(entryVx,targetX,traction);
      body.vz=respondToEffort(entryVz,targetZ,traction);
    }
    body.freeDrift=false;
  } else {
    // No reaction force. Preserve the physical velocity, including collision
    // results from the last sweep. Unsupported input cannot bank a gear.
    body.motion=null;body.freeDrift=true;
  }
  // The lower void starts on leaving a surface. Its supported quarry grades
  // still roll under world gravity, including below the courtyard entrance.
  if(!surveyed && clutch && fluid!==null)applyRollGravity(body,support,slope,gravity);
  // With no travel there is no signed jump step. Seed only that tick
  // from the original Clutch contact, never both terms on one sweep.
  const rollStart=surveyed && clutch && body.grounded && fluid!==null && gravity>0 &&
    !body.vx && !body.vz && !input.jump && !input.teleport && !input.dash;
  if(rollStart){
    if(face)rollFromGrade(body,...faceGrades(face),gravity);
    else applyRollGravity(body,support,slope,gravity);
  }
  const explicit = abilities !== null && typeof abilities === 'object';
  const legacy = !explicit && !(plan.id === 'gravy' && plan.gears);
  const aimed = Boolean(stick || sign || depthSign);
  if(plan.puffCharges && !body.grounded && traction){
    // Preserve takeoff speed, with light air resistance. Held direction
    // steers gradually, including across the depth lanes.
    const drift=(prior,target)=>prior-Math.sign(prior)*Math.ceil(Math.abs(prior)/256)+
      (aimed ? Math.trunc((target-prior)/48) : 0);
    body.vx=drift(entryVx,body.vx);
    body.vz=drift(entryVz,body.vz);
  }
  const lookX=map.depthCourse && Math.abs(body.lookX)===1 && !body.lookZ ? body.lookX*BASIS_SCALE : body.lookX;
  const aimX = spatial ? (aimed ? moveX : lookX) : (sign || body.facing)*BASIS_SCALE;
  const aimZ = spatial ? (aimed ? moveZ : body.lookZ) : 0;
  // A blink may use the last look direction. New dashes need a live movement
  // direction; the old facing fallback belongs to archived evidence only.
  const directed=spatial ? (moveX || moveZ) && (!stick || stick.strength>0) : sign;
  const dash=input.dash && traction && (directed || plan.replayFacingDash);
  let reach = (input.teleport ? plan.blink : 0)*scale;
  if (dash && legacy && abilities === true) reach += 132*scale;
  // Optional shared Gravy exercise. Direct grants and archived plans
  // keep their existing dash admission. Landing resets only flight use.
  const earnedDash=nativeDrive && abilities?.earnedAirDash===true;
  if (dash && explicit && !body.dashTicks &&
      (body.grounded || !earnedDash || body.puffReady===true) &&
      (body.grounded ? abilities.groundDash === true : abilities.airDash === true && !body.airDashSpent)) {
    body.dashTicks = 12;
    body.airDashing = !body.grounded && !wasVoid;
    body.dashDescending=body.airDashing && plan.handling?.carryDescent && body.vy>=0;
    if (body.airDashing) {
      body.airDashSpent = true;
      if(earnedDash)body.puffReady=false;
    }
    body.dashX = aimX; body.dashZ = aimZ;
    if(world && !clutch){
      const m=body.motion;
      m.speed=WORLD_DASH_SPEED;m.dirX=aimX;m.dirZ=aimZ;m.launchSpin=true;
      m.steering=false;m.reversing=false;m.remainderX=m.remainderZ=0;
      m.lineX=aimX;m.lineZ=aimZ;m.straight=0;
      if(m.gear!==4)m.gear=2;
    }
  }
  const physicalVx=body.vx,physicalVz=body.vz;
  let advanceX = body.vx + Math.round(aimX*reach/BASIS_SCALE);
  let advanceZ = body.vz + Math.round(aimZ*reach/BASIS_SCALE);
  const dashing=body.dashTicks>0;
  if (dashing) {
    // A rising dash trades forward travel for lift in its finishing curl.
    // A descending dash carries its fall through the burst.
    const phase = 12 - body.dashTicks;
    const distance = body.airDashing && !body.dashDescending && phase >= 6 ? (12-phase)*scale : 8*scale;
    if(world && !clutch){
      advanceX=Math.round(body.dashX*distance/BASIS_SCALE)+Math.round(aimX*reach/BASIS_SCALE);
      advanceZ=Math.round(body.dashZ*distance/BASIS_SCALE)+Math.round(aimZ*reach/BASIS_SCALE);
    }else{
      advanceX += Math.round(body.dashX*distance/BASIS_SCALE);
      advanceZ += Math.round(body.dashZ*distance/BASIS_SCALE);
    }
    if (body.airDashing && !body.dashDescending) body.vy = phase < 6 ? -plan.gravity : -(phase-5)*12*scriptUnit;
    body.dashTicks--;
  }
  const minX=(map.space?.minX ?? 0)*scale;
  let x = plates ? body.x+advanceX : clamp(body.x + advanceX, minX, maxX);
  let contactSolids=map.space?.solids;
  let roundContacts;
  const walls=wallProfiles(map.space,scale);
  if (map.space) {
    const {minZ,maxZ,radius}=map.space;
    let nextZ=body.z+advanceZ;
    let nearbyPlates;
    if (plates) {
      const bounds=[Math.min(body.x,x)/scale-radius,Math.max(body.x,x)/scale+radius,
        Math.min(body.z,nextZ)/scale-radius,Math.max(body.z,nextZ)/scale+radius];
      if(advanceX || advanceZ)nearbyPlates=[...platesInBounds(map,...bounds)];
      contactSolids=[...solidsInBounds(map,...bounds)];
      if(map.space.roundSolids)roundContacts=[...solidsInBounds(map,...bounds,map.space.roundSolids)];
    } else {
      x=clamp(x,minX+radius*scale,maxX-radius*scale);
      nextZ=clamp(nextZ,(minZ+radius)*scale,(maxZ-radius)*scale);
    }
    const rectangles=!plates || previousY<=map.space.floor*scale,reach=radius*scale;
    // The X and Z sweeps both reject a face outside this vertical interval.
    // Apply the same test before the more expensive standing contact query.
    const blockers=roundContacts?.length && (advanceX || advanceZ)
      ? roundContacts.filter(s=>!(previousY<=s.top*scale || previousY-bodyHeight*scale>=s.bottom*scale) &&
          (!body.grounded || workshopVerticalSpan(s,body.x,body.z,reach,scale)?.top!==previousY)) : null;
    // Finish clipping X against every collider before sweeping Z at the final X.
    if(nearbyPlates)x=slidePlateRims(body.x,x,body.z,'X','Z',nearbyPlates,previousY,radius,support,nextZ);
    if(rectangles)x=slide(body.x,x,body.z,'x','z',contactSolids,previousY,radius);
    if(walls)x=slideWalls(body.x,x,body.z,0,walls,previousY,bodyHeight*scale);
    if(blockers)for(let i=0;i<blockers.length;i++){
      const s=blockers[i],hit=slideWorkshopShape(s,body.x,x,body.z,0,previousY,bodyHeight*scale,reach,scale);
      // Preserve ordinary wall slides. A shared crest must pin both sweeps
      // on its own before it can be excluded from this step's blockers.
      if(hit===body.x && moveX && moveZ && advanceX && advanceZ && body.grounded &&
          map.surveyRevision>=8 && x===body.x+advanceX && !input.teleport &&
          slideWorkshopShape(s,body.z,nextZ,body.x,2,previousY,bodyHeight*scale,reach,scale)===body.z &&
          followsSurveyCrest(s,roundContacts,body,x,nextZ,reach)){
        blockers.splice(i--,1);
        continue;
      }
      x=hit;
    }
    if(nearbyPlates)nextZ=slidePlateRims(body.z,nextZ,x,'Z','X',nearbyPlates,previousY,radius,support,body.x);
    if(rectangles)nextZ=slide(body.z,nextZ,x,'z','x',contactSolids,previousY,radius);
    if(walls)nextZ=slideWalls(body.z,nextZ,x,1,walls,previousY,bodyHeight*scale);
    if(blockers)for(const s of blockers)nextZ=slideWorkshopShape(s,body.z,nextZ,x,2,previousY,bodyHeight*scale,reach,scale);
    body.vx=x-body.x; body.vz=nextZ-body.z; body.z=nextZ;
  } else if (map.depthCourse) {
    body.vx=x-body.x;body.vz=advanceZ;body.z+=advanceZ;
  } else if (plan.gears) body.vx = x-body.x;
  if(outcome)outcome.contact ||= x-body.x!==advanceX || Boolean(map.space && body.vz!==advanceZ);
  if (body.motion) {
    const blockedX = body.vx !== advanceX, blockedZ = body.vz !== advanceZ;
    if (blockedX) body.motion.remainderX = 0;
    if (blockedZ) body.motion.remainderZ = 0;
    // Hitting a wall head-on must not bank speed for the next turn. A
    // diagonal path can still slide along its unobstructed axis.
    if (input.teleport || ((blockedX || blockedZ) && !body.vx && !body.vz)) body.motion = null;
  }
  if(clutch){
    // A dash or warp contributes displacement for this sweep only. A blocked
    // axis loses its rolling velocity; a wall slide retains the other axis.
    const stopX=body.vx!==advanceX || input.teleport,stopZ=body.vz!==advanceZ || input.teleport;
    body.vx=stopX?0:physicalVx;body.vz=stopZ?0:physicalVz;
    if(stopX)body.rollRemainderX=0;
    if(stopZ)body.rollRemainderZ=0;
  }
  // With every movement script removed a warp can still target a platform's
  // top, including one across a gap or on a different level of the plate.
  if (!map.space && input.teleport && !plan.gravity && !plan.stride && !plan.leap) {
    let nearest=null, distance=Infinity;
    for (const [left,top,width] of map.platforms) {
      const landingX=clamp(x,left*scale,(left+width)*scale);
      if ((landingX-body.x)*body.facing<=0) continue;
      const cost=Math.abs(landingX-x)*4 + Math.abs(top*scale-body.y);
      if (cost<distance) {nearest=[landingX,top*scale]; distance=cost;}
    }
    body.vy=0; body.vx=0;
    if (nearest) { teleportBody(body,...nearest); body.grounded=true; }
    return;
  }
  if (body.grounded) body.coyote = 5;
  else if (body.coyote > 0) body.coyote--;
  const destination=map.depthCourse ? courseDepthSlice(map,body.z,scale) : map;
  const sideCourse=map.depthCourse && Math.max(Math.abs(previousZ),Math.abs(body.z))>courseHalfWidth*scale;
  const courseSupport=(sideCourse || (clutch && !map.space)) && body.grounded && !input.teleport && (slope ??
    departure.platforms.find(p=>previousY===p[1]*scale && onSlope(p,body.x)));
  const courseFloor=courseSupport ? courseJoinHeight(map,courseSupport,destination,body.x,x,previousZ,body.z,clutch) : null;
  const destinations=plates ? [...platesAtFixed(map,x,body.z,scale)] : [];
  const joined=support && (destinations.includes(support) ? support :
    destinations.find(p=>walkAcrossSeam(support,p,body.x,previousZ,x,body.z)));
  const dx=x-body.x,dz=body.z-previousZ;
  if(world && body.motion && !clutch && !input.teleport)accountTravel(body.motion,dx,dz);
  const compound=plan.handling?.clutch && support?.gradeX && support.gradeZ;
  const axis=compound ? firstPlateRimAxis(support,body.x,previousZ,dx,dz) : support?.gradeZ?'z':'x';
  const start=axis==='x'?body.x:previousZ, end=axis==='x'?x:body.z;
  const incline=support?.gradeZ || support?.gradeX;
  const span=axis==='x'?'X':'Z';
  const gradeStep=face ? faceStep(face,dx,dz) : slope ? Math.round((x-body.x)*(slope[3]-slope[1])/slope[2]) :
    compound ? compoundStep(dx,dz,fixedGrade(support.gradeX,support.maxX-support.minX),
      fixedGrade(support.gradeZ,support.maxZ-support.minZ)) :
    incline ? Math.round((end-start)*incline/(support['max'+span]-support['min'+span])) : 0;
  const edge=slope ? (slope[0]+(x>body.x?slope[2]:0))*scale :
    incline ? support[(end>start?'max':'min')+span]*scale : null;
  const continues=(from,top)=>continuesFace(from,roundContacts,map.space.radius*scale,body.x,previousZ,x,body.z,top);
  const risingLip=gradeStep<0 && !input.teleport && !joined && courseFloor===null &&
    (face ? !continues(face) : (end-edge)*Math.sign(end-start)>0);
  // A ground jump on the last approach step is already airborne when its
  // next admitted horizontal sweep reaches the uphill end of the ramp.
  if(body.pendingLip){
    const {edge,direction,axis,from,fromCourse,rolling}=body.pendingLip;
    const prior=axis==='z'?previousZ:body.x, next=axis==='z'?body.z:x;
    body.pendingLip=null;
    if(!body.grounded && !input.teleport && (from?.shape==='triangle'
        ? surveyed && roundContacts && faceStep(from,dx,dz)<0 && !continues(from)
        : (next-prior)*direction>0 && (prior-edge)*direction<=0 && (next-edge)*direction>=0 &&
          (!fromCourse || courseJoinHeight(map,fromCourse,destination,body.x,x,previousZ,body.z,rolling)===null) &&
          !destinations.some(p=>walkAcrossSeam(from,p,body.x,previousZ,x,body.z)))){
      body.lipJump=true;body.coyote=5;body.airJumpSpent=false;body.airJumpsUsed=0;
    }
  }
  let launched=false;
  // The gravity plane spans the whole courtyard, including open sky between slabs.
  const inVoid=fluid!==undefined ? Boolean(belowFluid && !body.grounded) : Boolean(plates && !joined && (wasVoid ||
    !destinations.some(p=>previousY<=plateHeight(p,body.x,previousZ))));
  const useLip=body.lipJump && body.coyote>0 && input.jump;
  if (plan.lift) {
    body.vy=(Number(Boolean(input.diveHeld??input.dive))-Number(Boolean(input.jumpHeld??input.jump)))*plan.lift*scriptUnit;
    launched=body.vy<0;
  } else if (inVoid && plan.leap && !risingLip && !useLip) {
    if (Boolean(input.jump)!==Boolean(input.dive)) {
      if (fluid===undefined && input.jump && body.vy<0 && abilities?.airJump && !body.airJumpSpent) {
        body.vy*=2;
        body.airJumpSpent=true;
      } else if (input.jump) body.vy=Math.min(body.vy,-plan.leap);
      else {
        body.vy=Math.max(body.vy,plan.leap);
        body.airJumpSpent=false;
      }
    }
  } else if ((input.jump || risingLip) && plan.leap && !body.diceyDiving) {
    const groundJump = body.coyote > 0 && (legacy || abilities?.groundJump === true);
    const risingJump=map.campaign==='Subgame Zero' || (plates && plan.id==='gravy');
    const used=Math.max(body.airJumpsUsed??0,Number(Boolean(body.airJumpSpent)));
    const airJump=!body.grounded && (plan.puffCharges ? used<plan.puffCharges :
      used<airJumpBudget(abilities) && (!risingJump || body.vy<0));
    if (groundJump || airJump) {
      launched=true;
      // Extra lift follows the remaining upward speed. The earliest rising
      // press gives the largest boost, the last rising press the smallest.
      if (groundJump) {
        const pullBack=gradeStep>0 && (spatial ? moveX*body.vx+moveZ*body.vz<0 : sign*Math.sign(body.vx)<0);
        const transfer=pullBack ? -Math.round(Math.hypot(body.vx,body.vz)) : Math.min(0,gradeStep);
        body.vy=(body.lipJump && !body.grounded ? Math.min(0,body.vy) : 0)-plan.leap+transfer;
      } else if(plan.puffCharges){
        body.diceyDiving=used+1===plan.puffCharges;
        if(body.diceyDiving)body.vy=Math.max(body.vy,plan.leap);
        else {
          body.vy=-Math.trunc(3*plan.leap/4);
          body.vx+=Math.trunc(aimX*2*scriptUnit/BASIS_SCALE);
          body.vz+=Math.trunc(aimZ*2*scriptUnit/BASIS_SCALE);
        }
      } else body.vy=risingJump ? 2*body.vy : -plan.leap;
      body.coyote = 0;
      body.lipJump=false;
      if (!groundJump){
        body.airJumpSpent=true;body.airJumpsUsed=used+1;
        if(earnedDash)body.puffReady=true;
      }
      if (risingLip && groundJump) {body.lipJump=true;body.coyote=5;body.airJumpSpent=false;body.airJumpsUsed=0;}
      else if(groundJump && input.jump && !input.teleport && gradeStep<0){
        body.pendingLip=face ? {from:face} : {edge,direction:Math.sign(end-start),axis,from:support,fromCourse:(sideCourse || clutch)?slope:null,rolling:clutch};
      }
    }
  }
  if (!plan.lift && (fluid!==undefined ? !belowFluid : !inVoid)) body.vy = Math.min(210*scriptUnit, body.vy+gravity);
  let y = previousY + body.vy;
  let landing = !launched && courseFloor!==null ? courseFloor : Infinity;
  for (const surface of destination.slopes ?? []) {
    if (!onSlope(surface,x)) continue;
    const oldTop=slopeHeight(surface,clamp(body.x,surface[0]*scale,(surface[0]+surface[2])*scale));
    const newTop=slopeHeight(surface,x);
    // Grounded movement follows the plane in both directions. In flight,
    // compare the swept foot with the moving contact height, including ascent.
    if ((slope===surface && !launched) || (previousY<=oldTop && y>=newTop))
      landing=Math.min(landing,newTop);
  }
  let ceiling=-Infinity;
  const feet=joined && !launched ? plateHeight(joined,x,body.z) : y;
  for(const plate of destinations){
    const oldTop=plateHeight(plate,body.x,previousZ),newTop=plateHeight(plate,x,body.z);
    const offset=(plate.thickness+bodyHeight)*scale;
    if(previousY>=oldTop+offset && feet<=newTop+offset) ceiling=Math.max(ceiling,newTop+offset);
    if((joined===plate && !launched) || (previousY<=oldTop && y>=newTop)) landing=Math.min(landing,newTop);
  }
  if(walls)for(const w of wallsAt(walls,x,body.z)){
    if(previousY<=w.top && y>=w.top)landing=Math.min(landing,w.top);
    const underside=w.bottom+bodyHeight*scale;
    if(previousY>=underside && feet<=underside)ceiling=Math.max(ceiling,underside);
  }
  if(roundContacts)for(const solid of roundContacts){
    // The triangle's vertical span is contained by its vertex extrema.
    // Keep both ends of the sweep, including the previous grounded height
    // and a joined plate's destination height for the ceiling test.
    if(solid.shape==='triangle' && (solid.top*scale>Math.max(previousY,y) ||
       solid.bottom*scale<Math.min(previousY,feet)-bodyHeight*scale))continue;
    const reach=map.space.radius*scale,next=workshopVerticalSpan(solid,x,body.z,reach,scale);
    if(!next)continue;
    const prior=workshopVerticalSpan(solid,body.x,previousZ,reach,scale)??next;
    if((body.grounded && !launched && previousY===prior.top) || (previousY<=prior.top && y>=next.top)){
      landing=Math.min(landing,next.top);
    }
    const underside=next.bottom+bodyHeight*scale;
    if(previousY>=prior.bottom+bodyHeight*scale && feet<=underside)ceiling=Math.max(ceiling,underside);
  }
  // On a measured descent a grounded foot can travel farther down the
  // supporting face than gravity alone would take it. Sweep the rest of
  // that actual distance for an intervening face. A gap supplies no reach.
  if(map.surveyRevision>=8 && roundContacts && body.grounded && !launched &&
      Number.isFinite(landing) && landing>y){
    const reach=map.space.radius*scale;
    for(const solid of roundContacts){
      if(solid.shape!=='triangle' || solid.top*scale>=landing || solid.bottom*scale<y)continue;
      const next=workshopVerticalSpan(solid,x,body.z,reach,scale);
      if(!next || next.top>=landing || next.top<=y)continue;
      const prior=workshopVerticalSpan(solid,body.x,previousZ,reach,scale)??next;
      if(previousY<=prior.top)landing=next.top;
    }
  }
  if(Number.isFinite(ceiling)){
    if(ceiling>landing && support){
      // The traversed gap narrows below the body height. Retain the valid
      // lower contact instead of pushing through either solid slab.
      x=body.x;body.z=previousZ;landing=previousY;resetPlateMotion(body);
    } else y=ceiling;
    body.vy=0;
  }
  if (body.vy >= 0) {
    const edgeMargin=sideCourse ? 0 : 4*scale;
    // Survey ground uses native solids. The original Jungle branches remain
    // one-way course platforms. Never admit a projected central strip here.
    if (!plates || (map.surveyRevision && destination!==map && Math.abs(body.z)>courseHalfWidth*scale))
    for (const [left, top, width] of destination.platforms) {
      const surface = top * scale;
      if (surface >= previousY && surface <= y &&
          x >= left * scale - edgeMargin && x <= (left + width) * scale + edgeMargin) {
        landing = Math.min(landing, surface);
      }
    }
    if (map.space) for (const solid of contactSolids) {
      const surface=solid.top*scale;
      if (surface>=previousY && surface<=y &&
          Math.abs(x-solid.x*scale)<(solid.halfWidth+map.space.radius)*scale &&
          Math.abs(body.z-solid.z*scale)<(solid.halfDepth+map.space.radius)*scale) landing=Math.min(landing,surface);
    }
  }
  const ledgeSpeed=plan.id==='gravy' && plan.handling?.ledgeSpeed;
  if (ledgeSpeed && plan.leap && body.grounded && !Number.isFinite(landing) && !Number.isFinite(ceiling) &&
      !input.teleport && !launched && body.vx**2+body.vz**2>=(ledgeSpeed*scriptUnit)**2) {
    // The floor and ceiling sweeps have resolved this step. Start ascent at
    // the lip; the next upward sweep checks the complete path for a ceiling.
    // The edge redirects running speed into lift. A slow departure hops
    // slightly; the jump button remains available for full jump power.
    y=previousY;body.vy=-Math.min(plan.leap,planarSpeed(body.vx,body.vz));
    body.flatLaunch=true;body.lipJump=true;body.coyote=5;
    body.airJumpSpent=false;body.airJumpsUsed=0;
  }
  body.grounded = Number.isFinite(landing);
  body.inVoid=!body.grounded && (fluid===null || (fluid ? y>fluidBottom(fluid,x,body.z) : inVoid));
  if (fluid!==undefined && body.inVoid) {
    body.airJumpSpent=false; body.airJumpsUsed=0; body.airDashSpent=false;
    if (!wasVoid) {body.dashTicks=0;body.airDashing=false;}
  }
  if (body.grounded) {
    if(surveyed && !rollStart && gradeStep && !launched && !dashing && !input.teleport &&
        gravity && fluid!==null && (dx || dz) && body.vx===dx && body.vz===dz &&
        (!face || continues(face,landing)))
      applyGroundStep(body,gradeStep,clutch,world,plan);
    y = landing; body.vy = 0;
    if(plan.puffCharges)body.diceyDiving=false;
    body.lipJump=false;
    body.airJumpSpent = false; body.airJumpsUsed = 0; body.airDashSpent = false;
    if (body.airDashing) body.dashTicks = 0;
  }
  teleportBody(body, x, y);
}

// Identity-only handle for recorded World proofs and the retired measured
// route table. Keep their World gearbox, before signed face travel and the
// no-braking Clutch rule. Neither a lesson nor a saved script selects it.
export const archivedWorldDrive=Object.freeze({...compileMovement(MOVEMENT_COMPONENTS.gravy)});
// A signed recording has the same component definition, but its scene
// writer recorded a different response to contact on a surveyed grade.
export const signedWorldDrive=Object.freeze({...compileMovement(MOVEMENT_COMPONENTS.gravy)});

// Separate candidate identity. Never substitute for registered/replayed v14
// or an imported plan. Uses the original fourth-gear gain without a gameplay
// ceiling on full digital input, retaining explicit crawl, coast and collision.
// Runtime admission, replay writer identity and very-high-speed arithmetic
// still require integration review before selecting this plan in a game.
export const CONTINUOUS_WORLD_DRIVE_REVISION=15;
export const continuousWorldDrive=Object.freeze({...compileMovement(MOVEMENT_COMPONENTS.gravy),worldAccelerationRevision:1});
