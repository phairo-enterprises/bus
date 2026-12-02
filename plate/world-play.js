import {sessionActorViews} from './session-badges.js';
import {WORLD_PLACES,worldToPlate,plateToWorld} from './world-landmarks.js';
import {createWorldOnline} from './world-online.js?v=courtyard-20261202-1';
import {createActivityPractice,activityMapId,activityPose,activityCoordinates,activitySummary,activityActions} from './activities-world.js?v=courtyard-20261202-1';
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
export function createWorldPlay(game, basis, notify, browser=globalThis) {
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
  let snapshotSource=null, snapshotStart=0, outerPose=null;
  const activeTick=()=>(pausedAt ?? state().tick)-pauseTicks;
  function outerCoordinates(actor) {
    const {x,y,z}=plateToWorld(actor.x,actor.y,actor.z);
    return {x:Math.round(x*1000),y:Math.round(y*1000),z:Math.round(z*1000)};
  }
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
    // Free-roam receipts describe an earlier local tick. Only an explicit
    // server trip or activity return can reposition the local simulation.
    const checkpoint=seat.courtyardPose && room==='world' && local.mapId===hub &&
      (!oldRoom || (oldRoom==='world' && previousWarp===next.warp));
    if (checkpoint) {
      previousWarp=next.warp;
      blend=null;
      return;
    }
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
  const seat=createWorldOnline({browser,onFrame:applyFrame,
    readPose:()=>state().mapId===hub ? outerCoordinates(state().actor) : null,
    onStatus(status){
    if (status.mode==='error' || status.mode==='local' || status.connection==='retrying') notify(status.message);
    if (status.mode==='idle' || status.mode==='error' || status.mode==='local') {
      if (!localRoom) {
        if (frame && state().map.worldActivity) game.enterMap(hub);
        coursePresses.clear();frame=null;
      }
      peers=[];blend=null;previousWarp=undefined;
    }
  }});
  const live=()=>seat.state().mode==='live';
  function drives(map) {
    return demo.active || (localRoom===map.worldActivity && ['course','cloud'].includes(localRoom)) ||
      (live() && mapId(frame?.app.room)===map.id && !(seat.courtyardPose && map.id===hub));
  }
  function clear() {
    practice.clearInput();coursePresses.clear();held.clear();keys.clear();stickX=stickY=0;stickKey=null;seat.clearInput();
  }
  function wireMotion() {
    if (!live() || demo.active) return;
    const local=state(),room=frame?.app.room;
    if (local.mapId!==mapId(room) || room==='course' || (room==='world' && seat.courtyardPose)) return;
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
    if (seat.state().mode==='joining' || seat.state().mode==='local') seat.leave();
    clear();takeOver();
    if (live()) {
      if (state().mapId!==mapId(frame?.app.room) && frame?.app.room==='world') game.enterMap(hub);
      return seat.action(command);
    }
    const room={enterCourse:'course',enterRace:'rat',enterHouse:'house',enterCloud:'cloud'}[command];
    if (room && !localRoom && state().mapId!==hub) game.enterMap(hub);
    if (room && !localRoom) outerPose=outerCoordinates(state().actor);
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
    snapshotSource=snapshot;
    snapshotStart=activeTick();
    outerPose=room==='world'?null:{...outer};
    const next=practice.restore(snapshot,practiceNow());
    if (next) localFrame(next,true);
    const units=snapshot.camera?.yawUnits;
    const yaw=Number.isSafeInteger(units) ? (units%1024)*Math.PI*2/1024 :
      Number.isFinite(snapshot.cameraYaw) ? snapshot.cameraYaw%(Math.PI*2) : null;
    if (yaw!==null) game.faceActor(Math.round(Math.sin(yaw)*BASIS_SCALE)||0,Math.round(Math.cos(yaw)*BASIS_SCALE)||0);
    notify('Resumed '+state().map.name+' on this device.');
    return true;
  }
  function canCapture() {
    const local=state();
    if (local.mode!=='play' || demo.active || !['idle','local','error'].includes(seat.state().mode)) return false;
    return local.mapId===hub || (['rat','house','cloud'].includes(localRoom) && local.map.worldActivity===localRoom && !!outerPose);
  }
  function capture() {
    if (!canCapture()) return null;
    const local=state(), prior=snapshotSource, oldSession=prior?.session;
    const room=local.mapId===hub?'world':localRoom;
    const current=practice.snapshotApp();
    const pose=room==='world'?outerCoordinates(local.actor):activityCoordinates(local.actor);
    const elapsedTicks=Math.max(0,activeTick()-snapshotStart);
    const tick=(oldSession?.tick ?? 0)+elapsedTicks;
    if (!Number.isSafeInteger(tick)) throw new Error('This scene exceeds the supported tick range.');
    const app={...prior?.app,...current,room,outer:room==='world'?null:{...outerPose},
      housing:{...prior?.app.housing,...current.housing}};
    if (room==='rat') app.raceStartTick=tick-Math.round(app.elapsed*120/1000);
    const camera=basis(local.mapId,local.arrival);
    const yaw=camera?Math.atan2(-camera.rightZ,camera.rightX):Math.atan2(local.actor.lookX,local.actor.lookZ);
    const yawUnits=(Math.round(yaw*1024/(Math.PI*2))+1024)%1024;
    const session={...oldSession,format:oldSession?.format ?? 'wf-plate-session-1',
      tick,actor:{...oldSession?.actor,...pose,tick}};
    // Classic receipts describe the imported prefix only; a local continuation supplies no new receipts.
    // Preserve a queued cloud action's remaining active ticks across independent reloads.
    if (room==='cloud' && app.pendingTurn) {
      const remaining=Math.max(1,Math.min(240,frame.app.nextTurnTick-frame.tick));
      session.phase=(240-remaining)%240;
      session.boostUntil=remaining===1 && oldSession?.boostUntil>oldSession?.tick?tick+1:0;
    }
    return {...prior,format:prior?.format ?? 'wf-plate-scene-1',app,session,
      camera:{...prior?.camera,x:pose.x/1000,z:pose.z/1000,yawUnits},cameraYaw:yaw,
      sharedPlate:{...prior?.sharedPlate,recorderThroughTick:prior?.sharedPlate?.recorderThroughTick ?? (prior?.format==='wf-local-scene-1'?oldSession.tick:null)}};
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
  function join(name,{resume=false}={}) {
    if (state().mapId!==hub || localRoom) {
      return Promise.resolve({mode:'error',message:'Return to Backup Strats to connect the courtyard sphere.'});
    }
    if (demo.active || state().mode==='demo') takeOver();
    return seat.join(name,resume ? undefined : outerCoordinates(state().actor));
  }
  function leave() {
    clear();demo.reset();seat.leave();pausedAt=null;pauseTicks=0;practice.action('leaveRoom',practiceNow());
    if (localRoom || state().map.worldActivity) game.enterMap(hub);
    localRoom=null;frame=null;peers=[];
    snapshotSource=null;snapshotStart=activeTick();outerPose=null;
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
      const localSphere=seat.courtyardPose && local.mapId===hub;
      const axes=live() && !localSphere && basis(local.mapId,local.arrival), pose=live() && smoothed(clock());
      const facing=axes ? {lookX:axes.rightZ,lookZ:-axes.rightX} : {};
      base={...local,actor:{...local.actor,...pose,...facing},peers:displayPeers,
        hasJump:local.hasJump || (live() && !localSphere) || localRoom==='course',worldActivity:{completedGates:frame.app.gate??0}};
    }
    return demo.active ? demo.view(base) : base;
  }
  return {join,leave,disconnect:seat.leave,restore,capture,canCapture,live,input,analog,clear,tick,drives,go,action,interact,nearby,beginDemo,takeOver,view,
    status:seat.state, audit:seat.audit, get courtyardPose(){return seat.courtyardPose;},
    get watching(){return demo.active;},get demoSource(){return demo.source;},
    get frame(){return frame;}, get peerCount(){return peers.filter(p=>p.kind==='player').length;},
    get summary(){return activitySummary(frame);}, get actions(){return activityActions(frame,{local:!live()});}};
}
