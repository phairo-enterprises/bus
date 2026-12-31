import {replayDigest} from './replay-digest.js';
import {entryName,sameGuest} from './game-entry.js';
import {createLocationTranscript} from './location-transcript.js';
import {createStrawmanRoom} from './strawman-room.js';
import {createStrawmanUpdater} from './strawman-prediction.js';
import {unitsPerMetre} from './community-geometry.js';
import {atMuseumEntrance} from './museum-anchors.js';
import {creatorCourses,hollowDoorways,retiredWingArrival} from './creator-atlas.js';
import {sessionActorViews} from './session-badges.js';
import {budgetLimits,playBudget} from './play-budget.js';
import {worldMove as advanceWorldBody} from './world-movement.mjs';
import {PROOF_COURSE} from './demo-proof-course.js';
import {moveCourseCell} from './course-cell.js';
import {turnChoices,turnVector} from './strawman-turn.js';
import {WORLD_PLACES,worldSpace,worldToPlate,plateToWorld} from './world-landmarks.js?v=void-20261202-1';
import {createLocalPlates,createSharedPlates,deviceMuseumRoutes,saveDeviceMuseumTarget} from './local-link-plates.js?v=void-20261202-1';
import {createWorldOnline} from './world-online.js?v=void-20261202-1';
import {createActivityPractice,activityMapId,activityPose,activityCoordinates,activitySummary,activityActions,houseResults} from './activities-world.js?v=local-world-20261202-2';
import {BASIS_SCALE,PLATE_SCALE,PLATE_HZ,WORLD_TOP_SPEED,restsOnSurface} from './plate-movement.js?v=void-20261202-1';
import {TERRAIN_BOUNDS} from './courtyard-catalog.js';
import {localR11Origin} from './r11-free-spawn.mjs';
import {localDrive} from './r11-driver.mjs';
import {beginR11JoinHistory} from './r11-join-history.mjs';
import {nativeMovementHistory} from './native-movement-history.js';
import {createRehearsals} from './rehearsal-store.js';
import {createLocalCadence,localConditions,localLinks,destinationLoads,sharedRates} from './local-cadence.js?v=local-world-20261202-2';
import {classicRecorderEnd,classicRecorderRoom} from '../world/classic-recorder.js?v=local-world-20261202-2';
import {emptyWaitRooms,waitRoomView,createDeviceWaitRooms,WAIT_ROOM_REACH_MM} from './wait-rooms.js';
import {createCityArchive,verifyCityExample} from './city-example-archive.js';
import {cityReceiptId} from './city-attention.js';
import {canReachCityHelm,clearanceTarget,helmFootprint,validPlatePlay} from './city-steering.js';
import {createNewsroomReaders} from './newsroom-readers.js';
import {createSharedNewsReaders} from './shared-news-readers.js';
import {localJungleSession} from './jungle-session.js';
import {NEWSROOM_TABLE} from './starting-district.js';
import {plateFloorAt} from './tectonic-plates.js?v=void-20261202-1';
import {captureSceneDependencies,resolveSceneDependencies} from './scene-dependencies.js';
import {registeredSaveContact} from './registered-save-contact.js';

const hub='backup-strats';
const cardinal={left:'west',right:'east',forward:'north',backward:'south',jump:'wait'};
const clock=()=>performance.now();
const presenceKey=place=>place?.exampleRouteId??place?.id;
const cityPlace=(places,id)=>places.find(p=>(p.type==='city'||p.exampleId) && (p.id===id||p.exampleRouteId===id));
function mapPose(room,pose) {
  return room==='world' ? worldToPlate(pose.x/1000,pose.y/1000,pose.z/1000) : activityPose(room,pose);
}
function mapId(room) { return room==='world'?hub:activityMapId(room); }

// The seat and the local practice driver share the plate's actor, level catalog,
// controls and renderer. The server retains authority for an admitted session.
export function createWorldPlay(game, basis, notify, browser=globalThis, sandbox=null, readVision=()=>null,sceneSources=null) {
  // The display name never enters the simulation, portable scene or progress key.
  // Unadmitted identity is null; neither a blank string nor a guest name.
  let playerName=null;
  function setPlayerName(value){
    const name=entryName(value);
    if(!name || playerName && !sameGuest(playerName,name) || live() && !sameGuest(seat.state().name,name))return false;
    playerName=name;
    return true;
  }
  const strawmanRoom=createStrawmanRoom(browser);
  const practice=createActivityPractice(), held=new Set(), keys=new Set();
  const coursePresses=new Map();
  let stickX=0,stickY=0,stickKey=null;
  let blend=null;
  function smoothed(now) {
    if (!blend) return null;
    const f=Math.max(0,Math.min(1,(now-blend.start)/blend.duration));
    return Object.fromEntries(['x','y','z'].map(k=>[k,blend.from[k]+(blend.to[k]-blend.from[k])*f]));
  }
  let frame=null, peers=[], peerSpace=null, peerExits=[], localRoom=null;
  let forecastWindow=-1,lastHint=-Infinity,lastRosterPoll;
  let courseDirection='wait',courseTurn=null;
  const forecastSeats=new Map(),approaches=new Map();
  function observeApproaches(roster){
    const retained=new Set();
    for(const peer of roster){
      if(!peer.sector || peer.parkedIn || !Number.isSafeInteger(peer.sectorTick) ||
        peer.sectorTick<0 || typeof peer.id!=='string' || !peer.id)continue;
      retained.add(peer.id);
      let track=approaches.get(peer.id);
      if(!track || track.plateId!==peer.plateId){
        // A pending distance belongs to the same uninterrupted sector track.
        forecastSeats.delete(peer.id);
        track={plateId:peer.plateId,updater:createStrawmanUpdater({actor:peer.id,kind:'pose',
          limit:1_000_000_000,rate:Math.ceil(WORLD_TOP_SPEED*1000/(3*16*unitsPerMetre)),horizon:PLATE_HZ})};
        approaches.set(peer.id,track);
      }
      // The roster also contains old seats during sparse cursor updates.
      // Repeated receipts are not independent motion observations.
      if(track.last===peer)continue;
      track.last=peer;
      track.updater.observe(peer.id,peer.sectorTick,{x:peer.x,z:peer.z});
    }
    for(const id of approaches.keys())if(!retained.has(id)){
      approaches.delete(id);forecastSeats.delete(id);
    }
  }
  function forecastPeers(point){
    if(!live() || !peers.length || frame?.app.room!=='world' || currentMapId()!==hub ||
      !Number.isInteger(point.seconds*2) || point.seconds<.5)return;
    const now=clock(),window=Math.floor(now/1000);
    if(window!==forecastWindow){forecastSeats.clear();forecastWindow=window;}
    const predicted=outerCoordinates(point);
    const target=(frame.population?.tick??frame.tick)+Math.floor((now-populationReceived)*PLATE_HZ/1000)+point.seconds*PLATE_HZ;
    for(const peer of peers){
      if(!peer.wireCoarse)continue;
      const pose=outerCoordinates(peer);
      // A moving orb can enter the focus region before a stationary estimate.
      // Request earlier detail only. The displayed and authoritative roster
      // always comes from the host, with the existing two-seat byte allowance.
      const approach=point.seconds<=1?approaches.get(peer.id)?.updater.at(target):null;
      const distance=Math.min(Math.hypot(pose.x-predicted.x,pose.y-predicted.y,pose.z-predicted.z),
        approach?.x!==undefined?Math.hypot(approach.x-predicted.x,pose.y-predicted.y,approach.z-predicted.z):Infinity);
      if(distance<16000 && distance<(forecastSeats.get(peer.id)??Infinity))forecastSeats.set(peer.id,distance);
    }
  }
  function forecastHint(){
    const now=clock(),elapsed=now-(lastRosterPoll??populationReceived);
    lastRosterPoll=now;
    if(!forecastSeats.size || now-lastHint<1000 || forecastWindow<Math.floor(now/1000)-1 ||
      frame?.app.room!=='world' || !peers.length)return {};
    // Regular 200 ms polls can precede the host's 250 ms orb refresh. The
    // v2 cursor carries the last orb stamp in host milliseconds. Advance its
    // age at the last frame by the send-to-send interval so a slow receipt
    // does not repeatedly postpone a hint. Keep the budget until due.
    const view=frame.peerView;
    if(view?.version===2 && typeof view.cursor==='string' && Number.isSafeInteger(frame.population?.tick)){
      const stamp=view.cursor.split('.',2)[1];
      if(stamp && /^[0-9a-z]{1,11}$/.test(stamp)){
        const age=frame.population.tick-Math.floor(parseInt(stamp,36)*PLATE_HZ/1000);
        if(age>=0 && age*1000/PLATE_HZ+elapsed<250)return {};
      }
    }
    // Piggyback a bounded pair of IDs on a regular roster request. Leave the
    // bulk of the measured remaining allowance for live movement and retries.
    const spare=budgetLimits().bytesPerSecond-playBudget(now).bytes;
    const bytes=Math.min(768,Math.floor(spare/8)-96);
    if(bytes<192)return {};
    const ahead=[...forecastSeats].filter(([id])=>peers.some(p=>p.id===id && p.wireCoarse))
      .sort((a,b)=>a[1]-b[1]).slice(0,2).map(([id])=>id);
    if(!ahead.length)return {};
    lastHint=now;return {ahead,bytes};
  }
  let populationReceived=0;
  const sharedNewsReaders=createSharedNewsReaders();
  const state=()=>game.getState();
  let snapshotSource=null, snapshotStart=0, outerPose=null;
  const cadence=createLocalCadence();
  let movementHistory=nativeMovementHistory(), parkedHistory=null, branchSample=null, privateFlight=null;
  let destinationLoad='open',link='local',requestedRate='auto';
  let localPlates=createLocalPlates({museumRoutes:deviceMuseumRoutes(browser)}), sharedPlates=null, sharedSession=null;
  let selectedCommunityParts=null,savedEnvironment=null;
  const makeReaders=saved=>createNewsroomReaders({seed:sandbox?.population?.seed??318,desk:NEWSROOM_TABLE,saved});
  let news=makeReaders(),newsClock=0,newsOffset=0,awaitingNewsRoster=false;
  let sharedExamples=null, notifiedScope=null, pendingCityPlay=null, archiveWarning=false;
  const cityArchive=createCityArchive(browser);
  function catalogChanged(){browser.dispatchEvent?.(new Event('max-city-catalog-change'));}
  // Establish the stored geometry before the first draw or external input.
  if(localPlates.layout)game.setWorldLayout(localPlates.layout,false,null,true);
  let sharedCityTick=0,sharedCityReceived=0;
  // Membership identifies a community destination, independent of the slabs
  // used to draw its terrain. Only the active body's input is simulated.
  const hiddenPeers=new Set();
  let plateBodies=new Map(), activePlate=null, parkedView=null;
  function rememberPlate() {
    if (!activePlate) return;
    const body=game.capturePlateBody(activePlate);
    if (body) {
      plateBodies.set(presenceKey(activePlate),body);
      parkedView=null;
    }
  }
  function parkPlate() {
    if (!activePlate) return false;
    rememberPlate();
    activePlate=null;
    return true;
  }
  let applyingReceipt=false, departingShared=false;
  game.onBeforePlateDeparture(()=>{
    parkPlate();
    if (!applyingReceipt && seat.sharedPlateInFlight()) {
      departingShared=true;
      seat.resumeFreeTravel();
    }
  },()=>activePlate);
  const activeTick=()=>state().tick;
  const sceneTick=()=>(snapshotSource?.session.tick ?? 0)+Math.max(0,activeTick()-snapshotStart);
  function outerCoordinates(actor) {
    const {x,y,z}=plateToWorld(actor.x,actor.y,actor.z);
    return {x:Math.round(x*1000),y:Math.round(y*1000),z:Math.round(z*1000)};
  }
  // Local trials measure the plate's active simulation time, including its tab pause.
  const practiceNow=()=>activeTick()*1000/120;
  function applyFrame(next,roster) {
    const wasPortalWalking=Boolean(frame?.portals?.control);
    if(frame && (frame.app.room!==next.app.room || frame.waitRoomId!==next.waitRoomId ||
        (frame.portals?.realm??'world')!==(next.portals?.realm??'world')))visitingSpeakers.clear();
    const previousPlate=frame?.plateId;
    const oldRoom=frame?.app.room, room=next.app.room, target=mapId(room);
    const local=state();
    if(!oldRoom && room==='world' && local.ratRaceActive)game.setRatRaceActive(false);
    if (room!==oldRoom || (room==='course' && !next.app.racing)) coursePresses.clear();
    if(!peerSpace || room!==oldRoom || frame?.waitRoomId!==next.waitRoomId ||
        frame?.portals?.realm!==next.portals?.realm){
      peerSpace={};forecastSeats.clear();approaches.clear();
    }
    const project=room==='rat' && local.map.sharedJungle ? raceProjection(next.actor,local.actor) : mapPose;
    peerExits=(next.peerExits??[]).filter(p=>[p.x,p.y,p.z].every(Number.isFinite))
      .map(p=>({id:p.id,...project(room,p)}));
    frame=next;
    populationReceived=clock();
    sharedNewsReaders.receive(next.population,populationReceived);
    if (!target) return;
    peers=sessionActorViews(next,roster,project,local.tick);
    // A completed speech event can still be displaying its two-frame visit
    // when the speaker enters a race. Retire the pose, keep the transcript.
    if(room==='world' && visitingSpeakers.size){
      for(const peer of roster)if(peer.parkedIn==='rat')visitingSpeakers.delete(peer.id);
    }
    observeApproaches(room==='world'?roster:[]);
    // Session admission changes the phase on the resident World. The old
    // interior's local coordinates must never replace the World body.
    if(game.courtyardMap?.sharedJungle && (room==='rat' || (oldRoom==='rat' && room==='world'))){
      if(room==='rat' && oldRoom!=='rat' && local.mapId!==hub)game.enterMap(hub);
      if(currentMapId()===hub)game.setRatRaceActive(room==='rat');
      previousWarp=next.warp;blend=null;
      if(next.notice && next.notice!==lastNotice)notify(next.notice);
      lastNotice=next.notice;
      return;
    }
    if (departingShared && room==='world') {
      if (!next.plateId) departingShared=false;
      previousWarp=next.warp;blend=null;
      return;
    }
    // A local story or cabinet keeps the outer seat parked while that body is away.
    if (local.mapId!==hub && !local.map.worldActivity && room==='world') return;
    // Free-roam receipts describe an earlier local tick. Only an explicit
    // server trip or activity return can reposition the local simulation.
    const checkpoint=!previousPlate && !wasPortalWalking && seat.courtyardPose && room==='world' && local.mapId===hub &&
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
    game.placeActor(position,{arrival:snap && room==='world',wireMillimetres:room==='world'});
    if (next.notice && next.notice!==lastNotice) notify(next.notice);
    lastNotice=next.notice;
  }
  let lastNotice='', previousWarp;
  const visitingSpeakers=new Map();
  const transcript=createLocationTranscript(browser);
  const currentMapId=()=>game.mapId??state().mapId;
  function devicePlace(){
    const id=currentMapId();
    return id===hub && !activePlate?null:JSON.stringify([id,activePlate?.id??null]);
  }
  // A race receipt uses the admitted actor as the local origin. Keep peer
  // offsets in the host's axes and units, without moving the resident body.
  function raceProjection(own,actor){
    const origin=activityPose('rat',own);
    return (room,point)=>{
      const p=mapPose(room,point);
      if(!p || !origin || room!=='rat')return p;
      return {x:actor.x+(p.x-origin.x),y:actor.y+(p.y-origin.y),z:actor.z+(p.z-origin.z)};
    };
  }
  const speechMap=()=>state().ratRaceActive?mapId('rat'):currentMapId();
  const speechPoint=(room,anchor)=>room==='rat' && state().ratRaceActive
    ? raceProjection(frame.actor,state().actor)(room,anchor) : mapPose(room,anchor);
  function chatScope(){
    const mode=seat.state().mode;
    if(!live()&&!localPlateMode())return mode;
    return (live()?'shared/':'local/')+JSON.stringify([speechMap(),live()?frame?.plateId:activePlate?.id,
      waitRooms.state().currentId,live()?frame?.portals?.realm:null]);
  }
  function rememberChat(name,value,point){
    return transcript.append(chatScope(),name,value,point,localPlateMode() && deviceRooms.canSaveSpeech());
  }
  function saidUtterance(event){
    if(!live() || !frame || frame.app.room!==event.room || frame.plateId || speechMap()!==mapId(event.room))return;
    rememberChat(seat.state().name,event.entry??event.text,speechPoint(event.room,event.anchor));
  }
  function speak(value,whisper=false){
    if(waitRooms.state().canSpeak===false)return false;
    if(live())return whisper?seat.nearby.whisper(value):seat.nearby.speakHere(value);
    return localPlateMode() && !seat.state().holdScene && !whisper && rememberChat(playerName||seat.state().name||'Local player',value,state().actor);
  }
  const nextFrame=callback=>browser.requestAnimationFrame ? browser.requestAnimationFrame(callback) : browser.setTimeout(callback,16);
  function hearUtterance(event) {
    if(!live() || !frame || frame.app.room!==event.room || frame.plateId || speechMap()!==mapId(event.room))return;
    rememberChat(event.name,event.entry??event.text,speechPoint(event.room,event.anchor));
    if(event.here || peers.some(p=>p.id===event.speaker && p.parkedIn==='rat'))return;
    visitingSpeakers.set(event.speaker,event);
    nextFrame(()=>nextFrame(()=>{
      if(visitingSpeakers.get(event.speaker)===event)visitingSpeakers.delete(event.speaker);
    }));
  }
  let raceVisit=null;
  // Observe the very first local admission only. Keep the original recorder
  // and its normal save rules. Neither a caller nor a wire frame supplies steps.
  let opening=null,joinHistory=null,driver=null;
  function cancelOpening(){
    opening?.pending?.cancel();
    opening=null;
  }
  function observeJoin(){
    const visit=opening;
    if(!visit || snapshotSource || parkedHistory || !recordingLocal() ||
       movementHistory!==visit.recorder || game.driving?.manual===false)return;
    const requestTick=state().tick;
    try{visit.pending=beginR11JoinHistory(movementHistory,requestTick);}
    catch{cancelOpening();return;}
    return (seatId,database,offer,epoch)=>{
      if(opening!==visit)return;
      if(database!=='http://127.0.0.1:3180/v1/database/backup-strats-world' ||
         typeof seatId!=='string' || !/^[0-9a-f]{16}$/.test(seatId)){
        cancelOpening();return;
      }
      const origin={seatId,...visit.origin};
      if(offer && Number.isSafeInteger(epoch))try{
        const prefix=movementHistory.save(),steps=prefix.exact.steps;
        const layout=steps.findIndex(step=>step.collision!==steps[0].collision);
        if(layout>0)offer([layout,requestTick,replayDigest(JSON.stringify([epoch,prefix]))]);
      }catch{offer=null;}
      return (ownerId,accepted,serverTick,attach)=>{
        if(opening!==visit)return;
        try{
          const ackTick=state().tick;
          if(parkedHistory || snapshotSource || visit.actor.logicTick!==ackTick)return;
          const recording=visit.pending.finish(movementHistory,ackTick,origin,ownerId);
          joinHistory={origin,requestTick,ackTick,accepted,serverTick,recording};
          if(offer){
            const hash=replayDigest(JSON.stringify([epoch,joinHistory]));
            if(attach){
              driver=localDrive(visit,ackTick,hash);
              attach(driver);
            }
            return [seatId,accepted,serverTick,ackTick,hash];
          }
        }catch{ /* A missing observation cannot veto a valid seat. */ }
        finally{cancelOpening();}
      };
    };
  }
  function prepareSample(...args){
    const [actor,plan,map,limit,,,frame,tick]=args;
    if(opening && (opening.actor!==actor || opening.plan!==plan || opening.recorder!==movementHistory))
      cancelOpening();
    if(recordingLocal()){
      if(frame===0 && tick===1 && browser.location?.origin==='http://127.0.0.1:3181' &&
         !snapshotSource && !parkedHistory && seat.state().mode==='idle'){
        try{opening={origin:localR11Origin(actor,plan,map,limit),actor,plan,recorder:movementHistory};}
        catch{cancelOpening();}
      }
      return movementHistory.prepare(...args);
    }
    if(opening?.pending){
      try{return opening.pending.prepare(...args);}catch{cancelOpening();}
    }
    if(driver&&!driver.stopped){
      if(parkedHistory||snapshotSource||game.driving?.manual===false||!seat.jungleStart)return driver.stop();
      try{return driver.prepare(...args);}catch{driver.stop();}
    }
    return false;
  }
  const seat=createWorldOnline({browser,observeJoin,readPlayTurn:()=>game.networkTurn,onFrame(next,roster){
    applyingReceipt=true;
    try {applyFrame(next,roster);} finally {applyingReceipt=false;}
  },
    onCatalog(catalog) {
      sharedPlates=createSharedPlates(catalog);
      if(sharedExamples)sharedPlates.setExamples(sharedExamples);
      sharedCityTick=catalog.cityTick??0;sharedCityReceived=clock();
      sharedSession ??= {};
      if (seat.state().mode==='live') game.setWorldLayout(sharedPlates.layout);
      catalogChanged();
    },
    readPose:(includeParked=false)=>{
      const pose=currentMapId()===hub ? state().actor : includeParked && game.parkedCourtyardPose;
      return pose ? outerCoordinates(pose) : null;
    },
    readSpeechPose(room){
      const current=state();
      if(current.ratRaceActive){
        if(room!=='rat' || frame?.app.room!=='rat')return null;
        // Local speech uses the same confirmed position as the host grant.
        // During a visit, convert the temporarily occupied point back to
        // room coordinates for the existing exact-anchor comparison.
        if(!raceVisit)return frame.actor;
        const {origin,actor}=raceVisit;
        return activityCoordinates({x:origin.x+current.actor.x-actor.x,
          y:origin.y+current.actor.y-actor.y,z:origin.z+current.actor.z-actor.z});
      }
      if(!room || current.mapId!==mapId(room))return null;
      return room==='world'?outerCoordinates(current.actor):activityCoordinates(current.actor);
    },
    visitForUtterance(anchor,speak,room){
      const current=state();
      if(!current.ratRaceActive)return game.visitForUtterance(mapPose(room,anchor),speak);
      if(room!=='rat' || frame?.app.room!=='rat' || raceVisit)return false;
      const origin=activityPose(room,frame.actor);
      if(!origin)return false;
      raceVisit={origin,actor:current.actor};
      try{return game.visitForUtterance(speechPoint(room,anchor),speak);}
      finally{raceVisit=null;}
    },
    hearUtterance,saidUtterance,
    readScopeYaw:()=>currentMapId()===hub ? facingYaw(state()) : null,
    readPeerVision(){
      if(frame?.app.room==='world' && currentMapId()!==hub)return {hubPeers:false};
      const vision=readVision();
      if(frame?.app.room==='world' && vision?.hubPeers===false)return {hubPeers:false};
      const hint=forecastHint();
      if(!vision)return hint;
      const lens=vision.lens,r=Math.round(vision.range*1000);
      if(!lens)return {r,...hint};
      const eye=plateToWorld(lens.x,lens.y,lens.z);
      return {r,...hint,s:[eye.x,eye.y,eye.z,Math.atan2(lens.lookX,lens.lookZ),
        Math.asin(Math.max(-1,Math.min(1,lens.lookY))),lens.fov*Math.PI/360].map(n=>Math.round(n*1000))};
    },
    restorePose:pose=>game.placeActor(mapPose('world',pose),{arrival:true,wireMillimetres:true}),
    onStatus(status){
    if(status.mode!=='joining' || status.connection==='retrying')cancelOpening();
    if(status.mode!=='live'){joinHistory=null;driver?.stop();driver=null;}
    const sharedScene=status.mode==='live' || status.mode==='interrupted' || status.holdScene;
    // Keep the held layout, but invalidate callbacks from the retired seat.
    if(status.mode==='interrupted')sharedSession=null;
    if(status.holdScene||status.mode==='interrupted'||status.connection==='retrying')sharedNewsReaders.view(clock(),false);
    if(sharedScene||status.mode==='joining')game.setArchiveVisit?.(null);
    sandbox?.setOnline?.(sharedScene);
    if(['joining','idle','error','local'].includes(status.mode))transcript.releaseSeat();
    if (status.mode==='live') {
      game.setCourtyardGravity?.(true);
      game.setWorldFlight?.(false);
      parkPlate();
    }
    if (status.mode==='idle' || status.mode==='error' || status.mode==='local') {
      if(!status.holdScene&&status.connection!=='retrying')sharedNewsReaders.clear();
      sharedPlates=null;sharedSession=null;sharedExamples=null;hiddenPeers.clear();visitingSpeakers.clear();departingShared=false;
    }
    game.setWorldLayout(sharedScene ? sharedPlates?.layout ?? null : localPlates.layout);
    const scope=status.mode==='live'?sharedSession:sharedScene?null:localPlates;
    if(notifiedScope!==scope){notifiedScope=scope;catalogChanged();}
    // The normal name form closes before admission finishes. Report the
    // waiting state and the first accepted input in the existing game notice.
    if (status.mode==='joining' || status.mode==='live' && status.connection==='connected' ||
        status.mode==='error' || status.mode==='local' || status.mode==='interrupted' ||
        status.connection==='retrying') notify(status.message);
    if (status.mode==='idle' || status.mode==='error' || status.mode==='local') {
      if (!localRoom) {
        if(frame?.app.room==='rat' && state().ratRaceActive)game.setRatRaceActive(false);
        if (frame && state().map.worldActivity) game.enterMap(hub);
        coursePresses.clear();frame=null;
      }
      peers=[];peerSpace=null;peerExits=[];blend=null;previousWarp=undefined;
      forecastSeats.clear();approaches.clear();lastRosterPoll=undefined;
    }
  }});
  const live=()=>seat.state().mode==='live';
  const readSharedNews=()=>sharedNewsReaders.view(clock(),live()&&seat.state().connection==='connected');
  const deviceRooms=createDeviceWaitRooms(browser,()=>outerCoordinates(state().actor),devicePlace);
  const outsideRooms=waitRoomView(emptyWaitRooms(),{id:'',owner:''});
  function updateWaitFrame(view){
    if(!frame || frame.waitRooms===view)return;
    const previous=frame.waitRooms?.currentRoom;
    if((frame.waitRoomId??null)!==view.currentId){
      peers=[];peerExits=[];peerSpace=null;visitingSpeakers.clear();
      forecastSeats.clear();approaches.clear();lastRosterPoll=undefined;
      frame={...frame,peers:[],peerExits:[],peerView:null};
    }else if(previous?.members && view.currentRoom?.members){
      // A newer room receipt may already exclude a peer from the last movement poll.
      const departed=new Set(previous.members.map(m=>m.id));
      for(const member of view.currentRoom.members)departed.delete(member.id);
      if(departed.size){
        const keep=peer=>!departed.has(peer.id);
        peers=peers.filter(keep);
        frame={...frame,peers:frame.peers?.filter(keep)};
        for(const id of departed){visitingSpeakers.delete(id);forecastSeats.delete(id);approaches.delete(id);}
      }
    }
    frame={...frame,waitRooms:view,waitRoomId:view.currentId,waitRoomVersion:view.version};
  }
  const waitRooms={
    scope:()=>live()?sharedSession:deviceRooms.scope(),
    place:()=>live()?seat.publicDatabase:devicePlace(),
    layout(){
      if(live()||!waitRooms.available())throw Error('Open a device room before exporting.');
      return deviceRooms.layout();
    },
    state(){
      if(!waitRooms.available())return outsideRooms;
      return live()?seat.waitView:deviceRooms.state();
    },
    available(){
      if(localPlateMode())return !seat.state().holdScene;
      return live() && currentMapId()===hub && !frame?.plateId &&
        (!frame?.portals?.realm || frame.portals.realm==='world') && Boolean(seat.waitView);
    },
    nearEntrance(room){
      if(!room?.anchor)return false;
      const at=outerCoordinates(state().actor);
      return Math.hypot(at.x-room.anchor.x,at.y-room.anchor.y,at.z-room.anchor.z)<WAIT_ROOM_REACH_MM;
    },
    entranceGuidance(room){
      if(!room?.anchor || !waitRooms.available())return null;
      const local=state(),at=outerCoordinates(local.actor);
      const dx=(room.anchor.x-at.x)/1000,up=(room.anchor.y-at.y)/1000,dz=(room.anchor.z-at.z)/1000;
      // The proof course consumes cardinal steps and side-scrollers consume
      // map axes. Free 3D movement uses the same camera/facing axes as input.
      const axes=local.map.space && local.map.worldActivity!=='course' ?
        basis(local.mapId,local.arrival) ?? {rightX:-local.actor.lookZ,rightZ:local.actor.lookX} :
        {rightX:1,rightZ:0};
      const length=Math.hypot(axes.rightX,axes.rightZ);
      const rightX=length?axes.rightX/length:1,rightZ=length?axes.rightZ/length:0;
      return {distance:Math.hypot(dx,up,dz),right:dx*rightX+dz*rightZ,
        forward:local.map.worldActivity==='course'?dz:dx*rightZ-dz*rightX,
        up,hasDepth:Boolean(local.map.space||local.map.depthCourse)};
    },
    async command(cmd){
      if(!waitRooms.available())throw Error(live()?'Return to the shared courtyard to use its rooms.':'Wait for the shared connection or continue on this device.');
      if(cmd.op==='leave')cmd={...cmd,roomId:cmd.roomId??waitRooms.state().currentId};
      if(live()){
        if(cmd.op==='retrySave'||cmd.op==='importLayout')throw Error('Device room actions require local play.');
        const scope=sharedSession;
        try{return await seat.waitRoom(cmd);}
        finally{
          // Even a declined stale request can carry a fresh room view.
          if(scope===sharedSession && live() && seat.waitView)updateWaitFrame(seat.waitView);
        }
      }
      return deviceRooms.command(cmd,()=>!live()&&waitRooms.available());
    }
  };
  function sceneConditions(map,actor) {
    const room=map.id===hub?'world':map.worldActivity;
    const {x,z}=plateToWorld(actor.x,actor.y,actor.z);
    return localConditions(link,requestedRate,destinationLoad,room,x,z);
  }
  function sceneRate(map,actor) {
    // Other cabinets and the proof course retain their own authored update clock.
    if(map.id!==hub && !['rat','house','cloud'].includes(map.worldActivity))return 120;
    return sceneConditions(map,actor).hz;
  }
  function configureLocalConnection(settings){
    if(!canCapture() || !localLinks.includes(settings?.link) || !destinationLoads.includes(settings.load) ||
       (settings.rate!=='auto' && !sharedRates.map(String).includes(String(settings.rate))))return false;
    link=settings.link;requestedRate=String(settings.rate);destinationLoad=settings.load;
    return true;
  }
  function localRate() {
    const local=state();
    return sceneRate(local.map,local.actor);
  }
  function elapsedSinceRestore(tick=activeTick()) { return Math.max(0,tick-snapshotStart); }
  function sceneClock(elapsed) { return (Number.isFinite(snapshotSource?.app.clock)?snapshotSource.app.clock:0)+elapsed/120; }
  function admitLocalStep(map,pose,tick,controller) {
    const shared=live(),plates=shared?sharedPlates:localPlates;
    if(plates?.drifting){
      const now=shared?sharedCityTick+Math.floor((clock()-sharedCityReceived)*PLATE_HZ/1000):
        (snapshotSource?.session.tick??0)+Math.max(0,tick-snapshotStart);
      game.advanceCityDrift(plates,now,shared&&Boolean(frame?.plateId));
      parkedView=null;
    }
    if(sandbox&&sandbox.localActors!==false&&!awaitingNewsRoster&&localPlateMode()&&!seat.state().holdScene&&map.id===hub&&
      sandbox.housing?.canAdvance&&controller==='play'){
      const now=(snapshotSource?.session.tick??0)+Math.max(0,tick-snapshotStart);
      newsClock=now+newsOffset;
      news.advance(newsClock,localPlates.places,receipt=>{
        editLocalLayout(()=>localPlates.recordNewsArrival(receipt),true);
      },sandbox.population.newsReaderAvailable);
    }
    if (live()) return true;
    const rate=sceneRate(map,pose), admitted=cadence.advance(rate);
    if (map.worldActivity!=='cloud' || localRoom!=='cloud') return admitted;
    if (admitted) {
      const elapsed=elapsedSinceRestore(tick);
      const move=practice.admitCloudTurn((snapshotSource?.session.tick??0)+elapsed,sceneClock(elapsed));
      if (move==='Step' && !cadence.boosted) {
        const destination=activityCoordinates(pose);
        const speed=snapshotSource?.session.component?.speed;
        destination.z+=Number.isSafeInteger(speed) && speed>=1 && speed<=300?speed:30;
        game.placeActor(activityPose('cloud',destination));
      }
    }
    // Scripted turns own the cloud between breaks. During a break the shared
    // plate runs its ordinary local character and controls at full cadence.
    return cadence.boosted;
  }
  game.setLocalStepAdmission(admitLocalStep);
  const activePlates=()=>live()?sharedPlates:localPlates;
  function places(){
    const map=game.courtyardMap;
    if(map?.worldFoundation===true)return map.worldLayout?.places??[];
    return activePlates()?.places??WORLD_PLACES;
  }
  function setCommunityParts(parts){
    selectedCommunityParts=parts;
    if(savedEnvironment)return true;
    if(live())return false;
    if(!localPlates.setCommunityParts(parts,sceneTick()))return false;
    editLocalLayout(()=>{});
    return true;
  }
  function useDeviceWorkshop(){
    if(!savedEnvironment)return;
    savedEnvironment=null;
    game.setSceneComposer(null);
    localPlates.setCommunityParts(selectedCommunityParts??[],sceneTick());
    game.setWorldLayout(localPlates.layout,true);
    catalogChanged();
  }
  function setCityExamples(rows,scope){
    if(scope!==(live()?sharedSession:localPlates)||!scope||!Array.isArray(rows))return false;
    const plates=activePlates();
    if(!plates)return false;
    if(plates===localPlates)awaitingNewsRoster=false;
    const outgoing=plates.places.filter(p=>p.exampleId),scene=state().map;
    const original=game.cityArchiveSource??scene;
    rememberPlate();
    if(!plates.setExamples(rows))return false;
    const incoming=new Map(plates.places.filter(p=>p.exampleId).map(p=>[p.exampleId,p]));
    for(const p of outgoing){
      if(!p.exampleDestination)continue;
      const replacement=incoming.get(p.exampleId);
      if((!replacement || replacement.id!==p.id || replacement.exampleBasis!==p.exampleBasis ||
          JSON.stringify(replacement.exampleVisits)!==JSON.stringify(p.exampleVisits))&&scene.id===hub){
        void cityArchive.remember(p,original).catch(()=>{
          if(!archiveWarning){archiveWarning=true;notify('An outgoing example could not be archived on this device.');}
        });
      }
    }
    if(live())sharedExamples=rows;
    const previous=activePlate;
    activePlate=previous&&plates.places.find(p=>presenceKey(p)===presenceKey(previous));
    game.setWorldLayout(plates.layout,false,activePlate&&{previous,next:activePlate});
    // A gallery dock can be smaller than the berth that just carried the
    // compilation. Preserve the parked loadout at the new walkable entrance.
    if(!live())for(const next of incoming.values()){
      const key=presenceKey(next),body=plateBodies.get(key);
      if(!body || game.validPlateBody(body,next))continue;
      const safe={...body};
      for(const axis of ['x','y','z'])safe[axis]=Math.round(next.arrival[axis]*PLATE_SCALE)-Math.round(next[axis]*PLATE_SCALE);
      plateBodies.set(key,safe);
      if(activePlate===next){
        activePlate=null;
        if(game.resumePlateBody(next,safe))activePlate=next;
      }
    }
    return true;
  }
  const canRestoreCityExample=()=>localPlateMode()&&!seat.state().holdScene&&!localRoom&&state().mapId===hub;
  function restoreCityExample(record,visitId){
    if(!canRestoreCityExample())return false;
    const data=verifyCityExample(record);
    const visit=data.visits.find(v=>v.id===visitId)??(!visitId&&data.visits[0]);
    if(!visit?.available)return false;
    parkPlate();takeOver();clear();
    const arrival=game.setArchiveVisit(visit,record.sha256);
    return game.placeActor({...arrival,lookX:0,lookZ:-1024},{arrival:true});
  }
  const canEditPlaces=()=>state().mapId===hub && !localRoom && (!frame?.portals?.realm||frame.portals.realm==='world') && seat.state().mode!=='joining' &&
    (!live() || Boolean(sharedPlates && frame?.app.room==='world'));
  const localPlateMode=()=>['idle','local','error'].includes(seat.state().mode);
  const jungle=localJungleSession(game,()=>localPlateMode() && !seat.state().holdScene &&
    !localRoom && !activePlate && !waitRooms.state().currentRoom,
    notify,(result,tick=sceneTick())=>practice.registerJungle(result,tick),practice.snapshotApp,sceneTick,()=>Boolean(playerName));
  if(jungle)game.setLocalJungle(jungle);
  const recordingLocal=()=>localPlateMode() && !localRoom && !activePlate;
  let rehearsals;
  if(sandbox?.setRehearsals){
    let storage;
    try{storage=browser.localStorage;}catch{}
    rehearsals=createRehearsals({storage,map:()=>state().map,report:notify,
      // Housing can yield inside an activity. Validate the parked body
      // against the current courtyard, including any intervening edits.
      checkpointMap:()=>game.courtyardMap,
      canWrite:()=>sandbox.housing.canAdvance,
      available:()=>recordingLocal()&&!sandbox.online&&!parkedHistory&&!game.archiveDependency&&
        game.mapId===hub&&game.driving?.manual!==false&&!waitRooms.state().currentId&&
        !seat.state().holdScene&&seat.state().connection!=='retrying'});
    sandbox.setRehearsals(rehearsals);
  }
  game.onMovementSample?.((tick,actor,input,sample)=>{
    if(recordingLocal()){
      const at=(snapshotSource?.session.tick??0)+Math.max(0,tick-snapshotStart);
      movementHistory.record(at,actor,input,sample);
      // An armed local branch may release its controls at this exact tick,
      // even when the next paint will consume several movement steps.
      if(parkedHistory && branchSample)branchSample(movementHistory.inspect(at));
    }else{
      if(opening?.pending){
        try{opening.pending.record(tick,actor,input,sample);}catch{cancelOpening();}
      }
      if(driver&&!driver.stopped){
        try{driver.record(tick,actor,input,sample);}catch{driver.stop();}
      }
      if(parkedHistory && branchSample)branchSample(null);
    }
  },prepareSample);
  function returnFromBranch() {
    if(!parkedHistory)return false;
    const prior=privateFlight,branch=movementHistory;
    movementHistory=parkedHistory;parkedHistory=null;branchSample=null;privateFlight=null;
    let restored;
    try{if(prior)game.setWorldFlight(prior.enabled);}
    finally{
      restored=game.returnMovement();
      recorder.traversalScene?.resume(
        branch,restored?game.getState():null
      );
    }
    return restored;
  }
  const recorder={
    get clockDomain(){return movementHistory;},
    get joinHistory(){return joinHistory && live()?structuredClone(joinHistory):null;},
    get history(){movementHistory.expire(sceneTick());return movementHistory;},get frozen(){return Boolean(parkedHistory);},get running(){return game.runningMovementBranch;},
    available(){return localPlateMode() && !localRoom && !activePlate &&
      state().mapId===hub && state().mode==='play' && Boolean(parkedHistory || (game.canFreezeMovement?.()??game.freezeMovement));},
    get privateFlight(){return Boolean(privateFlight);},
    freeze({flight=false}={}){
      if(!this.available() || parkedHistory || !game.freezeMovement())return false;
      parkedHistory=movementHistory;
      try {
        movementHistory=nativeMovementHistory(parkedHistory.save());
        recorder.traversalScene?.suspend(
          movementHistory,game.getState(),parkedHistory
        );
        if(flight)privateFlight={enabled:state().worldFlight};
      }
      catch(error){returnFromBranch();throw error;}
      return true;
    },
    run(value,observe){
      const running=game.runMovementBranch(value);
      branchSample=running && privateFlight && typeof observe==='function'?observe:null;
      return running;
    },
    step:(direction,count,jump,clutch)=>game.stepMovementBranch(direction,count,jump,clutch),
    return:returnFromBranch
  };
  function enterPlate(id) {
    if (!localPlateMode() || state().mapId!==hub || localRoom) return false;
    const place=cityPlace(localPlates.places,id);
    if (!place) return false;
    game.setArchiveVisit?.(null);
    if (activePlate===place) return true;
    parkPlate();
    takeOver(); clear();
    const body=plateBodies.get(presenceKey(place));
    const entered=body ? game.resumePlateBody(place,body) : game.spawnPlateBodyAt(place);
    if (!entered) return false;
    activePlate=place;
    rememberPlate();
    return true;
  }
  function leavePlate() {
    if (!parkPlate()) return false;
    game.clearInput();
    clear();
    return true;
  }
  function deletePlate(id) {
    if (!localPlateMode()) return false;
    const key=presenceKey(cityPlace(localPlates.places,id))??id;
    if (presenceKey(activePlate)===key) leavePlate();
    parkedView=null;
    return plateBodies.delete(key);
  }
  function editLocalLayout(edit,newsArrival=false) {
    const result=edit();
    const next=activePlate && localPlates.places.find(p=>presenceKey(p)===presenceKey(activePlate));
    const previous=activePlate;
    activePlate=next;
    game.setWorldLayout(localPlates.layout,false,next && {previous,next},false,false,newsArrival && result===true);
    return result;
  }
  function addPlace(name,url) {
    if (!canEditPlaces()) throw new Error('Return to the courtyard to create a link plate.');
    if (live()) return seat.editPlate({op:'add',name,url});
    return editLocalLayout(()=>localPlates.add(name,url,sceneTick()));
  }
  function supportPlace(id) {
    if (!canEditPlaces()) throw new Error('Return to the courtyard to support a plate.');
    if (live()) return seat.editPlate({op:'vote',id});
    editLocalLayout(()=>localPlates.vote(id,sceneTick()));
  }
  function reachableCity(id) {
    if(!canEditPlaces() || waitRooms.state().currentId)return null;
    const place=places().find(p=>p.exampleId===id);
    return place && (canReachCityHelm(state().actor,helmFootprint(place)) || game.standingOnCityWorkshop?.(id))?place:null;
  }
  function steerCity(id,course) {
    const place=reachableCity(id);
    if(!place)throw Error('Stand on the city plate to steer it.');
    const directions={east:['x',1],west:['x',-1],north:['z',-1],south:['z',1]};
    if(course!=='auto' && !Object.hasOwn(directions,course))throw Error('Choose a plate course.');
    const city=helmFootprint(place);
    const target=course==='auto'?null:clearanceTarget(city,...directions[course]);
    if(live())return seat.editPlate({op:'steerCity',id,target});
    if(!editLocalLayout(()=>localPlates.steerCity(id,target,sceneTick())))throw Error('This course is already set or unavailable.');
    return id;
  }
  function nearbyMuseum(local){
    if(local.mapId!==hub||local.mode!=='play'||local.map.waitRoom||local.arcadeRide)return null;
    let nearest=null,distance=Infinity;
    for(const place of places()){
      if(!place.museumGame||!atMuseumEntrance(local.actor,place))continue;
      const squared=(local.actor.x-place.x)**2+(local.actor.z-place.z)**2;
      if(squared<distance){nearest=place;distance=squared;}
    }
    return nearest&&canEditPlaces()&&(live()||localPlateMode())?nearest:null;
  }
  function pushFacingMuseum(){
    const local=state(),place=nearbyMuseum(local);
    if(!place)throw Error('Walk up to the exhibit entrance to push its plate.');
    const {lookX,lookZ}=local.actor,across=Math.abs(lookX)>Math.abs(lookZ);
    return moveMuseumPlate(place.id,'push',across?Math.sign(lookX):0,across?0:Math.sign(lookZ));
  }
  function moveMuseumPlate(id,mode,x,z){
    if(!canEditPlaces()||waitRooms.state().currentId||(!live()&&!localPlateMode()))throw Error('Return to the World courtyard to move a museum plate.');
    if(mode!=='push'&&mode!=='teleport')throw Error('Choose a museum plate move.');
    if(live())return seat.editPlate({op:mode==='push'?'museumPush':'museumTeleport',id,x,z});
    if(mode==='teleport')throw Error('Join a shared World to spend mined Gravy Globs.');
    const target=editLocalLayout(()=>localPlates.pushMuseum(id,x,z,state().actor,sceneTick(),
      game.courtyardMap?.worldLayout?.museumOrigins?.[id]));
    if(!snapshotSource)saveDeviceMuseumTarget(browser,id,target);
    return id;
  }
  function drives(map) {
    return seat.state().mode==='interrupted' || seat.state().holdScene || (localRoom==='course' && map.worldActivity==='course') ||
      (live() && mapId(frame?.app.room)===map.id && !(seat.courtyardPose && map.id===hub));
  }
  function clear() {
    practice.clearInput();coursePresses.clear();held.clear();keys.clear();stickX=stickY=0;stickKey=null;seat.clearInput();
  }
  function wireMotion(plateMove,edge) {
    if (!live()) return;
    const local=state(),room=frame?.app.room;
    const racing=room==='rat' && local.ratRaceActive;
    if ((!racing && local.mapId!==mapId(room)) || room==='course' || (room==='world' && seat.courtyardPose)) return;
    const digitalDash=plateMove==='dash' && ['left','right','forward','backward'].some(key=>held.has(key));
    const side=Number(held.has('right'))-Number(held.has('left')) || (digitalDash?0:stickX);
    const depth=Number(held.has('backward'))-Number(held.has('forward')) || (digitalDash?0:stickY);
    const camera=basis(local.mapId,local.arrival);
    if (camera) game.faceActor(camera.rightZ,-camera.rightX);
    const axes=camera ?? {rightX:-local.actor.lookZ,rightZ:local.actor.lookX};
    const travel=axes.invertedPitch?-depth:depth;
    const dx=side*axes.rightX-travel*axes.rightZ, dz=side*axes.rightZ+travel*axes.rightX;
    // Quantize the camera-relative vector to the gateway's eight directions.
    const threshold=Math.max(Math.abs(dx),Math.abs(dz))*.41421356237;
    const x=Math.abs(dx)>threshold?Math.sign(dx):0,z=Math.abs(dz)>threshold?Math.sign(dz):0;
    seat.input({x,z,edge,...(plateMove==='dive' || (plateMove==='dash' && (x || z))?{plateMove}:{}),
      jump:held.has('jump'),clutch:Boolean(frame?.plateId && (held.has('clutch') || local.actor.clutchForced))});
  }
  function liveCourseMotion(now) {
    if(game.playTurn)return;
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
    if (down && frame?.plateId && (key==='dash' || key==='dive')) {
      wireMotion(key);return;
    }
    if (down && frame?.plateId && key==='teleport') {seat.action('plateLeave');return;}
    const dir=cardinal[key];
    if (dir && state().map.worldActivity==='course') {
      if(down)courseDirection=dir;
      if(game.playTurn)return;
      if (localRoom==='course') practice.input(dir,down,practiceNow());
      else if (live() && frame?.app.racing) {
        const now=clock();
        if (down && seat.action('courseStep:'+dir)) coursePresses.set(dir,now);
        if (!down) coursePresses.delete(dir);
        liveCourseMotion(now);
      }
    } else wireMotion(null,down && (dir?'move':key==='dash'?'dash':null));
  }
  function localFrame(next,arrived=false) {
    if (!next) return;
    frame=next;
    const room=next.app.room, target=mapId(room);
    if (!target) return;
    localRoom=room;
    if(room==='rat' && game.courtyardMap?.sharedJungle){
      if(currentMapId()!==hub)game.enterMap(hub);
      game.setRatRaceActive(true);
      return;
    }
    const changed=state().mapId!==target;
    if (changed) game.enterMap(target);
    if (changed || arrived || room==='course') {
      game.placeActor(mapPose(room,next.actor),{arrival:changed || arrived});
    }
    if (next.notice && next.notice!==lastNotice) notify(next.notice);
    lastNotice=next.notice;
  }
  function courseScript(draft) {
    const key=[...held].reverse().find(key=>cardinal[key]);
    const dir=cardinal[key]??courseDirection;
    const {x,z}=turnVector(Number(dir==='east')-Number(dir==='west'),Number(dir==='south')-Number(dir==='north'),draft.choice);
    const direction=x>0?'east':x<0?'west':z>0?'south':z<0?'north':'wait';
    return {x,z,jump:false,action:direction==='wait'?'':'courseStep:'+direction,direction};
  }
  function captureTurnWire(draft) {
    return frame?.app.room==='course'?courseScript(draft):seat.captureTurnWire(draft);
  }
  function admitTurnWire(turn) {
    if(localRoom==='course'){
      practice.clearInput();
      const direction=turn.script?.wire?.direction;
      if(direction && direction!=='wait')practice.input(direction,true,practiceNow());
    }else seat.admitTurnWire(turn);
  }
  function* authorityPredictions(draft){
    if(!frame || currentMapId()!==mapId(frame.app.room))return;
    const room=frame.app.room,source=frame;
    if(seat.nearby.position()){
      for(const p of seat.nearby.predictions(draft))yield {...mapPose(room,p),choice:p.choice,seconds:p.seconds};
      return;
    }
    if(room!=='course' && (!source.component || !live() || source.plateId || source.portals?.control))return;
    for(const choice of new Set([draft.choice,...turnChoices])){
      const wire=captureTurnWire({...draft,choice});
      if(!wire)return;
      let pose=structuredClone(source.actor);
      const hz=room==='course'?PROOF_COURSE.modelHz:30;
      for(let step=1;step<=5*hz;step++){
        if(room==='course'){
          // A tapped course input moves once, then the held input repeats at 220 ms.
          if(step===1 || step*1000/hz>=220)pose=moveCourseCell(source.course??PROOF_COURSE,pose,wire.x,wire.z)??pose;
        }else advanceWorldBody(pose,wire.x,wire.z,step===1 && wire.jump,source.component,source.tick+step*4);
        if(step%5===0)yield {...mapPose(room,pose),choice,seconds:step/hz};
      }
    }
  }
  function tick(now) {
    if(parkedHistory)return;
    const local=state();
    if(pendingCityPlay)confirmCityArrival();
    game.setChatPlate?.(local.mapId===hub && live() && waitRooms.available()?waitRooms.state().currentRoom:null);
    if(localRoom==='course'){
      const turn=game.playTurn;
      if(turn?.phase==='planning' && courseTurn!==turn || !turn && courseTurn){
        practice.clearInput();
        if(!turn)for(const key of held)if(cardinal[key])practice.input(cardinal[key],true,practiceNow());
      }
      courseTurn=turn;
    }
    if (localRoom && local.map.worldActivity===localRoom) localFrame(practice.update(practiceNow(),local.actor));
    if (live() && (local.mapId===mapId(frame?.app.room) || (local.ratRaceActive && frame?.app.room==='rat'))) {
      if (frame?.app.room==='course') liveCourseMotion(now);
      else wireMotion();
    }
  }
  function takeOver() {
    game.takeControl();
  }
  function findPlace(id){
    let place=places().find(p=>p.id===id || p.exampleRouteId===id)??creatorCourses.get(id);
    if(!place&&!live()&&typeof id==='string'&&id.startsWith('workshop/')){
      const scene=state().map;
      const slab=scene.space.plates.find(p=>typeof p.workshop==='string'&&
        !p.workshop.startsWith('community/')&&'workshop/'+encodeURIComponent(p.workshop)===id);
      if(slab){
        const x=Math.round((slab.minX+slab.maxX)/2),z=Math.round((slab.minZ+slab.maxZ)/2);
        place={id,type:'district',name:slab.name??'Workshop excerpt',arrival:{x,y:plateFloorAt(slab,x,z),z}};
      }
    }
    if(!place&&typeof id==='string'&&id.startsWith('community/')){
      const part=state().map.worldLayout?.workshopParts?.find(p=>p.plateId===id&&p.community);
      if(part){
        const travel=part.travel;
        const x=part.x+(travel?travel.city.x-travel.x:0),z=part.z+(travel?travel.city.z-travel.z:0);
        const floor=worldToPlate(0,0,0).y-part.y;
        place={id,type:'district',name:part.community.handle??part.community.title,arrival:{x,y:floor,z}};
      }
    }
    return place;
  }
  function districtTravel(place){return place.type==='district'||(place.type==='city' && sharedPlates);}
  function travelUnavailable(place){
    const status=seat.state();
    if(status.holdScene || status.mode==='interrupted' || status.mode==='joining')return 'Wait for the shared connection or continue on this device.';
    if(seat.portalState?.realm && seat.portalState.realm!=='world')return 'Cross a hub portal to return to the open World.';
    if(!live())return null;
    if(frame?.app.room!=='world')return 'Return to the shared courtyard first.';
    if(seat.portalState?.control)return 'Return control to the courtyard sphere first.';
    if(frame.plateId && (place.type==='district'||place.type==='city'))return null;
    if(seat.courtyardPose && districtTravel(place))return null;
    return seat.canVisit(place.id)?null:'This shared host has no direct trip to '+place.name+'. Walk there from the courtyard.';
  }
  function go(place) {
    place=findPlace(place?.id);
    if (!place) return false;
    const reason=travelUnavailable(place);
    if(reason){notify(reason);return false;}
    pendingCityPlay=null;
    game.setArchiveVisit?.(null);
    parkPlate();
    takeOver(); clear();
    if (live()) {
      if (state().mapId!==hub) game.enterMap(hub);
      if (frame?.plateId && (place.type==='city' || place.type==='district')) return seat.freeTravel(outerCoordinates(place.arrival));
      if (!(seat.courtyardPose && districtTravel(place)))return seat.action('visit:'+place.id);
    } else {
      if (localRoom) practice.action('leaveRoom',practiceNow());
      localRoom=null;frame=null;
    }
    if (state().mapId!==hub) game.enterMap(hub);
    if(!game.placeActor({lookX:0,lookZ:place.museumGame?-1024:1024,...place.arrival},{arrival:true,destination:!live()}))return false;
    if (!live()) localPlates.visit(place,sceneTick());
    notify(place.name);
    return true;
  }
  function confirmCityArrival(){
    const request=pendingCityPlay;
    if(!request)return;
    if(request.scope!==(live()?sharedSession:localPlates)){pendingCityPlay=null;return;}
    const arrival=findPlace(request.destination)?.arrival,local=state();
    if(!arrival){pendingCityPlay=null;return;}
    if(local.mapId!==hub||local.terrainLoading||Math.hypot(local.actor.x-arrival.x,local.actor.z-arrival.z)>2)return;
    pendingCityPlay=null;
    request.record(true);
  }
  function playCityExample(id,destination,enterCabinet){
    if(!destination)return false;
    const place=activePlates()?.exampleCandidates.find(p=>p.exampleId===id);
    if(!place || !(place.exampleDestination===destination || place.exampleVisits?.some(visit=>visit.id===destination)))return false;
    if(seat.state().holdScene || seat.state().mode==='joining' || seat.state().mode==='interrupted')return false;
    const scope=live()?sharedSession:localPlates;
    const record=ok=>{
      if(ok && scope===(live()?sharedSession:localPlates)){
        if(browser.dispatchEvent){
          const receiptId=cityReceiptId(browser);
          browser.dispatchEvent(new CustomEvent('max-city-example-play',{detail:{id,destination,receiptId}}));
        }
      }
      return Boolean(ok);
    };
    if(destination==='hollow-soul-cabinet'){
      const result=enterCabinet?.();
      return result?.then?result.then(record):record(result);
    }
    function accepted(ok){
      if(ok&&scope===(live()?sharedSession:localPlates)){
        pendingCityPlay={scope,destination,record};
        confirmCityArrival();
      }
      return Boolean(ok);
    }
    const result=go({id:destination});
    return result?.then?result.then(accepted):accepted(result);
  }
  function action(command) {
    if(seat.portalState?.realm && seat.portalState.realm!=='world'){notify('Cross a hub portal to return to the open World.');return false;}
    if(seat.state().mode==='interrupted')return false;
    if (seat.state().mode==='joining' || (seat.state().mode==='local' && seat.state().connection!=='manual')) seat.leave();
    clear();takeOver();
    if (live()) {
      if (state().mapId!==mapId(frame?.app.room) && frame?.app.room==='world') game.enterMap(hub);
      return seat.action(command);
    }
    if(command==='enterRace' && game.courtyardMap?.sharedJungle){
      if(currentMapId()!==hub && !game.enterMap(hub))return false;
      return game.setRatRaceActive(true);
    }
    if(command==='leaveRoom' && state().ratRaceActive){
      if(localRoom==='rat'){
        practice.action('leaveRoom',practiceNow());
        localRoom=null;frame=null;lastNotice='';
      }
      return game.setRatRaceActive(false);
    }
    if (command==='load:crowded' || command==='load:open') {
      if (state().mapId!==hub) return false;
      destinationLoad=command.slice(5);
      notify(destinationLoad==='crowded'?'Rat Race area · Crowded · 5 Hz':'Rat Race area · Open');
      return true;
    }
    if (command==='limitBreak') {
      if (localRate()>5) return false;
      cadence.boost();
      notify('Limit Break · full player cadence for four seconds');
      return true;
    }
    const room={enterCourse:'course',enterRace:'rat',enterHouse:'house',enterCloud:'cloud'}[command];
    if (room && !localRoom && state().mapId!==hub) game.enterMap(hub);
    if (room && !localRoom) jungle?.beforeLeave();
    if (room && !localRoom) outerPose=outerCoordinates(state().actor);
    const stamp=practiceNow();
    const next=room ? practice.enter(room,stamp) : practice.action(command,stamp);
    if(command==='trade' || command==='mission')jungle?.updateHouse();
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
    const saved=snapshot.app.platePresences;
    let restoredPlates, restoredHistory,restoredReaders,environment,resumedRace,resumedSchedule;
    const bodies=new Map();
    try {
      if(snapshot.sharedPlate?.jungleSchedule!==undefined && !jungle)throw Error('Jungle schedule unavailable.');
      resumedSchedule=jungle?.read(snapshot.sharedPlate?.jungleSchedule,snapshot.sharedPlate?.registeredRace);
      if(snapshot.sharedPlate?.registeredRace!==undefined){
        if(room!=='world' || saved?.activeId || !Number.isSafeInteger(snapshot.session.tick))
          throw Error('Invalid saved race location.');
        resumedRace=game.readRegisteredRace(snapshot.sharedPlate.registeredRace,snapshot.session.tick,snapshot.sharedPlate.jungleSchedule);
        const point=outerCoordinates(resumedRace.position);
        if(point.x!==pose.x || point.y!==pose.y || point.z!==pose.z)throw Error('Changed saved race position.');
      }
      environment=resolveSceneDependencies(snapshot);
      environment?.checkMovement(game.getMovementSource());
      restoredHistory=nativeMovementHistory(snapshot.sharedPlate?.nativeRecording);
      if(snapshot.sharedPlate?.nativeRecording===undefined && [0,5,30].includes(snapshot.session.retention))
        restoredHistory.retention(snapshot.session.retention);
      if(restoredHistory.latest>snapshot.session.tick)throw Error('The native recording extends beyond this scene.');
      restoredPlates=createLocalPlates(snapshot.app);
      if(saved?.roster!==undefined){
        if(!Array.isArray(saved.roster) || saved.roster.some(row=>!row || typeof row.title!=='string' ||
          typeof row.id!=='string' || !validPlatePlay('platePlay:example/'+encodeURIComponent(row.id))))
          throw Error('Invalid saved city roster.');
        restoredPlates.setExamples(saved.roster);
      }
      const parts=environment?.parts??selectedCommunityParts;
      if(parts)restoredPlates.setCommunityParts(parts);
      const composed=environment?.compose(restoredPlates.layout);
      restoredReaders=makeReaders(snapshot.app.newsReaders);
      if (saved!==undefined) {
        const space=composed?.space??restoredPlates.layout?.space??worldSpace;
        if (saved?.version!==1 || !Array.isArray(saved.bodies)) throw Error('Invalid saved plate presences.');
        for (const entry of saved.bodies) {
          if (!Array.isArray(entry) || entry.length!==2) throw Error('Invalid saved plate entry.');
          const [id,body]=entry;
          const place=cityPlace(restoredPlates.places,id),key=presenceKey(place)??id;
          const retired=!place && typeof id==='string' && id.startsWith('example/') && validPlatePlay('platePlay:'+id);
          if ((!place&&!retired) || bodies.has(key) || !game.validPlateBody(body,place,space)) throw Error('Invalid saved plate body.');
          bodies.set(key,structuredClone(body));
        }
        if (saved.activeId!==null && (room!=='world' || !bodies.has(presenceKey(cityPlace(restoredPlates.places,saved.activeId)))))
          throw Error('Invalid active plate.');
      }
    }
    catch(error) { notify(error.message);return false; }
    leave();
    game.setArchiveVisit?.(null);
    movementHistory=restoredHistory;
    plateBodies=bodies;
    parkedView=null;
    localPlates=restoredPlates;
    savedEnvironment=environment;
    game.setSceneComposer?.(environment?.compose??null);
    news=restoredReaders;newsClock=snapshot.app.newsReaders?.clock??snapshot.session.tick;
    // A saved visitor can be heading to a Gauge compilation absent from the
    // bootstrap examples. Wait for the first complete bulletin before testing
    // whether that destination has genuinely left its berth.
    awaitingNewsRoster=Boolean(snapshot.app.newsReaders && !environment);
    newsOffset=Math.max(0,newsClock-snapshot.session.tick);
    catalogChanged();
    game.setWorldLayout(localPlates.layout,true);
    game.takeControl();
    if (state().mapId!==hub) game.enterMap(hub);
    // The wire cell can straddle the edge of a saved household. Include
    // that slab before contact recovery, just as during ordinary play.
    if(game.courtyardMap?.worldFoundation && sandbox?.localActors!==false)sandbox?.housing?.attach(game.courtyardMap);
    environment?.restoreMovement(game);
    let resumedCut=null;
    const journal=snapshot.app.journal;
    const trip=Array.isArray(journal)?journal.at(-1):null;
    if(!resumedRace && snapshot.format==='wf-plate-scene-1' && room==='world' && !saved?.activeId &&
        pose.grounded!==false && !pose.inVoid && !pose.vy && trip?.kind==='visit plate' && trip.tick===snapshot.session.tick){
      const former=retiredWingArrival(trip.data?.id);
      if(former && former.z>TERRAIN_BOUNDS.maxZ){
        const wire=outerCoordinates(former);
        const stoodHere=wire.x===outer.x && wire.y===outer.y && wire.z===outer.z;
        if(stoodHere && !restsOnSurface(state().map,{x:former.x*PLATE_SCALE,y:former.y*PLATE_SCALE,z:former.z*PLATE_SCALE})){
          resumedCut=former.cut;
          localPlates.visit(resumedCut,trip.tick);
        }
      }
    }
    // Scene coordinates use the same integer millimetres as live poses.
    // Rebuild a supporting grade inside that cell after terrain is present.
    // An authored relocation already has exact plate coordinates.
    const restored=resumedCut?.arrival??{...(resumedRace?.position??mapPose('world',outer)),grounded:outer.grounded,inVoid:outer.inVoid};
    const wire=!resumedCut && !resumedRace;
    const contact=wire && room==='world' && !saved?.activeId
      ? registeredSaveContact(state().map,restored,outer) : null;
    game.placeActor(contact??restored,{arrival:true,wireMillimetres:wire && !contact});
    resumedSchedule?.();
    resumedRace?.apply();
    snapshotSource=snapshot;
    snapshotStart=activeTick();
    outerPose=room==='world'?null:{...outer};
    destinationLoad=destinationLoads.includes(snapshot.app.load)?snapshot.app.load:'open';
    const oldTransport=snapshot.format==='wf-local-scene-1'?snapshot.session.transport:null;
    link=localLinks.includes(snapshot.app.link)?snapshot.app.link:localLinks.includes(oldTransport)?oldTransport:'local';
    requestedRate=sharedRates.includes(Number(snapshot.app.rate))?String(snapshot.app.rate):'auto';
    cadence.restore(snapshot.session.phase,snapshot.session.boostUntil-snapshot.session.tick);
    const next=practice.restore(snapshot,practiceNow());
    if (next) localFrame(next,true);
    const units=snapshot.camera?.yawUnits;
    const yaw=Number.isSafeInteger(units) ? (units%1024)*Math.PI*2/1024 :
      Number.isFinite(snapshot.cameraYaw) ? snapshot.cameraYaw%(Math.PI*2) : null;
    if (yaw!==null) game.faceActor(Math.round(Math.sin(yaw)*BASIS_SCALE)||0,Math.round(Math.cos(yaw)*BASIS_SCALE)||0,
      snapshot.camera?.lookPitch??0,snapshot.camera?.lookRoll??0);
    if (saved?.activeId && !enterPlate(saved.activeId)) return false;
    notify(resumedCut?'Resumed at the '+resumedCut.campaign+' supercut.':'Resumed '+state().map.name+' on this device.');
    return true;
  }
  function canCapture() {
    if(privateFlight)return false;
    const local=state();
    if (local.mode!=='play' || !['idle','local','error'].includes(seat.state().mode)) return false;
    return local.mapId===hub || (['rat','house','cloud'].includes(localRoom) && local.map.worldActivity===localRoom && !!outerPose);
  }
  function facingYaw(local) {
    const view=basis(local.mapId,local.arrival);
    return view ? Math.atan2(view.rightZ,-view.rightX) : Math.atan2(local.actor.lookX,local.actor.lookZ);
  }
  function openJungleDevice(storage,records){
    // Race checkpoints do not replace or duplicate the World's full
    // movement archive. Explicit World saves retain the complete history.
    jungle?.openDevice(storage,()=>capture({portable:false,raceOnly:true}),restore,practice.restoreHouse,records);
  }
  function capture({includePins=false,portable=true,asText=false,raceOnly=false}={}) {
    if (!canCapture()) return null;
    if(portable && game.archiveDependency)
      throw Error('Archive visit '+game.archiveDependency+' cannot be bundled. Return to the courtyard before saving.');
    const local=state(), prior=snapshotSource, oldSession=prior?.session;
    const room=local.mapId===hub?'world':localRoom;
    const current=practice.snapshotApp();
    const pose=room==='world'?{...outerCoordinates(local.actor),grounded:local.actor.grounded,
      inVoid:local.actor.inVoid}:activityCoordinates(local.actor);
    const elapsedTicks=elapsedSinceRestore();
    const tick=(oldSession?.tick ?? 0)+elapsedTicks;
    if (!Number.isSafeInteger(tick)) throw new Error('This scene exceeds the supported tick range.');
    rememberPlate();
    const readerState=news.snapshot();
    const bundle=portable && (sceneSources || savedEnvironment);
    const app={...prior?.app,...current,...localPlates.snapshot(),room,link,rate:requestedRate,load:destinationLoad,clock:sceneClock(elapsedTicks),
      ...(readerState?{newsReaders:readerState}:{}),
      platePresences:{version:1,activeId:activePlate?.id??null,bodies:structuredClone([...plateBodies]),
        ...(plateBodies.size||bundle?{roster:localPlates.places.filter(p=>p.exampleRow).map(p=>p.exampleRow)}:{})},
      outer:room==='world'?null:{...outerPose},
      housing:{...prior?.app.housing,...current.housing}};
    if (room==='rat') app.raceStartTick=tick-Math.round(app.elapsed*120/1000);
    const yaw=facingYaw(local);
    const yawUnits=(Math.round(yaw*1024/(Math.PI*2))+1024)%1024;
    const session={...oldSession,format:oldSession?.format ?? 'wf-plate-session-1',
      tick,actor:{...oldSession?.actor,...pose,tick},transport:sceneConditions(local.map,local.actor).transport,rate:localRate(),phase:cadence.phase,
      boostUntil:cadence.remainingBoost?tick+cadence.remainingBoost:0};
    if (cadence.remainingBoost) app.breakUntil=app.clock+cadence.remainingBoost/120;
    else app.breakUntil=0;
    // Classic receipts describe the imported prefix only; a local continuation supplies no new receipts.
    const recorderEnd=classicRecorderEnd(prior,{allowPosition:true}), recorderRoom=classicRecorderRoom(prior);
    movementHistory.expire(tick);
    const snapshot={...prior,format:prior?.format ?? 'wf-plate-scene-1',app,session,
      camera:{...prior?.camera,x:pose.x/1000,z:pose.z/1000,yawUnits,lookPitch:local.actor.lookPitch??0,lookRoll:local.actor.lookRoll??0},cameraYaw:yaw,
      sharedPlate:{...prior?.sharedPlate,nativeRecording:asText || raceOnly?undefined:movementHistory.save(),recorderThroughTick:prior?.sharedPlate?.recorderThroughTick ?? (prior?.format==='wf-local-scene-1'?oldSession.tick:null),
        ...(recorderEnd ? {recorderEnd} : {}),...(recorderRoom ? {recorderRoom} : {})}};
    const registeredRace=room==='world' && !activePlate && game.captureRegisteredRace?.();
    if(registeredRace)snapshot.sharedPlate.registeredRace=registeredRace;
    else delete snapshot.sharedPlate.registeredRace;
    const raceFile=jungle?.save();
    if(raceFile)snapshot.sharedPlate.jungleSchedule=raceFile;
    else delete snapshot.sharedPlate.jungleSchedule;
    delete snapshot.dependencyVersion;delete snapshot.dependencies;
    if(bundle){
      snapshot.dependencyVersion=1;
      snapshot.dependencies=captureSceneDependencies(app,{
        packages:savedEnvironment?.packages??sceneSources.packages(),
        parts:savedEnvironment?.parts??selectedCommunityParts,
        movement:game.getMovementSource(),gravity:game.courtyardGravity,
        pins:includePins?sceneSources?.pins?.exportSet(local.mapId):
          (savedEnvironment?.pins?.mapId===local.mapId?savedEnvironment.pins:null)
      });
    }
    return asText?movementHistory.serializeScene(snapshot):snapshot;
  }
  function nearby(actor) {
    let closest=null, best=3*29;
    for (const place of places()) {
      if(place.districtFloor)continue;
      const d=Math.hypot(actor.x-place.x,actor.y-place.y,actor.z-place.z);
      if (d<best) {best=d;closest=place;}
    }
    return closest;
  }
  function interact(place) {
    if(seat.portalState?.realm && seat.portalState.realm!=='world')return false;
    if(place.exampleDestination)return playCityExample(place.exampleId,place.exampleDestination);
    const doorway=hollowDoorways.get(place.id);
    if(doorway)return go({id:doorway});
    if(place.id==='dark-souls')return go({id:'museum-dark-souls'});
    if(place.type==='district'){notify(place.name);return true;}
    if (live() && seat.courtyardPose && sharedPlates && place.type==='city') {
      notify(place.name+' · Support '+sharedPlates.votes(place.id));
      return true;
    }
    if (live()) return seat.action('interact');
    if (place.id==='rat') {
      if (destinationLoad==='closed') {notify('Rat Race is at capacity. Open the race from World’s Fastest destinations.');return true;}
      return action(destinationLoad==='turn' && !snapshotSource?.app.cloudFocus?'enterCloud':'enterRace');
    }
    if (place.id==='house') return action('enterHouse');
    if (place.id==='peer'){
      const local=state(),model=sceneConditions(local.map,local.actor);
      notify(place.name+' · '+model.transport+' · '+model.hz+' Hz local model');
      return true;
    }
    notify(place.type==='city'?place.name+' · Support '+localPlates.votes(place.id):place.name);
    return true;
  }
  function join(name,{resume=false,manual=false}={}) {
    if ((state().mapId!==hub || localRoom) && !(resume && seat.state().mode==='interrupted')) {
      return Promise.resolve({mode:'error',message:'Return to Backup Strats to connect the courtyard sphere.'});
    }
    useDeviceWorkshop();
    return seat.join(name,resume ? undefined : outerCoordinates(state().actor),false,manual);
  }
  function leave() {
    returnFromBranch();movementHistory=nativeMovementHistory();
    useDeviceWorkshop();
    parkPlate();
    clear();seat.leave();practice.action('leaveRoom',practiceNow());
    if (localRoom || state().map.worldActivity || state().ratRaceActive) game.enterMap(hub);
    localRoom=null;frame=null;peers=[];
    snapshotSource=null;snapshotStart=activeTick();outerPose=null;
    newsOffset=newsClock;
    destinationLoad='open';link='local';requestedRate='auto';cadence.restore();
  }
  function parkedBodiesAt(actor) {
    const places=localPlates.places;
    if (!parkedView || parkedView.places!==places || parkedView.active!==activePlate) {
      const poses=[];
      for (const place of places) {
        const body=plateBodies.get(presenceKey(place));
        if (!body || place.id===activePlate?.id) continue;
        poses.push({id:'plate-body:'+place.id,kind:'parked',
          x:(Math.round(place.x*PLATE_SCALE)+body.x)/PLATE_SCALE,
          y:(Math.round(place.y*PLATE_SCALE)+body.y)/PLATE_SCALE,
          z:(Math.round(place.z*PLATE_SCALE)+body.z)/PLATE_SCALE});
      }
      parkedView={places,active:activePlate,poses};
    }
    const {poses}=parkedView;
    // At the instant of parking, the free actor occupies the very same point.
    const overlaps=p=>p.x===actor.x && p.y===actor.y && p.z===actor.z;
    return poses.some(overlaps)?poses.filter(p=>!overlaps(p)):poses;
  }
  let interior=null,interiorSource=null,interiorScope=null;
  function sceneView(local) {
    const inMatch=local.ratRaceActive && frame?.app.room==='rat';
    const exteriorHidden=local.ratRaceActive && !local.raceExteriorVisible;
    const shared=inMatch || (!local.ratRaceActive && local.mapId===mapId(frame?.app.room));
    let displayPeers=hiddenPeers.size?peers.filter(p=>!hiddenPeers.has(p.id) || (frame?.plateId && p.plateId===frame.plateId)):peers;
    if(live()&&(frame?.waitRoomId??null)!==waitRooms.state().currentId)displayPeers=[];
    if(shared && !frame.plateId && visitingSpeakers.size){
      displayPeers=displayPeers.filter(p=>visitingSpeakers.get(p.id)?.room!==frame.app.room);
      for(const event of visitingSpeakers.values())if(event.room===frame.app.room && !hiddenPeers.has(event.speaker)){
        displayPeers.push({...speechPoint(event.room,event.anchor),id:event.speaker,name:event.name,kind:'player'});
      }
    }
    if(local.map.sharedJungle && !inMatch && shared)displayPeers=displayPeers.filter(p=>p.parkedIn!=='rat');
    if (shared && frame.app.room==='course' && frame.ghost) {
      const ghost=activityPose('course',frame.ghost);
      if (ghost) displayPeers=[...displayPeers,{...ghost,id:'world:proof-ghost',ghost:true,
        name:frame.ghost.source==='personal'?'Personal ghost':'Reference ghost'}];
    }
    let base=local;
    if(inMatch)base={...local,peers:displayPeers,peerSpace,peerExits};
    else if (shared) {
      const localSphere=seat.courtyardPose && local.mapId===hub;
      const axes=live() && !localSphere && basis(local.mapId,local.arrival), pose=live() && smoothed(clock());
      const facing=axes ? {lookX:axes.rightZ,lookZ:-axes.rightX} : {};
      base={...local,actor:{...local.actor,...pose,...facing},peers:displayPeers,peerSpace,peerExits,
        hasJump:local.hasJump || (live() && !localSphere) || localRoom==='course',worldActivity:{completedGates:frame.app.gate??0,
          witness:frame.app.witness===true,turn:frame.app.turn??0,lastMove:frame.app.lastMove??'',
          ...(frame.app.room==='house'?{houseResults:houseResults(frame.app)}:{}),
          actionAge:frame.app.resolvedAction && Number.isFinite(frame.app.actionAt)?sceneClock(elapsedSinceRestore())-frame.app.actionAt:Infinity}};
    }
    const direct=shared && frame.app.room==='rat' && seat.nearby.position();
    if(direct){
      const confirmed={...speechPoint('rat',direct.remote),id:direct.id,name:direct.name,kind:'player',strawman:false};
      base={...base,actor:inMatch?base.actor:{...base.actor,...mapPose('rat',direct.local)},
        peers:[...base.peers.filter(p=>p.id!==direct.id),confirmed]};
    }
    const digital=local.mapId===hub && live() && frame?.portals?.realm && frame.portals.realm!=='world';
    const room=digital?{id:'digital/'+frame.portals.realm,name:'Digital world · central hub',anchor:{x:0,y:0,z:0}}:
      waitRooms.available() && waitRooms.state().currentRoom;
    if(room){
      const scope=waitRooms.scope();
      if(scope!==interiorScope || interior?.waitRoom.id!==room.id || interior?.waitRoom.plateSubscription?.paidThrough!==room.plateSubscription?.paidThrough ||
          interior?.waitRoom.plateSubscription?.active!==room.plateSubscription?.active || interiorSource!==local.map){
        interiorSource=local.map;interiorScope=scope;
        interior={...local.map,name:room.name,waitRoom:room,devices:[],
          worldLayout:{...local.map.worldLayout,signature:JSON.stringify([local.map.worldLayout?.signature,'wait-room',room.id,room.plateSubscription?.active??false])}};
      }else if(!digital && interior.waitRoom!==room)interior={...interior,waitRoom:room};
      return {...base,map:interior,devices:interior.devices,nearDeviceId:null,arcadeRide:null,
        markers:[],peers:shared?displayPeers:[],housing:null,mobilePlates:null};
    }
    // Match actors come from the admitted race roster. The resident World
    // population and parked plate bodies belong to the exterior layer.
    // Attach local replay bodies only after the confirmed population has
    // been counted. Displaying a recorded runner never fills a human seat.
    function withField(scene){
      if(!jungle || live())return scene;
      if(local.mapId===hub && jungle.countdown!=null && jungle.active()){
        const ticket=jungle.ticket;
        if(ticket?.phase==='reserved' && ticket.destination==='rat-002' && (ticket.kind==='spectator'||ticket.kind==='advance'))
          scene={...scene,peaksReservation:ticket};
      }
      if(!local.ratRaceActive && jungle.peaksStart==null)return scene;
      const balls=jungle.actors(local);
      return balls.length?{...scene,peers:[...(scene.peers??[]),...balls]}:scene;
    }
    if(exteriorHidden)return withField({...base,housing:null,mobilePlates:null,markers:[]});
    if (local.mode==='play' && local.mapId===hub && !live() && plateBodies.size) {
      const parked=parkedBodiesAt(base.actor);
      if (parked.length) base={...base,peers:base.peers?.length?[...base.peers,...parked]:parked};
    }
    if(sandbox && base.map.cabinetExhibit?.device==='hollow-soul'){
      const sample=live() && frame?.population;
      const extra=sample && seat.state().connection==='connected'?Math.min(120,Math.floor((clock()-populationReceived)*PLATE_HZ/1000)):0;
      const population=sandbox.populationForFrame(sample,sample?.tick+extra);
      return {...base,peers:[...(base.peers??[]),...population.exhibitVisitors(base.map.cabinetExhibit)]};
    }
    if(sandbox && (sandbox.localActors!==false || live()) && base.mapId===hub){
      let housing;
      const localScene=!live() && seat.state().mode!=='interrupted' && !seat.state().holdScene;
      if(localScene){
        sandbox.mobile.attach(base.map);
        sandbox.housing?.attach(base.map);
        housing=sandbox.housing?.view();
      }
      const sample=!localScene && frame?.population;
      const sinceReceipt=live() && seat.state().connection==='connected'?Math.min(120,Math.floor((clock()-populationReceived)*PLATE_HZ/1000)):0;
      const population=sandbox.populationForFrame(sample,sample?.tick+sinceReceipt);
      population.setNewsReaders?.(localScene?news.readers():readSharedNews());
      population.setResidents?.(housing?.residents??[]);
      const visible=base.peers??[];
      // Hiding a player changes the view. Their admitted seat still occupies
      // its sandbox slot and displaces the corresponding local approximation.
      const confirmed=shared?peers:visible;
      const approximations=population.view(base.map,base.actor,confirmed);
      // Region centroids can sit in empty space. Only occupied positions
      // represent residents. Keep actual markers and player pins distinct.
      base={...base,peers:[...visible,...approximations,...population.distant(base.actor)],markers:base.markers??[],
        ...(localScene?{housing,mobilePlates:sandbox.mobile.bodies}:{})};
    }
    return withField(base);
  }
  function view(local){
    let scene=sceneView(local);
    if(playerName && scene.mode==='play' && !savedEnvironment && !scene.bonus && !scene.map.tagPad)
      scene={...scene,actor:{...scene.actor,name:playerName}};
    if(!strawmanRoom.active)return scene;
    const interiorId=scene.map?.waitRoom?.id??activePlate?.id;
    const scope=interiorId?scene.mapId+'/'+interiorId:scene.mapId;
    return strawmanRoom.view(scene,scope);
  }
  function scopePeers(scene,eye){
    if(scene.mapId!==hub || scene.map?.waitRoom || !sandbox || (!live() && sandbox.localActors===false) || (scene.ratRaceActive && !scene.raceExteriorVisible))return scene.peers;
    return sandbox.visiblePopulation?.scoped?.(eye,scene.peers)??scene.peers;
  }
  return {portalCommand:seat.portalCommand,get portalState(){return seat.portalState;},travelUnavailable,
    newsReaders:()=>localPlateMode()&&!seat.state().holdScene?news.readers():readSharedNews(),
    speak,chatLog:()=>transcript.log(chatScope()),chatVersion:()=>chatScope()+'/'+transcript.version(),
    setPlayerName,get playerName(){return playerName;},
    recorder,rehearsals,join,leave,waitRooms,disconnect:seat.leave,continueLocally:seat.continueLocally,restore,capture,canCapture,live,input,analog,clear,tick,drives,go,action,interact,nearby,takeOver,view,
    configureLocalConnection,strawmanRoom,scopePeers,jungle,openJungleDevice,
    get jungleStart(){return !waitRooms.state().currentId?seat.jungleStart:null;},
    get localConnection(){
      const local=state();
      return {link,rate:requestedRate,load:destinationLoad,...sceneConditions(local.map,local.actor)};
    },
    get sharedPlateId(){return live()?frame?.plateId??null:null;},
    get canPlaySharedPlate(){return live() && seat.supportsPlatePlay && canEditPlaces();},
    playSharedPlate(id){return live() && seat.supportsPlatePlay && canEditPlaces() && sharedPlates.places.some(p=>(p.type==='city'||p.exampleId) && p.id===id) && seat.action('platePlay:'+id);},
    leaveSharedPlate(){return live() && Boolean(frame?.plateId) && seat.action('plateLeave');},
    get visibilityPeers(){return peers.filter(p=>p.kind==='player').map(p=>({id:p.id,name:p.name,hidden:hiddenPeers.has(p.id),forced:Boolean(frame?.plateId && p.plateId===frame.plateId)}));},
    setPeerHidden(id,hidden){if(hidden)hiddenPeers.add(id);else hiddenPeers.delete(id);},
    enterPlate,leavePlate,deletePlate,hasPlate:id=>localPlateMode() && plateBodies.has(presenceKey(cityPlace(localPlates.places,id))??id),
    get activePlateId(){return activePlate?.id??null;},
    reviveVisit:seat.reviveVisit,spectate:seat.spectate,get canSpectate(){return seat.canPark && (!live() || state().mapId===hub);},
    localRaceSample(includeEmpty=false){
      const local=state();
      if(!live() && !localRoom && local.mode==='play' && local.map.worldFoundation &&
          (includeEmpty || (local.ratRaceActive && local.race)) && !waitRooms.state().currentRoom){
        const course=local.map.sharedJungle;
        const [sx,sy,sz]=course.lineup.start;
        const start=outerCoordinates({x:sx,y:sy,z:sz});
        const [x,y,z]=course.exit;
        const landmarks={start,finish:outerCoordinates({x,y,z}),gates:course.checkpoints.map(outerCoordinates)};
        const racers=[];
        if(local.ratRaceActive && local.race){
          racers.push({...outerCoordinates(local.actor),id:'device-player',name:playerName||seat.state().name||'Local player',
            band:'front',rank:1,gate:local.race.gateIndex,sampledTick:local.tick});
          if(jungle?.reservedOrRacing)for(const p of jungle.actors(local)){
            const rank=racers.length+1;
            racers.push({...outerCoordinates(p),id:p.id,name:'',rank,gate:p.gate??0,sampledTick:local.tick,
              band:rank<=25?'front':rank<=50?'middle':'back'});
          }
        }
        return {registered:true,landmarks,racers};
      }
      if(live() || local.mode!=='play' || localRoom!=='rat' || local.map.worldActivity!=='rat' || frame?.app.matchKind!=='regular')return null;
      return {...activityCoordinates(local.actor),id:'device-player',name:playerName||seat.state().name||'Local player',
        band:'front',rank:1,gate:frame.app.gate,sampledTick:local.tick};
    },
    status:seat.state, networkPressure:seat.networkPressure, captureTurnWire,admitTurnWire,forecastPeers,
    peerPredictions:authorityPredictions,
    audit:seat.audit, peerSession:seat.nearby, get courtyardPose(){return seat.courtyardPose;},
    beginGlobRun:seat.beginGlobRun,completeGlobRun:seat.completeGlobRun,globEconomy:seat.globEconomy,creatorCurrency:seat.creatorCurrency,axiomGauge:seat.axiomGauge,collectGlobSet:seat.collectGlobSet,workRecord:seat.workRecord,
    get savedEnvironment(){return Boolean(savedEnvironment);},useDeviceWorkshop,
    setCityExamples,setCommunityParts,playCityExample,restoreCityExample,canRestoreCityExample,cityArchive,get places(){return places();},
    get exampleCandidates(){return activePlates()?.exampleCandidates??[];},get plateScope(){return live()?sharedSession:localPlates;},
    canEditPlaces,addPlace,supportPlace,reachableCity,steerCity,moveMuseumPlate,nearbyMuseum,pushFacingMuseum,placeSupport:id=>activePlates()?.votes(id),
    get frame(){return frame;}, get peerCount(){return peers.filter(p=>p.kind==='player').length;},
    get summary(){
      const activity=activitySummary(frame);
      if (live()) return activity;
      const rate=localRate();
      if (rate>5) return activity;
      return [activity,localRoom==='cloud'?(frame?.app.witness?'Outside':'Inside'):(destinationLoad==='crowded'?'Crowded':'Rat Race area'),
        rate+' Hz shared',cadence.remainingBoost?'Limit Break · '+Math.ceil(cadence.remainingBoost/120)+' s':''].filter(Boolean).join(' · ');
    },
    get actions(){
      const actions=activityActions(frame,{local:!live(),load:destinationLoad,rate:localRate()});
      if(!state().ratRaceActive)return actions;
      return actions.map(option=>['enterRace','leaveRoom'].includes(option[1])?
        ['Disconnect from Rat Race','leaveRoom']:option);
    }};
}
