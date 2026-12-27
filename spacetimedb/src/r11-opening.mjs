// Private Local World. A consistency witness for the initial neutral, stock
// Free Spawn visit only. No serialized player, geometry, or step list is input.
import {freshR11Origin} from '../../plate/r11-free-spawn.mjs';
import {createCourtyardMap} from '../../plate/plate-runtime.js';
import {sharedJungleWorld} from '../../plate/shared-jungle-world.js';
import {PLATE_SCALE,PLATE_HZ,stepPlateBody} from '../../plate/plate-movement.js';
import {nativeMovementHistory} from '../../plate/native-movement-history.js';
import {nativeReplayIdentity} from '../../plate/native-exact-replay.js';
import {plateToWorld} from '../../plate/world-coordinates.js';
import {replayDigest} from '../../plate/replay-digest.js';

const digest=v=>replayDigest(JSON.stringify(v));
const sealed=h=>typeof h==='string' && /^[0-9a-f]{64}$/.test(h);
const same=(a,b)=>a && b && a.x===b.x && a.y===b.y && a.z===b.z;
const bound=PLATE_HZ*nativeMovementHistory().seconds;
const number=t=>Number.isSafeInteger(t) && t>0 && t<=bound;
function pose(body){
  const p=plateToWorld(body.x/PLATE_SCALE,body.y/PLATE_SCALE,body.z/PLATE_SCALE);
  return {x:Math.round(p.x*1000),y:Math.round(p.y*1000),z:Math.round(p.z*1000)};
}

// Only owner-issued origin and acknowledgement data reach this function.
// Rebuild both native segments, including the true copy seam. The retained
// local window is invariant here. Its platform and layout limits differ.
export function checkOpening(origin,offer,serverTick,claim,epoch,retain){
  if(!Number.isSafeInteger(epoch)||epoch<=0||!Number.isSafeInteger(serverTick)||serverTick<0)return;
  if(!Array.isArray(claim)||claim.length!==5)return;
  const [id,seq,ack,ackTick,seal]=claim;
  if(id!==origin.seatId || seq!==1 || ack!==serverTick)return;
  if(!Array.isArray(offer)||offer.length!==3||!sealed(seal))return;
  const [layout,requestTick,prefix]=offer;
  if(!number(layout)||!number(requestTick)||!number(ackTick)||
      layout>=requestTick||requestTick>ackTick||!sealed(prefix))return;
  const map=sharedJungleWorld(createCourtyardMap(null,true));
  if(map.space.terrainRevision!==origin.terrainRevision||map.surveyRevision!==origin.surveyRevision)return;
  const body={...origin.body},basis={rightX:-body.lookZ,rightZ:body.lookX,invertedPitch:false};
  const input={},skills=nativeReplayIdentity().component.abilities;
  let history=nativeMovementHistory();
  for(let frame=0;frame<ackTick;frame++){
    const tick=frame+1;
    const limit=frame<layout?origin.limit:map.space.width*PLATE_SCALE;
    const sample=history.prepare(body,origin.plan,map,limit,skills,basis,frame,tick);
    if(!sample?.geometry || sample.boundary)return;
    stepPlateBody(body,input,origin.plan,map,limit,skills,basis,frame,tick);
    if(body.logicTick!==tick||!body.grounded||!same(body,origin.body))return;
    history.record(tick,body,input,sample);
    if(tick===requestTick){
      const stock=history.save();
      if(digest([epoch,stock])!==prefix)return;
      if(tick<ackTick)history=nativeMovementHistory(stock);
    }
  }
  const recording=history.save(),accepted=1;
  if(recording.details.length!==ackTick || recording.exact?.steps.length!==ackTick ||
     recording.exact.collisions.length!==2 || recording.exact.steps.some(s=>s.boundary))return;
  const hash=digest([epoch,{origin,requestTick,ackTick,accepted,serverTick,recording}]);
  if(hash===seal){
    retain?.(body);
    return {seatId:origin.seatId,epoch,accepted,serverTick,requestTick,ackTick,hash};
  }
}

// The only issuer is the new worldAdmission transaction, before storeProgress.
// A seat recovered from a profile cannot enter this branch.
export function issueOpening(admission,previous,seat){
  if(previous!==null || !seat.admissionPose || seat.lastSeq!==0)return;
  try{
    const origin=freshR11Origin(admission.serial,seat.id,previous);
    if(same(pose(origin.body),seat.admissionPose))seat.r11Opening={origin,epoch:seat.epochTick+seat.tick};
  }catch{ /* Optional consistency check. Never block a normal join. */ }
}

// Called only after the normal authenticated transaction, lease, sequence,
// command and pose checks. Consume the private pending mark on every exit.
export function receiveOpening(admission,sender,sessionId,row,seat,command,frame,replay,observe,value,start){
  const pending=seat.r11Opening;
  delete seat.r11Opening;
  if(!pending || seat.r11Receipt || !Array.isArray(value))return;
  const {origin,epoch,offer,serverTick}=pending;
  if(admission.sessionKey!==sender+'/'+sessionId.toLowerCase() ||
     admission.profileKey!==sender+'/'+seat.displayName.toLowerCase() ||
     row.profileKey!==admission.profileKey || row.id!==seat.id || origin.seatId!==seat.id ||
     seat.id!==admission.serial.toString(16).padStart(16,'0') ||
     seat.lastSeq!==1 || command.seq!==1 || command.action || command.jump || command.x || command.z ||
     frame.app.room!=='world' || frame.plateId || frame.waitRoomId || seat.portalControl ||
     seat.portalRealm && seat.portalRealm!=='world' || !same(command.pose,seat.admissionPose) ||
     !same(command.pose,pose(origin.body)) || !same(command.pose,frame.actor))return;
  if(!offer){
    if(replay || observe || epoch!==seat.epochTick+JSON.parse(row.body).tick ||
       value.length!==3 || !number(value[0]) || !number(value[1]) ||
       value[0]>=value[1] || !sealed(value[2]))return;
    seat.r11Opening={origin,epoch,offer:value,serverTick:frame.tick};
    return;
  }
  // The first normal observe poll carries the completed witness of sequence
  // one. The existing protocol reuses the rest command without applying it.
  if(!replay || !observe || JSON.parse(row.body).tick!==serverTick)return;
  try{
    let confirmed;
    const receipt=checkOpening(origin,offer,serverTick,value,epoch,body=>{confirmed=body;});
    if(receipt){
      seat.r11Receipt=receipt;
      if(start && frame.population.tick<Number(start.go))
        seat.r11Driver={occurrence:start.occurrence,mark:0,body:confirmed,tick:receipt.ackTick,
          hash:receipt.hash,at:frame.population.tick};
    }
  }catch{ /* An unsupported receipt grants no association. */ }
}
