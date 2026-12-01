import {sessionActorViews} from './session-badges.js';
import {WORLD_PLACES,worldToPlate} from './world-landmarks.js';
import {createWorldOnline} from './world-online.js';
import {createActivityPractice,activityMapId,activityPose,activitySummary,activityActions} from './activities-world.js?v=recovery-20261201-1';
import {createWorldDemo} from './world-demo.js';
import {BASIS_SCALE} from './plate-movement.js';

const hub='backup-strats';
const cardinal={left:'west',right:'east',forward:'north',backward:'south',jump:'wait'};
const clock=()=>performance.now();
function mapPose(room,pose) {
  return room==='world' ? worldToPlate(pose.x/1000,pose.y/1000,pose.z/1000) : activityPose(room,pose);
}
function mapId(room) { return room==='world'?hub:activityMapId(room); }

// The seat and the local practice driver share the plate's actor, level catalog,
// controls and renderer. The server retains authority for an admitted session.
export function createWorldPlay(game, basis, notify) {
  const demo=createWorldDemo(), practice=createActivityPractice(), held=new Set(), keys=new Set();
  const coursePresses=new Map();
  let stickX=0,stickY=0,stickKey=null;
  let blend=null;
  function smoothed(now) {
    if (!blend) return null;
    const f=Math.max(0,Math.min(1,(now-blend.start)/blend.duration));
    return Object.fromEntries(['x','y','z'].map(k=>[k,blend.from[k]+(blend.to[k]-blend.from[k])*f]));
  }
  let frame=null, peers=[], localRoom=null, pausedAt=null, pauseTicks=0;
  const state=()=>game.getState();
  // Local trials measure the plate's active simulation time, including its tab pause.
  const practiceNow=()=>( (pausedAt ?? state().tick)-pauseTicks )*1000/120;
  function applyFrame(next,roster) {
    const oldRoom=frame?.app.room, room=next.app.room, target=mapId(room);
    const local=state();
    if (room!==oldRoom || (room==='course' && !next.app.racing)) coursePresses.clear();
    frame=next;
    demo.receive(next);
    if (!target) return;
    peers=sessionActorViews(next,roster,mapPose);
    // A local story or cabinet keeps the outer seat parked while that body is away.
    if (local.mapId!==hub && !local.map.worldActivity && room==='world') return;
    if (local.mapId!==target) game.enterMap(target);
    const position=mapPose(room,next.actor), now=clock();
    const from=smoothed(now) ?? local.actor;
    const snap=room!=='world' || oldRoom!==room || local.mapId!==target ||
      Math.hypot(from.x-position.x,from.z-position.z)>150 || previousWarp!==next.warp;
    blend=snap ? null : {from,to:position,start:now,duration:100};
    previousWarp=next.warp;
    game.placeActor(position,{arrival:snap && room==='world'});
    if (next.notice && next.notice!==lastNotice) notify(next.notice);
    lastNotice=next.notice;
  }
  let lastNotice='', previousWarp;
  const seat=createWorldOnline({onFrame:applyFrame,onStatus(status){
    if (status.mode==='error' || status.connection==='retrying') notify(status.message);
    if (status.mode==='idle' || status.mode==='error') {
      if (frame && !localRoom && state().map.worldActivity) game.enterMap(hub);
      coursePresses.clear();peers=[];frame=null;blend=null;
    }
  }});
  const live=()=>seat.state().mode==='live';
  function drives(map) {
    return demo.active || (localRoom===map.worldActivity && ['course','cloud'].includes(localRoom)) ||
      (live() && mapId(frame?.app.room)===map.id);
  }
  function clear() {
    practice.clearInput();coursePresses.clear();held.clear();keys.clear();stickX=stickY=0;stickKey=null;seat.clearInput();
  }
  function wireMotion() {
    if (!live() || demo.active) return;
    const local=state(),room=frame?.app.room;
    if (local.mapId!==mapId(room) || room==='course') return;
    const side=Number(held.has('right'))-Number(held.has('left')) || stickX;
    const depth=Number(held.has('backward'))-Number(held.has('forward')) || stickY;
    const camera=basis(local.mapId,local.arrival);
    if (camera) game.faceActor(camera.rightZ,-camera.rightX);
    const axes=camera ?? {rightX:-local.actor.lookZ,rightZ:local.actor.lookX};
    const dx=side*axes.rightX-depth*axes.rightZ, dz=side*axes.rightZ+depth*axes.rightX;
    // Quantize the camera-relative vector to the gateway's eight directions.
    const threshold=Math.max(Math.abs(dx),Math.abs(dz))*.41421356237;
    seat.input({x:Math.abs(dx)>threshold?Math.sign(dx):0,z:Math.abs(dz)>threshold?Math.sign(dz):0,
      jump:held.has('jump')});
  }
  function liveCourseMotion(now) {
    const press=[...coursePresses.entries()].at(-1);
    const dir=press && now-press[1]>=220 ? press[0] : '';
    seat.input({x:Number(dir==='east')-Number(dir==='west'),
      z:Number(dir==='south')-Number(dir==='north'),jump:false});
  }
  function analog(x,y) {
    stickX=Number.isFinite(x)?x:0;stickY=Number.isFinite(y)?y:0;
    if (state().map.worldActivity==='course') {
      const dominant=Math.max(Math.abs(stickX),Math.abs(stickY));
      const key=dominant<.3 ? null : Math.abs(stickX)>Math.abs(stickY) ?
        (stickX>0?'right':'left') : (stickY>0?'backward':'forward');
      if (key===stickKey) return;
      const previous=stickKey;
      stickKey=key;
      if (previous) updateKey(previous);
      if (key) updateKey(key);
    } else wireMotion();
  }
  function input(key,down) {
    if (down) keys.add(key); else keys.delete(key);
    updateKey(key);
  }
  function updateKey(key) {
    const down=keys.has(key)||stickKey===key;
    if (held.has(key)===down) return;
    if (down) held.add(key); else held.delete(key);
    if (demo.active) return;
    const dir=cardinal[key];
    if (dir && state().map.worldActivity==='course') {
      if (localRoom==='course') practice.input(dir,down,practiceNow());
      else if (live() && frame?.app.racing) {
        const now=clock();
        if (down && seat.action('courseStep:'+dir)) coursePresses.set(dir,now);
        if (!down) coursePresses.delete(dir);
        liveCourseMotion(now);
      }
    } else wireMotion();
  }
  function localFrame(next,arrived=false) {
    if (!next) return;
    frame=next;
    const room=next.app.room, target=mapId(room);
    if (!target) return;
    localRoom=room;
    const changed=state().mapId!==target;
    if (changed) game.enterMap(target);
    if (changed || arrived || room==='course' || room==='cloud') {
      game.placeActor(mapPose(room,next.actor),{arrival:changed || arrived});
    }
    if (next.notice && next.notice!==lastNotice) notify(next.notice);
    lastNotice=next.notice;
    if (next.replay) demo.receive(next);
  }
  function tick(now) {
    const local=state();
    if (localRoom && !demo.active && local.map.worldActivity===localRoom) localFrame(practice.update(practiceNow(),local.actor));
    if (live() && local.mapId===mapId(frame?.app.room) && !demo.active) {
      if (frame?.app.room==='course') liveCourseMotion(now);
      else wireMotion();
    }
    if (!demo.active && local.mode==='play') demo.record(local);
  }
  function beginDemo() {
    clear();
    if (localRoom && pausedAt===null) pausedAt=state().tick;
    if (demo.start(state()) && live()) seat.action('courseReplay');
    game.demo();
  }
  function takeOver() {
    const pose=demo.stop();
    if (pausedAt!==null) {pauseTicks+=state().tick-pausedAt;pausedAt=null;}
    if (!live() && pose?.mapId===state().mapId && !localRoom) game.placeActor(pose);
    game.takeControl();
  }
  function go(place) {
    takeOver(); clear();
    if (live()) {
      if (frame?.app.room!=='world') return false;
      if (state().mapId!==hub) game.enterMap(hub);
      return seat.action('visit:'+place.id);
    }
    if (localRoom) practice.action('leaveRoom',practiceNow());
    localRoom=null;frame=null;
    if (state().mapId!==hub) game.enterMap(hub);
    game.placeActor({...place.arrival,lookX:0,lookZ:1024},{arrival:true});
    notify(place.name);
    return true;
  }
  function action(command) {
    clear();takeOver();
    if (live()) {
      if (state().mapId!==mapId(frame?.app.room) && frame?.app.room==='world') game.enterMap(hub);
      return seat.action(command);
    }
    const room={enterCourse:'course',enterRace:'rat',enterHouse:'house',enterCloud:'cloud'}[command];
    if (room && !localRoom && state().mapId!==hub) game.enterMap(hub);
    const stamp=practiceNow();
    const next=room ? practice.enter(room,stamp) : practice.action(command,stamp);
    if (next) localFrame(next,Boolean(room));
    else if (command==='leaveRoom') {
      localRoom=null;frame=null;lastNotice='';
      if (state().mapId!==hub) game.enterMap(hub);
    }
    return true;
  }
  function restore(snapshot) {
    const pose=snapshot?.session?.actor,room=snapshot?.app?.room;
    const target=mapId(room);
    if (!target || !pose || ![pose.x,pose.y,pose.z].every(Number.isSafeInteger)) return false;
    const outer=room==='world'?pose:snapshot.app.outer;
    if (!outer || ![outer.x,outer.y,outer.z].every(Number.isSafeInteger)) return false;
    leave();
    game.takeControl();
    if (state().mapId!==hub) game.enterMap(hub);
    game.placeActor(mapPose('world',outer),{arrival:true});
    const next=practice.restore(snapshot,practiceNow());
    if (next) localFrame(next,true);
    const units=snapshot.camera?.yawUnits;
    const yaw=Number.isSafeInteger(units) ? (units%1024)*Math.PI*2/1024 :
      Number.isFinite(snapshot.cameraYaw) ? snapshot.cameraYaw%(Math.PI*2) : null;
    if (yaw!==null) game.faceActor(Math.round(Math.sin(yaw)*BASIS_SCALE)||0,Math.round(Math.cos(yaw)*BASIS_SCALE)||0);
    notify('Resumed '+state().map.name+' on this device.');
    return true;
  }
  function nearby(actor) {
    let closest=null, best=3*29;
    for (const place of WORLD_PLACES) {
      const d=Math.hypot(actor.x-place.x,actor.z-place.z);
      if (d<best) {best=d;closest=place;}
    }
    return closest;
  }
  function interact(place) {
    if (live()) return seat.action('interact');
    if (place.id==='rat') return action('enterRace');
    if (place.id==='house') return action('enterHouse');
    notify(place.name);
    return true;
  }
  async function join(name) {
    clear();
    if (localRoom) action('leaveRoom');
    demo.reset();
    return seat.join(name);
  }
  function leave() {
    clear();demo.reset();seat.leave();pausedAt=null;pauseTicks=0;practice.action('leaveRoom',practiceNow());
    if (localRoom || state().map.worldActivity) game.enterMap(hub);
    localRoom=null;frame=null;peers=[];
  }
  function view(local) {
    const shared=local.mapId===mapId(frame?.app.room);
    let displayPeers=peers;
    if (shared && frame.app.room==='course' && frame.ghost) {
      const ghost=activityPose('course',frame.ghost);
      if (ghost) displayPeers=[...peers,{...ghost,id:'world:proof-ghost',ghost:true,
        name:frame.ghost.source==='personal'?'Personal ghost':'Reference ghost'}];
    }
    let base=local;
    if (shared) {
      const axes=live() && basis(local.mapId,local.arrival), pose=live() && smoothed(clock());
      const facing=axes ? {lookX:axes.rightZ,lookZ:-axes.rightX} : {};
      base={...local,actor:{...local.actor,...pose,...facing},peers:displayPeers,
        hasJump:local.hasJump || live() || localRoom==='course',worldActivity:{completedGates:frame.app.gate??0}};
    }
    return demo.active ? demo.view(base) : base;
  }
  return {join,leave,restore,live,input,analog,clear,tick,drives,go,action,interact,nearby,beginDemo,takeOver,view,
    status:seat.state, audit:seat.audit, get watching(){return demo.active;},get demoSource(){return demo.source;},
    get frame(){return frame;}, get peerCount(){return peers.filter(p=>p.kind==='player').length;},
    get summary(){return activitySummary(frame);}, get actions(){return activityActions(frame,{local:!live()});}};
}
