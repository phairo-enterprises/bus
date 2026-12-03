import {room as combatRoom,join,leave,step,validInput,LIMIT} from '../../plate/revive/combat.js';
import {roundLobby,startRound,advanceRound,SEATS} from '../../plate/revive/round-arena.js';

const leaseMs=30000, tickMs=1000/30, maxBatch=6;
const modes=new Set(['round','combat']);
const uuid=/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
const failure=(status,error)=>({status,error});
const fresh=(mode,now)=>({clock:now,members:{},pending:{},state:mode==='round'?roundLobby():combatRoom()});

function departure(room,mode,key) {
  const {id}=room.members[key];
  delete room.members[key];
  delete room.pending[id];
  if(mode==='combat'||room.state.phase==='waiting')leave(room.state,id);
  else if(room.state.phase==='playing'){
    room.state.phase='interrupted';
    room.state.events=[{tick:room.state.tick,type:'departure',player:id}];
  }
}
function advance(room,mode,now){
  if(mode==='round' && room.state.phase!=='playing')return;
  const due=Math.floor((now-room.clock)/tickMs),count=Math.min(due,12);
  for(let i=0;i<count && (mode==='combat'||room.state.phase==='playing');i++){
    const commands={};
    for(const [id,queue] of Object.entries(room.pending)){
      if(queue.length)commands[id]=queue.shift();
      if(!queue.length)delete room.pending[id];
    }
    if(mode==='round')advanceRound(room.state,commands); else step(room.state,commands);
  }
  if(count>0)room.clock=due>12?now:room.clock+count*tickMs;
}
function readRoom(db,mode,now){
  const row=db.reviveRoom.mode.find(mode);
  let room=row?JSON.parse(row.body):fresh(mode,now);
  for(const [key,m] of Object.entries(room.members)){
    if(now-m.lastSeen>=leaseMs)departure(room,mode,key);
  }
  if(!Object.keys(room.members).length)room=fresh(mode,now);
  else advance(room,mode,now);
  return room;
}
function frame(room,member=null){
  const names=Object.fromEntries(Object.values(room.members).map(m=>[m.id,m.name]));
  return {id:member?.id??null,accepted:member?.last??0,names,state:room.state};
}

export function watchRevive(db,now,mode){
  if(!modes.has(mode))return failure(400,'Unknown Revive room.');
  return frame(readRoom(db,mode,now));
}

// The World session authenticates the player. The separate visit ID protects a
// replacement room seat from delayed input, leave, and retried admissions.
export function reviveCommand(tx,session,encoded){
  if(typeof encoded!=='string'||encoded.length>2048 || !uuid.test(session))return failure(400,'Invalid Revive request.');
  const now=Number(tx.timestamp.microsSinceUnixEpoch/1000n),db=tx.db;
  const admission=db.worldAdmission.sessionKey.find(tx.sender.toHexString()+'/'+session.toLowerCase());
  const station=admission && db.worldSeat.id.find(admission.serial.toString(16).padStart(16,'0'));
  const outer=station && JSON.parse(station.body);
  if(!outer || now-outer.lastSeen>=leaseMs)return failure(401,'Reconnect the World seat.');
  let packet;
  try{packet=JSON.parse(encoded);}catch{return failure(400,'Invalid Revive request.');}
  if(!packet || !modes.has(packet.mode)||!uuid.test(packet.visitId))return failure(400,'Invalid Revive visit.');
  const {mode,visitId,action}=packet;
  const key=station.id,claimKey=key+'/'+visitId;
  const claim=db.reviveAdmission.key.find(claimKey);
  if(claim && claim.mode!==mode)return failure(409,'This visit belongs to another Revive room.');
  const room=readRoom(db,mode,now), state=room.state;
  let member=room.members[key];
  if(action==='join'){
    if(outer.app.room!=='world'||outer.plateRun || (outer.portalRealm && outer.portalRealm!=='world'))
      return failure(409,'Return to the courtyard to use this cabinet.');
    if(member?.visitId!==visitId){
      if(claim)return failure(410,'This Revive visit has ended.');
      if(member)return failure(409,'Leave the active Revive visit before joining again.');
      const other=readRoom(db,mode==='round'?'combat':'round',now);
      if(other.members[key])return failure(409,'Leave the other Revive room first.');
      if(mode==='round' && state.phase!=='waiting')return failure(409,'The round is in progress. Watch or wait for its players to leave.');
      const max=mode==='round'?SEATS:LIMIT;
      const id=Array.from({length:max},(_,i)=>String(i+1)).find(id=>!state.players[id]);
      if(!id || !join(state,id))return failure(409,'The Revive room is full.');
      member=room.members[key]={id,visitId,last:0,lastSeen:now,name:outer.displayName};
      db.reviveAdmission.insert({key:claimKey,mode});
      if(mode==='round' && Object.keys(room.members).length===SEATS){startRound(state);room.clock=now;}
    }
  }else if(action==='leave'){
    if(member?.visitId!==visitId){
      // A release can reach the server before a join whose response timed out.
      if(!claim)db.reviveAdmission.insert({key:claimKey,mode});
      return {left:true};
    }
    departure(room,mode,key);member=null;
  }else if(action==='sync'){
    if(member?.visitId!==visitId)return failure(410,'This Revive seat has ended.');
    const inputs=packet.inputs;
    if(!Array.isArray(inputs)||inputs.length>maxBatch||inputs.some((v,i)=>!validInput(v,mode==='round') || (i && v.seq!==inputs[i-1].seq+1)))
      return failure(400,'Invalid Revive input batch.');
    if(mode==='combat'||state.phase==='playing'){
      const queue=room.pending[member.id]??=[];
      for(const cmd of inputs){
        if(cmd.seq<=member.last)continue;
        if(queue.length>=maxBatch || cmd.seq!==member.last+1)break;
        queue.push(cmd);member.last=cmd.seq;
      }
    }
  }else return failure(400,'Unknown Revive action.');
  if(member)member.lastSeen=now;
  const row={mode,body:JSON.stringify(room)};
  if(db.reviveRoom.mode.find(mode))db.reviveRoom.mode.update(row);
  else db.reviveRoom.insert(row);
  return action==='leave'?{left:true}:frame(room,member);
}
