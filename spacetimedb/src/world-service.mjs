import {
  WORLD_HZ, advanceWorldSeat, applyWorldCommand, captureWorldProgress, createWorldSeat,
  parseWorldCommand, parseWorldPose, restoreWorldProgress, worldFrame, worldReleaseAllowed, worldVisitIds
} from './world/authority.mjs';
import { advancePackRace, packParticipant, placePackRacer } from './world/pack-race.mjs';
import { applyPlateEdit, parsePlateEdit, plateCatalog } from './plate-catalog.mjs';
import { peerDiscovery } from './world/peer-rendezvous.mjs';
import {applyPlateParticipation,projectedPlateSeat} from './plate-participation.mjs';
import {advanceWorldNews,attachNewsReaders} from './newsroom-world.mjs';
import {addSimulatedTravel} from './creator-currency.mjs';
import {editorVersion} from './editor-library.mjs';
import {readRaceSpectators} from './world/race-spectator.mjs';
import {readWaitBook,waitFrame,speechSeats} from './wait-rooms.mjs';
import {portalFrame,samePortalRealm,stepPortalNetwork} from './portal-service.mjs';

const leaseMs = 30_000;
const heartbeatMs = 5_000;
const seatLimit = 100; // The existing three-band race protocol supports 100 entrants.
const uuidV4 = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const failure = (status, code, error, extra = {}) => ({ status, code, error, ...extra });
const invalidSession = () => failure(400, 'invalid_join', 'Invalid world session identifier.');
export function spectateWorld(db, now) {
  // Reading a committed race sample must not retire, advance or renew any seat.
  return readRaceSpectators(db,now,leaseMs);
}
const expired = () => failure(401, 'seat_expired', 'Seat expired. Join again.');

function parseJSON(text, limit) {
  if (typeof text !== 'string' || text.length > limit) return null;
  try { return JSON.parse(text); } catch { return null; }
}

function displayName(raw) {
  if (typeof raw !== 'string' || raw.length > 160) return null;
  const name = raw.normalize('NFKC').trim().replace(/ +/g, ' ');
  return /^[\p{L}\p{N}][\p{L}\p{N}_\- ]{0,19}$/u.test(name) ? name : null;
}

function storeProgress(db, profileKey, seat) {
  const progress = captureWorldProgress(seat);
  if(seat.portalReturn)progress.digitalVisit={realm:seat.portalRealm,back:seat.portalReturn};
  if (seat.admissionPose) {
    progress.plateControlled = true;
    if (seat.app.room === 'world') {
      const { x, y, z } = seat.actor;
      progress.worldBody = { x, y, z };
    }
  }
  const encoded = JSON.stringify(progress);
  const previous = db.worldProfile.key.find(profileKey);
  if (!previous) db.worldProfile.insert({ key: profileKey, progress: encoded });
  else if (previous.progress !== encoded) db.worldProfile.key.update({ key: profileKey, progress: encoded });
}

function retire(db, row, seat, now) {
  const end=Math.min(now,seat.lastSeen+leaseMs);
  if(seat.plateRun)seat=projectedPlateSeat(seat,end,()=>plateCatalog(db,undefined,end));
  if (!seat.packRace) advanceWorldSeat(seat,end);
  storeProgress(db, row.profileKey, seat);
  db.worldSeat.id.delete(row.id);
}

function readRoster(db, now) {
  const rows = new Map(), seats = [];
  for (const row of Array.from(db.worldSeat.iter())) {
    const seat = JSON.parse(row.body);
    if (now - seat.lastSeen >= leaseMs) retire(db, row, seat, now);
    else {
      rows.set(row.id, row);
      seats.push(seat);
    }
  }
  return { rows, seats };
}

function commitSeat(db, row, seat) {
  const body = JSON.stringify(seat);
  if (row.body === body) return;
  db.worldSeat.id.update({ ...row, body });
  // A live seat is durable. Its last committed progress moves to the profile
  // in the same transaction that retires it, including after a host restart.
  if (!row.body) storeProgress(db, row.profileKey, seat);
}

function viewOptions(peerCursor = '', packCursor = '') {
  const options = { peerProtocol: 1, packProtocol: 1, peerCursor, packCursor };
  if (peerCursor.startsWith('{')) {
    const view = parseJSON(peerCursor, 512);
    if(view?.pv===2){
      options.peerProtocol=2;
      options.hubPeers=view.hubPeers!==false;
      if(Array.isArray(view.ahead) && view.ahead.length<=2 && view.ahead.every(id=>typeof id==='string' && /^[a-f0-9]{16}$/.test(id)) &&
        Number.isInteger(view.bytes) && view.bytes>=192 && view.bytes<=768){
        options.ahead=view.ahead;options.aheadBytes=view.bytes;
      }
      if(Number.isSafeInteger(view.r) && view.r>=0 && view.r<=1000000000)options.range=view.r;
      const lens=view.s;
      if(Array.isArray(lens) && lens.length===6 && lens.every(Number.isSafeInteger) &&
          lens.slice(0,3).every(n=>Math.abs(n)<=1000000000) && Math.abs(lens[3])<=3142 &&
          Math.abs(lens[4])<=1571 && lens[5]>=1 && lens[5]<=1571){
        const [x,y,z,yaw,pitch,halfAngle]=lens,cp=Math.cos(pitch/1000);
        options.lens={x,y,z,dx:Math.sin(yaw/1000)*cp,dy:Math.sin(pitch/1000),dz:Math.cos(yaw/1000)*cp,cos:Math.cos(halfAngle/1000)};
      }
    }
    options.peerCursor = typeof view?.cursor === 'string' ? view.cursor : '';
    options.observe = view?.observe===true;
    if(Number.isSafeInteger(view?.waitVersion))options.waitVersion=view.waitVersion;
    options.spatialWhisper = view?.spatialWhisper === 1;
    options.chatEntries = options.spatialWhisper && view?.chatEntries === 1;
    if (Number.isSafeInteger(view?.catalogVersion) && view.catalogVersion >= 0) options.catalogVersion = view.catalogVersion;
    if (Number.isFinite(view?.scopeYaw) && Math.abs(view.scopeYaw) <= Math.PI) options.scopeYaw = view.scopeYaw;
  }
  return options;
}

function joined(db, row, seat, seats, now,worldNow=now) {
  const book=readWaitBook(db,seats,now);
  const newsReaders=seat.app.room==='world'&&db.worldNewsDesk?advanceWorldNews(db,worldNow,()=>plateCatalog(db,undefined,worldNow)):undefined;
  const catalog=plateCatalog(db,undefined,worldNow);
  const frame = worldFrame(seat, seats.filter(s=>samePortalRealm(s,seat)&&book.locations[s.id]===book.locations[seat.id]),now,
    {...viewOptions(),readPlateCatalog:()=>catalog});
  attachNewsReaders(db,frame.population,newsReaders);
  if(db.portalPlayer)frame.portals=portalFrame(db,seat,row.profileKey.split('/')[0]);
  commitSeat(db, row, seat);
  return {
    id: seat.id, displayName: seat.displayName, peerProtocol: 2, componentProtocol: 1, plateParticipation:1, plateClutch:1, accepted: seat.lastSeq, frame,
    plateSeq: seat.lastPlateEdit?.seq ?? 0, catalog, visitPlaces:worldVisitIds,
    ...(seat.admissionPose ? { courtyardPose: 1, admissionPose: seat.admissionPose } : {})
  };
}

export function joinWorld(db, sender, now, rawName, sessionId, poseJSON) {
  if (!uuidV4.test(sessionId)) return invalidSession();
  const name = displayName(rawName);
  if (!name) return failure(400, 'invalid_name', 'Enter a player name of 1–20 letters, numbers, spaces, underscores, or hyphens.');
  const pose = poseJSON ? parseWorldPose(parseJSON(poseJSON, 128)) : null;
  if (poseJSON && !pose) return failure(400, 'invalid_pose', 'Invalid courtyard position.');

  const sessionKey = sender + '/' + sessionId.toLowerCase();
  const profileKey = sender + '/' + name.toLowerCase();
  const { rows, seats } = readRoster(db, now);
  const previous = db.worldAdmission.sessionKey.find(sessionKey);
  if (previous) {
    if (previous.profileKey !== profileKey) return failure(409, 'join_conflict', 'This session already used another name.');
    const id = previous.serial.toString(16).padStart(16, '0');
    const seat = seats.find(s => s.id === id);
    if (!seat) return failure(409, 'join_ended', 'The previous join ended. Use a fresh session identifier.');
    const committedTime = Math.ceil((seat.epochTick + seat.tick) * 1000 / WORLD_HZ);
    return joined(db, rows.get(id), seat, seats, committedTime,now);
  }
  if (seats.some(s => rows.get(s.id).profileKey === profileKey)) return failure(409, 'profile_busy', 'Another seat is using this profile.');
  if (seats.some(s => s.displayName.toLowerCase() === name.toLowerCase())) return failure(409, 'name_in_use', 'That display name is already in use.');
  if (seats.length >= seatLimit) return failure(429, 'room_full', 'World is full.');

  const savedRow = db.worldProfile.key.find(profileKey);
  const saved = savedRow && JSON.parse(savedRow.progress);
  let initialPose = pose;
  if (saved?.parkedBody) {
    const { x, y, z } = saved.parkedBody;
    const parked = parseWorldPose({ x, y, z });
    if (parked && pose && (x !== pose.x || y !== pose.y || z !== pose.z)) {
      return failure(409, 'resume_required', 'Resume the saved World body to continue.');
    }
    initialPose = parked ?? initialPose;
  } else if (!initialPose && saved?.plateControlled) initialPose = parseWorldPose(saved.worldBody);
  const admission = db.worldAdmission.insert({ serial: 0n, sessionKey, profileKey });
  const id = admission.serial.toString(16).padStart(16, '0');
  const seat = createWorldSeat(id, name, now, initialPose);
  if (saved) restoreWorldProgress(seat, saved);
  if(saved?.digitalVisit?.back){seat.portalRealm=saved.digitalVisit.realm;seat.portalReturn=saved.digitalVisit.back;}
  const row = db.worldSeat.insert({ id, profileKey, body: '' });
  seats.push(seat);
  return joined(db, row, seat, seats, now);
}

export function syncWorld(db, sender, now, sessionId, commandJSON, peerCursor, packCursor) {
  if (!uuidV4.test(sessionId)) return invalidSession();
  const command = parseWorldCommand(parseJSON(commandJSON, 2048));
  if (!command || peerCursor.length > 512 || packCursor.length > 128) return failure(400, 'invalid_input', 'Invalid world control input.');
  const admission = db.worldAdmission.sessionKey.find(sender + '/' + sessionId.toLowerCase());
  if (!admission) return expired();
  const { rows, seats } = readRoster(db, now);
  const id = admission.serial.toString(16).padStart(16, '0');
  const seat = seats.find(s => s.id === id);
  if (!seat) return expired();
  if (command.pose && (!seat.admissionPose || seat.app.room !== 'world')) return failure(409, 'pose_unavailable', 'This seat uses its own movement.');
  if(seat.portalRealm && seat.portalRealm!=='world' && command.action)return failure(409,'portal_realm','Walk through the return portal first.');
  if (command.action === 'equipComponent' && seat.app.room !== 'world') return failure(409, 'component_room', 'Components apply in free roam.');
  if (command.released && !worldReleaseAllowed(seat)) return failure(409, 'release_unavailable', 'Release edges require equipped free-roam gears.');
  const replay = command.seq === seat.lastSeq && JSON.stringify(command) === JSON.stringify(seat.lastCommand);
  if (!replay && command.seq !== seat.lastSeq + 1) return failure(409, 'sequence_conflict', 'World input sequence mismatch.', { expected: seat.lastSeq + 1 });

  let recordedTravel=false;
  const newsReaders=seat.app.room==='world'&&db.worldNewsDesk?advanceWorldNews(db,now,()=>plateCatalog(db,undefined,now)):undefined;
  let riderCatalog;
  const readPlateCatalog=()=>riderCatalog??=plateCatalog(db,undefined,now);
  if (seat.plateRun || command.action.startsWith('platePlay:') || command.action==='plateLeave') {
    const version=Number(db.worldCatalog.id.find(1)?.version??0);
    const travel={walking:0,running:0};
    const onTravel=db.currencyObjective?(mode,units)=>{travel[mode]+=units;}:undefined;
    const failure=applyPlateParticipation(seat,command,now,replay,version,readPlateCatalog,onTravel);
    if (failure) return failure;
    recordedTravel=Boolean(travel.walking||travel.running);
    if(recordedTravel)addSimulatedTravel(db,sender,travel);
  }
  const options=viewOptions(peerCursor,packCursor);
  options.readPlateCatalog=readPlateCatalog;
  const capabilityChanged=Boolean(seat.spatialWhisper)!==Boolean(options.spatialWhisper) || Boolean(seat.chatEntries)!==Boolean(options.chatEntries);
  if(options.chatEntries) seat.chatEntries=1;
  else delete seat.chatEntries;
  if (options.spatialWhisper) seat.spatialWhisper=1;
  else delete seat.spatialWhisper;
  // A repeated neutral plate pose asks for a fresh observation. Its rendered
  // clock is derived from committed time. Moving, changing roster/scope,
  // and the periodic lease heartbeat still commit in this transaction.
  const observing=options.observe && replay && command.pose && !command.x && !command.z && !command.jump &&
    !seat.app.racing && now-seat.lastSeen<heartbeatMs;
  const priorRoster=seat.peerRoster;
  const racing = packParticipant(seat);
  const changed = racing ? seats.filter(packParticipant) : [seat];
  const portalBefore={...seat.actor,room:seat.app.room,warp:seat.warp,realm:seat.portalRealm||'world'};
  if (racing) advancePackRace(seats, now, advanceWorldSeat);
  if (!applyWorldCommand(seat, command, now, racing)) throw new Error('An admitted control failed World simulation.');
  seat.lastSeen = now;
  if (!replay && !racing && packParticipant(seat)) placePackRacer(seat, seats);
  if (!packParticipant(seat)) {
    delete seat.packRace;
    delete seat.packViewBase;
  }
  const book=readWaitBook(db,seats,now);
  if(db.portalPlayer && !replay && !command.action && !book.locations[seat.id]){
    stepPortalNetwork(db,seat,sender,portalBefore,now,!command.pose && (seat.portalControl||!seat.admissionPose));
  }
  if(command.action||book.locations[seat.id]){delete seat.portalRace;delete seat.portalControl;}
  const realmSeats=seats.filter(other=>samePortalRealm(seat,other));
  if(options.peerProtocol===2 && options.peerCursor && seat.app.room==='world' && !book.locations[seat.id]){
    const source=seat.portalRealm||'world';
    options.exits=seats.filter(other=>other.peerExit?.realm===source && !samePortalRealm(seat,other) &&
      now>=other.peerExit.at && now-other.peerExit.at<=2000).map(other=>({id:other.id,...other.peerExit}));
  }
  const frame = worldFrame(seat,realmSeats.filter(other=>book.locations[other.id]===book.locations[seat.id]),now,options);
  attachNewsReaders(db,frame.population,newsReaders);
  if(db.portalPlayer && !book.locations[seat.id])frame.portals=portalFrame(db,seat,sender);
  frame.waitRoomId=book.locations[seat.id]??null;
  frame.waitRoomVersion=book.version;
  if(db.worldWaitRooms&&options.waitVersion!==book.version)frame.waitRooms=waitFrame(db,book,seat,seats);
  const speakers=speechSeats(db,book,seats);
  frame.nearbyPeers = peerDiscovery(db,speakers.find(s=>s.id===seat.id),speakers,now);
  if(!observing || recordedTravel || capabilityChanged || priorRoster!==seat.peerRoster){
    for (const other of changed) commitSeat(db, rows.get(other.id), other);
  }
  const catalog = plateCatalog(db, options.catalogVersion,now);
  return { accepted: seat.lastSeq, frame, editorVersion:editorVersion(db,admission.profileKey), ...(catalog ? { catalog } : {}) };
}

export function editWorldPlate(db, sender, now, sessionId, editJSON) {
  if (!uuidV4.test(sessionId)) return invalidSession();
  const edit = parsePlateEdit(editJSON);
  if (!edit) return failure(400, 'invalid_plate_edit', 'Choose a community plate or enter a name and an HTTP(S) link without embedded credentials.');
  const admission = db.worldAdmission.sessionKey.find(sender + '/' + sessionId.toLowerCase());
  if (!admission) return expired();
  const id = admission.serial.toString(16).padStart(16, '0');
  const row = db.worldSeat.id.find(id);
  if (!row) return expired();
  const seat = JSON.parse(row.body);
  if (now - seat.lastSeen >= leaseMs) {
    retire(db, row, seat, now);
    return expired();
  }
  if (seat.app.room !== 'world' && edit.seq !== seat.lastPlateEdit?.seq) {
    return failure(409, 'plate_room', 'Return to the World to edit its plates.');
  }
  const result = applyPlateEdit(db, seat, edit,now,sender);
  if (!result.error) {
    seat.lastSeen = now;
    commitSeat(db, row, seat);
  }
  return result;
}

export function leaveWorld(db, sender, now, sessionId) {
  if (!uuidV4.test(sessionId)) return invalidSession();
  const admission = db.worldAdmission.sessionKey.find(sender + '/' + sessionId.toLowerCase());
  if (admission) {
    const id = admission.serial.toString(16).padStart(16, '0');
    const row = db.worldSeat.id.find(id);
    if (row) retire(db, row, JSON.parse(row.body), now);
  }
  return { ok: true };
}
