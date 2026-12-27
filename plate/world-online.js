// The plate simulates the local sphere. SpacetimeDB commits the shared seats,
// motion receipts, activity state and peer positions.
import {guestDisplayName, isGraylistedWorldJoin, writeGuestName} from './online-profile.js?v=courtyard-20261202-1';
import {createSpacetimeWorld} from './spacetime-world.js?v=void-20261202-1';
import {applyPackDelta, displayPack} from './online-pack.js';
import {readSector} from './peer-sector.js';
import {recordingPresses} from './strawman-turn.js';
import {createMotionReplay} from './session-motion-replay.js';
import {createNearbyPeers} from './nearby-peers.js';
import {updateEditorConnection} from './editor-network.js';
export {readGuestName as readWorldGuestName} from './online-profile.js?v=courtyard-20261202-1';

const rest = () => ({x:0,z:0,jump:false});
const maxTimerDelay = 0x7fffffff;
const hostRetryDelay = error => Number.isSafeInteger(error.retryAfterMs) ? Math.max(0,error.retryAfterMs) : 0;
const validPose = pose => pose && Number.isSafeInteger(pose.x) && Number.isSafeInteger(pose.y) && Number.isSafeInteger(pose.z);
function validFrame(frame) {
  return frame && validPose(frame.actor) && Number.isSafeInteger(frame.tick) && typeof frame.app?.room === 'string';
}

function joinMessage(error) {
  if (error.code === 'invalid_profile') return 'The server could not restore this browser’s saved player.';
  if (error.code === 'name_limit') return 'The server has reached its limit for new names.';
  return error.message || 'The game server could not be reached.';
}

const samePose = (a,b) => a?.x===b?.x && a?.y===b?.y && a?.z===b?.z;
const legacyVisitPlaces=['spiral','rat','house','peer','halo','gears'];

export function createWorldOnline({observeJoin,onStatus=()=>{}, onFrame=()=>{}, onCatalog=()=>{}, readPlayTurn=()=>null,
    readPose=()=>null, readSpeechPose, visitForUtterance, hearUtterance, saidUtterance, readScopeYaw=()=>null, readPeerVision=()=>null, restorePose=()=>{}, browser=globalThis}={}) {
  const transport = createSpacetimeWorld(browser,(token,error)=>{
    // Initial confirmation retains its own admission and fallback rules.
    if(seat?.token!==token || current.mode!=='live')return;
    seat.endedBy=error;
    interrupt(seat);
  });
  const replay = createMotionReplay();
  let current = {mode:'idle', name:'', message:''};
  let seat = null, pendingJoin = null, released = Promise.resolve(), generation = 0;
  let lastPeerPose=null;
  let globSession=null;
  const nearby=createNearbyPeers(browser,async message=>{
    if(!seat)throw Error('Join a shared world first.');
    const owner=seat;
    const receipt=await transport.peerSignal(owner.token,message);
    if(seat===owner)schedule();
    return receipt;
  },()=>readSpeechPose ? readSpeechPose(room) : room==='world' && seat?.courtyardPose ? readPose() : lastPeerPose,()=>seat?.networkTariff,{
    visit(anchor,speak,visitRoom){
      if(!seat || room!==visitRoom || (room==='world' && !seat.courtyardPose) || seat.plateId)return false;
      return visitForUtterance?.(anchor,speak,room)===true;
    },
    hear:hearUtterance,said:saidUtterance
  });
  let reconnectTimer, reconnectDelay = 2000, reconnectName = '', reconnectResume = false;
  let reconnectNotBefore = 0;
  let timer, command, acknowledgedRest, seq, nextSync, retryUntil, retryMs, busy;
  let requestStarted=0,slowReceiptUntil=0,lastLatency=0,lastTurnSent=null;
  let pendingTurnWire=null,turnJump=false,turnDash=false;
  let motion, tap, jumped, actions, cursor, room, retainedPack, packView, reportedPose, actionReady;
  let poseReceipts, lastPoseSeq, plateMove, plateClutch, freeDestination;
  let catalogVersion=null;
  const peers = new Map();
  const now = () => browser.performance.now();

  function publish(mode, name, message, extra={}) {
    current = {mode,name,message,...extra};
    onStatus(current);
    return current;
  }
  function reset() {
    if(browser===globalThis)updateEditorConnection(null,null);
    globSession=null;
    nearby.reset();
    lastPeerPose=null;
    replay.clear();
    browser.clearTimeout(timer);
    nextSync = retryUntil = 0;
    requestStarted=slowReceiptUntil=lastLatency=0;lastTurnSent=null;
    pendingTurnWire=null;turnJump=turnDash=false;
    retryMs = 200;
    busy = false;
    command = acknowledgedRest = tap = null;
    motion = rest();
    jumped = false;
    actions = [];
    reportedPose = null;
    actionReady = false;
    plateMove=freeDestination=null;
    plateClutch=false;
    poseReceipts=0;
    catalogVersion=null;
    lastPoseSeq=0;
    cursor = room = retainedPack = packView = null;
    peers.clear();
  }
  reset();

  function release(token) {
    // Release is best effort on pagehide. Normal rejoins wait for it so that
    // this browser does not race its own old seat on a saved profile.
    return transport.leave(token);
  }
  function dropSeat() {
    generation++;
    stopReconnect();
    const previous = seat;
    seat = null;
    previous?.cancelEditRetry?.();
    reset();
    if (previous) released = release(previous.token);
  }
  function interrupt(owner) {
    dropSeat();
    publish('interrupted',owner.name,'Shared connection closed. Continue locally or rejoin the shared world.',
      {connection:'interrupted',restoreSaved:true});
  }
  function leave() {
    dropSeat();
    return publish('idle','','');
  }
  function continueLocally(){
    const {name,mode,restoreSaved}=current;
    // Retain the player's resume choice before dropping a retry or a seat
    // still waiting for its first movement confirmation.
    const restore=Boolean(restoreSaved || reconnectResume || seat?.restoreSaved ||
      current.holdScene || mode==='live' || mode==='interrupted');
    dropSeat();
    return publish('local',name,'Local play active.',{connection:'manual',restoreSaved:restore});
  }

  function acceptCatalog(catalog) {
    if (!catalog) return false;
    if (!Number.isSafeInteger(catalog.version) || catalog.version<0) return false;
    if (catalogVersion!==null && catalog.version<=catalogVersion) return true;
    try { onCatalog(catalog); } catch { return false; }
    catalogVersion=catalog.version;
    return true;
  }

  async function editPlate(change) {
    const owner=seat;
    if (!owner || current.mode!=='live' || catalogVersion===null) throw new Error('Shared plates are unavailable.');
    if (owner.editing) throw new Error('A plate change is awaiting acknowledgement.');
    const packet={...change,seq:owner.plateSeq+1};
    owner.editing=true;
    let delay=200;
    try {
      while (seat===owner) {
        let receipt;
        try { receipt=await transport.editPlate(owner.token,packet); }
        catch(error) {
          // Preserve the rejection that ended this seat, never a later one.
          if (seat!==owner && owner.endedBy!==error) break;
          if (error.protocol || (error.status>=400 && error.status<500 && ![408,429].includes(error.status))) throw error;
          await new Promise(resolve=>{
            const wait=Math.min(maxTimerDelay,Math.max(delay,hostRetryDelay(error)));
            const id=browser.setTimeout(resolve,wait);
            owner.cancelEditRetry=()=>{browser.clearTimeout(id);resolve();};
          });
          owner.cancelEditRetry=null;
          delay=Math.min(2000,delay*2);
          continue;
        }
        if (seat!==owner) break;
        if (receipt.plateSeq!==packet.seq || typeof receipt.id!=='string') throw new Error('Invalid plate edit acknowledgement.');
        owner.plateSeq=receipt.plateSeq;
        if (!acceptCatalog(receipt.catalog)) throw new Error('Plate change committed. Waiting for the shared catalogue.');
        return receipt.id;
      }
      throw new Error('The shared plate session ended.');
    } finally { owner.editing=false; }
  }

  function setWaitView(owner,view){
    if(!view||owner.waitView&&view.version<owner.waitView.version)return;
    if((owner.waitView?.currentId??null)!==view.currentId){
      nearby.reset();
      peers.clear();
      cursor=null;
    }else if(Array.isArray(view.currentRoom?.members)){
      // Once a departure is known, a return needs a new movement sample.
      const present=new Set(view.currentRoom.members.map(member=>member.id));
      for(const id of peers.keys())if(!present.has(id)){peers.delete(id);cursor=null;}
    }
    owner.waitView=view;
  }
  function accept(frame, acceptedCommand=null) {
    // The host retires speaking positions and audiences at a room change,
    // even when the returning World position is numerically identical.
    const raceChange=room!==frame.app.room && (room==='rat' || frame.app.room==='rat');
    if(raceChange || (seat.portals?.realm??'world')!==(frame.portals?.realm??'world')){
      peers.clear();nearby.reset();cursor=null;
    }
    seat.portals=frame.portals;
    setWaitView(seat,frame.waitRooms);
    const sameRoom=(frame.waitRoomId??null)===(seat.waitView?.currentId??null);
    const staleRoom=!sameRoom || frame.waitRoomVersion<seat.waitView?.version;
    if(staleRoom)frame={...frame,peers:[],peerExits:[],nearbyPeers:undefined,peerView:null};
    // A delayed full or delta frame must describe the same membership as its view.
    if(seat.waitView)frame={...frame,waitRooms:seat.waitView,waitRoomId:seat.waitView.currentId,
      waitRoomVersion:seat.waitView.version};
    lastPeerPose=frame.actor;
    const {nearbyPeers:mail,...publicFrame}=frame;
    frame=publicFrame;
    replay.observe(frame,acceptedCommand);
    const view = frame.peerView;
    const hasCursor=view?.version===1 || view?.version===2;
    const sameRoster = room === frame.app.room && hasCursor && !view.reset && cursor;
    // A late poll contributes no poses or grants. Only previously observed
    // direct members of the same interior can remain until the fresh poll.
    const retained=staleRoom && sameRoom && room==='world' && frame.app.room===room &&
      Array.isArray(seat.waitView?.currentRoom?.members);
    if(!sameRoster && !retained)peers.clear();
    if (frame.app.room !== room || !frame.packRace) retainedPack = packView = null;
    room = frame.app.room;
    cursor = hasCursor ? view.cursor : null;
    for (const peer of frame.peers || []) {
      if (peer.id === seat.id || !peer.id) continue;
      // Older gateways send a player inside another room plus a parked outer
      // body. Negotiated hub views already contain the parked coordinates.
      const sector=room==='world' && view?.version===2 && peer.sector;
      const pose = sector ? readSector(peer,frame.population?.tick??frame.tick) : peer.room === room ? peer :
        room === 'world' && peer.outer ? {...peer,...peer.outer,room,parkedIn:peer.room} : null;
      if (validPose(pose)) peers.set(peer.id,pose);
    }
    if (room === 'rat' && frame.packRace) {
      // A broken delta chain asks for a complete packet on the next poll.
      // Keep presenting the last complete roster until that arrives.
      retainedPack = applyPackDelta(retainedPack,frame.packRace);
      if (retainedPack) packView = displayPack(retainedPack);
      if (packView) {
        for (const racer of packView.racers) {
          if (validPose(racer)) peers.set(racer.id,{...racer,room});
        }
        for (const proxy of packView.strawmen) {
          if (validPose(proxy.pose)) peers.set(proxy.id,{...proxy,...proxy.pose,room,strawman:true});
        }
      }
      frame = {...frame,packRace:packView};
    }
    onFrame(frame,Array.from(peers.values()));
    nearby.observe(mail,frame.actor);
  }

  function schedule(delay=0) {
    if (!seat || busy) return;
    browser.clearTimeout(timer);
    const wait = Math.ceil(Math.max(delay,nextSync-now(),retryUntil-now(),0));
    // Browser timers accept signed 32-bit delays. Keep long host cooldowns intact.
    timer = wait > maxTimerDelay ? browser.setTimeout(()=>schedule(),maxTimerDelay) : browser.setTimeout(sync,wait);
  }
  function networkPressure(at){
    if(!seat || current.mode!=='live')return null;
    // The retry timer permits resending. Only a valid receipt releases the turn.
    if(retryUntil)return {waiting:true,interval:retryMs,retryAt:Math.max(at,retryUntil)};
    const elapsed=busy?at-requestStarted:0;
    if(elapsed>=350)return {waiting:true,interval:elapsed,retryAt:at};
    if(at<slowReceiptUntil)return {waiting:false,interval:lastLatency};
    return null;
  }
  function stopReconnect() {
    browser.clearTimeout(reconnectTimer);
    reconnectName='';
    reconnectResume=false;
    reconnectDelay=2000;
    reconnectNotBefore=0;
  }
  function retryAdmission(name,resume=false,minimumDelay=0) {
    reconnectName=name;
    reconnectResume=resume;
    reconnectNotBefore=Math.max(reconnectNotBefore,now()+minimumDelay);
    browser.clearTimeout(reconnectTimer);
    if (browser.document?.hidden || browser.navigator?.onLine===false) return;
    const wait=Math.ceil(Math.max(reconnectDelay,reconnectNotBefore-now()));
    reconnectTimer=browser.setTimeout(()=>{
      if (reconnectName!==name || seat || browser.document?.hidden || browser.navigator?.onLine===false) return;
      if (now()<reconnectNotBefore) {retryAdmission(name,resume);return;}
      const pose=resume ? null : readPose();
      if (resume || pose) void join(name,pose,true);
      else retryAdmission(name);
    },Math.min(wait,maxTimerDelay));
    reconnectDelay=Math.min(60000,reconnectDelay*2);
  }
  function makeCommand() {
    if (freeDestination) {
      const pose=freeDestination===true?readPose():freeDestination;freeDestination=null;
      return pose?{seq:seq++,...rest(),action:'',pose}:{seq:seq++,...rest(),action:'plateLeave'};
    }
    if (seat.courtyardPose && !seat.portals?.control && !seat.plateId && room==='world') {
      const pose=seat.resumePose ?? readPose(true);
      // Park at the last visible point before handing an activity to the server.
      if (pose && (!actions.length || (!actionReady && !samePose(pose,reportedPose)))) {
        if (actions.length) actionReady=true;
        if (acknowledgedRest?.pose && samePose(acknowledgedRest.pose,pose)) return acknowledgedRest;
        return {seq:seq++, ...rest(), action:'', pose};
      }
    }
    actionReady=false;
    const jump = jumped || (motion.jump && !turnJump);
    const action = actions.shift() || '';
    const move=seat.plateId && !action && plateMove;
    const dir=move?.kind==='dash'?move:(motion.x || motion.z ? motion : tap || motion);
    tap = null;
    jumped = false;
    const clutch=seat.plateId && !action && plateClutch;
    plateMove=null;
    if (!move && !clutch && !dir.x && !dir.z && !jump && !action && acknowledgedRest && !acknowledgedRest.pose) return acknowledgedRest;
    return {seq:seq++,x:dir.x,z:dir.z,jump,action,...(move?{plateMove:move.kind}:{}),...(clutch?{clutch:true}:{})};
  }
  function captureTurnWire({choice,ability}) {
    if(!seat || nearby.turns?.active)return null;
    const direction=motion.x || motion.z?motion:tap??motion;
    const sign=choice==='reverse'?-1:choice==='stop'?0:1;
    return {x:sign*direction.x,z:sign*direction.z,jump:ability==='jump' || ability==='input' && (jumped || (motion.jump && !turnJump)),action:actions[0]??'',
      ...(seat.plateId && ability==='dash'?{plateMove:'dash'}:{}),...(plateClutch?{clutch:true}:{})};
  }
  function makeTurnCommand(turn) {
    // Refresh the seat during planning without consuming a future input.
    if(turn.phase!=='playback')return acknowledgedRest??{seq:seq++,...rest(),action:''};
    if(seat.courtyardPose && !seat.plateId && room==='world')return makeCommand();
    const first=turn!==lastTurnSent;
    lastTurnSent=turn;
    const wire=turn.script?.wire??rest();
    if(first && recordingPresses(turn)){
      turnJump=motion.jump;
      if(turn.script.pulses.dash && (motion.x || motion.z))turnDash=true;
    }
    if(first){jumped=false;tap=null;plateMove=null;if(wire.action && wire.action===actions[0])actions.shift();}
    return {seq:seq++,x:wire.x,z:wire.z,jump:first && wire.jump,action:first?wire.action||'':'',
      ...(first && wire.plateMove?{plateMove:wire.plateMove}:{}),...(wire.clutch?{clutch:true}:{})};
  }
  async function sync() {
    const owner = seat;
    if (!owner || busy) return;
    const turn=readPlayTurn();
    // A packet with an uncertain receipt must retry its original sequence.
    const roomBeforeSync=room;
    busy = true;
    requestStarted=now();
    const packet = command ??= pendingTurnWire || (turn && current.mode==='live'?makeTurnCommand(turn):makeCommand());
    if(packet===pendingTurnWire)pendingTurnWire=null;
    // During a direct race the participants exchange detailed movement.
    // The shared pack only receives its coarse control/roster updates.
    nextSync = now() + (turn?.peer ? 200 : nearby.position() ? 1000 : room === 'world' && !owner.plateId ? 200 : 50);
    let delay = 0;
    try {
      const observe=packet===acknowledgedRest && Boolean(packet.pose) && room==='world';
      const vision=readPeerVision();
      const yaw=vision?.hubPeers===false?null:readScopeYaw();
      const witness=owner.r11;delete owner.r11;
      // Keep retry bytes stable even when the gateway reuses an idle pose
      // sequence. The native tape advances on its own consecutive logic ticks.
      if(owner.driverReady && !owner.drivePacket && !owner.driver.stopped){
        const start=currentStart();
        if(!start || !packet.pose || packet.action)owner.driver.stop();
        else{
          const run=owner.driver.take(start.occurrence,start.view?.booking?.mark.number??0);
          if(run && owner.lockPulse)run.push(owner.lockPulse);
          if(run && JSON.stringify({...packet,r11Drive:run}).length<=2048)owner.drivePacket=run;
          else owner.driver.stop();
        }
      }
      const drive=owner.drivePacket;
      const data = await transport.sync(owner.token,drive?{...packet,r11Drive:drive}:packet,cursor,
        retainedPack?.delta?.cursor,catalogVersion,yaw,observe,owner.waitView?.version,vision,witness);
      if (seat !== owner) return;
      if (!validFrame(data?.frame) || data.accepted !== packet.seq ||
            (packet.pose && (data.frame.app.room!=='world' || (!samePose(data.frame.actor,packet.pose) &&
              !data.frame.portals?.control && data.frame.portals?.cross?.seq!==packet.seq)))) {
        throw Object.assign(new Error('The game server returned an invalid movement acknowledgement.'),{protocol:true});
      }
      if(witness?.length===5 && owner.driver){
        if(data.r11?.hash===witness[4] && data.r11.seatId===owner.id)owner.driverReady=true;
        else owner.driver.stop();
      }
      if(drive){
        const ack=data.r11Drive;
        delete owner.drivePacket;
        if(!ack || ack.seatId!==owner.id || ack.occurrence!==drive[0] || ack.mark!==drive[1] ||
           ack.from!==drive[2] || ack.to!==drive[3] || ack.seq!==packet.seq || ack.proof!==drive[5] ||
           (drive.length===7 && ack.commitment?.press!==drive[6][0]) ||
           (owner.arrival?.commitment && owner.arrival.commitment.press!==ack.commitment?.press)){
          owner.driver.stop();
        }else{
          owner.arrival=ack;
          if(ack.commitment?.end?.reason==='signal')owner.driver.stop();
          if(drive.length===7)delete owner.lockPulse;
        }
      }
      command = null;
      if (packet.pose && packet.seq!==lastPoseSeq) {
        lastPoseSeq=packet.seq;
        poseReceipts++;
      }
      reportedPose = data.frame.app.room==='world' ? data.frame.actor : null;
        acknowledgedRest = !data.frame.portals?.cross && !packet.plateMove && !packet.clutch &&
          !packet.x && !packet.z && !packet.jump && !packet.action ? packet : null;
      acceptCatalog(data.catalog);
      lastLatency=Math.max(0,now()-requestStarted);
      slowReceiptUntil=lastLatency>=350?now()+Math.min(2000,lastLatency):0;
      retryMs = 200;
      retryUntil = 0;
      // The callback belongs to this admitted seat only, after its private
      // connection and exact first pose have passed the ordinary sync checks.
      if(owner.firstReceipt){
        const received=owner.firstReceipt;delete owner.firstReceipt;
        if(current.mode==='joining' && current.connection==='confirming' &&
           packet.seq===1 && packet.pose && samePose(data.frame.actor,packet.pose) && !data.frame.plateId)
          owner.r11=received(owner.id,data.accepted,data.frame.tick,owner.start?driver=>{owner.driver=driver;}:null);
      }
      if (current.connection !== 'connected') publish('live',owner.name,owner.name+' · Online',
        {connection:'connected',profileStatus:owner.profileStatus});
      if (owner.resumePose) {
        restorePose(owner.resumePose);
        owner.resumePose=null;
      }
      if(browser===globalThis&&typeof data.editorVersion==='string'){
        owner.editorCall??=packet=>transport.editorLibrary(owner.token,packet);
        updateEditorConnection(owner.editorCall,data.editorVersion);
      }
      owner.plateId=data.frame.plateId??null;
      if (!owner.plateId) plateClutch=false;
      accept(data.frame,packet);
      if (!owner.plateId && acknowledgedRest && !motion.x && !motion.z && !motion.jump && !tap && !jumped && !actions.length) {
        delay = browser.document?.hidden ? 1500 : peers.size || data.frame.actor.y ? 200 : 600;
      }
    } catch (error) {
      if (seat !== owner) return;
      if (error.protocol || [400,401,403,404,405,409,410,422].includes(error.status)) {
        if(current.mode==='live'){interrupt(owner);return;}
        seat = null;
        reset();
        released = release(owner.token);
        if(owner.manual){
          publish(owner.holdScene?'interrupted':'local',owner.name,joinMessage(error),{connection:'manual',restoreSaved:owner.restoreSaved});
          return;
        }
        if (owner.courtyardPose && error.status===401 && roomBeforeSync==='world') {
          publish('local',owner.name,'Seat expired · Reconnecting',{connection:'retrying'});
          retryAdmission(owner.name,Boolean(owner.resumePose));
          return;
        }
        publish('error',owner.name,joinMessage(error));
        return;
      }
      if (current.connection !== 'retrying') publish(current.mode,owner.name,peers.size ?
        'Reconnecting · Nearby positions are last known.' : 'Connection interrupted · retrying',
        {connection:'retrying',profileStatus:owner.profileStatus,holdScene:current.holdScene});
      // The previous request may already have committed. Resend the exact
      // packet and sequence until acknowledged before sampling another input.
      retryUntil = now() + Math.max(retryMs,hostRetryDelay(error));
      retryMs = Math.min(2000,retryMs * 2);
    } finally {
      if (seat === owner) { busy = false; schedule(delay); }
    }
  }

  function join(rawName,position,background=false,manual=false) {
    if (seat) return Promise.resolve(current);
    if (pendingJoin && (current.mode==='joining' || (background && current.mode==='local'))) return pendingJoin;
    const name = guestDisplayName(rawName);
    if (!name) return Promise.resolve(publish('error','','Enter a name of 1–20 letters, numbers, spaces, underscores, or hyphens.'));
    const attempt = ++generation;
    const observation=manual && position && !background && current.mode==='idle' ? observeJoin?.() : null;
    const previous = pendingJoin;
    const holdScene=current.mode==='interrupted';
    if (!background) {
      stopReconnect();
      publish('joining',name,'Joining the game server…',{holdScene});
    }
    const run = (async () => {
      await previous;
      await released;
      if (attempt !== generation) return current;
      let joined;
      try {
        joined = await transport.join(name,position);
        if (attempt !== generation) { await release(joined.token); return current; }
        if (!validFrame(joined.frame)) throw new Error('The server returned an incomplete World frame.');
        if (position && (joined.courtyardPose!==1 || !validPose(joined.admissionPose) || joined.frame.app.room!=='world')) {
          throw new Error('This server cannot connect the current sphere. Local play continues.');
        }
        reset();
        stopReconnect();
        seat = {id:joined.id,token:joined.token,name:joined.displayName || name,profileStatus:joined.profileStatus,manual,holdScene,restoreSaved:!position,
            courtyardPose:joined.courtyardPose===1,plateParticipation:joined.plateParticipation===1,plateClutch:joined.plateClutch===1,
            plateSeq:joined.plateSeq ?? 0,editing:false,networkTariff:joined.networkTariff,
            visitPlaces:new Set(Array.isArray(joined.visitPlaces)?joined.visitPlaces:legacyVisitPlaces)};
        seat.start=sharedStart(seat,joined.jungleStart);
        acceptCatalog(joined.catalog);
        // Confirm the saved server position on the wire first. Until its
        // receipt arrives, the local character can keep playing on its plate.
        if (!position && seat.courtyardPose && joined.frame.app.room==='world' && validPose(joined.frame.actor)) {
          const {x,y,z}=joined.frame.actor;
          seat.resumePose={x,y,z};
        }
        // A redelivered join may already carry an acknowledged motion sequence.
        seq = (joined.frame.motionReceipt?.seq ?? 0) + 1;
        if(observation && seq===1 && joined.accepted===0)
          seat.firstReceipt=observation(seat.id,transport.publicDatabase(seat.token),
            joined.r11===1?offer=>{seat.r11=offer;}:null,joined.frame.population?.tick);
        writeGuestName(seat.name,browser);
        room=joined.frame.app.room;
        publish('joining',seat.name,'Waiting for the first server acknowledgement…',{connection:'confirming',holdScene});
        schedule();
      } catch (error) {
        if (attempt !== generation) return current;
        if (joined) {
          seat = null;
          reset();
          released = release(joined.token);
        }
        if(manual){
          stopReconnect();
          const canResume=error.code==='resume_required';
          publish(holdScene?'interrupted':'local',name,joinMessage(error),{
            connection:'manual',restoreSaved:!position || canResume,canResume,localHost:error.code==='local_host_required'
          });
        } else if (error.code==='local_host_required') {
          stopReconnect();
          writeGuestName(name,browser);
          publish('local',name,error.message,{localHost:true});
        } else if (isGraylistedWorldJoin(error)) {
          const busyName = error.code === 'profile_busy' || error.code === 'name_in_use';
          writeGuestName(name,browser);
          if (busyName) {
            stopReconnect();
            publish('local',name,'Name already in use · Local play only');
          } else {
            const message=error.code==='room_full'?'World full · Playing locally until a seat opens':'Local play · Retrying game server';
            if (current.mode!=='local' || current.message!==message) {
              publish('local',name,message,{connection:'retrying'});
            }
            retryAdmission(name,!position,hostRetryDelay(error));
          }
        } else {
          stopReconnect();
          publish('error',name,joinMessage(error),{canResume:error.code==='resume_required'});
        }
      }
      return current;
    })();
    pendingJoin = run;
    run.finally(()=>{ if (run === pendingJoin) pendingJoin = null; });
    return run;
  }

  function input(value={}) {
    if (!seat) return;
    if (seat.plateId && seat.plateClutch && typeof value.clutch==='boolean' && value.clutch!==plateClutch) {
      plateClutch=value.clutch;
      schedule();
    }
    const x = Math.sign(Number(value.x) || 0), z = Math.sign(Number(value.z) || 0);
    if(seat.plateId && (value.plateMove==='dive' || (value.plateMove==='dash' && (x || z)))){
      plateMove={kind:value.plateMove,x,z};schedule();
    }
    const jump = Boolean(value.jump);
    // A script-owned jump and dash chord must not leak into the next
    // command. Releasing one axis of a diagonal is not a new direction.
    const timed=room==='rat' && recordingPresses(readPlayTurn());
    if((!x && !z) || value.edge==='move')turnDash=false;
    else if(timed && value.edge==='dash'){turnDash=true;tap=null;}
    if (x === motion.x && z === motion.z && jump === motion.jump) return;
    if(jump && !motion.jump){turnJump=timed;jumped=!timed;}
    if((x || z) && !turnDash)tap={x,z};
    motion = {x,z,jump};
    nearby.input(motion);
    schedule();
  }
  function clearInput() {
    plateMove=null;
    plateClutch=false;
    motion = rest();
    nearby.input(motion);
    jumped = false;turnJump=turnDash=false;
    tap = null;
    schedule();
  }
  function action(value) {
    if(seat?.portals?.realm && seat.portals.realm!=='world')return false;
    if (!seat || typeof value !== 'string' || !value || actions.length >= 8) return false;
    if (value.startsWith('visit:') && !seat.visitPlaces.has(value.slice(6))) return false;
    actions.push(value);
    schedule();
    return true;
  }

  browser.addEventListener?.('pagehide',leave);
  browser.addEventListener?.('blur',clearInput);
  function wakeReconnect() {
    if (reconnectName && !pendingJoin) {reconnectDelay=2000;retryAdmission(reconnectName,reconnectResume);}
  }
  browser.addEventListener?.('online',wakeReconnect);
  browser.document?.addEventListener?.('visibilitychange',()=>{
    if (browser.document.hidden) {clearInput();browser.clearTimeout(reconnectTimer);}
    else {
      wakeReconnect();
      // Resume idle World and race polls under the normal sync and retry deadlines.
      if (acknowledgedRest && !seat?.plateId && (room==='rat' || (room==='world' && acknowledgedRest.pose))) schedule();
    }
  });
  function audit() {
    if (seat?.plateId) return {status:'plate-inputs',plateId:seat.plateId};
    if (seat?.courtyardPose && room==='world') return {status:'pose-receipts',count:poseReceipts,seq:lastPoseSeq};
    return replay.audit();
  }
  function beginGlobRun(runId,levelId) {
    globSession=null;
    if(!seat || current.mode!=='live') return;
    const owner=seat;
    const ready=transport.beginGlobRun(owner.token,runId,levelId);
    // An abandoned run may never submit its controls.
    ready.catch(()=>{});
    globSession={runId,owner,ready};
  }
  async function completeGlobRun(runId,proof) {
    const session=globSession;
    if(!session || session.runId!==runId || session.owner!==seat) return null;
    // Reserve the upload's place before a new start can supersede this run.
    // A final receipt still belongs in device history after the player leaves.
    try {return await transport.completeGlobRun(session.owner.token,runId,proof,session.ready);}
    catch(error){
      if(seat!==session.owner && session.owner.endedBy!==error)return null;
      throw error;
    }
  }
  function globEconomy() {
    return seat && current.mode==='live' ? transport.globEconomy(seat.token) : null;
  }
  function axiomGauge(packet){
    if(!seat||current.mode!=='live')throw Error('Connect to the shared World to use the community gauge.');
    return transport.axiomGauge(seat.token,packet);
  }
  function creatorCurrency(packet){
    if(!seat||current.mode!=='live')throw Error('Connect to the shared World to open the currency exchange.');
    return transport.creatorCurrency(seat.token,packet);
  }
  async function workRecord(packet){
    const owner=seat;
    if(!owner||current.mode!=='live')throw Error('Connect to a shared World to open work records.');
    const result=await transport.workRecord(owner.token,packet);
    if(seat!==owner)throw Error('The shared World session ended.');
    return result;
  }
  function collectGlobSet(completionId){
    if(!seat||current.mode!=='live')throw new Error('Connect to the shared World to mine Gravy Globs.');
    return transport.collectGlobSet(seat.token,completionId);
  }
  // The join offer has no authority by itself. Keep every action on the
  // original live connection, including a response arriving after a reconnect.
  function currentStart(){
    return current.mode==='live' && room==='world' && seat && !seat.plateId &&
      !seat.portals?.control && (!seat.portals?.realm||seat.portals.realm==='world')
      ?seat.start:null;
  }
  function sharedStart(owner,offer){
    if(offer?.course!=='rat-001/super-s9-r11-1'||!Number.isSafeInteger(offer.go)||
       ![offer.occurrence,offer.terrain,offer.grid].every(v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v)))return;
    let view=null,busy=false;
    const handle={course:offer.course,go:offer.go,occurrence:offer.occurrence,terrain:offer.terrain,get view(){return view;},
      get lockId(){
        const booking=view?.booking,report=owner.arrival;
        if(currentStart()!==handle || current.connection!=='connected' || !booking || view.closed ||
           view.commitment || owner.lockPulse || owner.driver?.stopped || !owner.driverReady ||
           report?.commitment || !report?.onMark || report.mark!==booking.mark.number ||
           report.worldTick>=offer.go || report.support!==booking.mark.support)return null;
        return [offer.occurrence,owner.id,booking.at,booking.mark.number].join('/');
      },
      lockStart(id){
        if(!id || id!==handle.lockId)return false;
        const pulse=owner.driver.press();
        if(!pulse)return false;
        owner.lockPulse=pulse;
        nextSync=now();schedule();
        return true;
      },
      get lockStatus(){
        const event=owner.arrival?.commitment?.end??view?.commitment?.end;
        if(event?.reason==='departure')return 'Left block · Departure recorded';
        if(view?.closed || event?.reason==='signal' || owner.arrival?.commitment?.boundary)return 'Booking ended · Start unconfirmed';
        if(!view?.booking || !owner.driverReady)return '';
        if(owner.driver.stopped || event)return 'Start tracking interrupted';
        if(current.connection!=='connected')return 'Waiting for connection';
        if(owner.lockPulse)return 'Checking lock';
        return owner.arrival?.commitment?'Locked · Stay inside':'';
      },
      async request(op){
        if(currentStart()!==handle||busy||!['book','read'].includes(op))throw Error('Check the current reservation.');
        busy=true;
        try{
          const reply=await transport.jungleStart(owner.token,{op,occurrence:offer.occurrence});
          if(currentStart()!==handle)throw Error('The shared session ended.');
          const b=reply.booking;
          if(!['course','terrain','grid','occurrence','go'].every(k=>reply[k]===offer[k])||
             reply.capacity!==100||!Number.isInteger(reply.count)||reply.count<0||reply.count>100||
             !Number.isSafeInteger(reply.tick)||reply.closed!==(reply.tick>=reply.go)||
             (view && (reply.tick<view.tick||reply.count<view.count))||
             (b && (b.seatId!==owner.id||b.driver!==owner.name||b.owner!==owner.name||
               !Number.isInteger(b.mark?.number)||b.mark.number<1||b.mark.number>100))||
             (op==='book'&&!b)||(view?.booking&&JSON.stringify(view.booking)!==JSON.stringify(b)))
            throw Error('Reservation response changed.');
          view=reply;
        }finally{busy=false;}
      }};
    return Object.freeze(handle);
  }
  async function waitRoom(command){
    const owner=seat;
    if(!owner?.waitView||current.mode!=='live')throw Error('Wait 4 Me is unavailable on this host.');
    const changed='The room changed. Review its current admission and try again.';
    // Never renew an older approval by attaching the latest roster version.
    if(command.version!==undefined && command.version!==owner.waitView.version)throw Error(changed);
    const receipt=await transport.waitRoom(owner.token,{...command,version:owner.waitView.version});
    if(seat!==owner)throw Error('The shared session ended.');
    if(!receipt.view||!Number.isSafeInteger(receipt.view.version))throw Error('Invalid room receipt.');
    setWaitView(owner,receipt.view);
    schedule();
    if(receipt.stale || (command.op==='plateQuote' && receipt.view.version!==owner.waitView.version))throw Error(changed);
    return command.op==='plateQuote'?{plateTerms:receipt.plateTerms??null}:owner.waitView;
  }
  async function portalCommand(packet){
    const owner=seat;
    if(!owner||current.mode!=='live')throw Error('Connect to the shared World for portal progression.');
    const result=await transport.portalCommand(owner.token,packet);
    if(owner!==seat)throw Error('The shared World session ended.');
    schedule();
    return result;
  }
  return {get publicDatabase(){return seat?transport.publicDatabase(seat.token):null;},
    get jungleStart(){return currentStart();},
    join,leave,continueLocally,input,clearInput,action,audit,editPlate,waitRoom,get waitView(){return seat?.waitView;},nearby,beginGlobRun,completeGlobRun,globEconomy,creatorCurrency,axiomGauge,collectGlobSet,state:()=>current,
    networkPressure,captureTurnWire,admitTurnWire(turn){
      if(!seat || !turn.script?.wire)return;
      if(!(seat.courtyardPose && !seat.plateId && room==='world'))pendingTurnWire=makeTurnCommand(turn);
      nextSync=now();schedule();
    },portalCommand,workRecord,get portalState(){return seat?.portals;},
    reviveVisit(){
      if(!seat || current.mode!=='live')throw new Error('Connect to Play Online to join a shared Revive room.');
      const id=seat.token;
      return packet=>transport.revive(id,packet);
    },
    spectate:transport.spectate,get canPark(){return !pendingJoin && (!seat || (room==='world' && !actions.length && !command?.action));},
    canVisit:id=>Boolean(seat?.visitPlaces.has(id)),
    get supportsPlatePlay(){return Boolean(seat?.plateParticipation && seat.courtyardPose);},
    sharedPlateInFlight(){return Boolean(seat && (seat.plateId || command?.action?.startsWith('platePlay:') || actions.some(a=>a.startsWith('platePlay:'))));},
    resumeFreeTravel(){
      actions=actions.filter(a=>!a.startsWith('platePlay:'));
      freeDestination=true;schedule();
    },
    freeTravel(pose){if(!seat?.plateId || !validPose(pose))return false;freeDestination=pose;schedule();return true;},
    get courtyardPose(){return Boolean(seat?.courtyardPose && !seat.plateId && !seat.portals?.control);}};
}
