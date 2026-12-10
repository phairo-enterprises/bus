import {emptyWaitRooms,changeWaitRoom,waitRoomView,pruneWaitRooms,roomAccess} from '../../plate/wait-rooms.js';
import {chargePlateFee} from './creator-currency.mjs';

function save(db,book){
  const row={id:1,book:JSON.stringify(book)};
  if(db.worldWaitRooms.id.find(1))db.worldWaitRooms.id.update(row);
  else db.worldWaitRooms.insert(row);
}
export function readWaitBook(db,seats,now){
  const source=db.worldWaitRooms?.id.find(1);
  const book=source?JSON.parse(source.book):emptyWaitRooms();
  if(source){
    let expired=false;
    for(const room of book.rooms){
      const term=room.plateSubscription;
      if(term?.active && now>=term.paidThrough){term.active=false;expired=true;}
    }
    if(expired)book.version++;
    const pruned=pruneWaitRooms(book,new Set(seats.filter(s=>s.app.room==='world'&&!s.plateRun).map(s=>s.id)));
    if(expired||pruned)save(db,book);
  }
  return book;
}
function actorFor(db,seat){
  return {id:seat.id,name:seat.displayName,owner:db.worldSeat.id.find(seat.id)?.profileKey,anchor:seat.actor};
}
export function waitFrame(db,book,seat,seats){
  const view=waitRoomView(book,actorFor(db,seat));
  // A visible parent may contain private children. Only name direct occupants.
  const visible=new Map(view.rooms.filter(room=>room.canView).map(room=>[room.id,room]));
  for(const room of visible.values())room.members=[];
  for(const member of seats){
    visible.get(book.locations[member.id])?.members.push({id:member.id,name:member.displayName});
  }
  return view;
}
export function speechSeats(db,book,seats){
  if(!Object.keys(book.locations).length)return seats;
  return seats.map(s=>book.locations[s.id]?{...s,waitAccess:roomAccess(book,actorFor(db,s))}:s);
}
function plateTerms(tx,room,now){
  let terms;
  try{terms=JSON.parse(tx.env?.WAIT_ROOM_PLATE_TERMS??'null');}catch{return null;}
  if(!Number.isSafeInteger(terms?.units)||terms.units<1||!Number.isSafeInteger(terms.periodMs)||
      terms.periodMs<1||!Number.isFinite(new Date(now+terms.periodMs).getTime()))return null;
  return {units:terms.units,periodMs:terms.periodMs,previousPaidThrough:room.plateSubscription?.paidThrough??0};
}

function paidPlate(tx,book,request,now,view){
  const room=book.rooms.find(r=>r.id===request.roomId);
  if(!room||!view.rooms.some(r=>r.id===room.id && r.canView)){
    return {status:403,error:'This chat is unavailable for a plate subscription.'};
  }
  const terms=plateTerms(tx,room,now);
  if(request.op==='plateQuote')return {plateTerms:terms,view};
  if(!terms)return {status:409,error:'This host has not set chat plate subscription terms.'};
  if(terms.units!==request.units||terms.periodMs!==request.periodMs||terms.previousPaidThrough!==request.previousPaidThrough){
    return {status:409,error:'The subscription terms changed. Request a fresh quote.'};
  }
  if(room.plateSubscription?.active)return {status:409,error:'This chat plate already has a paid term.'};
  const charge=chargePlateFee(tx.db,tx.sender.toHexString(),terms.units,'chat/'+room.id+'/'+terms.previousPaidThrough);
  if(charge.error)return charge;
  room.plateSubscription={plateId:'chat-plate/'+room.id,active:true,startedAt:now,units:terms.units,paidThrough:now+terms.periodMs};
  book.version++;
  return null;
}

export function roomCommand(tx,sessionId,packet){
  if(typeof packet!=='string'||packet.length>2048)return {status:400,error:'Invalid room request.'};
  const admission=tx.db.worldAdmission.sessionKey.find(tx.sender.toHexString()+'/'+sessionId.toLowerCase());
  const now=Number(tx.timestamp.microsSinceUnixEpoch/1000n),seats=[];
  for(const row of tx.db.worldSeat.iter()){
    const seat=JSON.parse(row.body);
    if(now-seat.lastSeen<30000)seats.push(seat);
  }
  const seat=seats.find(s=>s.id===admission?.serial.toString(16).padStart(16,'0'));
  if(!seat)return {status:401,error:'World seat expired.'};
  if(seat.app.room!=='world'||seat.plateRun||(seat.portalRealm&&seat.portalRealm!=='world'))return {status:409,error:'Return to the courtyard to use this entrance.'};
  const book=readWaitBook(tx.db,seats,now),actor=actorFor(tx.db,seat);
  let request;
  try{request=JSON.parse(packet);}catch{return {status:400,error:'Invalid room request.'};}
  if(!request || typeof request!=='object')return {status:400,error:'Invalid room request.'};
  if(!Number.isSafeInteger(request.version)||request.version!==book.version){
    return {stale:true,view:waitFrame(tx.db,book,seat,seats)};
  }
  if(request.op==='plateQuote'||request.op==='subscribePlate'){
    // Wallet, immutable fee receipt and room entitlement commit in the same host transaction.
    const response=paidPlate(tx,book,request,now,waitFrame(tx.db,book,seat,seats));
    if(response)return response;
  }else{
    try{changeWaitRoom(book,actor,request);}catch(error){return {status:400,error:error.message};}
  }
  save(tx.db,book);
  return {view:waitFrame(tx.db,book,seat,seats)};
}
