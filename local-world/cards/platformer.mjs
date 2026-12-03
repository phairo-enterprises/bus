import {readFileSync} from 'node:fs';
import {createPlatformerRoom} from './nested/platformer/room.mjs';
import {capturePlatformerReplay,readPlatformerReplay,verifyPlatformerReplay,writePlatformerReplay} from './nested/platformer/replay-file.mjs';
import {validatePlatformerInput} from './nested/public/platformer-simulation.mjs';
import {fail} from './match.mjs';

const captureHashes={
  28:'e626f379bf9774fa406ea6201452d17e7f3f0bab877f646b9a98cbc4a87a229b',
  32:'58fcea7d105b5c28e1a260d271dbe0f5ec49f40c20ce50d65964dbb5eabcf234'
};
function originalReplay(tick){
  const bytes=readFileSync(new URL('./nested/original-'+tick+'.json',import.meta.url));
  return verifyPlatformerReplay(bytes,{expectedSha256:captureHashes[tick]}).envelope;
}
const seatCabinet={a:'platformer-cabinet',b:'platformer-cabinet-west'};
const leaseTimeout=20000;

export function createCardPlatformer(db,transaction) {
  db.exec(`CREATE TABLE IF NOT EXISTS smb_rooms(match_id TEXT PRIMARY KEY REFERENCES matches(id), tick INTEGER NOT NULL, state_hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS smb_frames(match_id TEXT NOT NULL REFERENCES matches(id), tick INTEGER NOT NULL, inputs TEXT NOT NULL, PRIMARY KEY(match_id,tick));
    CREATE TABLE IF NOT EXISTS smb_receipts(match_id TEXT NOT NULL REFERENCES matches(id), request_id TEXT NOT NULL, seat TEXT NOT NULL, packet TEXT NOT NULL, PRIMARY KEY(match_id,request_id));
    CREATE TABLE IF NOT EXISTS smb_visits(match_id TEXT NOT NULL REFERENCES matches(id), seat TEXT NOT NULL, play_id TEXT NOT NULL, active INTEGER NOT NULL, PRIMARY KEY(match_id,seat,play_id));
    CREATE UNIQUE INDEX IF NOT EXISTS one_smb_visit ON smb_visits(match_id,seat) WHERE active=1;`);
  const rooms=new Map();
  const find=db.prepare('SELECT tick,state_hash FROM smb_rooms WHERE match_id=?');
  const append=db.prepare('INSERT INTO smb_frames VALUES(?,?,?)');
  const receipt=db.prepare('SELECT seat,packet FROM smb_receipts WHERE match_id=? AND request_id=?');
  const remember=db.prepare('INSERT INTO smb_receipts VALUES(?,?,?,?)');

  function dispose(id) {rooms.get(id)?.owner.close();rooms.delete(id);}
  function detach(room,seat) {
    const member=room.members.get(seat);
    if(!member)return;
    room.owner.handle({recipient:seat,method:'POST',path:'/platformer/session',
      body:{roomId:room.roomId,active:false,sessionId:member.sessionId}});
    room.members.delete(seat);room.pending.clear();
  }
  function sweep() {
    for(const [id,room] of rooms) {
      for(const [seat,member] of room.members)if(Date.now()-member.lastSeen>leaseTimeout)detach(room,seat);
      if(!room.members.size)dispose(id);
    }
  }
  function open(id,historical) {
    const saved=find.get(id);
    if(rooms.has(id)){
      if(rooms.get(id).tick===saved?.tick)return rooms.get(id);
      dispose(id);
    }
    let frames=[];
    if(saved)frames=db.prepare('SELECT inputs FROM smb_frames WHERE match_id=? ORDER BY tick').all(id).map(row=>JSON.parse(row.inputs));
    else if(historical)frames=originalReplay(28).frames;
    const owner=createPlatformerRoom({replayFrames:frames});
    try {
      const initial=owner.handle({recipient:'a',method:'GET',path:'/platformer/state'}).body;
      if(saved && (frames.length!==saved.tick || initial.stateHash!==saved.state_hash))throw Error('Incomplete platformer checkpoint');
      if(!saved)transaction(()=>{
        db.prepare('INSERT INTO smb_rooms VALUES(?,?,?)').run(id,frames.length,initial.stateHash);
        frames.forEach((input,index)=>append.run(id,index+1,JSON.stringify(input)));
      });
      const room={owner,roomId:initial.roomId,tick:frames.length,stateHash:initial.stateHash,members:new Map(),pending:new Map()};
      rooms.set(id,room);return room;
    } catch(error){owner.close();throw error;}
  }
  function release(id,seat,visit) {
    const room=rooms.get(id);
    if(!room || room.members.get(seat)?.visit!==visit)return;
    detach(room,seat);if(!room.members.size)dispose(id);
  }
  function checkpoint(id) {
    if(!find.get(id))throw Error('This table has no platformer checkpoint.');
    const room=open(id,false);
    try{return capturePlatformerReplay(room.owner.inspectReplay());}
    finally{if(!room.members.size)dispose(id);}
  }
  function insertReplay(id,envelope){
    db.prepare('INSERT INTO smb_rooms VALUES(?,?,?)').run(id,envelope.frames.length,envelope.stateHash);
    envelope.frames.forEach((frame,index)=>append.run(id,index+1,JSON.stringify(frame)));
  }
  async function importCheckpoint(id,directory,expectedSha256){
    const {envelope}=await readPlatformerReplay({directory,expectedSha256});
    transaction(()=>{
      if(!db.prepare('SELECT 1 FROM matches WHERE id=?').get(id))throw Error('Create the receiving card table first.');
      const saved=find.get(id);
      if(saved)throw Error('This table already has a platformer checkpoint.');
      insertReplay(id,envelope);
    });
    return {completedTick:envelope.completedTick,stateHash:envelope.stateHash};
  }
  function command(table,kind,visit,body) {
    const {id,seat}=table;
    sweep();
    const {playId}=body;
    if(typeof playId!=='string' || !/^[a-f0-9-]{36}$/.test(playId))throw fail(400,'Missing platformer visit.');
    const historical=kind==='smb-enter' && body.checkpoint==='original-28';
    const fields=Object.keys(body).filter(key=>key!=='playId').sort().join(',');
    const expectedFields=kind==='smb-input'?'confirm,controls,requestId,tick':kind==='smb-fingerprint'?'enabled':historical?'checkpoint':'';
    if(fields!==expectedFields)throw fail(400,'Invalid platformer request.');
    if(kind==='smb-leave'){
      db.prepare('INSERT INTO smb_visits VALUES(?,?,?,0) ON CONFLICT(match_id,seat,play_id) DO UPDATE SET active=0').run(id,seat,playId);
      if(rooms.get(id)?.members.get(seat)?.playId===playId)release(id,seat,visit);
      return {focused:false};
    }
    if(kind==='smb-enter'){
      transaction(()=>{
        const previous=db.prepare('SELECT active FROM smb_visits WHERE match_id=? AND seat=? AND play_id=?').get(id,seat,playId);
        if(previous?.active===0)throw fail(409,'This platformer visit has ended.');
        if(previous)return;
        db.prepare('UPDATE smb_visits SET active=0 WHERE match_id=? AND seat=? AND active=1').run(id,seat);
        db.prepare('INSERT INTO smb_visits VALUES(?,?,?,1)').run(id,seat,playId);
      });
    } else if(rooms.get(id)?.members.get(seat)?.playId!==playId)throw fail(409,'Reopen the platformer to resume this seat.');
    // An enter whose reply was lost keeps its existing lease and checkpoint.
    const existing=rooms.get(id);
    const room=existing?.members.get(seat)?.visit===visit ? existing : open(id,historical);
    let member=room.members.get(seat);
    function call(path,method,packet) {
      const result=room.owner.handle({recipient:seat,method,path:'/platformer/'+path,body:packet});
      if(result.status!==200)throw fail(result.status,'Platformer: '+result.body.status);
      return result.body;
    }
    function visible(){
      const observer=call('observe','GET');
      return {observer,phase:observer.perception.projection.mode,waiting:room.pending.has(seat),stateHash:room.stateHash};
    }
    if(kind==='smb-enter' && (member?.visit!==visit || member?.playId!==playId)) {
      detach(room,seat);
      const joined=call('cabinet','POST',{roomId:room.roomId,action:'enter',cabinetId:seatCabinet[seat],sessionId:null});
      member={visit,playId,sessionId:joined.sessionId,next:joined.nextSequence,lastSeen:Date.now()};
      room.members.set(seat,member);room.pending.clear();
    }
    if(member?.visit!==visit)throw fail(409,'Reopen the platformer to resume this seat.');
    member.lastSeen=Date.now();
    if(kind==='smb-fingerprint'){
      if(typeof body.enabled!=='boolean')throw fail(400,'Choose a cabinet fingerprint setting.');
      if(call('observe','GET').cabinetControl.fingerprint!==body.enabled){
        call('cabinet','POST',{roomId:room.roomId,sessionId:member.sessionId,action:'fingerprint',enabled:body.enabled});
        room.pending.clear();
      }
      return visible();
    }
    if(kind!=='smb-input')return visible();
    if(typeof body.requestId!=='string'|| !/^[a-zA-Z0-9._:-]{1,96}$/.test(body.requestId) ||
        typeof body.tick!=='string'|| !/^(?:0|[1-9][0-9]{0,5})$/.test(body.tick)||typeof body.confirm!=='boolean')throw fail(400,'Invalid platformer input.');
    let controls;
    try {controls=validatePlatformerInput(body.controls);} catch {throw fail(400,'Use left, right, jump and run.');}
    const packet=JSON.stringify([body.tick,controls,body.confirm]),prior=receipt.get(id,body.requestId);
    const pending=[...room.pending.values()].find(value=>value.requestId===body.requestId);
    if(prior || pending){
      const observed=prior??pending;
      if(observed.seat!==seat || observed.packet!==packet)throw fail(409,'Platformer request ID already used.');
      return visible();
    }
    const epoch=call('observe','GET').epoch;
    const accepted=call('input','POST',{roomId:room.roomId,sessionId:member.sessionId,epoch,tick:body.tick,
      sequence:member.next,controls,confirm:body.confirm});
    member.next=accepted.nextSequence;
    room.pending.set(seat,{seat,requestId:body.requestId,packet,controls});
    if(accepted.status==='committed'){
      const tick=room.tick+1;
      // The original room fills an unfocused seat with the neutral input.
      const inputs=Object.fromEntries(['a','b'].map(s=>[s,room.pending.get(s)?.controls??{left:false,right:false,jump:false,run:false}]));
      try {transaction(()=>{
        const updated=db.prepare('UPDATE smb_rooms SET tick=?,state_hash=? WHERE match_id=? AND tick=?').run(tick,accepted.stateHash,id,room.tick);
        if(updated.changes!==1)throw fail(409,'The platformer checkpoint changed. Reopen it.');
        append.run(id,tick,JSON.stringify(inputs));
        for(const item of room.pending.values())remember.run(id,item.requestId,item.seat,item.packet);
      });} catch(error){dispose(id);throw error;}
      room.tick=tick;room.stateHash=accepted.stateHash;room.pending.clear();
    }
    return visible();
  }
  return {command,release,importCheckpoint,seedOriginal(id,tick){insertReplay(id,originalReplay(tick));},
    exportCheckpoint(id,outputDirectory){return writePlatformerReplay({outputDirectory,replay:transaction(()=>checkpoint(id))});},
    close(){for(const id of rooms.keys())dispose(id);}};
}
