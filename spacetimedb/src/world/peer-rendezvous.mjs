import {packParticipant} from './pack-race.mjs';
import {worldMovementModel} from './authority.mjs';

const near = 16000;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const denied=(status,error)=>({status,error});
function purposes(a,b) {
  if(!a || !b || a.id===b.id || a.app.room!==b.app.room)return [];
  const dx=a.actor.x-b.actor.x,dy=a.actor.y-b.actor.y,dz=a.actor.z-b.actor.z;
  const allowed=[];
  const sharedRace=packParticipant(a) && packParticipant(b);
  if((a.app.room==='world' || sharedRace) && dx===0 && dy===0 && dz===0)allowed.push('whisper');
  if(sharedRace && dx*dx+dy*dy+dz*dz<near*near)allowed.push('race');
  return allowed;
}
function activeLinks(db,seats,now) {
  const records=[];
  for(const row of Array.from(db.worldPeerLink.iter())) {
    const link=JSON.parse(row.state);
    if((link.phase!=='open' && link.until<=now) ||
      !purposes(seats.get(link.from),seats.get(link.to)).includes(link.kind))db.worldPeerLink.id.delete(row.id);
    else records.push(link);
  }
  return records;
}
export function peerDiscovery(db,own,roster,now) {
  if(!db.worldPeerLink)return undefined;
  const seats=new Map(roster.map(s=>[s.id,s]));
  const peers=[];
  for(const s of roster){
    const kinds=purposes(own,s);
    if(kinds.length)peers.push({id:s.id,name:s.displayName,kinds});
  }
  const links=activeLinks(db,seats,now).filter(l=>l.from===own.id || l.to===own.id).map(l=>{
    const initiator=l.from===own.id, peer=initiator?l.to:l.from;
    return {id:l.id,kind:l.kind,phase:l.phase,peer,name:seats.get(peer).displayName,initiator,anchor:l.anchor,
      ...(!initiator && l.phase==='offer'?{description:l.offer}:{}),
      ...(initiator && l.phase==='answer'?{description:l.answer}:{})};
  });
  return {peers,links};
}
export function signalWorldPeer(db,sender,now,sessionId,messageJSON) {
  if(!uuid.test(sessionId) || messageJSON.length>65536)return denied(400,'Invalid rendezvous request.');
  let message;try{message=JSON.parse(messageJSON);}catch{return denied(400,'Invalid rendezvous request.');}
  if(!message || !uuid.test(message.id))return denied(400,'Invalid rendezvous identifier.');
  const admission=db.worldAdmission.sessionKey.find(sender+'/'+sessionId.toLowerCase());
  const id=admission?.serial.toString(16).padStart(16,'0');
  const seats=new Map();
  for(const row of db.worldSeat.iter()){
    const s=JSON.parse(row.body);if(now-s.lastSeen<30000)seats.set(s.id,s);
  }
  if(!seats.has(id))return denied(401,'World seat expired.');
  const active=activeLinks(db,seats,now);
  const own=active.filter(l=>l.from===id || l.to===id);
  let link=active.find(l=>l.id===message.id);
  if(message.op==='invite'){
    if(link)return link.from===id && link.to===message.peer && link.kind===message.kind?{ok:true}:denied(409,'Invitation conflict.');
    if(!purposes(seats.get(id),seats.get(message.peer)).includes(message.kind))return denied(409,'Players are outside the eligible coordinates.');
    if(own.some(l=>l.from===id || l.phase!=='invited') || active.filter(l=>l.to===message.peer).length>=4)
      return denied(409,'Another connection or invitation is already pending.');
    link={id:message.id,from:id,to:message.peer,kind:message.kind,phase:'invited',until:now+30000};
    db.worldPeerLink.insert({id:link.id,state:JSON.stringify(link)});return {ok:true};
  }
  if(!link || (link.from!==id && link.to!==id))return message.op==='close'?{ok:true}:denied(404,'Peer invitation ended.');
  if(message.op==='close'){db.worldPeerLink.id.delete(link.id);return {ok:true};}
  if(message.op==='accept' && id===link.to && link.phase==='invited'){
    if(active.some(l=>l!==link && l.phase!=='invited' && [link.from,link.to].some(p=>p===l.from || p===l.to)))return denied(409,'A participant is busy.');
    for(const l of active)if(l!==link && [link.from,link.to].some(p=>p===l.from || p===l.to))db.worldPeerLink.id.delete(l.id);
    link.phase='accepted';
    if(link.kind==='race')link.anchor=[link.from,link.to].map(p=>{
      const s=seats.get(p),{x,y,z,vy}=s.actor,{speed,jump,gravity}=worldMovementModel(s);
      return {pose:{x,y,z,vy,steps:0},component:{speed,jump,gravity}};
    });
    else {const {x,y,z}=seats.get(id).actor;link.anchor={x,y,z};}
  }else if((message.op==='offer' && id===link.from && link.phase==='accepted') ||
           (message.op==='answer' && id===link.to && link.phase==='offer')){
    if(typeof message.sdp!=='string' || message.sdp.length>60000 || !message.sdp.startsWith('v=0') ||
       !/^m=application /m.test(message.sdp) || /^m=(audio|video) /m.test(message.sdp))return denied(400,'Invalid data-channel description.');
    link[message.op]=message.sdp;link.phase=message.op;
    if(message.op==='answer')delete link.offer;
  }else if(message.op==='open' && id===link.from && link.phase==='answer'){
    link.phase='open';delete link.offer;delete link.answer;
  }else if(message.op===link.phase && ((id===link.from && ['open','offer'].includes(message.op)) ||
    (id===link.to && message.op==='answer')))return {ok:true};
  else return denied(409,'Peer invitation has changed.');
  link.until=now+30000;
  db.worldPeerLink.id.update({id:link.id,state:JSON.stringify(link)});return {ok:true};
}
