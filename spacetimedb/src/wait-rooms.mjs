import {emptyWaitRooms,changeWaitRoom,waitRoomView,pruneWaitRooms,roomAccess} from '../../plate/wait-rooms.js';

function save(db,book){
  const row={id:1,book:JSON.stringify(book)};
  if(db.worldWaitRooms.id.find(1))db.worldWaitRooms.id.update(row);
  else db.worldWaitRooms.insert(row);
}
export function readWaitBook(db,seats){
  const source=db.worldWaitRooms?.id.find(1);
  const book=source?JSON.parse(source.book):emptyWaitRooms();
  if(source && pruneWaitRooms(book,new Set(seats.filter(s=>s.app.room==='world'&&!s.plateRun).map(s=>s.id))))save(db,book);
  return book;
}
function actorFor(db,seat){
  return {id:seat.id,name:seat.displayName,owner:db.worldSeat.id.find(seat.id)?.profileKey,anchor:seat.actor};
}
export function waitFrame(db,book,seat){return waitRoomView(book,actorFor(db,seat));}
export function speechSeats(db,book,seats){
  if(!Object.keys(book.locations).length)return seats;
  return seats.map(s=>book.locations[s.id]?{...s,waitAccess:roomAccess(book,actorFor(db,s))}:s);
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
  const book=readWaitBook(tx.db,seats),actor=actorFor(tx.db,seat);
  let request;
  try{
    request=JSON.parse(packet);
    if(!Number.isSafeInteger(request.version)||request.version!==book.version){
      return {stale:true,view:waitRoomView(book,actor)};
    }
    changeWaitRoom(book,actor,request);
  }catch(error){return {status:400,error:error.message};}
  save(tx.db,book);
  return {view:waitRoomView(book,actor)};
}
