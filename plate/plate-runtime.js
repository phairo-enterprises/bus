import {surveyWindow} from './rat-course/survey-window.js';
import {createMovementQueue} from './movement-queue.js';
import {readBotBody,writeBotBody} from './attract-bot-state.js';
import {acceptsJungleCheckpoint} from './jungle-lineup.js';
import {TUTORIAL_ID} from './tutorial-rooms.js';
import {PLATE_DEVICES} from './plate-devices.js';
export {PLATE_DEVICES} from './plate-devices.js';
import {createDrivingAvatars} from './driving-avatars.js';
import {createPlayTurnClock} from './play-turn-clock.js';
import {turnChoices,turnPlateInput,reactionChoice,recordingPresses} from './strawman-turn.js';
import { PLATE_HZ, PLATE_SCALE, BASIS_SCALE, usesWorldDrive, continuousWorldDrive, retiredRunner, MOVEMENT_COMPONENTS, compileMovement, spawnPlateBody, initializePlateBody, stepPlateBody, teleportBody, resetPlateMotion, setPlateClutchForced, bodyInVoid, restsOnSurface, wireSlopeContact, canAdmitDirection } from './plate-movement.js?v=void-20261202-1';
import {recordedRunner} from './archived-runner.js';
import { PLATE_UNITS_PER_METRE } from './plate-fields.js?v=void-20261202-1';
import {stepFurnitureCarrier} from './furniture-movement.js';
import {court, courtPlate, sharedGameStart, deviceSolid} from './arcade-court.js?v=void-20261202-1';
import {stationApproach,stationSeat,rideDuration} from './arcade-district.js';
import {worldToPlate} from './world-coordinates.js';
import {WAIT_ROOM_REACH_MM} from './wait-rooms.js';
import {createCourtyardStream} from './courtyard-stream.js';
import {mountRestoreDeck,restoreDeck} from './city-example-restore.js';
import {platesAtFixed,plateFloorAtFixed,solidsInBounds} from './tectonic-plates.js?v=void-20261202-1';
import {workshopVerticalSpan} from './workshop-contacts.js';
import {nookMouthAt} from './nook-ride.js';
import {worldSpace,WORLD_PLACES} from './world-landmarks.js?v=void-20261202-1';
import {globTimeClass,startGravyRun} from './gravy-run.js';
import {validExtraJumps,airJumpBudget,ownsMovePickup,collectMovePickup} from './zero-jumps.js';
import {ZERO_CAST,readZeroCast,padDestination,tangyFlight,createStoryMovement} from './zero-cast.js';
import {createStoryEquipment} from './zero-equipment.js';
import {createJungleMonkey} from './jungle-monkey.js';
import {stepSpyWeb,webView,catchSpySurface} from './spicy-web.js';
import {eyeHeading,turnEye,startEyeManeuver,stepEyeManeuver} from './avatar-eye.js';
import {createBonusPlay,playableBonusChapter} from './bonus-play.js';
import {bonusRoute} from './bonus-route.js';
import {bonusEntrance} from './bonus-gallery.js';
import {copyScenarioRequirement,checkScenarioCopy} from './copy-scenario-admission.js';
export { MOVEMENT_COMPONENTS };

const hubId = 'backup-strats';
const spectatorCampaigns = new Set(['World’s Fastest', "World's Fastest", 'Dev Spiral', 'Subgame Zero', 'Subgame Zero Bonus']);
const sharedActivities = new Set(['rat', 'house', 'cloud']);
function usesPressureTurns(map) {
  return sharedActivities.has(map.worldActivity) || !spectatorCampaigns.has(map.campaign);
}
const deviceById = new Map(PLATE_DEVICES.map(device => [device.id,device]));
const cabinetSolids=PLATE_DEVICES.flatMap(device=>{
  const shell=deviceSolid(device);
  if(device.form==='cockpit')return [shell,{x:device.x,z:device.z+62,halfWidth:18,halfDepth:5,top:device.y-39}];
  if(device.form==='propeller')return [shell,...[-31,31].map(dx=>({x:device.x+57+dx,
    z:device.z-13,halfWidth:3,halfDepth:3,top:device.y-206}))];
  return [shell];
});
function courtyard(layout, gravityEnabled) {
  const space=layout?.space ?? worldSpace;
  const minX=space.minX ?? 0;
  return {
    id:hubId, name:'Backup Strats', campaign:'World’s Fastest',
    description:'The Backup Strats arcade on the tectonic plate.',
    platforms:space.plates?.map(plate=>[plate.minX,plate.floor,plate.maxX-plate.minX]) ??
      [[minX,court.floor,space.width-minX]], spawn:[sharedGameStart.x,sharedGameStart.y], exit:null, next:null,
    worldLayout:layout, devices:layout?.workshopDevices?.length ? [...PLATE_DEVICES,...layout.workshopDevices] : PLATE_DEVICES, space:{...space,gravityFluid:gravityEnabled ? {bottom:court.floor,traction:BASIS_SCALE} : null,spawnZ:sharedGameStart.z,solids:[...cabinetSolids,...space.solids]}
  };
}
export {courtyard as createCourtyardMap};
const inputNames = new Set(['left','right','forward','backward','jump','dive','teleport','dash','clutch','crawl','shoot','switchMode']);
const cleanInput = () => ({left:false,right:false,forward:false,backward:false,jump:false,dive:false,teleport:false,dash:false,clutch:false,crawl:false});
const noOp = () => {};
const gravyPlan = compileMovement(MOVEMENT_COMPONENTS.gravy);
const storyMovement = createStoryMovement(gravyPlan);
const jumpOnly = Object.freeze({groundJump:true});
// The earned five-second Monkey Ball burst keeps its original fixed values.
const monkeyBurstPlan=compileMovement({id:'monkey-burst',name:'Monkey Ball',
  script:[['stride',66],['leap',106],['gravity',3],['blink',96]]});
const worldFlightSource={id:'world-flight',name:'World flight',script:[['stride',80],['lift',80]]};
const worldFlightPlan=compileMovement(worldFlightSource);
const sources = new WeakMap([[gravyPlan,'gravy'],[worldFlightPlan,worldFlightSource]]);
function plateMovementPlan(source) {
  const preset=typeof source==='string';
  const component=preset && Object.hasOwn(MOVEMENT_COMPONENTS,source) ? MOVEMENT_COMPONENTS[source] : source;
  if(component===MOVEMENT_COMPONENTS.gravy)return gravyPlan;
  const plan=compileMovement(component);
  sources.set(plan,preset ? source : structuredClone(component));
  return plan;
}
const abilityNames = Object.freeze({groundJump:'Ground jump',airJump:'Air jump',groundDash:'Ground dash',airDash:'Air dash'});
const courtyardGravy = Object.freeze({groundJump:true,airJump:true,groundDash:true,airDash:true});
export function readStoryAbilities(file) {
  const skills=Object.fromEntries(Object.keys(abilityNames).map(key => [
    key, file?.abilities?.[key] === true || (key === 'groundDash' && !file?.abilities && file?.hasDash === true)
  ]));
  const bits=file?.abilities?.extraJumps;
  if(bits && validExtraJumps(bits))skills.extraJumps=bits;
  return skills;
}

// Core state is independent of browser frames. A paused tab discards wall time,
// and a manual driver can advance the identical simulation with step(ticks).
export function createPlateGame(canvas, options={}) {
  const {maps=[], onChange=noOp, onDevice=noOp, onExit=noOp, onSecret=noOp} = options;
  let baseWorldLayout=null,deferredPose=null,waitingForTerrain=false,gravityEnabled=true;
  let courtyardRevision=0,citySeries={};
  let stream=null;
  let chatSlab=null,archiveDeck=null,sceneComposer=null;
  let archiveSource=null,registeredWidth;
  const composeLayout=layout=>(sceneComposer??options.composeWorldLayout)?.(layout)??layout;
  function courtyardMap(layout) {
    const prepared=composeLayout(layout);
    const composed=archiveDeck && !archiveSource?mountRestoreDeck(prepared??{places:WORLD_PLACES,space:worldSpace,signature:'courtyard'},archiveDeck):prepared;
    const loaded=stream?stream.layout(composed??{places:WORLD_PLACES,space:worldSpace,signature:'courtyard'},courtyardRevision):composed;
    // Only a reader receipt or a terrain admission can keep this identity.
    // Changed workshop attachments, restored decks and rooms need full indexing.
    if(stream && !chatSlab && !archiveDeck && !loaded.workshopParts?.length && !loaded.space.paving){
      loaded.space.courtyardResidency.citySeries=citySeries;
    }
    const space=loaded?.space??worldSpace;
    const layoutWithChat=chatSlab?{...loaded,space:{...space,plates:[chatSlab,...space.plates]}}:loaded;
    const court=courtyard(layoutWithChat,gravityEnabled);
    const world=options.sharedJungleGround?.(court)??court;
    // An outgoing compilation belongs to the original composed layout.
    // Its source slabs need no collision or draw entry on the new terrain.
    archiveSource=world.worldFoundation===true ? prepared??{places:WORLD_PLACES,space:worldSpace} : null;
    if(!archiveSource)return world;
    registeredWidth=world.space.width;
    if(!archiveDeck)return world;
    // Mount only the requested visit after registration, in both the
    // resident collision space and its displayed exterior.
    const worldLayout=mountRestoreDeck({...world.worldLayout,space:world.jungleGround.exterior},archiveDeck);
    const mounted=mountRestoreDeck({space:world.space},archiveDeck);
    return {...world,worldLayout,space:mounted.space,jungleGround:{...world.jungleGround,exterior:worldLayout.space},
      platforms:mounted.space.plates.map(p=>[p.minX,p.floor,p.maxX-p.minX])};
  }
  // Ask the registration for the ground before installing the legacy tile
  // catalog. The original foundation is resident and has its own supports.
  let hub=options.sharedJungleGround?courtyardMap(null):null;
  if(hub?.worldFoundation!==true && (options.readTerrainTile || (typeof window!=='undefined' && typeof fetch==='function'))){
    stream=createCourtyardStream(()=>setWorldLayout(baseWorldLayout,true,null,true,true),options.readTerrainTile);
  }
  if(!hub || stream)hub=courtyardMap(null);
  let globRun=null,globClass=null;
  const equipment=createStoryEquipment();
  const catalog = new Map([[hubId,hub], ...maps.filter(m=>m.id!==hubId).map(m=>[m.id,m])]);
  const scale = PLATE_SCALE;
  if(hub.sharedJungle)catalog.set(hub.sharedJungle.id,hub.sharedJungle);
  let map=hub, actor=spawnPlateBody(...hub.spawn,hub),bonus=null;
  // The phase owns the rules and presentation. Both phases use the same World
  // and its resident ground, including terrain arrivals and workshop edits.
  let ratRaceActive=false,raceExteriorVisible=true;
  const raceScene=()=>ratRaceActive?hub.sharedJungle:map;
  const driving=createDrivingAvatars(options.drivingPreferences);
  let loadingMap=null,failedMap=null;
  const controller='play';
  // Origin is provenance, not a second controllable character or a web ability.
  const character=Object.freeze({id:'gravy',name:ZERO_CAST.gravy.name,origin:ZERO_CAST.spicy.name});
  let actorName=character.name, tick=0, mapTick=0, atlasVisit=null;
  let admitLocalStep=options.admitLocalStep, movementTick=0;
  let movementSample=null, prepareMovement=null, parkedMovement=null, steppingBranch=false, runningBranch=false;
  // Registered Worlds supply the actual cabin positions. A legacy scene
  // still uses the original device list and its existing selector behavior.
  function registeredDevices(){return hub.worldFoundation===true?hub.devices:PLATE_DEVICES;}
  function findDevice(id){
    return hub.worldFoundation===true?hub.devices.find(device=>device.id===id):deviceById.get(id);
  }
  let selected=findDevice('subgame-0')??registeredDevices()[0];
  let boarded=null,seatTicks=0;
  function positionAtSeat() {
    const p=stationSeat(boarded,seatTicks);
    actor.x=p.x*scale;actor.y=p.y*scale;actor.z=p.z*scale;
    actor.vx=actor.vy=actor.vz=0;actor.grounded=true;actor.inVoid=false;
  }
  function leaveSeat(){
    if(!boarded)return;
    const p=stationApproach(boarded);
    actor.x=p.x*scale;actor.z=p.z*scale;actor.y=boarded.y*scale;
    boarded=null;seatTicks=0;resetPlateMotion(actor);actor.grounded=true;
    actor.vx=actor.vy=actor.vz=0;actor.inVoid=false;clearInput();
  }
  let movement=gravyPlan, parked=null, worldFlight=false;
  let beforeDeparture=noOp, attachedPlace=()=>null, departurePose=null;
  let foundationPlace=null, foundationSpace=null, foundation=null;
  let cast=readZeroCast(null,readStoryAbilities),carryingTag=false,claimableRun=false;
  let abilities=readStoryAbilities(), unlocked=false, active=false, paused=false, frame=null;
  const playClock=createPlayTurnClock(PLATE_HZ);
  let draft={choice:'continue',ability:'input',reaction:'continue',landing:'continue',size:500,automatic:true};
  let priorRaceMove=null;
  function discardRaceEdits(){
    if(priorRaceMove)Object.assign(draft,priorRaceMove);
    priorRaceMove=null;
  }
  let turnOutcome={contact:false,landing:false};
  let predictionRevision=0, playbackScript=null, appliedScript=null;
  let lastTravel={x:0,z:0,stick:null};
  let warpSequence=0, warpDistance=0, lastWarpWasRecall=false;
  const held=cleanInput();
  let edges=cleanInput(), stick=null, turnStick=null, notice='', finishReported=false;
  let dashDirection=null,admittedChord=null;
  // Only new presses build pressure. A second opposed tap clears a short
  // run, up to five for a longer backlog. Directions on separate axes combine.
  const directions=createMovementQueue(count=>Math.min(5,count));
  function manualDrive(){
    return !boarded && !worldFlight && movement===gravyPlan && usesWorldDrive(currentMovement(),map) &&
      driving.manual && !options.externalDriver?.(map);
  }
  // Tutorial Gravy admits short taps through the existing queue, including
  // after Apply. A lesson still uses its own plate rules, never World drive.
  function queueDirections(){
    return manualDrive() || (map.engineTutorial && movement.id==='gravy' && movement.gears &&
      !boarded && !worldFlight && driving.manual && !options.externalDriver?.(map));
  }
  function clearDirections(){directions.clear();admittedChord=null;}
  let race=null,localJungle=null,ticketRace=null;
  const monkey=createJungleMonkey(options.monkeyUnlocked===true,options.onMonkeyUnlock);
  const bestTimes=options.raceRecords??new Map();
  let limitX=2200*scale;
  const getFrame = options.requestFrame ?? globalThis.requestAnimationFrame?.bind(globalThis);
  const cancelFrame = options.cancelFrame ?? globalThis.cancelAnimationFrame?.bind(globalThis);
  let revision=0, arrival=0;
  const clearInput = () => {
    if(raceScene().campaign==='Rat Race')predictionRevision++;
    clearDirections();
    for(const action of inputNames)held[action]=false;
    edges=cleanInput();stick=null;turnStick=null;dashDirection=null;
    if(playClock.state?.pendingPresses)playClock.state.pendingPresses.length=0;
  };

  function closestDevice(requestedId) {
    if (map.id !== hubId) return null;
    let best = null, distanceSquared = (69*scale)**2;
    for (const device of map.devices) {
      if (requestedId && device.id!==requestedId) continue;
      const dx=actor.x-device.x*scale, dz=actor.z-device.z*scale;
      const d2=dx*dx+dz*dz;
      if (d2 < distanceSquared && Math.abs(actor.y-device.y*scale) <= 58*scale) {
        distanceSquared=d2; best=device;
      }
    }
    return best;
  }
  function currentSecret() {
    if (unlocked || !map.secret) return null;
    return {x:map.secret[0],y:map.secret[1]};
  }
  function currentSweeper() {
    const hazard=map.sweeper;
    if (!hazard) return null;
    const period=Math.max(2,hazard.periodTicks||180), phase=mapTick%period;
    const phase2=Math.min(phase,period-phase)*2;
    const axis=(from,to)=>from+Math.trunc((to-from)*phase2/period);
    return {x:axis(hazard.from[0],hazard.to[0]),y:axis(hazard.from[1],hazard.to[1])};
  }
  function currentPickup() {
    const item=map.pickup;
    return item && Object.hasOwn(abilityNames,item.kind) && !ownsMovePickup(abilities,item) ? item : null;
  }
  function nearbyPassage() {
    return map.passages?.find(p => near(p.x,p.y,23,24)) ?? null;
  }
  function storyCast() {return structuredClone(cast);}
  function saveCast(){options.onStoryCast?.(map.id,storyCast(),{...abilities});}
  function tagPosition(which='entry'){
    if(which==='recruit' && !map.recruit)return null;
    const key=which==='entry'?map.id:map.id+'-recruit';
    return cast.moved[key]??(which==='entry'?map.tagPad:map.recruit.position);
  }
  function storyPad(){
    if(!map.tagPad || !actor.grounded)return null;
    if(carryingTag)return {kind:'drop',label:'Place Tag Pad'};
    for(const which of ['entry','recruit']){
      const pt=tagPosition(which);
      if(pt && near(pt[0],pt[1],19,5,pt[2]??0))return {kind:'tag',which,label:'Tag Pad'};
    }
    const index=map.telepads.findIndex(p=>near(...p.position,12,6));
    if(index===-1)return null;
    return {kind:'teleport',index,label:'Teleport Pad '+map.telepads[index].group};
  }
  function storyContact(){
    if(!map.tagPad)return;
    const member=map.recruit;
    if(member && !Object.hasOwn(cast.members,member.id) && near(...member.position,18,24)){
      cast.members[member.id]=readStoryAbilities();
      notice=member.id==='janky'?'Janky Jai joined the party in slot 5':ZERO_CAST[member.id].name+' joined the party';saveCast();
    }
    const pad=storyPad();
    if(pad?.kind!=='teleport')return;
    const bit=1<<pad.index, mask=cast.pads[map.id]??0;
    if(mask & bit)return;
    cast.pads[map.id]=mask|bit;notice=pad.label+' activated';saveCast();
  }
  function tagMember(id){
    if(storyPad()?.kind!=='tag' || !Object.hasOwn(cast.members,id))return false;
    if(id!==cast.active){
      cast.active=id;abilities=cast.members[id];claimableRun=false;globClass=null;
      setPlateClutchForced(actor,false);
      actor.web=null;actor.webJump=false;
      resetPlateMotion(actor);actor.glideReserve=0;actor.diceyDiving=false;actor.airJumpSpent=false;actor.airJumpsUsed=0;actor.airDashSpent=false;
      clearInput();notice=ZERO_CAST[id].name+' at the Tag Pad';saveCast();emit();
    }
    return true;
  }
  function moveTag(){
    if(!actor.grounded || !['tag','drop'].includes(storyPad()?.kind))return false;
    if(carryingTag){
      const position=[Math.round(actor.x/scale),Math.round(actor.y/scale),Math.round(actor.z/scale)];
      if(!map.depthCourse && !map.platforms.some(([x,y,w])=>y===position[1] && position[0]>=x && position[0]<=x+w))return false;
      cast.moved[carryingTag==='entry'?map.id:map.id+'-recruit']=position;carryingTag=false;saveCast();
    }else carryingTag=storyPad().which;
    notice=carryingTag?'Tag Pad picked up':'Tag Pad placed';emit();return true;
  }
  function useStoryPad(pad){
    if(pad.kind==='tag'){options.onTagPad?.(Object.keys(cast.members),cast.active);return true;}
    if(pad.kind==='drop')return moveTag();
    const destination=padDestination(map,cast.pads[map.id]??0,pad.index);
    if(destination<0){notice='Find the matching '+pad.label;emit();return true;}
    claimableRun=false;
    const [x,y]=map.telepads[destination].position;
    placeActor({x,y,z:0},{arrival:true});notice=pad.label;emit();return true;
  }
  function setRatRaceActive(enabled){
    if(typeof enabled!=='boolean' || !hub.sharedJungle || map!==hub || controller!=='play' ||
        loadingMap || boarded || parkedMovement)return false;
    if(enabled===ratRaceActive)return true;
    switchRacePhase(enabled);
    prepareRace();
    // A free walk can join at any position. Only a standing start on the
    // registered race spawn can share a best time with the cabinet launch.
    if(enabled && race){
      const course=hub.sharedJungle;
      const start=spawnPlateBody(...course.spawn,course);
      if(worldFlight || actor.x!==start.x || actor.y!==start.y || actor.z!==start.z ||
          actor.vx || actor.vy || actor.vz)race.ranked=false;
    }
    emit();
    return true;
  }
  function switchRacePhase(enabled){
    // The race owns admission, gates and visibility. The player keeps the
    // equipped component and every in-flight gear register on the same body.
    ratRaceActive=enabled;
    finishReported=false;
    monkey.reset();
    lastTravel={x:0,z:0,stick:null};
    discardRaceEdits();
    playClock.reset();
    predictionRevision++;
  }
  function setRaceExteriorVisible(visible){
    if(!ratRaceActive || typeof visible!=='boolean')return false;
    if(raceExteriorVisible!==visible){raceExteriorVisible=visible;emit();}
    return true;
  }
  function prepareRace() {
    const map=raceScene();
    race=null;
    if(ticketRace && map===hub.sharedJungle && localJungle?.active() &&
        localJungle.racingId===ticketRace.ticket){
      race=ticketRace;
      return;
    }
    if (!map.componentRoute && map.campaign!=='Dev Spiral' && map.campaign!=='Rat Race') return;
    // Restarting a body on Peaks cannot restart a running match.
    if(localJungle?.peaksResult)return;
    race={start:localJungle?.peaksStart??tick,ranked:controller==='play' && movement===gravyPlan,gateIndex:0,coins:0,found:new Set()};
    if(map.componentRoute){
      race.ranked=controller==='play';
      race.components=new Set([map.componentRoute.start]);race.switchAt=tick;
    }
  }
  function raceKey(){
    const course=raceScene();
    return course.componentRoute ? course.id+'/'+movement.id : course.raceRecordId??course.id;
  }
  function captureRegisteredRace(){
    if(map!==hub)return null;
    const scheduled=localJungle?.reservedOrRacing;
    const detached=!ratRaceActive && scheduled;
    const running=detached?ticketRace:race;
    // Rebooking after a finish or forfeit starts with the current body.
    // The new attempt begins only after the next start signal.
    if(!scheduled && (!ratRaceActive || !running || finishReported))return null;
    // Keep the actual component's admitted motion, including pending gear
    // blends. The live keyboard and unadmitted stick remain outside the save.
    const body=readBotBody(writeBotBody(actor),movement,map,true);
    return {version:1,course:hub.sharedJungle.raceRecordId,position:[actor.x,actor.y,actor.z],
      ...(detached?{connected:false}:{}),
      ...(body?{body:structuredClone(writeBotBody(body))}:{}),
      ...(running?.ticket?{ticket:running.ticket}:{}),
      ...(running?.ticket && localJungle?.pickups?{pickups:localJungle.pickups()}:{}),
      elapsedTicks:running?tick-running.start:0,gateIndex:running?.gateIndex??0,found:[...(running?.found??[])],
      exterior:raceExteriorVisible,movement:structuredClone(sources.get(movement)),
      freeMovement:structuredClone(sources.get(movement))};
  }
  // Decode completely before leaving the active scene. A local checkpoint
  // can retain an attempted run but cannot supply a ranked finish.
  function readRegisteredRace(saved,clock,schedule){
    const course=hub.sharedJungle;
    if(!course || saved?.version!==1 || !acceptsJungleCheckpoint(course,saved.course) ||
        !Array.isArray(saved.position) || saved.position.length!==3 ||
        !Array.from(saved.position).every(Number.isSafeInteger) || typeof saved.exterior!=='boolean' ||
        !Number.isSafeInteger(saved.elapsedTicks) || saved.elapsedTicks<0 || saved.elapsedTicks>clock ||
        !Number.isSafeInteger(saved.gateIndex) || saved.gateIndex<0 || saved.gateIndex>course.checkpoints.length ||
        !Array.isArray(saved.found) || saved.found.length>course.coins.length)throw Error('Invalid saved race.');
    const {gateIndex,elapsedTicks,exterior}=saved,found=new Set(),connected=saved.connected!==false;
    if(saved.connected!==undefined && typeof saved.connected!=='boolean')throw Error('Invalid race phase.');
    if(saved.ticket!==undefined && (!Number.isSafeInteger(saved.ticket) || saved.ticket<=0))
      throw Error('Invalid saved race ticket.');
    if(saved.ticket!==undefined && !elapsedTicks && (saved.found.length || gateIndex))
      throw Error('Invalid saved start signal.');
    // Old checkpoints know only the personal indices. Their replay can reserve
    // that prefix at zero, never add a pickup or move one ahead of the clock.
    if(saved.pickups!==undefined){
      if(!saved.ticket || !Array.isArray(saved.pickups) || saved.pickups.length!==saved.found.length)
        throw Error('Invalid saved pickup history.');
      let previous=0;
      for(const [i,pair] of saved.pickups.entries()){
        if(!Array.isArray(pair) || pair.length!==2 || pair[1]!==saved.found[i] ||
            !Number.isSafeInteger(pair[0]) || pair[0]<previous || pair[0]>elapsedTicks)
          throw Error('Invalid saved pickup history.');
        previous=pair[0];
      }
    }
    // A running ticket's schedule already debited the fee. Only the found
    // indices describe this run's earnings, including in older checkpoints.
    let opening=0;
    if(saved.ticket!==undefined && schedule!==undefined){
      const entry=schedule.ticket;
      if(entry?.id!==saved.ticket || entry.kind!=='race' || entry.phase!=='racing' ||
          !Number.isSafeInteger(schedule.globs) || schedule.globs<0)throw Error('Invalid saved race wallet.');
      opening=schedule.globs;
    }
    let coins=0;
    for(const i of saved.found){
      if(!Number.isSafeInteger(i) || i<0 || i>=course.coins.length || found.has(i))throw Error('Invalid saved pickup.');
      found.add(i);
      coins+=course.coins[i].value;
    }
    if(!Number.isSafeInteger(opening+coins))throw Error('Invalid saved race wallet.');
    for(let i=0;i<gateIndex;i++)if(opening+coins<course.checkpoints[i].requiredCoins)throw Error('Invalid saved gate.');
    // Check the body against the program that actually produced the file.
    // A parked free kit wins over the historical automatic race selection.
    const archived=retiredRunner(saved.movement);
    const plan=archived?recordedRunner:plateMovementPlan(saved.movement);
    const free=retiredRunner(saved.freeMovement)||(archived&&saved.freeMovement==null)
      ?gravyPlan:plateMovementPlan(saved.freeMovement);
    const [x,y,z]=saved.position;
    let body;
    if(saved.body!==undefined){
      body=readBotBody(saved.body,plan,hub,true);
      if(!body || body.x!==x || body.y!==y || body.z!==z ||
          body.dashTicks<0 || body.dashTicks>12 || body.coyote<0 || body.coyote>5 ||
          [body.vx,body.vy,body.vz].some(v=>!Number.isSafeInteger(v*scale)))
        throw Error('Invalid saved runner motion.');
    }
    return {position:{x:x/scale,y:y/scale,z:z/scale},apply(){
      if(connected!==ratRaceActive)switchRacePhase(connected);
      movement=archived?free:plan;
      if(body){
        Object.assign(actor,body,{logicTick:movementTick});
        if(body.motion){
          const shift=movementTick-(body.logicTick??movementTick);
          for(const cmd of body.motion.pending)cmd.at+=shift;
          body.motion.nextAdmission+=shift;
          body.motion.retainUntil+=shift;
        }
        if(body.voidTrail){
          const {first,count,samples}=body.voidTrail;
          for(let i=0;i<count;i++)samples[((first+i)%(PLATE_HZ+1))*4]+=tick-clock;
        }
      }
      raceExteriorVisible=exterior;
      const attempt={start:tick-elapsedTicks,gateIndex,opening,coins,found,ranked:false,ticket:saved.ticket};
      ticketRace=saved.ticket?attempt:null;
      race=connected?attempt:null;
      emit();
    }};
  }
  function currentRaceBest(){
    const map=raceScene();
    if((map.raceRecordId || map.componentRoute) && !race.ranked)return null;
    return bestTimes.get(raceKey())??null;
  }
  // Gates read the personal balance. Settlement credits only the new pickups.
  function raceBalance(){return (race.opening??0)+race.coins;}
  function pickupTaken(index){
    return race.found.has(index) || (race.ticket && localJungle?.taken?.(index));
  }
  function raceDisplay() {
    const map=raceScene();
    if (!race || localJungle?.watching) return null;
    const checkpoints=map.checkpoints??[], pickups=map.coins??[];
    return {elapsedTicks:tick-race.start,bestTicks:currentRaceBest(),
      gateIndex:race.gateIndex,gateCount:checkpoints.length,coins:raceBalance(),ranked:race.ranked,
      ...(race.components?{components:[...race.components],switchTicks:Math.max(0,race.switchAt-tick)}:{}),
      checkpoints,pickups:pickups.filter((_,index)=>!pickupTaken(index))};
  }
  function checkRace() {
    const map=raceScene();
    if (!race || localJungle?.hold(map)) return;
    for (const [index,coin] of (map.coins??[]).entries()) {
      if (near(coin.x,coin.y,22,22,coin.z??0) && !pickupTaken(index)) {
        race.coins+=coin.value;
        race.found.add(index);
        if(race.ticket)localJungle?.collect?.(index);
        if(race.components && coin.component){
          race.components.add(coin.component);
          options.onMovementPickup?.(coin.component);
          const name=MOVEMENT_COMPONENTS[coin.component].name;
          notice=setMovement(coin.component)?name+' acquired and equipped':name+' acquired · switch on cooldown';
        }
      }
    }
    const gate=map.checkpoints?.[race.gateIndex];
    if (gate && near(gate.x,gate.y,28,78,gate.z??0)) {
      if (raceBalance() >= (gate.requiredCoins??0)) {
        race.gateIndex++;
        notice='Gate '+race.gateIndex+' cleared';
      } else notice=(gate.requiredCoins-raceBalance())+' more coins for gate '+(race.gateIndex+1);
    }
  }
  function currentMovement() {
    if(worldFlight)return worldFlightPlan;
    // Explicit local selection only, on the existing free-roam
    // Gravy controller. Do not change an active ranked run, archived script,
    // wait room, activity, or a separately authored character program.
    const continued=typeof options.continuousWorldDrive==='function'?options.continuousWorldDrive():options.continuousWorldDrive===true;
    if(continued && movement===gravyPlan && map.id===hubId && !options.externalDriver?.(map) &&
        !map.tagPad && !ratRaceActive && !map.worldActivity && !map.waitRoom && !playbackScript)
      return continuousWorldDrive;
    return map.tagPad ? storyMovement(cast.active,abilities) : movement;
  }
  function hasClutch(plan=currentMovement()) {
    return plan.id==='gravy' && Boolean(plan.handling?.clutch) && (!map.tagPad || cast.active==='gravy') && !boarded;
  }
  function setClutchForced(forced) {
    if(typeof forced!=='boolean' || (forced && !hasClutch()))return false;
    setPlateClutchForced(actor,forced);
    return true;
  }
  function currentAbilities() {
    if(map.componentRoute)return movement===gravyPlan?courtyardGravy:jumpOnly;
    if(bonus)return jumpOnly;
    if(map.tagPad && (cast.active==='janky' || cast.active==='dicey'))return jumpOnly;
    return (map.id===hubId || map.engineTutorial) && movement.id==='gravy' && movement.gears ? courtyardGravy : abilities;
  }
  function stepAbilities(available) {
    return map.componentRoute?available:movement===gravyPlan || available===courtyardGravy ?
      (map.campaign==='Subgame Zero' || available.groundJump ? available : {...available,groundJump:true}) :
      abilities.groundDash || abilities.airDash;
  }
  function fellBelowCourse(course,body){
    return !course.space?.plates && body.y>650*scale;
  }
  function courseStickThreshold({x,z}){
    return Math.floor(Math.max(Math.abs(x),Math.abs(z))*424/1024);
  }
  function sideRace(){
    return map.campaign==='Rat Race' && !map.depthCourse && !map.space;
  }
  function applyCourseStick(input){
    // The registered World shares its stick and gears across the race line.
    // Side courses and digital kits keep their sector input.
    if(!input.stick || (map.sharedJungle && (!ratRaceActive || usesWorldDrive(currentMovement(),map))) ||
        (!map.depthCourse && !sideRace()))return;
    // On a side course the same stick supplies only Left or Right. A held
    // key still owns that axis in Both mode.
    const {x,z}=input.stick, threshold=courseStickThreshold(input.stick);
    if((map.depthCourse || (!input.left && !input.right)) && Math.abs(x)>threshold)
      input[x<0?'left':'right']=true;
    if(map.depthCourse && Math.abs(z)>threshold)input[z<0?'forward':'backward']=true;
    input.stick=null;
  }
  function getState() {
    const closest=closestDevice();
    const inVoid=bodyInVoid(atlasVisit?.ground??map,actor);
    const skills=currentAbilities();
    const plan=currentMovement();
    const avatarColor=map.tagPad && cast.active!=='gravy'?ZERO_CAST[cast.active].color:plan.color;
    return {
      map:atlasVisit?.ground??map, mapId:map.id, mode:controller, tick, mapTick, revision, arrival,
      ...(map===hub && plan===gravyPlan?{character}:{}),
      ratRaceActive,raceExteriorVisible:!ratRaceActive || raceExteriorVisible,
      bonus:bonus?.view(bonusPosition())??null,
      arcadeRide:boarded?{id:boarded.id,tick:seatTicks}:null,
      actor:{...(avatarColor!==undefined?{color:avatarColor}:{}),x:actor.x/scale,y:actor.y/scale,z:actor.z/scale,vx:actor.vx/scale,vy:actor.vy/scale,
        vz:actor.vz/scale,
        ...(actor.motion?.spinTravel?{spinAngle:actor.motion.spinTravel/(16*scale)}:{}),
        lookX:actor.lookX,lookZ:actor.lookZ,
        lookPitch:actor.lookPitch??0,lookRoll:actor.lookRoll??0,eyeManeuver:Boolean(actor.eyeManeuver),
        grounded:actor.grounded,groundEligible:actor.grounded || inVoid,inVoid,facing:actor.facing,
        clutch:Boolean(actor.clutchActive),clutchForced:Boolean(actor.clutchForced),
        ...(actor.nookRide?{nookTrack:actor.nookRide.id}:{}),name:bonus?'AiAi':map.tagPad?ZERO_CAST[cast.active].name:actorName},
      castMember:map.tagPad?cast.active:null, storyPad:storyPad(),
      tagPosition:map.tagPad && carryingTag!=='entry'?tagPosition():null,
      recruitTagPosition:map.recruit && carryingTag!=='recruit'?tagPosition('recruit'):null, activatedPads:map.tagPad?cast.pads[map.id]??0:0,
      recruit:map.recruit&&!Object.hasOwn(cast.members,map.recruit.id)?map.recruit:null,
      movement:plan.id, movementName:plan.name, worldFlight, selectedDevice:selected,
      web:map.tagPad && cast.active==='spicy'?webView(actor,scale):null,
      puffCharges:plan.puffCharges ? plan.puffCharges-(actor.airJumpsUsed??0) : null,
      diving:Boolean(plan.puffCharges && actor.diceyDiving),
      gear:actor.motion?.gear ?? 1, retainedGear:actor.motion?.retainedGear ?? 0,
      selectedDeviceId:selected?.id??null, nearDeviceId:closest?.id??null,
      devices:map.id===hubId ? registeredDevices() : [], unlocked, secret:currentSecret(),
      pickup:currentPickup(), sweeper:currentSweeper(), abilities:{...(map.tagPad ? abilities : skills)},
      equipment:equipment.view(map,cast.active,actor.facing),monkey:monkey.view(raceScene(),actor),
      globRun:globRun ? {found:globRun.found,total:globRun.total,remaining:globRun.remaining,
        elapsedTicks:globRun.elapsedTicks,timeClass:globClass} : null,
      hasJump:inVoid || movement!==gravyPlan || map.campaign!=='Subgame Zero'
        ? Boolean(plan.lift || movement.leap>0) : skills.groundJump || airJumpBudget(skills)>0 || cast.active==='tangy' || Boolean(actor.webJump || actor.web?.mode==='cling'),
      canDive:Boolean(plan.lift || inVoid && movement.leap>0 || map.tagPad && (cast.active==='tangy' || cast.active==='spicy')),
      hasClutch:hasClutch(plan),hasCrawl:manualDrive(),
      atNookMouth:controller==='play' && map.id===hubId && hasClutch(plan) && gravityEnabled &&
        !actor.nookRide && actor.grounded && Boolean(nookMouthAt(map,actor,scale)),
      canRecall:!bonus && inVoid && map.space?.gravityFluid!==null, canStopDrift:!bonus && inVoid && map.space?.gravityFluid===null,
      hasDash:(!inVoid && (skills.groundDash || skills.airDash)) || Boolean(map.tagPad && (cast.active==='tangy' || cast.active==='spicy')), canWarp:!bonus && (inVoid || map.campaign!=='Subgame Zero'),
      courseLoading:Boolean(loadingMap),terrainLoading:waitingForTerrain,passage:nearbyPassage(), warpSequence, warpDistance, lastWarpWasRecall, race:raceDisplay(), notice:waitingForTerrain?'':notice
    };
  }
  function emit() { revision++; onChange(getState()); }
  // A community plate is a named place. Its foundations use the same ID
  // across layout changes, even when support moves the geometry.
  function placeFoundation(place) {
    if (foundationPlace!==place || foundationSpace!==map.space) {
      foundationPlace=place;
      foundationSpace=map.space;
      foundation=map.space?.plates?.find(slab=>slab.id===place.id);
    }
    return foundation;
  }
  function onFoundation(slab,x,z) {
    return slab && x>=slab.minX*scale && x<=slab.maxX*scale &&
      z>=slab.minZ*scale && z<=slab.maxZ*scale;
  }
  function withinCity(place,slab,body,space=map.space){
    if(onFoundation(slab,body.x,body.z))return true;
    const bounds=place.cityTectonics?.bounds;
    if(!bounds || body.y>(place.y+space.radius)*scale)return false;
    const dx=body.x/scale-place.x,dz=body.z/scale-place.z;
    if(dx<bounds.minX||dx>bounds.maxX||dz<bounds.minZ||dz>bounds.maxZ)return false;
    // The envelope keeps an airborne rider attached. Only real editor faces
    // and slabs qualify a grounded body at an outlying excerpt.
    if(body.grounded!==true)return true;
    for(const p of platesAtFixed({space},body.x,body.z,scale)){
      if(p.cityId===place.id && p.workshop && plateFloorAtFixed(p,body.x,body.z,scale)===body.y)return true;
    }
    const x=body.x/scale,z=body.z/scale,r=space.radius;
    for(const solids of [space.solids,space.roundSolids??[]])for(const s of solidsInBounds({space},x-r,x+r,z-r,z+r,solids)){
      if(s.cityId!==place.id || !s.workshop)continue;
      const top=s.shape?workshopVerticalSpan(s,body.x,body.z,r*scale,scale)?.top:s.top*scale;
      if(top===body.y)return true;
    }
    return false;
  }
  function bodyPose(body) {
    return {x:body.x,y:body.y,z:body.z,lookX:body.lookX,lookZ:body.lookZ,vy:body.vy,
      ...(body.lookPitch?{lookPitch:body.lookPitch}:{}),...(body.lookRoll?{lookRoll:body.lookRoll}:{}),
      airJumpSpent:body.airJumpSpent,airDashSpent:body.airDashSpent,coyote:body.coyote,lipJump:Boolean(body.lipJump)};
  }
  function capturePlateBody(place) {
    if (map.id!==hubId || (place?.type!=='city' && !place?.exampleId)) return null;
    const body=departurePose ?? actor;
    if (!withinCity(place,placeFoundation(place),body)) return null;
    return {...bodyPose(body),x:body.x-Math.round(place.x*scale),y:body.y-Math.round(place.y*scale),
      z:body.z-Math.round(place.z*scale),
      movement:structuredClone(sources.get(movement))};
  }
  function validPlateBody(body,place,space=map.space) {
    if (!body || ![body.x,body.y,body.z,body.lookX,body.lookZ,body.vy,body.coyote].every(Number.isSafeInteger) ||
        ![body.airJumpSpent,body.airDashSpent,body.lipJump].every(flag=>typeof flag==='boolean') ||
        body.coyote<0 || body.coyote>5 || Math.abs(body.lookX)>BASIS_SCALE || Math.abs(body.lookZ)>BASIS_SCALE) return false;
    if (place) {
      const x=body.x+Math.round(place.x*scale), y=body.y+Math.round(place.y*scale), z=body.z+Math.round(place.z*scale);
      const slab=space?.plates?.find(s=>s.id===place.id);
      if (![x,y,z,y+body.vy].every(Number.isSafeInteger) || !withinCity(place,slab,{x,y,z},space)) return false;
    }
    try { if(!retiredRunner(body.movement))plateMovementPlan(body.movement); return true; } catch { return false; }
  }
  function installPlateBody(place,pose,plan) {
    if (map.id!==hubId || (place?.type!=='city' && !place?.exampleId) || !withinCity(place,placeFoundation(place),pose)) return false;
    deferredPose=null;waitingForTerrain=false;
    beforeDeparture();
    loadingMap=null;failedMap=null;
    actor=spawnPlateBody(...map.spawn,map);
    actor.x=pose.x;actor.y=pose.y;actor.z=pose.z;
    restoreEye(pose,true);
    actor.grounded=restsOnSurface(map,actor);
    actor.inVoid=bodyInVoid(map,actor);
    // Switching plates during a jump must preserve its vertical trajectory
    // and spent air actions. Horizontal control resumes from rest.
    if (!actor.grounded && pose.vy!==undefined) {
      actor.vy=pose.vy;actor.coyote=pose.coyote;actor.lipJump=pose.lipJump;
      actor.airJumpSpent=pose.airJumpSpent;actor.airDashSpent=pose.airDashSpent;
    }
    movement=plan;
    worldFlight=false;
    movementTick=tick;
    clearInput();
    arrival++;
    emit();
    return true;
  }
  function spawnPlateBodyAt(place) {
    if (!place?.arrival) return false;
    return installPlateBody(place,{x:Math.round(place.arrival.x*scale),y:Math.round(place.arrival.y*scale),
      z:Math.round(place.arrival.z*scale),lookX:0,lookZ:BASIS_SCALE},gravyPlan);
  }
  function resumePlateBody(place,body) {
    if (!place || !validPlateBody(body,place)) return false;
    return installPlateBody(place,{...body,x:Math.round(place.x*scale)+body.x,y:Math.round(place.y*scale)+body.y,
      z:Math.round(place.z*scale)+body.z},retiredRunner(body.movement)?gravyPlan:plateMovementPlan(body.movement));
  }
  function onBeforePlateDeparture(callback,current) {
    beforeDeparture=callback;
    attachedPlace=current;
  }
  function supportingWorkshop(){
    const parts=map.worldLayout?.workshopParts;
    if(!actor.grounded || !parts?.some(p=>p.community))return null;
    for(const slab of platesAtFixed(map,actor.x,actor.z,scale)){
      if(slab.workshop && plateFloorAtFixed(slab,actor.x,actor.z,scale)===actor.y)
        return parts.find(p=>p.community && p.plateId===slab.workshop);
    }
    const r=map.space.radius,x=actor.x/scale,z=actor.z/scale;
    for(const solids of [map.space.solids,map.space.roundSolids??[]]){
      for(const s of solidsInBounds(map,x-r,x+r,z-r,z+r,solids)){
        if(!s.workshop)continue;
        const top=s.shape?workshopVerticalSpan(s,actor.x,actor.z,r*scale,scale)?.top:s.top*scale;
        if(top===actor.y)return parts.find(p=>p.community && p.plateId===s.workshop);
      }
    }
    return null;
  }
  function dockPosition(part){
    const travel=part.travel;
    return {x:part.x+(travel?travel.city.x-travel.x:0),y:-part.y,z:part.z+(travel?travel.city.z-travel.z:0)};
  }
  function setWorldLayout(layout=null,force=false,attached=null,terrainUpdate=false,residencyOnly=false,newsArrival=false) {
    if (!force && baseWorldLayout===layout) return;
    if(!residencyOnly){
      courtyardRevision++;
      if(!newsArrival)citySeries={};
    }
    const priorDock=map.id===hubId && !terrainUpdate && supportingWorkshop();
    baseWorldLayout=layout;
    hub=courtyardMap(layout);
    catalog.set(hubId,hub);
    if(hub.worldFoundation===true){
      selected=findDevice(selected?.id)??registeredDevices()[0];
      if(boarded)boarded=findDevice(boarded.id)??null;
      if(hub.sharedJungle)catalog.set(hub.sharedJungle.id,hub.sharedJungle);
    }
    if (map.id===hubId) {
      map=hub;
      if(priorDock){
        const next=map.worldLayout?.workshopParts?.find(p=>p.plateId===priorDock.plateId &&
          p.placement===priorDock.placement && p.serial===priorDock.serial);
        if(next)attached={previous:dockPosition(priorDock),next:dockPosition(next)};
      }
      if (attached) {
        // The same foundation moved. Keep its body, held controls and gear phase.
        for (const axis of ['x','y','z']) {
          actor[axis]+=Math.round(attached.next[axis]*scale)-Math.round(attached.previous[axis]*scale);
        }
      }
      if (!terrainUpdate) actor.voidTrail=null;
      limitX=hub.space.width*scale;
      if (!terrainUpdate) emit();
    }
  }
  // A subscribed room adds a physical foundation around its original chat entrance.
  // Both terrain collision and the room renderer consume this exact slab.
  function setChatPlate(room){
    const id=room?.plateSubscription?.active?room.plateSubscription.plateId:null;
    if(id===(chatSlab?.id??null))return;
    chatSlab=null;
    if(id){
      const a=room.anchor,p=worldToPlate(a.x/1000,a.y/1000,a.z/1000);
      const radius=2*WAIT_ROOM_REACH_MM/1000*PLATE_UNITS_PER_METRE;
      chatSlab={id,region:'chat-plate',color:0x39877f,thickness:courtPlate.thickness,
        minX:Math.floor(p.x-radius),maxX:Math.ceil(p.x+radius),
        minZ:Math.floor(p.z-radius),maxZ:Math.ceil(p.z+radius),floor:Math.ceil(p.y)};
    }
    setWorldLayout(baseWorldLayout,true,null,true);
  }
  function setArchiveVisit(visit,sha){
    if(!visit&&!archiveDeck)return null;
    archiveDeck=null;
    if(visit){
      const bounds=archiveSource?{width:registeredWidth}:composeLayout(baseWorldLayout)?.space??worldSpace;
      archiveDeck=restoreDeck(visit,sha,bounds);
    }
    setWorldLayout(baseWorldLayout,true);
    return archiveDeck?.arrival??null;
  }
  function moveToMap(id,keepInput=false,storyFile=null,entry=null,onEntered,canEnter) {
    if(atlasVisit)return false;
    return advanceMapEntry({id,keepInput,storyFile,entry,onEntered,canEnter});
  }
  function advanceMapEntry(request,admittedTarget=null) {
    // Recheck the pending visit before committing a streamed arrival. A
    // finished download can still be reused after the player resumes.
    const {id,keepInput,storyFile,entry}=request;
    const target=catalog.get(id);
    if(!target || (request.canEnter && !request.canEnter(target)))return false;
    const bonusStory=playableBonusChapter(target);
    if(target.bonus && !bonusStory)return false;
    const singleChapter=entry==='bonus-chapter' && map.id===hubId;
    if(bonusStory && !singleChapter && bonusStory!==bonusRoute.chapters[0] && (!bonus || entry!=='bonus-portal' ||
      bonus.nextId!==id || bonus.journey.carry!==bonus.story.carryOut))return false;
    // Reuse the pending read or admission, but keep the entire latest launch
    // together, including a deliberate switch back to independent play.
    if(loadingMap?.id===id){
      Object.assign(loadingMap,request);
      return true;
    }
    if(Number.isInteger(target.chunk) && !target.platforms && options.loadMap){
      if(failedMap?.id===id && Date.now()<failedMap.retry)return false;
      loadingMap=request;
      notice='';
      prepareMap(id).then(()=>{
        if(loadingMap!==request || !active)return;
        loadingMap=null;
        if(!advanceMapEntry(request) && bonus && request.entry==='bonus-portal'){
          loadingMap=null;bonus.missingSuccessor();
        }
        emit();
      }).catch(error=>{
        if(loadingMap!==request || !active)return;
        loadingMap=null;failedMap={id,retry:Date.now()+3000};
        if(bonus && request.entry==='bonus-portal')bonus.missingSuccessor();
        notice=error?.code==='source-scenario-mismatch'?error.message:'Connect to download '+target.name+'.';emit();
      });
      return true;
    }
    const requirement=copyScenarioRequirement(target.sourceScenario);
    if(admittedTarget!==target && (requirement.kind==='required' || requirement.kind==='incomplete')){
      if(failedMap?.id===id && Date.now()<failedMap.retry)return false;
      loadingMap=request;
      notice='';
      checkScenarioCopy(requirement,options.copyEvidenceStore).then(result=>{
        if(loadingMap!==request || !active)return;
        loadingMap=null;
        if(result.allowed){
          advanceMapEntry(request,target);
        }else{
          // Holding an exit open must not interrupt a camera, picker or preview.
          // A fresh launch or explicit portal interaction retries immediately.
          const refusal={id,retry:Infinity,copyEvidence:true},origin=map.id;
          failedMap=refusal;
          notice=result.message;
          if(result.gameId)options.onCopyEvidenceRequired?.(result.gameId,result.message,()=>{
            if(!active || loadingMap || failedMap!==refusal || map.id!==origin)return false;
            failedMap=null;
            const queued=advanceMapEntry(request);
            if(queued)emit();
            return queued;
          });
        }
        emit();
      });
      return true; // The same pending-entry convention as a streamed course.
    }
    const jungle=target===hub.sharedJungle;
    // A fall or a restart on the same shelf course keeps the original
    // admission. Only leaving the course ends the spectator visit.
    if(map.id!==target.id)localJungle?.depart();
    if(ratRaceActive)switchRacePhase(false);
    const returningToBoard=Boolean(bonus && id===hubId);
    deferredPose=null;waitingForTerrain=false;
    loadingMap=null;failedMap=null;
    if (map.id===hubId) beforeDeparture();
    if(storyFile && target.campaign==='Subgame Zero')equipment.restore(storyFile.equipment);
    equipment.enter();
    if(storyFile && target.campaign==='Subgame Zero')cast=readZeroCast(storyFile,readStoryAbilities);
    if(target.campaign==='Subgame Zero')abilities=cast.members[cast.active];
    else if(map.campaign==='Subgame Zero')abilities=cast.members.gravy;
    carryingTag=false;
    if(boarded)leaveSeat();
    if (map.id===hubId && target.id!==hubId && !jungle) {
      parked={actor:{...actor},movement};
      const exhibit=target.cabinetExhibit;
      // Keep the approach snapshot independent from the visiting body.
      if(target.id===TUTORIAL_ID && target.engineTutorial===true)parked.tutorialBody=actor;
      if(exhibit?.device==='subgame-0' && exhibit.destinationCampaign==='Subgame Zero')parked.zeroBody=actor;
      if(exhibit?.device==='subgame-2' && exhibit.destinationCampaign==='Rat Race' && hub.sharedJungle)parked.racePill=actor;
    }
    // A race launch starts a fresh plan even on the same course. A cabinet
    // approach or a released direction cannot choose the first movement.
    // A continuing fall on the same map still keeps the current inputs.
    const raceBoundary=(map.campaign==='Rat Race' || target.campaign==='Rat Race') &&
      (map.id!==target.id || !keepInput);
    if(raceBoundary){
      lastTravel={x:0,z:0,stick:null};
      discardRaceEdits();
    }
    if(bonus || target.bonus || map.id!==target.id || raceBoundary)playClock.reset();
    if(target.bonus){
      const continuing=entry==='bonus-portal' && bonus;
      const next=catalog.get(target.next);
      const mounted=playableBonusChapter(next) || (next?.campaign===bonusRoute.campaign && Number.isInteger(next.chunk) && !next.platforms);
      const nextId=!singleChapter && mounted && next.id!==target.id?next.id:null;
      const previous=bonusRoute.chapters[bonusRoute.chapters.indexOf(bonusStory)-1];
      const journey=continuing?bonus.journey:{completed:[],carry:singleChapter?previous?.carryOut??null:null,singleChapter};
      bonus=createBonusPlay(target,bonusStory,journey,continuing?bonus.handoff:singleChapter?bonusStory.title:'',nextId);
    }else bonus=null;
    map=jungle?hub:target;
    monkey.reset();
    worldFlight=false;
    if(map.componentRoute)movement=plateMovementPlan(map.componentRoute.start);
    else if (bonus || map.campaign==='Subgame Zero') movement=gravyPlan;
    limitX=Math.max(1,...map.platforms.map(([x,,w])=>x+w),map.exit?.[0]??0)*scale;
    if(jungle){
      // The cabinet starts a run at the registered point on the World.
      // An in-place phase switch never resets the body.
      const fromRacePill=parked?.racePill===actor;
      if(parked)movement=parked.movement;
      parked=null;
      if(fromRacePill)initializePlateBody(actor,...target.spawn,target);
      else actor=spawnPlateBody(...target.spawn,target);
      switchRacePhase(true);
    }else if (map.id===hubId && parked) {
      const rider=parked.zeroBody??parked.racePill??(parked.tutorialBody===actor?actor:null);
      if (rider) {
        actor=rider;
        for (const key of Object.keys(actor)) delete actor[key];
        Object.assign(actor,parked.actor);
      } else actor=parked.actor;
      actor.voidTrail=null;
      movement=parked.movement;
      resetPlateMotion(actor);
      parked=null;
    } else {
      const spawn=entry==='backtrack' && map.exit?[map.exit[0]-46,map.exit[1]]:map.spawn;
      const backZ=entry==='backtrack'?map.exit?.[2]:undefined;
      const zeroVisit=parked?.zeroBody===actor && (map.cabinetExhibit || map.campaign==='Subgame Zero');
      const racePill=parked?.racePill===actor && map.cabinetExhibit?.device==='subgame-2';
      const tutorialVisit=parked?.tutorialBody===actor && map.id===TUTORIAL_ID && map.engineTutorial===true;
      if(map===hub || zeroVisit || racePill || tutorialVisit)initializePlateBody(actor,...spawn,map,backZ);
      else actor=spawnPlateBody(...spawn,backZ==null?map:{...map,space:{...map.space,spawnZ:backZ}});
      if(bonus)restoreEye(map.bonus.points.spawn,true);
    }
    movementTick=tick; mapTick=0; finishReported=false;
    claimableRun=cast.active==='gravy' && entry!=='backtrack';
    const magnet=equipment.hasMagnet(cast.active);
    globClass=map.campaign==='Subgame Zero' && entry!=='backtrack' ? globTimeClass(map,cast.active,abilities,magnet) : null;
    globRun=controller==='play' ? startGravyRun(map,claimableRun?options.onGlobBegin:null,
      (id,level,proof,count)=>{
        options.onGlobTrial?.({id,level,count,ticks:mapTick,timeClass:globClass,proof:claimableRun?proof:null});
        if(claimableRun)options.onGlobSet?.(id,level,proof,count);
      },magnet) : null;
    prepareRace();
    if (!keepInput) clearInput();
    notice=map.name;
    if(returningToBoard){
      placeActor(bonusEntrance,{arrival:true});
      notice='Returned to the Dev Spiral.';
    }
    request.onEntered?.();
    return true;
  }
  async function prepareMap(id) {
    const target=catalog.get(id);
    if(!target)throw new Error('Unknown destination');
    if(target.platforms || !options.loadMap)return target;
    const loaded=await options.loadMap(target);
    if(target.sourceScenario && loaded.sourceScenario && ['relationship','sourceGameId','sourceScenarioId']
      .some(key=>target.sourceScenario[key]!==loaded.sourceScenario[key])){
      throw Object.assign(new Error('The catalog and course disagree about the source scenario for '+target.name+'.'),
        {code:'source-scenario-mismatch'});
    }
    // A catalog declaration also applies to compact chunks without repeated
    // metadata. Loading or prefetching course bytes grants no admission.
    const course=target.sourceScenario && !loaded.sourceScenario
      ? {...loaded,sourceScenario:target.sourceScenario} : loaded;
    catalog.set(id,course);return course;
  }
  let warmCourse=null,courseRetryAt=0;
  function warmTerrain(point){
    if(map===hub)stream?.warm(point);
    const course=raceScene();
    if(!course.next || !course.exit || loadingMap || warmCourse || Date.now()<courseRetryAt)return;
    const next=catalog.get(course.next);
    if(!next || next.platforms || !options.loadMap || options.canPrefetchCourse?.(next)===false ||
        Math.abs(point.x-course.exit[0])>96 || Math.abs(point.y-course.exit[1])>96 ||
        (course.exit.length>2 && Math.abs((point.z??0)-course.exit[2])>96))return;
    warmCourse=prepareMap(next.id).catch(()=>{courseRetryAt=Date.now()+3000;}).finally(()=>{warmCourse=null;});
  }
  function enterExhibit(zone) {
    if(map.id!==hubId || !zone?.cabinetExhibit)return false;
    const pose=getState().actor;
    catalog.set(zone.id,zone);
    moveToMap(zone.id);
    placeActor(pose);
    emit();return true;
  }
  function enterMap(id, storyFile, onEntered, waitForRetry=false, canEnter) {
    if (!catalog.has(id)) return false;
    if(id===hubId && ratRaceActive && !loadingMap){
      if(!setRatRaceActive(false))return false;
      onEntered?.();
      return true;
    }
    if(!waitForRetry)failedMap=null;
    if(!moveToMap(id,false,storyFile,null,onEntered,canEnter))return false;
    emit();
    return true;
  }
  function enterBonusChapter(id){
    const target=catalog.get('bonus-'+id);
    if(map.id!==hubId || target?.campaign!==bonusRoute.campaign)return false;
    if(failedMap?.copyEvidence && failedMap.id===target.id)failedMap=null;
    if(!moveToMap(target.id,false,null,'bonus-chapter'))return false;
    emit();
    return true;
  }
  function selectDevice(id, travel=true) {
    const device=findDevice(id);
    if (!device || (!travel && map.id!==hubId)) return false;
    loadingMap=null;failedMap=null;
    if (map.id!==hubId) moveToMap(hubId);
    if(travel){deferredPose=null;waitingForTerrain=false;}
    selected=device;
    if (!travel) {emit(); return true;}
    beforeDeparture();
    leaveSeat();
    const approach=stationApproach(device);
    teleportBody(actor,approach.x*scale,device.y*scale);
    resetPlateMotion(actor);
    actor.voidTrail=null;
    actor.inVoid=false;
    movementTick=tick;
    actor.z=approach.z*scale; actor.vx=0; actor.vy=0; actor.vz=0; actor.grounded=true;
    actor.lookX=-device.normalX*BASIS_SCALE; actor.lookZ=-device.normalZ*BASIS_SCALE;
    arrival++;
    mapTick=0; clearInput();
    notice=device.name;
    emit(); return true;
  }
  function faceActor(x,z,pitch,roll) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    actor.lookX=Math.round(x); actor.lookZ=Math.round(z);
    if(Number.isFinite(pitch))actor.lookPitch=pitch%(2*Math.PI);
    if(Number.isFinite(roll))actor.lookRoll=roll%(2*Math.PI);
    if (actor.lookX) actor.facing=Math.sign(actor.lookX);
  }
  function restoreEye(pose,arrival){
    faceActor(pose.lookX,pose.lookZ);
    for(const key of ['lookPitch','lookRoll']){
      if(Number.isFinite(pose[key]))actor[key]=pose[key]%(2*Math.PI);
      else if(arrival)actor[key]=0;
    }
    if(arrival)delete actor.eyeManeuver;
  }
  function eyeBasis(){
    const heading=eyeHeading(actor);
    return {rightX:-Math.round(Math.cos(heading)*BASIS_SCALE),rightZ:Math.round(Math.sin(heading)*BASIS_SCALE),
      invertedPitch:Math.cos(actor.lookPitch??0)<0};
  }
  function turnAvatar(dx,dy,bank){
    const turned=controller==='play' && driving.manual && Boolean(map.space || map.room || map.depthCourse) && turnEye(actor,dx,dy,bank);
    return turned;
  }
  function eyeManeuver(id){
    return controller==='play' && driving.manual && Boolean(map.space || map.room || map.depthCourse) && startEyeManeuver(actor,id);
  }
  // A server checkpoint, an authored destination and a control transfer all place
  // the existing body on the current plate, using its integer position units.
  function placeActor(pose, {arrival: arrived = false, wireMillimetres = false, destination = false} = {}) {
    if (!pose || ![pose.x,pose.y,pose.z].every(Number.isFinite)) return false;
    let x=Math.round(pose.x*scale), y=Math.round(pose.y*scale), z=Math.round(pose.z*scale);
    if (![x,y,z].every(Number.isSafeInteger)) return false;
    // An accepted local landmark replaces a pending launch even when the
    // player is already in the courtyard. Ordinary pose updates do not.
    if(destination && map.id===hubId){loadingMap=null;failedMap=null;}
    if(globRun)globClass=null;
    if((raceScene().raceRecordId || map.componentRoute || localJungle?.peaksStart!=null) && race)race.ranked=false;
    if (map.id===hubId && stream && !stream.around(pose.x,pose.z,960)) {
      if (!deferredPose) {
        beforeDeparture();
        if(arrived)clearInput();
      }
      deferredPose={pose:{...pose},arrived,wireMillimetres};
      waitingForTerrain=true;
      return true;
    }
    const completing=Boolean(deferredPose);
    if (map.id===hubId && !completing) beforeDeparture();
    deferredPose=null;
    const flying=wireMillimetres && (pose.inVoid===true || pose.grounded===false);
    if(wireMillimetres && map.space?.plates && !flying){
      const contact=wireSlopeContact(map,pose,PLATE_UNITS_PER_METRE/1000);
      if(contact)({x,y,z}=contact);
    }
    if (arrived) {
      resetPlateMotion(actor);
      movementTick=tick;
      if (!completing) clearInput();
      arrival++;
    }
    delete actor.nookRide;delete actor.nookCatch;
    actor.vx=0; actor.vy=0; actor.vz=0; actor.voidTrail=null;actor.web=null;actor.webJump=false;
    teleportBody(actor,x,y);
    actor.z=z;
    actor.grounded=!flying && restsOnSurface(map,actor);
    actor.inVoid=map.space?.gravityFluid ? bodyInVoid(map,actor) :
      Boolean(map.space?.plates && !actor.grounded && pose.inVoid!==false);
    restoreEye(pose,arrived);
    return true;
  }
  // A spatial utterance runs at the destination on the existing sphere within
  // one simulation turn. Preserve all movement, input and plate membership.
  function visitForUtterance(pose,speak) {
    if((map.id!==hubId && map.worldActivity!=='rat') || controller!=='play' || waitingForTerrain || !pose)return false;
    const point=['x','y','z'].map(axis=>Math.round(pose[axis]*scale));
    if(!point.every(Number.isSafeInteger))return false;
    const {x,y,z}=actor;
    [actor.x,actor.y,actor.z]=point;
    try {speak();return true;}
    finally {Object.assign(actor,{x,y,z});}
  }
  function setMovement(id) {
    if(atlasVisit)return false;
    const component=typeof id==='string' ? (Object.hasOwn(MOVEMENT_COMPONENTS,id) ? MOVEMENT_COMPONENTS[id] : null) : id;
    if (!component || retiredRunner(component) || bonus || map.campaign==='Subgame Zero') return false;
    if(race?.components){
      if(!race.components.has(id))return false;
      if(movement.id===id)return true;
      if(tick<race.switchAt)return false;
      race.switchAt=tick+map.componentRoute.cooldownTicks;
    }
    clearDirections();
    movement=plateMovementPlan(id);
    worldFlight=false;
    if(map.engineTutorial && parked)parked.movement=movement;
    if (race && !race.components) race.ranked=false;
    actor.diceyDiving=false;
    // Switching a portable program in midair keeps the puffs already spent.
    resetPlateMotion(actor);
    movementTick=tick;
    actor.vy=0; actor.vx=0; actor.vz=0;
    notice=movement.name; emit(); return true;
  }
  function setWorldFlight(enabled) {
    if(atlasVisit)return false;
    if(enabled && (map.id!==hubId || boarded || controller!=='play' || options.externalDriver?.(map) ||
      options.isHaulingFurniture?.(map)))return false;
    if(worldFlight===enabled)return true;
    worldFlight=enabled;
    clearInput();
    resetPlateMotion(actor);
    actor.vy=0;movementTick=tick;
    notice=currentMovement().name;emit();return true;
  }
  function near(x,y,radiusX=27,radiusY=48,z=0) {
    return (!map.depthCourse || Math.abs(actor.z-z*scale)<=20*scale) && Math.abs(actor.x-x*scale)<=radiusX*scale && Math.abs(actor.y-y*scale)<=radiusY*scale;
  }
  function enterSuccessor() {
    const entered=moveToMap(raceScene().next,true);
    // A streamed finish can reject before the next frame observes loading.
    // Retire the finished plan now, leaving actual held controls intact.
    if(entered && loadingMap && (race || localJungle?.peaksResult) && finishReported){
      lastTravel={x:0,z:0,stick:null};
      if(playClock.state)playClock.reset({sameScene:true});
    }
    return entered;
  }
  function nearPoint([x,y,z=0],radiusX,radiusY){return near(x,y,radiusX,radiusY,z);}
  function finish() {
    const map=raceScene();
    if(localJungle?.hold(map) || (!race && map===hub.sharedJungle))return false;
    if((finishReported || localJungle?.peaksResult) && map.next && failedMap?.id===map.next && Date.now()>=failedMap.retry &&
      nearPoint(map.exit,32,60))return enterSuccessor();
    if(localJungle?.peaksResult)return false;
    if (!map.exit || finishReported || (!localJungle?.finishingPeaks && !nearPoint(map.exit,32,60))) return false;
    if(race?.components && (!actor.grounded || Math.abs(actor.y/scale-map.exit[1])>4 ||
      !map.coins.some((p,i)=>p.component===movement.id && race.found.has(i))))return false;
    if (race && race.gateIndex<(map.checkpoints?.length??0)) {
      notice='Clear gate '+(race.gateIndex+1)+' before the finish';
      return false;
    }
    if(race?.ticket && map===hub.sharedJungle){
      const settled=localJungle?.finish(race.ticket,{ticks:tick-race.start,gateIndex:race.gateIndex,coins:race.coins});
      if(!settled)return false;
      finishReported=true;
      race=ticketRace=null;
      return true;
    }
    let placement;
    if(localJungle?.peaksStart!=null){
      if(!race || !(placement=localJungle.finishPeaks(tick,race.ranked)))return false;
    }
    const oldMap=map;
    finishReported=true;
    let result=null;
    if (race) {
      const elapsed=placement?.ticks??tick-race.start;
      if (race.ranked && elapsed>0) bestTimes.set(raceKey(),Math.min(currentRaceBest()??Infinity,elapsed));
      result={ticks:elapsed,bestTicks:currentRaceBest(),gateCount:race.gateIndex,ranked:race.ranked};
      if(race.components)result.component=movement.id;
    }
    if(placement){
      result.place=placement.place;
      race=null;
    }
    if(placement && placement.place!==1){
      onExit(oldMap.id,result);
      return true;
    }
    if (map.next && catalog.has(map.next)) enterSuccessor();
    else {
      moveToMap(hubId);
      notice=oldMap.name+' complete';
    }
    onExit(oldMap.id,result);
    return true;
  }
  function findSecret() {
    const point=currentSecret();
    if (!point || !near(point.x,point.y,24,38)) return false;
    unlocked=true; notice='Secret found · World’s Fastest unlocked'; onSecret(); return true;
  }
  function bonusPosition() {
    return {x:actor.x/scale,y:actor.y/scale,z:actor.z/scale,grounded:actor.grounded};
  }
  function crossBonusPortal() {
    const ending=bonus.handoff;
    const frontier=bonus.frontierNotice;
    const journey=bonus.journey;
    const destination=bonus.nextId??hubId;
    const final=!journey.singleChapter && bonus.story===bonusRoute.chapters.at(-1);
    if(!moveToMap(destination,false,null,'bonus-portal'))return false;
    if(destination===hubId && final){
      notice=ending;
      options.onBonusComplete?.({routeId:bonusRoute.id,carry:journey.carry,completed:[...journey.completed],notice});
    }
    if(destination===hubId && !final)notice=frontier;
    return true;
  }
  function leaveBonus() {
    if(!bonus)return false;
    moveToMap(hubId);
    emit();
    return true;
  }
  function interact(deviceId) {
    if (!active || controller!=='play') return false;
    if(failedMap?.copyEvidence)failedMap.retry=0;
    if(bonus){
      if(deviceId)return false;
      const body=bonusPosition();
      const local=bonus.use(body);
      if(local?.rideTo)placeActor(local.rideTo);
      if(!local){
        const status=bonus.view(body);
        if(status.stage!==2 || !status.canUse || !crossBonusPortal())return false;
      }
      emit();
      return true;
    }
    if(boarded){
      if(deviceId && deviceId!==boarded.id)return false;
      if(boarded.form==='cockpit')onDevice(boarded);
      return true;
    }
    const device=closestDevice(deviceId);
    if(device?.form) {
      worldFlight=false;
      selected=boarded=device;seatTicks=0;clearInput();resetPlateMotion(actor);
      actor.lookX=0;actor.lookZ=-BASIS_SCALE;positionAtSeat();arrival++;
      notice=device.form==='propeller'?'Propeller ride lifting':'Seated. Use to play. Jump to stand.';
      emit();return true;
    }
    if (device) {selected=device; emit(); onDevice(device); return true;}
    if (deviceId) return false;
    if(monkey.use(raceScene(),actor)){
      predictionRevision++;
      if(monkey.equipped && race)race.ranked=false;
      emit();return true;
    }
    const passage=nearbyPassage();
    if (passage && moveToMap(passage.to,false,null,passage.arrival)) {emit(); return true;}
    const pad=storyPad();
    if(pad)return useStoryPad(pad);
    if (findSecret() || finish()) {emit(); return true;}
    return false;
  }
  function press(action,down=true) {
    if (paused || controller!=='play' || !inputNames.has(action)) return;
    if(held[action]!==Boolean(down))predictionRevision++;
    if (down && !held[action]){
      edges[action]=true;
      if(queueDirections())directions.press(action);
      if(action==='switchMode' && race?.components?.size>1){
        const choices=[...race.components];
        const next=choices[(choices.indexOf(movement.id)+1)%choices.length];
        if(!setMovement(next))notice='Component switch cooling down';
      }
      if(action==='dash'){
        const {left,right,forward,backward}=held;
        const spatial=Boolean(map.space || map.depthCourse);
        const horizontal=sideRace() && stick && Math.abs(stick.x)>courseStickThreshold(stick);
        const analog=(spatial || horizontal) && !left && !right && !forward && !backward ? stick : null;
        dashDirection=left!==right || (spatial && forward!==backward) || analog ?
          {left,right,forward,backward,stick:analog} : null;
      }
      const turn=playClock.state;
      if((action==='jump' || action==='dash') && recordingPresses(turn)){
        // The submitted pulse already belongs to the script. Only a new
        // down edge can enter this turn, with the chord at that instant.
        const event={pressed:tick,action};
        if(action==='dash')event.direction=dashDirection;
        (turn.pendingPresses??=[]).push(event);
        edges[action]=false;
      }
    }
    held[action]=Boolean(down);
  }
  function setAnalog(x,y) {
    if (paused || controller!=='play' || !Number.isFinite(x) || !Number.isFinite(y)) return;
    x=Math.max(-1,Math.min(1,x)); y=Math.max(-1,Math.min(1,y));
    const length=Math.hypot(x,y);
    const strength=Math.round(Math.min(1,length)*BASIS_SCALE);
    if(strength!==(stick?.strength??0) || (strength && (Math.round(x*BASIS_SCALE/length)!==stick.x || Math.round(y*BASIS_SCALE/length)!==stick.z)))predictionRevision++;
    stick=strength ? {x:Math.round(x*BASIS_SCALE/length),z:Math.round(y*BASIS_SCALE/length),strength} : null;
    if(stick && playClock.state)turnStick=stick;
  }
  function playerSavePositionKey(){
    return [map.id,actor.x,actor.y,actor.z,actor.lookX,actor.lookZ,actor.lookPitch??0,actor.lookRoll??0].join('/');
  }
  function turnScript(choice=draft.choice, ability=draft.ability) {
    const x=Number(held.right)-Number(held.left);
    const z=Number(held.backward)-Number(held.forward);
    const hasDirection=['left','right','forward','backward'].some(key=>held[key] || edges[key]);
    const travel=hasDirection || stick || turnStick ? {x,z,stick} : lastTravel;
    const firstMove=hasDirection || stick || turnStick ? {
      x:Number(held.right||edges.right)-Number(held.left||edges.left),
      z:Number(held.backward||edges.backward)-Number(held.forward||edges.forward),
      stick:stick??turnStick
    } : travel;
    const pulses={...edges},plannedHeld={...held};
    let firstDirection=firstMove;
    if(ability==='input' && pulses.dash && !(map.tagPad && cast.active==='spicy' && !actor.grounded)){
      if(dashDirection){
        firstDirection={x:Number(dashDirection.right)-Number(dashDirection.left),
          z:Number(dashDirection.backward)-Number(dashDirection.forward),stick:dashDirection.stick};
      }else pulses.dash=false;
    }
    if(ability!=='input') {
      for(const key of ['jump','dash','dive','shoot','teleport','switchMode']){pulses[key]=key===ability;plannedHeld[key]=false;}
    }
    return {...travel,firstMove:firstDirection,held:plannedHeld,pulses,choice,reaction:draft.reaction,landing:draft.landing,
      basis:map.space?{...(options.cameraBasis?.(map.id,arrival)??eyeBasis())}:null};
  }
  function* turnPredictions() {
    if(controller!=='play' || loadingMap || boarded || parkedMovement)return;
    if(options.externalDriver?.(map)){
      const forecasts=options.peerPredictions?.(draft);
      if(forecasts)yield* forecasts;
      return;
    }
    const sourceMap=map, generation=predictionRevision, plan=currentMovement(), skills=currentAbilities();
    // Forecast with the equipped kit and the same ability gates as play.
    const course=raceScene(),racing=course.campaign==='Rat Race';
    const projectedSkills=racing?stepAbilities(skills):skills;
    const candidates=[...new Set([draft.choice,...turnChoices])].map(choice=>({
      choice,body:structuredClone(actor),script:turnScript(choice)
    }));
    if((skills.groundJump || skills.airJump) && draft.ability!=='jump')candidates.push({choice:'jump',body:structuredClone(actor),script:turnScript(draft.choice,'jump')});
    if((skills.groundDash || skills.airDash) && draft.ability!=='dash')candidates.push({choice:'dash',body:structuredClone(actor),script:turnScript(draft.choice,'dash')});
    const start=movementTick,worldStart=tick;
    for(const candidate of candidates){
      candidate.outcome={contact:false,landing:false};
      if(racing && course.monkey)candidate.climb=monkey.copyMotion();
    }
    for(let offset=0;offset<5*PLATE_HZ;offset+=15){
      for(const candidate of candidates){
        if(map!==sourceMap || predictionRevision!==generation)return;
        const {choice,script,outcome}=candidate;
        let {body,climb}=candidate;
        for(let i=offset;i<offset+15;i++){
          const branch=reactionChoice(script.choice,outcome.contact,outcome.landing,script),grounded=body.grounded;
          const input=turnPlateInput(script,i===0,branch);
          if(racing)applyCourseStick(input);
          if(!climb?.step(course,body,input)){
            stepPlateBody(body,input,climb?.boosted?monkeyBurstPlan:plan,sourceMap,limitX,projectedSkills,script.basis,start+i,worldStart+i+1,outcome);
            outcome.landing ||= !grounded && body.grounded;
          }
          // The same-course fall restarts this branch without changing
          // the committed input or running live pickup and record hooks.
          if(racing && !sourceMap.fallTo && fellBelowCourse(sourceMap,body)){
            body=candidate.body=spawnPlateBody(...sourceMap.spawn,sourceMap);
            climb=candidate.climb=null;
          }
          if((i-offset)%5===4 && i!==offset+14){
            yield null;
            if(map!==sourceMap || predictionRevision!==generation)return;
          }
        }
        yield {x:body.x/scale,y:body.y/scale,z:body.z/scale,choice,seconds:(offset+15)/PLATE_HZ};
      }
    }
  }
  function configureTurn(change) {
    const turn=playTurn();
    if(!change || turn?.phase!=='planning')return;
    // An unsubmitted move belongs to the current run. Turn length and
    // automatic playback remain preferences across course changes.
    if(raceScene().campaign==='Rat Race' && turn===playClock.state && !priorRaceMove){
      const {choice,ability,reaction,landing}=draft;
      priorRaceMove={choice,ability,reaction,landing};
    }
    if(turnChoices.includes(change.choice))draft.choice=change.choice;
    if(['input','jump','dash','none'].includes(change.ability))draft.ability=change.ability;
    if(turnChoices.includes(change.reaction))draft.reaction=change.reaction;
    if(turnChoices.includes(change.landing))draft.landing=change.landing;
    if([500,1000].includes(change.size))draft.size=change.size;
    if(typeof change.automatic==='boolean')draft.automatic=change.automatic;
    predictionRevision++;
    playClock.configure(draft.size,draft.automatic);
    if(usesPressureTurns(raceScene()))options.peerTurns?.()?.configure(draft);
  }
  function commitScript() {
    const script=turnScript();
    if(playClock.state?.phase==='planning')priorRaceMove=null;
    if(usesPressureTurns(raceScene()))script.wire=options.captureTurnWire?.(draft);
    if(ratRaceActive && playClock.state?.source==='network'){
      script.startTick=tick;
      script.presses=[];
    }
    return script;
  }
  function submitTurn() {
    const peer=usesPressureTurns(raceScene())?options.peerTurns?.():null;
    return peer?.active ? peer.submit(draft) : playClock.submit(commitScript());
  }
  function playTurn(){return (usesPressureTurns(raceScene()) && options.peerTurns?.()?.state) || playClock.state;}
  // The local atlas borrows the existing player. Retain only return data,
  // never another running body. Clock, control edges and plan stay here.
  function canEnterAtlas() {
    return active && controller==='play' && !atlasVisit && map===hub && movement===gravyPlan &&
      !worldFlight && driving.manual && !parkedMovement && !loadingMap && !ratRaceActive && !options.externalDriver?.(map);
  }
  function enterAtlas(ground,entry,track) {
    if(!canEnterAtlas() || !ground?.ratWorld?.atlas || ground.id!==hubId || typeof track!=='function')
      throw Error('Player unavailable for Atlas');
    const survey=surveyWindow(ground);
    atlasVisit={ground,survey,track,restore:Object.entries(actor),returnTravel:lastTravel,ended:false};
    clearInput();
    lastTravel={x:0,z:0,stick:null};
    playClock.reset();
    try{
      initializePlateBody(actor,entry.x,entry.y,ground,entry.z);
      if(!actor.grounded)throw Error('Unsupported walk entry '+entry.id);
      return actor;
    }catch(error){leaveAtlas();throw error;}
  }
  function leaveAtlas() {
    if(!atlasVisit)return;
    for(const key of Object.keys(actor))delete actor[key];
    for(const [key,value] of atlasVisit.restore)actor[key]=value;
    if(actor.logicTick!==undefined)actor.logicTick=movementTick;
    lastTravel=atlasVisit.returnTravel;
    atlasVisit=null;clearInput();playClock.reset();
  }
  function drivePlayer(input,plan,ground,limit,skills,basis,frame,outcome=null){
    stepPlateBody(actor,input,plan,ground,limit,skills,basis,frame,tick,outcome);
  }
  function oneTick(turnInput=false) {
    if(atlasVisit){
      if(atlasVisit.ended)return;
      const {ground,survey,track}=atlasVisit;
      const here=survey(actor),input=takeInput(false);
      input.teleport=false;
      tick++;
      drivePlayer(input,movement,here,ground.space.width*scale,courtyardGravy,eyeBasis(),movementTick++);
      atlasVisit.ended=Boolean(actor.warpSequence || bodyInVoid(ground,actor));
      track(atlasVisit.ended?null:here);
      return;
    }
    const previous=tick;
    moveOneTick(turnInput);
    // The signal reads the occupied position after the agreed simulation
    // frame. Never advance a reservation on a paused or speculative step.
    if(!localJungle || tick===previous || controller!=='play' || parkedMovement ||
        steppingBranch || runningBranch)return;
    const event=localJungle.step(map,ratRaceActive,actor,tick);
    if(event?.phase==='racing'){
      finishReported=false;
      ticketRace={start:tick,ranked:false,gateIndex:0,opening:localJungle.status.globs,coins:0,found:new Set(),ticket:event.id};
      if(ratRaceActive)race=ticketRace;
    }else if(event?.phase==='forfeit'){
      ticketRace=null;
      if(ratRaceActive)race=null;
    }
    if(event)localJungle.persist();
  }
  function takeInput(turnInput) {
    let input=
      {...held,stick:stick??(turnInput?turnStick:null),jump:edges.jump,dive:edges.dive,teleport:edges.teleport,dash:edges.dash,
       jumpHeld:held.jump||edges.jump,diveHeld:held.dive||edges.dive,
       shoot:edges.shoot,shootHeld:held.shoot,switchMode:edges.switchMode};
    if(controller==='play' && !playbackScript && queueDirections()){
      // One chord per accepted blend. A blocked terrain/turn admission
      // reaches neither this point nor the queue. Holding adds no presses.
      if(!actor.motion?.scanLength)admittedChord=canAdmitDirection(actor)?directions.takeChord():null;
      if(admittedChord){
        if(admittedChord.left || admittedChord.right){
          input.left=!!admittedChord.left;input.right=!!admittedChord.right;
        }
        if(admittedChord.forward || admittedChord.backward){
          input.forward=!!admittedChord.forward;input.backward=!!admittedChord.backward;
        }
      }
    }else clearDirections();
    if(turnInput && controller==='play'){
      for(const action of ['left','right','forward','backward','clutch'])input[action] ||= edges[action];
    }
    // A delayed turn retains the direction held at the dash press. A later
    // movement key cannot turn a neutral press into a burst. Spicy's airborne
    // web is a separate action on the same button.
    if(playbackScript){
      const first=appliedScript!==playbackScript;
      if(first)turnOutcome={contact:false,landing:false};
      const pending=playClock.state?.pendingPresses;
      if(pending?.length){
        // Terrain and local admission have passed. A native step has one
        // bit per action. Keep distinct taps in order, including on step one.
        const used=first?{...playbackScript.pulses}:{};
        while(pending.length && !used[pending[0].action]){
          const event=pending.shift();
          playbackScript.presses.push({...event,tick});
          used[event.action]=true;
        }
      }
      const choice=reactionChoice(playbackScript.choice,turnOutcome.contact,turnOutcome.landing,playbackScript);
      input=turnPlateInput(playbackScript,first,choice,tick);
      appliedScript=playbackScript;
    } else if(input.dash && controller==='play' && !(map.tagPad && cast.active==='spicy' && !actor.grounded)){
      if(dashDirection)Object.assign(input,dashDirection);
      else input.dash=false;
    }
    if(!playbackScript && controller==='play'){
      const x=Number(input.right)-Number(input.left),z=Number(input.backward)-Number(input.forward);
      if(x||z||input.stick)lastTravel={x,z,stick:input.stick};
      else if(!actor.vx && !actor.vz)lastTravel={x:0,z:0,stick:null};
    }
    dashDirection=null;
    turnStick=null;
    input.nookEngage=hasClutch() && Boolean(input.clutch || (!playbackScript && edges.clutch));
    input.clutch=hasClutch() && Boolean(input.clutch || actor.clutchForced);
    edges=cleanInput();
    applyCourseStick(input);
    return input;
  }
  function moveOneTick(turnInput=false) {
    if(loadingMap || (parkedMovement && !steppingBranch && !runningBranch))return;
    if(stream && map.id===hubId) {
      if(deferredPose) {
        const {pose,arrived,wireMillimetres}=deferredPose;
        if(!stream.around(pose.x,pose.z,960))return;
        placeActor(pose,{arrival:arrived,wireMillimetres});
      }
      // The apron covers a full legal blink, dash and existing fixed-point
      // velocity, including contact with a slab beyond the actor's current cell.
      const apron=Math.max(960,Math.abs(actor.vx)/scale+movement.blink+176,Math.abs(actor.vz)/scale+movement.blink+176);
      const trail=edges.teleport && actor.voidTrail;
      const recall=trail?.count?{x:trail.samples[trail.first*4+1]/scale,z:trail.samples[trail.first*4+3]/scale}:null;
      const vehicle=driving.manual?null:driving.pose;
      if(!stream.around(vehicle?.x??actor.x/scale,vehicle?.z??actor.z/scale,apron,recall)){waitingForTerrain=true;return;}
      if(!vehicle && !recall && !turnInput && !parkedMovement && controller==='play' && (actor.vx || actor.vz)){
        // Match the half-second horizon of the ordinary movement forecast.
        const lead=PLATE_HZ/2/scale;
        stream.approach(actor.x/scale,actor.z/scale,actor.vx*lead,actor.vz*lead);
      }
      waitingForTerrain=false;
    }
    tick++; mapTick++;
    if(!parkedMovement && controller==='play')stepEyeManeuver(actor);
    if (!parkedMovement && admitLocalStep && !admitLocalStep(map,{x:actor.x/scale,y:actor.y/scale,z:actor.z/scale},tick,controller)) return;
    const external=options.externalDriver?.(map) || (map.id===hubId && !driving.manual);
    const localRider=map.id===hubId && controller==='play' && !external;
    if(!parkedMovement){
      if(options.stepSandbox)options.stepSandbox(hub,localRider?actor:null,scale);
      else if(localRider)options.mobilePlates?.advance(map,actor,scale);
    }
    if(external){clearDirections();return;}
    if(boarded){
      if(boarded.form==='propeller'){
        seatTicks++;
        if(seatTicks>=rideDuration){leaveSeat();notice='Propeller ride landed';}else positionAtSeat();
      }else if(edges.jump || edges.teleport){leaveSeat();notice='Left the driving cabinet';}
      else positionAtSeat();
      edges=cleanInput();return;
    }
    const input=takeInput(turnInput);
    // One ordinary local CMC input. No synthetic button holds, extra body,
    // displacement writer, or replay of steps that arrived behind a menu.
    if(localRider && !turnInput && !playbackScript && !parkedMovement && !worldFlight &&
        movement===gravyPlan && !map.waitRoom){
      const gait=options.phoneGait?.();
      if((gait==='walk' || gait==='run') && !Object.values(input).some(Boolean) &&
         !attachedPlace() && !options.isHaulingFurniture?.(map)){
        input.forward=true;
        input.crawl=gait==='walk';
      }
    }
    const x=actor.x, y=actor.y, z=actor.z;
    const recall=input.teleport && bodyInVoid(map,actor);
    if (bonus || (map.campaign==='Subgame Zero' && !recall)) input.teleport=false;
    if (!parkedMovement && input.teleport && map.id===hubId) beforeDeparture();
    const place=!parkedMovement && map.id===hubId && attachedPlace();
    const priorPlatePose=place && bodyPose(actor);
    const skills=stepAbilities(currentAbilities());
    const basis=playbackScript?.basis ?? (map.space && controller==='play' ?
      options.cameraBasis?.(map.id,arrival) ?? eyeBasis() : null);
    // Gear transitions use exact step deadlines. Waiting for an admitted
    // step must not skip one of those deadlines or consume a pending jump.
    if (!admitLocalStep) movementTick=tick-1;
    if(!parkedMovement && controller==='play') globRun?.sample(input,skills,movementTick,mapTick);
    const activeHeld=playbackScript?.held??held;
    const stepInput=map.tagPad && cast.active==='tangy'?tangyFlight(actor,input,activeHeld,movement,scale):input;
    if(!parkedMovement && controller==='play' && map.id===hubId && options.isHaulingFurniture?.(map)){
      const sample=stepFurnitureCarrier(actor,stepInput,movement,map,limitX,skills,basis,movementTick++,tick);
      if(sample)options.onFurnitureStep?.(sample,map);
    }else{
      const frame=movementTick++,climbing=controller==='play' && monkey.step(raceScene(),actor,input);
      const plan=monkey.boosted?monkeyBurstPlan:currentMovement(),spy=map.tagPad && cast.active==='spicy';
      if(!climbing && (!spy || !stepSpyWeb(actor,input,activeHeld,skills,plan,map,scale,frame))){
        const sharedInput=spy && !actor.grounded && input.dash?{...stepInput,dash:false}:stepInput;
        const wasGrounded=actor.grounded;
        const sample=localRider && prepareMovement?.(actor,plan,map,limitX,skills,basis,frame,tick);
        drivePlayer(sharedInput,plan,map,limitX,skills,basis,frame,playbackScript?turnOutcome:null);
        if(playbackScript)turnOutcome.landing ||= !wasGrounded && actor.grounded;
        if(localRider)movementSample?.(tick,actor,sharedInput,sample);
        if(spy)catchSpySurface(actor,map,scale,[x,y,z]);
      }
    }
    if (parkedMovement)return;
    if (place && !withinCity(place,placeFoundation(place),actor)) {
      // Free travel continues across the boundary. Leave the plate body
      // on its last admitted tick, before the first step beyond its edge.
      departurePose=priorPlatePose;
      try { beforeDeparture(); } finally { departurePose=null; }
    }
    if (input.teleport && controller==='play') {
      warpSequence++;
      lastWarpWasRecall=recall;
      warpDistance=Math.round(Math.hypot(actor.x-x,actor.y-y,actor.z-z)/scale);
      if (recall) clearInput();
    }
    if(bonus){
      if(controller==='play'){
        const event=bonus.advance({x:x/scale,y:y/scale,z:z/scale},bonusPosition());
        if(event==='recover')placeActor(bonus.checkpoint,{arrival:true});
        if(event?.rideTo)placeActor(event.rideTo);
        if(event==='portal')crossBonusPortal();
        if(event==='ribbon'){
          const space=map.space;
          map={...map,space:{...space,plates:[...space.plates,...map.bonus.ribbonPlates]}};
        }
      }
      return;
    }
    const hazard=currentSweeper();
    if (fellBelowCourse(map,actor) || (hazard && near(hazard.x,hazard.y,9,22))) {
      const previous=map.id;
      moveToMap(map.fallTo&&catalog.has(map.fallTo) ? map.fallTo : map.id,true);
      if (previous!==map.id) notice='Fell to '+map.name;
      return;
    }
    if (controller==='play') {
      if(raceScene().monkey)monkey.contact(raceScene(),actor);
      storyContact();
      if(map.id===hubId)options.spiralPortals?.step(actor,scale,tick,arrival,warpSequence);
      checkRace();
      const priorGlobs=globRun?.found??0;
      if(globRun?.contact(actor.x/scale,actor.y/scale,actor.z/scale,equipment.hasMagnet(cast.active),actor.flatLaunch) && globRun.found===globRun.total) notice='Complete Gravy Glob set';
      if(map.campaign==='Subgame Zero'){
        const change=equipment.tick(map,cast.active,actor.x/scale,actor.y/scale,actor.facing,mapTick,
          input,(globRun?.found??0)-priorGlobs,actor.z/scale);
        if(change.notice)notice=change.notice;
        if(change.changed)options.onEquipment?.(equipment.save());
      }
      const pickup=currentPickup();
      if (pickup && near(...pickup.position,18,20)) {
        collectMovePickup(abilities,pickup);
        notice=cast.active==='janky' ? 'Janky Jai gained speed' : cast.active==='dicey' ? 'Puff and speed upgrade acquired' :
          (pickup.tier?'Extra jump '+pickup.tier:abilityNames[pickup.kind])+' acquired';
        options.onAbility?.(map.id,{...abilities});
      }
      findSecret();
      finish();
    } else if (localJungle?.peaksStart==null && map.exit && nearPoint(map.exit,32,60))
      moveToMap(map.next&&catalog.has(map.next)?map.next:map.id);
  }
  function step(count=1) {
    if (!active || paused || !Number.isSafeInteger(count) || count<0) return;
    for (let n=0;n<count;n++) oneTick();
    emit();
  }
  function animate(now) {
    frame=null;
    if (!active || paused) return;
    const playing=controller==='play' && !atlasVisit && !parkedMovement && !loadingMap;
    const allowTurns=playing && usesPressureTurns(raceScene());
    const link=allowTurns ? options.readNetworkPressure?.(now)??options.readBudgetPressure?.(now) : null;
    const peer=allowTurns ? options.peerTurns?.() : null;
    peer?.observePressure(now,link,draft,playClock.allowRenderFallback);
    const count=playClock.advance(now,link,playing,commitScript,peer,allowTurns);
    playbackScript=playClock.state?.phase==='playback'?playClock.state.script:null;
    if(playbackScript && !playbackScript.announced){
      playbackScript.announced=true;
      if(usesPressureTurns(raceScene()))options.onTurnPlayback?.(playClock.state);
    }
    const initialArrival=arrival;
    const initialRaceMap=controller==='play' && raceScene().campaign==='Rat Race'?raceScene():null;
    for(let i=0;i<count;i++){
      const priorTick=tick;
      oneTick(Boolean(playbackScript));
      // A warm finish can change maps without changing arrival. Let the
      // board release the old controls before any tick on the new course.
      if(initialRaceMap && raceScene()!==initialRaceMap)break;
      if(playbackScript && priorTick===tick){playClock.defer(count-i);break;}
      if(playbackScript && initialArrival!==arrival){playClock.reset();break;}
    }
    playbackScript=null;
    emit();
    if (active && !paused && getFrame) frame=getFrame(animate);
  }
  function start({mapId=hubId,actorName:name=character.name,deviceId,unlocked:found=false,records,storyFile}={}) {
    leaveAtlas();
    deferredPose=null;waitingForTerrain=false;
    beforeDeparture();
    loadingMap=null;failedMap=null;
    if (frame!==null && cancelFrame) cancelFrame(frame);
    discardRaceEdits();
    localJungle?.depart();
    clearInput(); parked=null; bonus=null; map=hub;
    ratRaceActive=false;raceExteriorVisible=true;
    equipment.restore(storyFile?.equipment);
    actorName=name; selected=findDevice(deviceId)??registeredDevices()[0];
    initializePlateBody(actor,...hub.spawn,hub);
    cast=readZeroCast(storyFile,readStoryAbilities);
    unlocked=Boolean(found); abilities=cast.members.gravy;
    warpSequence=0; warpDistance=0; lastWarpWasRecall=false;
    active=true; paused=false; tick=0; movementTick=0; playClock.reset();boarded=null;seatTicks=0;
    if (records && typeof records==='object') {
      for (const [id,time] of Object.entries(records)) {
        if ((catalog.has(id) || id===hub.sharedJungle?.raceRecordId) && Number.isSafeInteger(time) && time>0)
          bestTimes.set(id,Math.min(bestTimes.get(id)??Infinity,time));
      }
    }
    movement=gravyPlan;
    // A streamed or evidence-checked resume may leave the courtyard active.
    // Finish initializing that map's run, pose and counters before dispatch.
    moveToMap(hubId);
    if(mapId!==hubId && catalog.has(mapId))moveToMap(mapId);
    if (deviceId && selected && map.id===hubId && !loadingMap && (!hub.worldFoundation || selected.id===deviceId)) selectDevice(selected.id);
    else emit();
    if (getFrame) frame=getFrame(animate);
    return getState();
  }
  function takeControl() {
    clearInput(); emit();
  }
  function setPaused(value) {
    if (!active || paused===Boolean(value)) return;
    paused=Boolean(value); clearInput();playClock.reset({sameScene:true});
    if (frame!==null && cancelFrame) cancelFrame(frame);
    frame=paused || !getFrame ? null : getFrame(animate);
  }
  function destroy() {
    leaveAtlas();
    beforeDeparture();
    loadingMap=null;
    active=false; clearInput(); if (frame!==null && cancelFrame) cancelFrame(frame); frame=null;
  }
  function setHasDash(value) {
    if(raceScene().campaign==='Rat Race' && abilities.groundDash!==(value===true))predictionRevision++;
    abilities.groundDash=value===true;emit();
  }
  function advanceCityDrift(plates,now,serverOwnsBody){
    const drifts=plates.layout.drifts;
    let rider;
    if(map.id===hubId&&!serverOwnsBody){
      const place=attachedPlace();
      if(place)rider=drifts.get(place.id)?.place;
      else if(actor.grounded){
        for(const slab of platesAtFixed(map,actor.x,actor.z,scale)){
          if(slab.drifting&&actor.y===plateFloorAtFixed(slab,actor.x,actor.z,scale)){
            rider=drifts.get(slab.cityId??slab.id)?.place;if(rider)break;
          }
        }
        if(!rider && map.worldLayout?.workshopDrifting){
          const x=actor.x/scale,z=actor.z/scale,r=map.space.radius;
          for(const solids of [map.space.solids,map.space.roundSolids??[]]){
            for(const solid of solidsInBounds(map,x-r,x+r,z-r,z+r,solids)){
              if(!solid.cityId)continue;
              const top=solid.shape?workshopVerticalSpan(solid,actor.x,actor.z,r*scale,scale)?.top:solid.top*scale;
              if(top===actor.y){rider=drifts.get(solid.cityId)?.place;if(rider)break;}
            }
            if(rider)break;
          }
        }
      }
    }
    const x=rider?.x,z=rider?.z;
    if(plates.advance(now)&&rider){actor.x+=(rider.x-x)*scale;actor.z+=(rider.z-z)*scale;}
  }
  // Keep the original body parked. The writable copy uses this runtime's
  // normal movement step and courtyard collisions, with world actions suspended.
  function canFreezeMovement() {
    return Boolean(!parkedMovement && active && !paused && controller==='play' && map.id===hubId && driving.manual &&
      !boarded && !loadingMap && !deferredPose && !waitingForTerrain && !attachedPlace() &&
      !options.externalDriver?.(map) && !options.isHaulingFurniture?.(map));
  }
  function freezeMovement() {
    if(!canFreezeMovement())return false;
    const branch=structuredClone(actor);
    parkedMovement={actor,tick,mapTick,movementTick,lastTravel};
    actor=branch;
    clearInput();
    return true;
  }
  function stepMovementBranch(direction,count,jump,clutch) {
    if(!parkedMovement || paused || runningBranch || !['still','left','right','forward','backward'].includes(direction) ||
        !Number.isInteger(count) || count<1 || count>120)return 0;
    const before=tick;
    clearInput();
    if(direction!=='still')press(direction);
    if(jump)press('jump');
    if(clutch)press('clutch');
    steppingBranch=true;
    try {step(count);} finally {steppingBranch=false;clearInput();}
    return tick-before;
  }
  function runMovementBranch(run) {
    if(!parkedMovement)return false;
    runningBranch=Boolean(run);clearInput();playClock.reset({sameScene:true});return runningBranch;
  }
  function returnMovement() {
    if(!parkedMovement)return false;
    ({actor,tick,mapTick,movementTick,lastTravel}=parkedMovement);
    parkedMovement=null;runningBranch=false;
    clearInput();playClock.reset({sameScene:true});
    emit();return true;
  }
  function setLocalStepAdmission(fn) {admitLocalStep=fn;}
  function setCourtyardGravity(enabled) {
    if (enabled===gravityEnabled) return;
    gravityEnabled=enabled;
    setWorldLayout(baseWorldLayout,true);
  }
  function prepareCourt(){
    if(hub.worldFoundation===true)return true;
    return stream?.prepareCourt(courtPlate,960);
  }
  function notePaint(now,cost,gap,overBudget,changed,scene){
    // The home slab has already admitted its entire movement apron. Starting
    // a local preparation turn here stalls input without preparing new tiles.
    // Continue to honor remote turns and every other scene's recovery policy.
    const registered=hub.worldFoundation===true,entry=registered?hub.entryPlate:courtPlate;
    const resident=map===hub && entry && (registered || stream?.courtReady) && driving.manual && !deferredPose &&
      actor.x>=entry.minX*scale && actor.x<=entry.maxX*scale &&
      actor.z>=entry.minZ*scale && actor.z<=entry.maxZ*scale;
    playClock.notePaint(now,cost,gap,overBudget,resident?false:changed,scene);
  }
  function acceptVehicleInput(detail,keepSeparate=false) {
    const spawn=map.id===hubId?{x:actor.x/scale,y:actor.y/scale,z:actor.z/scale}:sharedGameStart;
    // Maintain separate local origins when an existing second body or live seat is present.
    if(!driving.pose && (keepSeparate || driving.preferences().manual===true))return driving.accept(detail,{...spawn,x:spawn.x+48});
    return driving.accept(detail,spawn);
  }
  return {driving,acceptVehicleInput,start,step,canEnterAtlas,enterAtlas,leaveAtlas,press,setAnalog,placeActor,faceActor,eyeBasis,turnAvatar,eyeManeuver,enterMap,enterBonusChapter,leaveBonus,enterExhibit,prepareMap,selectDevice,interact,tagMember,moveTag,storyCast,takeControl,setMovement,setHasDash,getState,destroy,clearInput,setPaused,setLocalStepAdmission,setWorldLayout,setChatPlate,refreshWorldLayout:()=>setWorldLayout(baseWorldLayout,true),
    setSceneComposer(compose){sceneComposer=compose;},get courtyardGravity(){return gravityEnabled;},
    get courtyardMap(){return hub;},
    get cityArchiveSource(){return archiveSource;},
    setRatRaceActive,setRaceExteriorVisible,captureRegisteredRace,readRegisteredRace,
    setLocalJungle(session){localJungle=session;},
    get archiveDependency(){return archiveDeck?.key;},
    playerSavePositionKey,setArchiveVisit,get mapId(){return map.id;},get playTurn(){return playTurn();},
    get networkTurn(){return usesPressureTurns(raceScene())?playTurn():null;},turnPredictions,
    configureTurn,submitTurn,prepareCourt,notePaint,get turnDraft(){return {...draft};},get predictionRevision(){return predictionRevision;},
    get parkedCourtyardPose(){
      return parked ? {x:parked.actor.x/scale,y:parked.actor.y/scale,z:parked.actor.z/scale} : null;
    },
    warmTerrain,finishPreparation:playClock.prepared,get preparingTerrain(){return Boolean(stream?.loading || warmCourse || loadingMap);},
    get preparationPending(){return playClock.preparationPending;},
    getMovementSource:()=>structuredClone(sources.get(worldFlight ? worldFlightPlan : movement)), setCourtyardGravity,setWorldFlight,setClutchForced,
    canFreezeMovement,freezeMovement,stepMovementBranch,runMovementBranch,get runningMovementBranch(){return runningBranch;},returnMovement,onMovementSample(fn,prepare){movementSample=fn;prepareMovement=prepare;},
    advanceCityDrift,onBeforePlateDeparture,visitForUtterance,capturePlateBody,validPlateBody,spawnPlateBodyAt,resumePlateBody,
    standingOnCityWorkshop:id=>supportingWorkshop()?.travel?.city.exampleId===id};
}
