import {packParticipant} from './pack-race.mjs';
import {worldMovementModel} from './authority.mjs';
import {raceTurnView,advanceRaceTurn} from './race-turn.mjs';
import {readWaitBook,speechSeats} from '../wait-rooms.mjs';
import {replayDigest} from '../../../plate/replay-digest.js';

const leaseMs = 30000;
const raceContactRadiusMm = 16000;
// Earshot is a spatial speech setting. Camera and discovery rings can vary independently.
export const WHISPER_HEARING_RADIUS_MM = 16000;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const denied = (status,error) => ({status,error});
const pose = ({x,y,z}) => ({x,y,z});
const samePlace = (a,b) => a.x===b.x && a.y===b.y && a.z===b.z;
const distanceSquared = (a,b) => (a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2;
// Private plate runs and challenge races have no shared speaking space.
const speechRoom = s => s?.app.room==='world' && !s.plateRun ? 'world' :
  s && packParticipant(s) ? 'rat' : null;
const canVisit = s => s?.spatialWhisper===1 && (speechRoom(s)==='rat' || (speechRoom(s)==='world' && s.admissionPose));
const scope=s=>s?.portalRealm && s.portalRealm!=='world'?'digital/'+s.portalRealm:s?.waitAccess?.id??null;
const permitsSpeech=s=>s?.waitAccess?.canSpeak!==false;
const primary = l => l.kind==='visit' || l.kind==='race';
const involves = (l,id) => l.from===id || l.to===id;
const hearingId = (visit,listener) => visit.id+'/'+listener;
const insert = (db,record) => db.worldPeerLink.insert({id:record.id,state:JSON.stringify(record)});
const update = (db,record) => db.worldPeerLink.id.update({id:record.id,state:JSON.stringify(record)});

function eligible(a,b,kind) {
  if (!a || !b || a.id===b.id) return false;
  if (kind==='visit') return permitsSpeech(a) && canVisit(a) && canVisit(b) && scope(a)===scope(b) && speechRoom(a)===speechRoom(b);
  return kind==='race' && packParticipant(a) && packParticipant(b) && distanceSquared(a.actor,b.actor) < raceContactRadiusMm**2;
}

function audience(visit,seats,location=visit.anchor) {
  return Array.from(seats.values()).filter(s=>s.id!==visit.from && s.id!==visit.to &&
    scope(s)===(visit.waitScope??null) && speechRoom(s)===visit.room && distanceSquared(s.actor,location) < WHISPER_HEARING_RADIUS_MM**2);
}

function activeRecords(db,seats,now) {
  const links=new Map(), grants=[];
  for (const row of Array.from(db.worldPeerLink.iter())) {
    const record=JSON.parse(row.state);
    if (record.kind==='utterance') {
      if (record.until>now) grants.push(record);
      else db.worldPeerLink.id.delete(row.id);
    } else links.set(row.id,record);
  }
  function drop(id) {
    links.delete(id);
    db.worldPeerLink.id.delete(id);
  }
  for (const link of links.values()) {
    if (link.kind==='hearing') continue;
    const recipient=seats.get(link.to);
    if (link.kind==='speech') {
      if (!canVisit(recipient) || !permitsSpeech(recipient) || scope(recipient)!==(link.waitScope??null) || recipient.chatEntries!==1 || speechRoom(recipient)!==link.room ||
          !samePlace(link.anchor,recipient.actor) || link.until<=now) drop(link.id);
      continue;
    }
    if (!eligible(seats.get(link.from),recipient,link.kind) ||
        (link.phase!=='open' && !link.turn && link.until<=now) ||
        (link.kind==='visit' && (scope(recipient)!==(link.waitScope??null) || link.room!==speechRoom(recipient) || (link.anchor && !samePlace(link.anchor,recipient.actor))))) drop(link.id);
  }
  // A hearing channel belongs to this visit and this public earshot. A player
  // who enters after acceptance must also be able to hear the next utterance.
  for (const visit of links.values()) {
    if (!['visit','speech'].includes(visit.kind) || !visit.anchor) continue;
    for (const listener of audience(visit,seats)) {
      if (!canVisit(listener)) continue;
      const id=hearingId(visit,listener.id);
      const existing=links.get(id);
      if (existing) {
        if (!['open','unavailable'].includes(existing.phase) && existing.until<=now) {
          existing.phase='unavailable';
          delete existing.offer; delete existing.answer;
          update(db,existing);
        }
      } else {
        const link={id,visitId:visit.id,kind:'hearing',from:visit.from,to:listener.id,
          anchor:visit.anchor,room:visit.room,waitScope:visit.waitScope??null,...(visit.kind==='speech'?{here:true}:{}),phase:'accepted',until:now+leaseMs};
        insert(db,link);
        links.set(id,link);
      }
    }
  }
  for (const link of links.values()) {
    if (link.kind!=='hearing') continue;
    const listener=seats.get(link.to);
    if (!links.has(link.visitId) || !canVisit(listener) || scope(listener)!==(link.waitScope??null) || speechRoom(listener)!==link.room || distanceSquared(listener.actor,link.anchor) >= WHISPER_HEARING_RADIUS_MM**2) drop(link.id);
  }
  return {links,grants};
}

function closeLink(db,links,link) {
  if (link.kind==='hearing') {
    // A listener can leave a channel without vetoing somebody else's visit.
    link.phase='unavailable';
    delete link.offer; delete link.answer;
    update(db,link);
    return;
  }
  const visitId=link.id;
  for (const record of links.values()) {
    if (record.id===visitId || record.visitId===visitId) db.worldPeerLink.id.delete(record.id);
  }
}

// Read the same earshot as a local grant, including before the first speakHere.
// Discovery creates no speaking session, hearing link or utterance for a review.
function localEarshot(own,seats,links) {
  const active=Array.from(links.values()).find(l=>l.kind==='speech' && l.from===own.id);
  const at=active??{from:own.id,to:own.id,anchor:own.actor,room:speechRoom(own),waitScope:scope(own)};
  const ids=audience(at,seats).filter(s=>canVisit(s) &&
    (!active || links.get(hearingId(active,s.id))?.phase!=='unavailable')).map(s=>s.id);
  return replayDigest(JSON.stringify(ids.sort()));
}

export function peerDiscovery(db,own,roster,now) {
  if (!db.worldPeerLink) return undefined;
  const seats=new Map(roster.map(s=>[s.id,s]));
  const {links,grants}=activeRecords(db,seats,now);
  const peers=[];
  for (const s of roster) {
    const kinds=[];
    if (eligible(own,s,'visit')) kinds.push('whisper');
    if (eligible(own,s,'race')) kinds.push('race');
    if (kinds.length) peers.push({id:s.id,name:s.displayName,kinds});
  }
  const whisperGrants=[];
  for (const grant of grants) {
    const linkId=grant.listeners[own.id];
    if (linkId && scope(own)===(grant.waitScope??null)) whisperGrants.push({linkId,eventId:grant.eventId,visitId:grant.visitId,
      anchor:grant.anchor,room:grant.room,speaker:grant.speaker,name:grant.name});
  }
  const visible=[];
  for (const link of links.values()) {
    if (link.kind==='speech' || link.phase==='unavailable' || !involves(link,own.id)) continue;
    const initiator=link.from===own.id, peer=initiator?link.to:link.from;
    if(link.turn?.disputeSeen?.[initiator?0:1])continue;
    visible.push({id:link.id,kind:link.kind,phase:link.phase,peer,name:seats.get(peer).displayName,
      initiator,anchor:link.anchor,...(link.turns?{turns:true,rtcEpoch:link.rtcEpoch??0,turn:raceTurnView(link,initiator?0:1)}:{}),...(link.here?{here:true}:{}),chatEntries:seats.get(peer).chatEntries===1,
      ...(link.kind!=='race'?{room:link.room,visitId:link.visitId??link.id,
        utterances:whisperGrants.filter(g=>g.linkId===link.id).slice(-8).map(g=>g.eventId)}:{}),
      ...(!initiator && link.phase==='offer'?{description:link.offer}:{}),
      ...(initiator && link.phase==='answer'?{description:link.answer}:{})});
  }
  const localSpeech=Boolean(canVisit(own)&&permitsSpeech(own));
  const review=localSpeech && own.chatEntries===1 && speechRoom(own)==='world' && (!own.portalRealm || own.portalRealm==='world');
  return {peers,links:visible,spatialWhisper:1,localSpeech,hearingRadiusMm:WHISPER_HEARING_RADIUS_MM,whisperGrants,
    ...(review?{localEarshot:localEarshot(own,seats,links)}:{})};
}

function utteranceReply(grant) {
  return {ok:true,anchor:grant.anchor,room:grant.room,eventId:grant.eventId,listeners:Object.values(grant.listeners),
    unavailableListeners:grant.unavailableListeners};
}

function authorizeUtterance(db,seats,records,visit,eventId,now) {
  if (typeof eventId!=='string' || !uuid.test(eventId)) return denied(400,'Invalid utterance identifier.');
  const recent=records.grants.filter(g=>g.visitId===visit.id);
  const prior=recent.find(g=>g.eventId===eventId);
  if (prior) return utteranceReply(prior);
  if (visit.phase!=='open') return {status:409,code:'whisper_connecting',error:'The recipient is still connecting.'};
  // Resolve the audience at the instant the speaking actor occupies the recipient’s
  // coordinates. Its durable seat, held controls, and return position stay intact.
  const speaker=seats.get(visit.from), origin=pose(speaker.actor);
  try {
    Object.assign(speaker.actor,visit.anchor);
    const listeners=visit.kind==='speech'?{}:{[visit.to]:visit.id};
    let unavailableListeners=0;
    for (const seat of audience(visit,seats,speaker.actor)) {
      const id=hearingId(visit,seat.id), phase=records.links.get(id)?.phase;
      if (!canVisit(seat) || phase==='unavailable') { unavailableListeners++; continue; }
      if (phase!=='open') return {status:409,code:'whisper_connecting',error:'A nearby listener is still connecting.'};
      listeners[seat.id]=id;
    }
    // Preserve a bounded receipt window without blocking ordinary speech.
    if (recent.length>=128) {
      recent.sort((a,b)=>a.until-b.until);
      db.worldPeerLink.id.delete(recent[0].id);
    }
    const grant={id:'utterance/'+visit.id+'/'+eventId,kind:'utterance',until:now+leaseMs,
      visitId:visit.id,eventId,speaker:speaker.id,name:speaker.displayName,anchor:pose(speaker.actor),
      room:visit.room,waitScope:visit.waitScope??null,listeners,unavailableListeners};
    insert(db,grant);
    return utteranceReply(grant);
  } finally { Object.assign(speaker.actor,origin); }
}

export function signalWorldPeer(db,sender,now,sessionId,messageJSON) {
  if (!uuid.test(sessionId) || typeof messageJSON!=='string' || messageJSON.length>65536)
    return denied(400,'Invalid rendezvous request.');
  let message;
  try { message=JSON.parse(messageJSON); } catch { return denied(400,'Invalid rendezvous request.'); }
  if (typeof message?.id!=='string' || message.id.length>53) return denied(400,'Invalid rendezvous identifier.');
  const parts=message.id.split('/');
  if (!uuid.test(parts[0]) || parts.length>2 || (parts.length===2 && !/^[a-f0-9]{16}$/.test(parts[1])))
    return denied(400,'Invalid rendezvous identifier.');
  const admission=db.worldAdmission.sessionKey.find(sender+'/'+sessionId.toLowerCase());
  const id=admission?.serial.toString(16).padStart(16,'0');
  const roster=[];
  for (const row of db.worldSeat.iter()) {
    const s=JSON.parse(row.body);
    if (now-s.lastSeen<leaseMs) roster.push(s);
  }
  if (!roster.some(s=>s.id===id)) return denied(401,'World seat expired.');
  const seats=new Map(speechSeats(db,readWaitBook(db,roster),roster).map(s=>[s.id,s]));
  const records=activeRecords(db,seats,now), active=records.links;
  let link=active.get(message.id);
  const primaries=Array.from(active.values()).filter(primary);
  if (message.op==='speakHere') {
    if (parts.length!==1 || Object.keys(message).some(k=>!['op','id'].includes(k))) return denied(400,'Invalid local speech.');
    const speaker=seats.get(id);
    if (!canVisit(speaker) || !permitsSpeech(speaker) || speaker.chatEntries!==1) return denied(409,'Local speech is unavailable in this room.');
    if (link) return link.kind==='speech' && link.from===id
      ? {ok:true,anchor:link.anchor,room:link.room} : denied(409,'Speech identifier in use.');
    const previous=Array.from(active.values()).find(l=>l.kind==='speech' && l.from===id);
    if(previous) closeLink(db,active,previous);
    link={id:message.id,from:id,to:id,kind:'speech',phase:'open',anchor:pose(speaker.actor),
      room:speechRoom(speaker),waitScope:scope(speaker),until:now+leaseMs};
    insert(db,link);
    return {ok:true,anchor:link.anchor,room:link.room};
  }
  if (message.op==='invite') {
    if (parts.length!==1) return denied(400,'Invalid invitation identifier.');
    if (!link && records.grants.some(g=>g.visitId===message.id)) return denied(409,'Invitation identifier already used.');
    if (link) return link.from===id && link.to===message.peer && link.kind===message.kind?{ok:true}:denied(409,'Invitation conflict.');
    if (!eligible(seats.get(id),seats.get(message.peer),message.kind)) return denied(409,'Players cannot meet here.');
    if (primaries.some(l=>involves(l,id) && (l.from===id || l.phase!=='invited')) ||
        primaries.filter(l=>l.to===message.peer).length>=4) return denied(409,'Another connection or invitation is already pending.');
    link={id:message.id,from:id,to:message.peer,kind:message.kind,phase:'invited',until:now+leaseMs,turnOffer:message.kind==='race' && message.turns===true,
      ...(message.kind==='visit'?{room:speechRoom(seats.get(id)),waitScope:scope(seats.get(id))}:{})};
    insert(db,link);
    return {ok:true};
  }
  if (!link || !involves(link,id)) return ['close','turnDisputeSeen'].includes(message.op)?{ok:true}:denied(404,'Peer invitation ended.');
  if (message.op==='close') { closeLink(db,active,link); return {ok:true}; }
  if(message.op==='reconnectRace'){
    if(link.kind!=='race' || !link.turns || !link.turn)return denied(409,'No pressure race to reconnect.');
    if(message.rtcEpoch!==(link.rtcEpoch??0))return {ok:true};
    if(now<(link.reconnectAt??0))return {ok:true};
    link.rtcEpoch=(link.rtcEpoch??0)+1;link.reconnectAt=now+10000;
    link.phase='accepted';link.until=now+leaseMs;delete link.offer;delete link.answer;
    update(db,link);return {ok:true};
  }
  if(link.rtcEpoch && ['offer','answer','open'].includes(message.op) && message.rtcEpoch!==link.rtcEpoch)return {ok:true};
  if(message.op==='turnDisputeSeen'){
    if(!link.turn?.dispute || link.turn.id!==message.round)return denied(409,'No disputed turn.');
    const seen=link.turn.disputeSeen??=[false,false];
    seen[id===link.from?0:1]=true;
    if(seen.every(Boolean))closeLink(db,active,link);else update(db,link);
    return {ok:true};
  }
  if (['turnHold','turnPlan','turnDone','turnMissingBoundary'].includes(message.op)) {
    const result=advanceRaceTurn(link,id===link.from?0:1,message);
    if(result.ok)update(db,link);
    return result;
  }
  if (message.op==='utter') {
    if (!['visit','speech'].includes(link.kind) || id!==link.from) return denied(403,'Only the visiting speaker can speak on this visit.');
    if (Object.keys(message).some(k=>!['op','id','eventId'].includes(k))) return denied(400,'Unexpected utterance data.');
    return authorizeUtterance(db,seats,records,link,message.eventId,now);
  }
  if (message.op==='accept' && id===link.to && link.phase==='invited') {
    const competing=primaries.filter(l=>l!==link && (involves(l,link.from) || involves(l,link.to)));
    if (competing.some(l=>l.phase!=='invited')) return denied(409,'A participant is busy.');
    for (const l of competing) closeLink(db,active,l);
    link.phase='accepted';
    link.turns=link.turnOffer && message.turns===true;
    if (link.kind==='race') link.anchor=[link.from,link.to].map(p=>{
      const s=seats.get(p),{x,y,z,vy}=s.actor,{speed,jump,gravity}=worldMovementModel(s);
      return {pose:{x,y,z,vy,steps:0},component:{speed,jump,gravity}};
    });
    else link.anchor=pose(seats.get(id).actor);
  } else if ((message.op==='offer' && id===link.from && link.phase==='accepted') ||
             (message.op==='answer' && id===link.to && link.phase==='offer')) {
    if (typeof message.sdp!=='string' || message.sdp.length>60000 || !message.sdp.startsWith('v=0') ||
        !/^m=application /m.test(message.sdp) || /^m=(audio|video) /m.test(message.sdp)) return denied(400,'Invalid data-channel description.');
    link[message.op]=message.sdp;
    link.phase=message.op;
    if (message.op==='answer') delete link.offer;
  } else if (message.op==='open' && id===link.from && link.phase==='answer') {
    link.phase='open';
    delete link.offer;
    delete link.answer;
  } else if (message.op===link.phase && ((id===link.from && ['open','offer'].includes(message.op)) ||
    (id===link.to && message.op==='answer'))) return {ok:true};
  else return denied(409,'Peer invitation has changed.');
  link.until=now+leaseMs;
  update(db,link);
  return {ok:true};
}
