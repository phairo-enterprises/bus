import { courseMoveLimit, packCourseMove, courseRecordValid, courseResultValid, readCourseRecordPose } from './course-record-view.mjs';
// Shared authority for the World's Fastest pocket, movement and Jungle trial
// in backupstrats.com/index.html. Poses use the original integer millimetres.
import { WORLD_COURSE, WORLD_REFERENCE, crossesGate, stepCourse } from './course.mjs';
import { buildPeerView } from './peer-view.mjs';
import {projectedPlateSeat} from '../plate-participation.mjs';
import {validPlatePlay} from '../../../plate/city-steering.js';
import {startingDistrictEntrances, NEWSROOM_TABLE, newsroomArrival} from '../../../plate/starting-district.js';
import {plateToWorld} from '../../../plate/world-coordinates.js';
import { PACK_RACE_GATES, packRaceView } from './pack-race.mjs';
import { packRaceDelta } from './pack-delta.mjs';
import { restoreGearDrive } from './gear-program.mjs';
import { freeRoamMovementModel, worldCharacterComponent, worldHorizontalMove, worldMove, WORLD_CONTROL_HOLD_TICKS, WORLD_COORDINATE_LIMIT } from './world-movement.mjs';

export const WORLD_HZ = 120;
const WORLD_RATE = 30;
// All persisted game records are plain JSON values. The module host does not expose browser structured cloning.
const cloneState = value => JSON.parse(JSON.stringify(value));
const worldComponent = {name: 'Runner', speed: 30, jump: 78, gravity: 3, color: '#73ecdb'};
const practiceGears = [1, 2, 3];
const practiceGravity = [1, 5, 10];
const worldPlaces = {
  spiral: {name: 'Dev Spiral', x: 0, z: 0},
  rat: {name: 'Rat Race', x: 0, z: 10000},
  house: {name: 'Jungle Skybox', x: -9000, z: 11000},
  peer: {name: 'Peer station', x: 7000, z: 5000},
  halo: {name: 'West community dock', x: -12000, z: 20000},
  gears: {name: 'East community dock', x: 14000, z: 29000}
};
// Classic seats use named server trips. Convert the same authored arrivals
// used by free-roam clients to integer wire millimetres.
for (const {id,name,arrival} of [
  ...startingDistrictEntrances,{id:NEWSROOM_TABLE.id,name:NEWSROOM_TABLE.name,arrival:newsroomArrival}
]) {
  const point=plateToWorld(arrival.x,arrival.y,arrival.z);
  worldPlaces[id]={name,x:Math.round(point.x*1000),z:Math.round(point.z*1000),arrival:true};
}
export const worldVisitIds=Object.freeze(Object.keys(worldPlaces));
// Older saved profiles used the example game's name for its physical berth.
const parkedPlaceNames=new Map(Object.values(worldPlaces).map(p=>[p.name,p.name]));
parkedPlaceNames.set('Halo city',worldPlaces.halo.name);
parkedPlaceNames.set('Gears of War city',worldPlaces.gears.name);
const worldGates = PACK_RACE_GATES;
const worldSteward = 'Course steward';
const worldPlayer = 'Local player'; // A seat role, independent of a duplicate display name.
const courseDirections = {east:[1,0],west:[-1,0],north:[0,-1],south:[0,1],wait:[0,0]};
const worldActions = new Set(['', 'interact', 'leaveRoom', 'enterRace', 'enterHouse', 'equipComponent',
  'enterCourse', 'courseReplay', ...Object.keys(courseDirections).map(d=>'courseStep:'+d),
  'mission', 'defend', 'trade', 'useHouse', ...practiceGears.map(n=>'gear:'+n), ...practiceGravity.map(n=>'gravity:'+n), ...worldVisitIds.map(id => 'visit:' + id)]);

function worldDistance(actor, place) {
  return (actor.x-place.x)**2 + (actor.z-place.z)**2;
}

function worldBot(tick) {
  const steps = Math.floor(tick / 4), last = Math.max(0, steps - 1);
  return {x:2300 + (last % 80 < 40 ? last % 40 : 40 - last % 40) * 20,
    z:800, y:0, vy:0, steps, tick:tick - tick % 4};
}

export function parseWorldPose(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== 3 || !['x','y','z'].every(axis =>
        Number.isSafeInteger(value[axis]) && Math.abs(value[axis]) <= WORLD_COORDINATE_LIMIT)) return null;
  return {x:value.x, y:value.y, z:value.z};
}

export function createWorldSeat(id, displayName, now, admissionPose) {
  // The title avatar's horizontal and vertical motions share a 160-step period.
  // Legacy clients take over that phase. The shared plate supplies its running body.
  const absoluteTick = Math.floor(now * WORLD_HZ / 1000);
  const tick = absoluteTick % 640;
  const actor = {x:0,y:0,z:0,vy:0,steps:0,tick};
  if (admissionPose) Object.assign(actor,admissionPose);
  else {
    for (let n = 0; n < Math.floor(tick / 4); n++) {
      worldMove(actor, Math.floor(n / 16) % 2 ? -1 : 1, 0, n % 80 === 0, worldComponent);
    }
  }
  return {id,displayName,epochTick:absoluteTick - tick,tick,actor,lastSeen:now,
    ...(admissionPose ? {admissionPose} : {}),
    lastSeq:0,lastCommand:null,held:{x:0,z:0},heldUntil:tick,pendingJump:false,
    notice:'Player control at Dev Spiral.',app:{
      room:'world',practice:{gear:1,gravity:1},outer:null,outerName:'Dev Spiral',rep:0,won:false,racing:false,
      elapsed:0,gate:0,raceStartTick:0,matchOutcome:'',matchKind:'regular',
      houseOwner:worldSteward,visits:0,witness:false,results:[],clock:tick/WORLD_HZ,
      housing:{residents:[worldSteward],away:false,offer:null,uses:0,history:[],challengeTargetTicks:1680}
    }};
}

export function parseWorldCommand(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const equipping = body.action === 'equipComponent';
  const allowed = equipping ? ['seq','x','z','jump','action','component'] : ['seq','x','z','jump','action','released','pose','plateMove','clutch'];
  if (Object.keys(body).some(k => !allowed.includes(k)) ||
      !Number.isSafeInteger(body.seq) || body.seq < 1 ||
      ![-1,0,1].includes(body.x) || ![-1,0,1].includes(body.z) ||
      typeof body.jump !== 'boolean') return null;
  const action = Object.hasOwn(body,'action') ? body.action : '';
  if (!worldActions.has(action) && action!=='plateLeave' && !validPlatePlay(action)) return null;
  const command = {seq:body.seq, x:body.x, z:body.z, jump:body.jump, action};
  if (Object.hasOwn(body,'plateMove')) {
    if (action || body.pose || !['dash','dive'].includes(body.plateMove)) return null;
    command.plateMove=body.plateMove;
  }
  if (Object.hasOwn(body,'clutch')) {
    if (action || body.pose || body.released || typeof body.clutch!=='boolean') return null;
    if (body.clutch) command.clutch=true;
  }
  if (Object.hasOwn(body,'pose')) {
    const pose=parseWorldPose(body.pose);
    if (action || !pose) return null;
    command.pose=pose;
  }
  if (Object.hasOwn(body,'released')) {
    if (body.released!==true || action || (!body.x && !body.z)) return null;
    command.released=true;
  }
  if (equipping) {
    if (!Object.hasOwn(body,'component')) return null;
    try { command.component = body.component === null ? null : worldCharacterComponent(body.component); }
    catch { return null; }
  }
  return command;
}

// An ended seat releases its race place and input sequence. Its profile can
// still return the player to the World body left outside an inner game.
export function captureWorldProgress(seat) {
  const {rep,visits,practice,houseOwner,housing,results,courseBest,outer} = seat.app;
  return cloneState({version:1,rep,visits,practice,houseOwner,housing,
    results:results.slice(-12),courseBest:courseBest ?? null,courseRecord:seat.courseRecord ?? null,
    ...(outer ? {parkedBody:{x:outer.x,y:outer.y,z:outer.z,vy:outer.vy,place:outer.place}} : {})});
}

export function restoreWorldProgress(seat, saved) {
  if (!saved || typeof saved !== 'object') return;
  const app = seat.app;
  const body = saved.parkedBody;
  const placeName=parkedPlaceNames.get(body?.place);
  const parked = Boolean(body && [body.x,body.y,body.z,body.vy].every(n => Number.isSafeInteger(n) && Math.abs(n)<=WORLD_COORDINATE_LIMIT) &&
      placeName);
  if (parked) {
    worldTeleport(seat,body.x,body.z,body.y,body.vy);
    app.outerName=placeName;
    seat.notice='Returned to the parked World body.';
  }
  for (const key of ['rep','visits']) {
    if (Number.isSafeInteger(saved[key]) && saved[key] >= 0) app[key] = saved[key];
  }
  if (practiceGears.includes(saved.practice?.gear)) app.practice.gear = saved.practice.gear;
  if (practiceGravity.includes(saved.practice?.gravity)) app.practice.gravity = saved.practice.gravity;
  if (saved.practice?.component) {
    try { app.practice.component = worldCharacterComponent(saved.practice.component); }
    catch { delete app.practice.component; }
  }
  if ([worldPlayer,worldSteward].includes(saved.houseOwner)) app.houseOwner = saved.houseOwner;
  if (saved.housing && Array.isArray(saved.housing.residents)) {
    const h = saved.housing;
    app.housing.residents = [...new Set(h.residents.filter(r=>r===worldPlayer || r===worldSteward))];
    if (!app.housing.residents.includes(app.houseOwner)) app.housing.residents.push(app.houseOwner);
    app.housing.away = h.away === true;
    if (Number.isSafeInteger(h.uses) && h.uses >= 0) app.housing.uses = h.uses;
    if (Number.isSafeInteger(h.challengeTargetTicks) && h.challengeTargetTicks > 0)
      app.housing.challengeTargetTicks = h.challengeTargetTicks;
    if (h.offer?.from === app.houseOwner && h.offer?.to === worldPlayer)
      app.housing.offer = cloneState(h.offer);
    if (Array.isArray(h.history)) app.housing.history = cloneState(h.history.slice(-16));
  }
  if (Array.isArray(saved.results)) app.results = cloneState(saved.results.slice(-12));
  if (courseResultValid(saved.courseBest)) app.courseBest = courseSummary(saved.courseBest);
  if (courseRecordValid(saved.courseRecord)) {
    seat.courseRecord = cloneState(saved.courseRecord);
    app.courseReplay = courseSummary(saved.courseRecord);
    if (!app.courseBest || saved.courseRecord.elapsedTicks < app.courseBest.elapsedTicks)
      app.courseBest = courseSummary(saved.courseRecord);
  }
  return parked;
}

function courseSummary(record) {
  return {courseId:WORLD_COURSE.id,elapsedTicks:record.elapsedTicks,splits:[...record.splits]};
}

export const replayCoursePose = readCourseRecordPose;

function beginCourse(s, now) {
  const a=s.app;
  if (a.room!=='world' && a.room!=='course') return;
  if (a.room==='world') {
    const {x,y,z,vy}=s.actor;
    a.outer={x,y,z,vy,component:worldMovementModel(s).name,place:a.outerName,via:'Course'};
  }
  Object.assign(a,{room:'course',racing:true,gate:0,splits:[],elapsed:0,raceStartTick:s.tick,
    won:false,matchKind:'course',matchOutcome:'',witness:false});
  s.courseRun={startMs:now,step:0,queue:[],moves:[]};
  worldTeleport(s,WORLD_COURSE.spawn.x,WORLD_COURSE.spawn.z);
  s.notice='Cross the four gates in order.';
}

function finishCourse(s) {
  const a=s.app, run=s.courseRun;
  run.finishGhost = courseGhost(s);
  const result={courseId:WORLD_COURSE.id,elapsedTicks:run.step,splits:[...a.splits]};
  if (!a.courseBest || result.elapsedTicks<a.courseBest.elapsedTicks) a.courseBest=courseSummary(result);
  if (run.moves && (!s.courseRecord || result.elapsedTicks<s.courseRecord.elapsedTicks)) {
    s.courseRecord={...result,encoding:'cell7-tick-v1',moves:run.moves};
    a.courseReplay=courseSummary(result);
  }
  run.moves=null; run.queue.length=0;
  a.racing=false; a.won=true; a.rep++;
  a.matchOutcome='Finished '+WORLD_COURSE.name;
  const finishTick=Math.floor((run.startMs+run.step*WORLD_COURSE.tickMs)*WORLD_HZ/1000)-s.epochTick;
  a.results.push({...result,kind:'course',outcome:a.matchOutcome,tick:finishTick,
    elapsedMs:a.elapsed,modelHz:WORLD_COURSE.modelHz,transport:'internet',component:'Proof course'});
  if (a.results.length>12) a.results.shift();
  s.notice=a.matchOutcome;
}

function courseGhost(seat) {
  const run=seat.courseRun;
  if (seat.app.room!=='course' || !run) return null;
  if (run.finishGhost) return run.finishGhost;
  const best=seat.courseRecord;
  const elapsedTicks=best?.elapsedTicks ?? WORLD_REFERENCE.elapsedTicks;
  const tick=Math.min(run.step,elapsedTicks);
  const pose=best ? replayCoursePose(best,tick) : WORLD_REFERENCE.poses[tick];
  return {...pose,y:0,tick,elapsedTicks,source:best?'personal':'reference'};
}

function advanceCourse(s,now) {
  const a=s.app, run=s.courseRun;
  if (!run || !a.racing) return;
  const target=Math.max(run.step,Math.floor((now-run.startMs)/WORLD_COURSE.tickMs));
  const heldDeadline=(s.epochTick+s.heldUntil)*1000/WORLD_HZ-run.startMs;
  const heldThrough=Math.floor(heldDeadline/WORLD_COURSE.tickMs);
  while (run.step<target) {
    const step=run.step+1;
    let x=0,z=0;
    if (run.queue.length) [x,z]=courseDirections[run.queue.shift()];
    else if (step<=heldThrough && (s.held.x || s.held.z)) ({x,z}=s.held);
    else {s.actor.steps+=target-run.step;run.step=target;break;}
    run.step=step;s.actor.steps++;
    const next=stepCourse(s.actor,x,z);
    if (!next || (next.x===s.actor.x && next.z===s.actor.z)) continue;
    const crossed=crossesGate(s.actor,next,WORLD_COURSE.gates[a.gate]);
    s.actor.x=next.x;s.actor.z=next.z;
    if (run.moves && run.moves.length===courseMoveLimit) run.moves=null;
    if (run.moves) run.moves.push(packCourseMove(step,next));
    if (crossed) {
      a.gate++;a.splits.push(step);
      s.notice='Gate '+a.gate+' / '+WORLD_COURSE.gates.length;
      if (a.gate===WORLD_COURSE.gates.length) {
        a.elapsed=step*WORLD_COURSE.tickMs;
        finishCourse(s);
        break;
      }
    }
  }
  a.elapsed=run.step*WORLD_COURSE.tickMs;
}

function worldConduct(s, action, detail) {
  const history = s.app.housing.history;
  history.push({tick:s.tick,action,detail});
  if (history.length > 16) history.shift();
}

function worldRaceFinish(s) {
  const a = s.app, h = a.housing, time = s.tick - a.raceStartTick;
  const holder = a.houseOwner;
  let outcome;
  if (a.matchKind === 'challenge' && time > h.challengeTargetTicks) {
    outcome = 'Challenge finished · incumbent retained deed';
  } else if (a.matchKind === 'defense' && time > h.challengeTargetTicks) {
    a.houseOwner = worldSteward; h.residents = [worldSteward]; h.away = false; h.offer = null;
    outcome = 'Defense finished · steward holds deed';
  } else if (h.away && holder !== worldPlayer) {
    h.residents = [holder,worldPlayer];
    outcome = 'Finish recorded · house use earned; '+holder+' retained the deed';
  } else {
    a.houseOwner = worldPlayer;
    if (holder !== worldPlayer) { h.residents = [worldPlayer]; h.away = false; h.offer = null; }
    outcome = holder === worldPlayer ? 'Finish recorded · training title retained' :
      'Finish recorded · training title: Jungle Skybox';
  }
  a.won = true; a.racing = false; a.rep++; a.matchOutcome = outcome;
  a.results.push({kind:a.matchKind,outcome,holder:a.houseOwner,tick:s.tick,
    elapsedMs:Math.round(a.elapsed),transport:'internet',modelHz:WORLD_RATE,component:worldComponent.name});
  if (a.results.length > 12) a.results.shift();
  worldConduct(s,'Training finish',outcome);
  s.notice = outcome;
}

function worldTargetTick(s, now) {
  return Math.max(s.tick, Math.floor(now * WORLD_HZ / 1000) - s.epochTick);
}

function freeRoamEligible(s) {
  return !s.app.racing && s.app.room !== 'rat' && s.app.room !== 'course';
}

function freeRoamEndCoordinate(start, direction, distance) {
  return Math.max(-WORLD_COORDINATE_LIMIT, Math.min(WORLD_COORDINATE_LIMIT, start + direction * distance));
}

function projectFreeRoamHorizontal(s, target, actor, model) {
  const start = s.tick - s.tick % 4, end = target - target % 4;
  const until = Number.isSafeInteger(s.heldUntil) ? Math.min(target,s.heldUntil,s.tick+WORLD_CONTROL_HOLD_TICKS) : start;
  const lastHeld = Math.max(start, until - until % 4);
  if (!model.gearProgram) {
    const distance = (lastHeld - start) / 4 * model.speed;
    actor.x = freeRoamEndCoordinate(actor.x, s.held.x, distance);
    actor.z = freeRoamEndCoordinate(actor.z, s.held.z, distance);
    return;
  }
  const drive = restoreGearDrive(actor.drive, model.gearProgram, start);
  if (drive) actor.drive = drive;
  else delete actor.drive;
  // At most eleven held slots. The first neutral establishes the release
  // instant and the last expires retained speed, even across years of idle time.
  for (let tick = start + 4; tick <= lastHeld; tick += 4) {
    worldHorizontalMove(actor,s.held.x,s.held.z,model,tick,s.pendingRelease===true && tick===start+4);
  }
  if (end > lastHeld) worldHorizontalMove(actor,0,0,model,lastHeld+4);
  if (end > lastHeld+4 && actor.drive) worldHorizontalMove(actor,0,0,model,end);
}

// Free movement has no gate crossings or intermediate collision surfaces.
// Horizontal input holds a single direction until expiry. Vertical motion
// subtracts gravity before each position update and stays at zero after landing.
function projectFreeRoam(s, target, actor) {
  if (s.admissionPose && !s.portalControl && s.app.room==='world') {
    // The plate owns the live simulation. Its last acknowledged sample is also
    // the sample peers receive while the player is moving, airborne or offline.
    actor.tick=target;
    return actor;
  }
  const steps = Math.floor(target / 4) - Math.floor(s.tick / 4);
  if (steps > 0) {
    const model = worldMovementModel(s);
    projectFreeRoamHorizontal(s,target,actor,model);
    const launch = s.pendingJump && actor.y === 0 && actor.vy === 0;
    const initialVy = launch ? model.jump : actor.vy;
    const height = actor.y + steps * (2 * initialVy - model.gravity * (steps + 1)) / 2;
    actor.y = Math.max(0, height);
    actor.vy = height > 0 ? initialVy - steps * model.gravity : 0;
    actor.steps += steps;
  }
  actor.tick = target;
  return actor;
}

export function advanceWorldSeat(s, now) {
  const target = worldTargetTick(s, now);
  if (s.app.room==='course') {
    advanceCourse(s,now);
    s.tick=target;s.actor.tick=target;s.app.clock=target/WORLD_HZ;
    return;
  }
  if (freeRoamEligible(s)) {
    projectFreeRoam(s, target, s.actor);
    if (Math.floor(target / 4) !== Math.floor(s.tick / 4)) {
      s.pendingJump = false;
      delete s.pendingRelease;
    }
    s.tick = target;
    s.app.clock = target / WORLD_HZ;
    return;
  }
  // After the last held input and landing there are no more state transitions
  // until another input. Skip those idle steps arithmetically.
  while (s.tick < target) {
    const next = (Math.floor(s.tick / 4) + 1) * 4;
    if (next > target) break;
    if (next > s.heldUntil && !s.pendingJump && s.actor.y === 0 && s.actor.vy === 0) {
      s.actor.steps += Math.floor(target / 4) - Math.floor(s.tick / 4);
      break;
    }
    s.tick = next;
    const held = next <= s.heldUntil;
    worldMove(s.actor, held ? s.held.x : 0, held ? s.held.z : 0, s.pendingJump,worldMovementModel(s));
    s.pendingJump = false;
    if (s.app.racing && worldDistance(s.actor,worldGates[s.app.gate]) <= 1500**2) {
      s.app.gate++;
      s.notice = 'Gate '+s.app.gate+' / 3';
      if (s.app.gate === worldGates.length) {
        s.app.elapsed = (s.tick - s.app.raceStartTick) * 1000 / WORLD_HZ;
        worldRaceFinish(s);
      }
    }
  }
  s.tick = target; s.actor.tick = target; s.app.clock = target / WORLD_HZ;
  if (s.app.racing) s.app.elapsed = (target - s.app.raceStartTick) * 1000 / WORLD_HZ;
}

export function worldMovementModel(s) {
  if (s.app.room==='course') return {name:'Proof course',speed:WORLD_COURSE.stepMm,jump:0,gravity:0,color:worldComponent.color};
  if(s.app.room!=='world') return worldComponent;
  return freeRoamMovementModel(worldComponent, s.app.practice ?? {});
}

export function worldReleaseAllowed(s) {
  return s.app.room==='world' && Boolean(worldMovementModel(s).gearProgram);
}

function worldTeleport(s, x, z, y=0, vy=0) {
  s.warp = (s.warp ?? 0) + 1;
  Object.assign(s.actor,{x,z,y,vy});
  delete s.actor.drive;
  delete s.pendingRelease;
  s.pendingJump=false;
}

function worldEnter(s, room, via, kind='regular') {
  const a=s.app;
  if (a.room !== 'world') return;
  const {x,y,z,vy}=s.actor;
  a.outer={x,y,z,vy,component:worldMovementModel(s).name,place:a.outerName,via};
  Object.assign(a,{room,matchKind:kind,matchOutcome:'',won:false,racing:room==='rat',
    raceStartTick:s.tick,gate:0,elapsed:0,witness:false});
  worldTeleport(s,0,room==='rat' && kind==='challenge' ? -700 : 0);
  if (room==='house') {
    a.visits++;
    worldConduct(s,a.housing.residents.includes(worldPlayer)?'Resident visit':'Guest visit','Entered Jungle Skybox.');
  }
  s.notice=room==='house'?'Entered Jungle Skybox.':'Rat Race · cross the lit gates in order.';
}

function worldReturn(s) {
  const a=s.app, p=a.outer;
  if (!p) return;
  a.room='world'; a.racing=false; a.outerName=p.place; a.outer=null;
  if (s.courseRun) delete s.courseRun;
  worldTeleport(s,p.x,p.z,p.y,p.vy);
  s.notice='Control returned to the outer avatar.';
}

function worldAct(s, command, now) {
  const {action}=command;
  const a=s.app, h=a.housing;
  const resident=h.residents.includes(worldPlayer), owner=a.houseOwner===worldPlayer;
  if (action==='equipComponent') {
    a.practice ??= {gear:1,gravity:1};
    if (command.component) a.practice.component=command.component;
    else delete a.practice.component;
    delete s.actor.drive;
    delete s.pendingRelease;
    s.notice=command.component ? command.component.name+' equipped.' : 'Practice runner equipped.';
  } else if (action==='enterCourse') {
    beginCourse(s,now);
  } else if (action.startsWith('courseStep:') && a.room==='course' && a.racing) {
    // A tap survives a round trip faster than one simulation tick. Each queued
    // edge consumes its own server-clock slot, even if several arrive together.
    if (s.courseRun.queue.length<16) s.courseRun.queue.push(action.slice('courseStep:'.length));
    else s.notice='Step queue full.';
  } else if (action.startsWith('gear:')||action.startsWith('gravity:')) {
    if(a.room!=='world'){s.notice='Movement settings apply in free roam.';return;}
    const [kind,value]=action.split(':');
    a.practice={gear:1,gravity:1,...a.practice,[kind]:Number(value)};
    s.notice=kind==='gear'?'Gear '+value+' selected.':'Gravity set to '+value+'.';
    if (a.practice.component) s.notice='Practice '+kind+' set to '+value+' for the practice runner.';
  } else if (action.startsWith('visit:') && a.room==='world') {
    const p=worldPlaces[action.slice(6)];
    worldTeleport(s,p.x,p.arrival?p.z:p.z-1400); a.outerName=p.name; s.notice='Arrived at '+p.name;
  } else if (action==='enterRace') {
    worldEnter(s,'rat','Menu');
  } else if (action==='enterHouse') {
    if (a.room!=='world') worldReturn(s);
    worldEnter(s,'house','Menu');
  } else if (action==='leaveRoom') {
    worldReturn(s);
  } else if (action==='interact' && a.room==='house') {
    worldReturn(s);
  } else if (action==='interact' && a.room==='world') {
    const [key,p] = Object.entries(worldPlaces).reduce((old,v) =>
      worldDistance(s.actor,old[1])<=worldDistance(s.actor,v[1])?old:v);
    if (worldDistance(s.actor,p)>3000**2) s.notice='Move within 3 m of a landmark to interact.';
    else if (key==='house'||key==='rat') worldEnter(s,key,'Physical');
    else s.notice = p.name;
  } else if (action==='mission' && !owner && a.room!=='rat') {
    h.away=!h.away;
    s.notice=h.away?'Incumbent away on a secret mission.':'Incumbent returned.';
  } else if (action==='useHouse' && resident && a.room==='house') {
    h.uses++; worldConduct(s,'House display used','Resident accessed the results screen.');
    s.notice='Jungle Skybox display · '+a.rep+(a.rep===1?' finish':' finishes');
  } else if (action==='defend' && (resident||owner) && !h.away && a.room!=='rat') {
    if (a.room!=='world') worldReturn(s);
    worldEnter(s,'rat',owner?'Title defense':'Title challenge',owner?'defense':'challenge');
  } else if (action==='trade' && !owner && resident && !h.away && a.room!=='rat') {
    if (!h.offer) {
      h.offer={from:a.houseOwner,to:worldPlayer,condition:'grant prior holder continuing residency'};
      worldConduct(s,'Trade offered','Steward offered the deed with continued residency.');
      s.notice='Steward offered a trade.';
    } else {
      const old=a.houseOwner; a.houseOwner=worldPlayer; h.residents=[worldPlayer,old]; h.offer=null;
      worldConduct(s,'Voluntary trade completed','Steward retained residency.'); s.notice='Title transferred.';
    }
  }
}

export function applyWorldCommand(s, cmd, now, packAdvanced=false) {
  if (cmd.action==='equipComponent' || Object.hasOwn(cmd,'released')) {
    if (s.app.room!=='world' || (cmd.released && !worldReleaseAllowed(s))) return false;
    cmd=parseWorldCommand(cmd);
    if (!cmd) return false;
  }
  // A pack owner may be waiting for a reciprocal contact receipt. Its last
  // committed simulation slot is independent of the input arrival time.
  if (!packAdvanced) advanceWorldSeat(s,now);
  if (cmd.seq===s.lastSeq && JSON.stringify(cmd)===JSON.stringify(s.lastCommand)) return true;
  if (cmd.seq!==s.lastSeq+1) return false;
  if (cmd.pose) {
    if (!s.admissionPose || s.app.room!=='world' || cmd.action) return false;
    if(!s.portalControl){
      const duration=now-(s.peerPoseAt??s.lastSeen);
      s.peerStep=duration>0 && duration<=500 && ['x','y','z'].some(k=>s.actor[k]!==cmd.pose[k])
        ? {from:{x:s.actor.x,y:s.actor.y,z:s.actor.z},at:now,duration}:null;
      s.peerPoseAt=now;
      Object.assign(s.actor,cmd.pose,{vy:0});
    }
  }
  s.notice='';
  if (cmd.action) worldAct(s,cmd,now);
  if (packAdvanced && s.app.room!=='rat') {
    // The parked avatar resumes at receipt time. An outstanding collision
    // receipt in the race cannot backdate movement after the room transfer.
    s.tick=Math.max(s.tick,Math.floor(now*WORLD_HZ/1000)-s.epochTick);
    s.actor.tick=s.tick;
    s.app.clock=s.tick/WORLD_HZ;
  }
  const tapped=cmd.action?.startsWith('courseStep:');
  s.held={x:tapped?0:cmd.x,z:tapped?0:cmd.z}; s.heldUntil=s.tick+WORLD_CONTROL_HOLD_TICKS;
  if (!s.held.x && !s.held.z) delete s.pendingRelease;
  else if (cmd.released) s.pendingRelease=true;
  if (cmd.jump && s.app.room!=='course' && !(s.admissionPose && !s.portalControl && s.app.room==='world')) s.pendingJump=true;
  s.lastSeq=cmd.seq; s.lastCommand=cmd; s.lastSeen=now;
  return true;
}

// Use the same horizontal projection for sparse visibility and sampled poses.
function worldPeerHorizontal(s, now) {
  if ((s.admissionPose && !s.portalControl && s.app.room==='world') || (!s.held.x && !s.held.z)) return s.actor;
  const actor = {...s.actor};
  projectFreeRoamHorizontal(s,worldTargetTick(s,now),actor,worldMovementModel(s));
  return actor;
}

function worldPeerSample(s,now) {
  return projectFreeRoam(s, worldTargetTick(s, now), {...s.actor});
}

export function worldFrame(seat, others, now, options={}) {
  const packRace=packRaceView(seat,others);
  if (!packRace) advanceWorldSeat(seat,now);
  const inCourse=seat.app.room==='course';
  const frame={tick:seat.tick,rate:inCourse?WORLD_COURSE.modelHz:WORLD_RATE,transport:'internet',actor:seat.actor,
    bot:worldBot(seat.tick),component:worldMovementModel(seat),app:seat.app,notice:seat.notice,
    course:WORLD_COURSE,ghost:courseGhost(seat),...(seat.plateRun?{plateId:seat.plateRun.id}:{}),
    ...(seat.admissionPose ? {warp:seat.warp ?? 0} : {}),
    ...(seat.lastCommand?.action==='courseReplay' && seat.courseRecord?{replay:seat.courseRecord}:{})};
  if (seat.app.room === 'world') {
    // Every admitted courtyard view samples one 120 Hz route clock. The
    // browser expands it around its observer using the versioned route seed.
    frame.population={version:1,seed:318,tick:Math.floor(now*WORLD_HZ/1000)};
    frame.motionReceipt = {
      seq: seat.lastSeq,
      appliedTick: seat.lastSeq ? seat.heldUntil - WORLD_CONTROL_HOLD_TICKS : seat.tick,
      until: seat.heldUntil, x: seat.held.x, z: seat.held.z, pendingJump: seat.pendingJump,
      ...(seat.pendingRelease ? {released:true} : {})
    };
  }
  if (packRace) return {...frame,packRace:packRaceDelta(packRace,seat,options,others),peers:[]};
  // The outer body keeps its seat while a local cabinet owns the camera.
  // Omitting the cursor asks for a complete roster when the player comes back.
  if(seat.app.room==='world' && options.hubPeers===false)return {...frame,peers:[]};
  others=others.map(other=>other===seat?other:projectedPlateSeat(other,now,options.readPlateCatalog));
  if ([1,2].includes(options.peerProtocol) && seat.app.room==='world') {
    return {...frame,...buildPeerView(seat,others,now,options,worldPeerHorizontal,worldPeerSample,
      (other,at)=>worldPeerSample(other.plateRun?projectedPlateSeat(other,at,options.readPlateCatalog):other,at))};
  }
  const peers=[];
  for (const other of others) {
    if (other.id===seat.id) continue;
    if (other.app.room==='rat' && other.app.matchKind==='regular' && other.packRace) {
      const outer=other.app.outer;
      if (outer) peers.push({id:other.id,name:other.displayName,x:outer.x,y:outer.y,z:outer.z,
        room:'rat',outer:{...outer}});
      continue;
    }
    let actor;
    if (freeRoamEligible(other)) {
      actor = worldPeerSample(other, now);
    } else {
      const projected = cloneState(other);
      advanceWorldSeat(projected, now);
      actor = projected.actor;
    }
    peers.push({id:other.id,name:other.displayName,x:actor.x,y:actor.y,z:actor.z,
      room:other.app.room,outer:other.app.outer && {...other.app.outer}});
  }
  return {...frame,peers};
}
