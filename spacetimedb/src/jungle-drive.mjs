// Admission-owned transient continuation for the one configured R11 rehearsal.
// Receipt, profile, prior body, clock, World and assignment come from the owner.
import {PLATE_SCALE,compileMovement,MOVEMENT_COMPONENTS,stepPlateBody} from '../../plate/plate-movement.js';
import {createCourtyardMap} from '../../plate/plate-runtime.js';
import {sharedJungleWorld} from '../../plate/shared-jungle-world.js';
import {nativeReplayIdentity} from '../../plate/native-exact-replay.js';
import {plateToWorld} from '../../plate/world-coordinates.js';
import {registeredFooting,feet} from '../../plate/runner-forecast.js';
import {batchLimit,driveSample,driveProof} from '../../plate/r11-driver.mjs';
import {stepR11Prestart} from '../../plate/r11-prestart-step.mjs';
import {occupiesR11Start} from '../../plate/r11-start-footing.mjs';
import {jungleBooking,recordStart,endStart} from './jungle-occurrence.mjs';
import {replayDigest} from '../../plate/replay-digest.js';

const plan=compileMovement(MOVEMENT_COMPONENTS.gravy);
const skills=nativeReplayIdentity().component.abilities;
const verify=ok=>{if(!ok)throw Error('Unconfirmed R11 movement.');};
function matches(p,b){
  const v=plateToWorld(b.x/PLATE_SCALE,b.y/PLATE_SCALE,b.z/PLATE_SCALE);
  return p && p.x===Math.round(v.x*1000) && p.y===Math.round(v.y*1000) && p.z===Math.round(v.z*1000);
}

export function advanceDriver(table,admission,sender,sessionId,row,seat,command,frame,now,packet){
  const prior=seat.r11Driver;
  if(!prior)return;
  // Any uncertainty ends only the optional chain. It grants no later arrival.
  delete seat.r11Driver;
  // The paired client retires only this observation after the final receipt.
  if(packet===undefined && prior.report?.commitment?.end?.reason==='signal')return;
  try{
    const anchor=seat.r11Receipt;
    verify(admission.sessionKey===sender+'/'+sessionId.toLowerCase() &&
      admission.profileKey===sender+'/'+seat.displayName.toLowerCase() &&
      row.profileKey===admission.profileKey && row.id===seat.id && anchor.seatId===seat.id &&
      seat.id===admission.serial.toString(16).padStart(16,'0') &&
      seat.lastSeq===command.seq && !command.action && !command.jump && !command.x && !command.z &&
      command.pose && frame.app.room==='world' && !frame.plateId && !frame.waitRoomId &&
      !frame.portals?.cross && !seat.portalControl && (!seat.portalRealm||seat.portalRealm==='world'));
    verify(Array.isArray(packet) && (packet.length===6||packet.length===7));
    const [occurrence,mark,from,to,runs,proof]=packet;
    verify(occurrence===prior.occurrence && Number.isSafeInteger(mark) && mark>=0 &&
      Number.isSafeInteger(from)&&Number.isSafeInteger(to)&&to>=from&&to-from<=batchLimit &&
      from>=anchor.ackTick && to-anchor.ackTick<=frame.tick-anchor.serverTick &&
      Array.isArray(runs) && typeof proof==='string' && proof.length===64);
    const view=jungleBooking(table,seat,row.profileKey,now,JSON.stringify({op:'read',occurrence}),replayDigest);
    verify(!view.error && view.tick===frame.population.tick && view.tick>=prior.at);
    const assigned=view.booking;
    // Only a confirmed self-driver may begin tracking this specific block.
    // No sample from the first binding packet is credited retroactively.
    verify((!mark&&!prior.mark) || (mark && assigned?.seatId===seat.id && assigned.mark.number===mark &&
      (!prior.mark || (prior.mark===mark && prior.booked===assigned.at))));
    verify(JSON.stringify(view.commitment)===JSON.stringify(prior.report?.commitment));
    // Closing reservations must not discard the first movement receipt across
    // the signal. Only an existing, pre-signal commitment can finish here.
    if(view.closed)verify(prior.mark===mark && mark>0 && view.commitment?.accepted<view.go &&
      Number.isSafeInteger(seat.epochTick) && seat.epochTick+frame.tick===view.tick);
    const token=replayDigest(JSON.stringify([command.seq,packet]));
    if(prior.retry===token){
      seat.r11Driver=prior;
      return {...prior.report,retry:true};
    }
    verify(from===prior.tick && prior.body.logicTick===from);
    const map=sharedJungleWorld(createCourtyardMap(null,true)),limit=map.space.width*PLATE_SCALE;
    verify(map.space.terrainRevision===view.terrain && map.sharedJungle.raceRecordId===view.course);
    let current={tick:from,body:{...prior.body}},hash=prior.hash,inside=0,first=null;
    const use=packet[6];
    if(packet.length===7){
      verify(prior.mark===mark && mark>0 && prior.report?.onMark===true && !view.commitment &&
        Array.isArray(use) && use.length===2 && Number.isSafeInteger(use[0]) &&
        use[0]>=from && use[0]<=to && typeof use[1]==='string' && use[1].length===64);
    }
    // The Use sample belongs to this exact committed interval. The owner
    // records when it received it and never backdates admission to the race.
    let commitment=view.commitment;
    if(commitment && !commitment.end)verify(commitment.through===from && commitment.proof===hash);
    if(view.closed){
      verify(!commitment.end && packet.length===6 && to>from &&
        occupiesR11Start(map,mark,prior.body));
      if(commitment.boundary){
        verify(commitment.boundary.go===view.go && commitment.observed===prior.at &&
          commitment.boundary.after===prior.at && view.tick>prior.at);
      }else verify(commitment.observed<=prior.at && prior.at<view.go);
    }
    function observe(onMark){
      const {tick,body}=current;
      if(use && tick===use[0]){
        verify(!commitment && onMark && hash===use[1]);
        commitment={press:tick,accepted:view.tick,through:tick,observed:view.tick,proof:hash};
      }else if(commitment && !commitment.end){
        if(onMark)commitment={...commitment,through:tick,observed:view.tick,proof:hash};
        else commitment={...commitment,end:{reason:'departure',worldTick:view.tick,tick,proof:hash,
          position:[body.x,body.y,body.z],grounded:body.grounded,
          support:registeredFooting(map.space,feet(body))??null}};
      }
    }
    if(use && use[0]===from)observe(occupiesR11Start(map,mark,current.body));
    for(const run of runs){
      const {length,input,basis}=driveSample(run);
      verify(current.tick+length<=to);
      for(let j=0;j<length;j++){
        const frame=current.tick,next=frame+1;
        if(prior.mark){
          current=stepR11Prestart(map,prior.mark,current,input,plan,limit,skills,basis,frame,next);
          if(current.onMark){inside++;first??=next;}
        }else{
          stepPlateBody(current.body,input,plan,map,limit,skills,basis,frame,next);
          current.tick=next;
        }
        verify(current.body.logicTick===next);
        hash=driveProof(hash,next,run,current.body);
        if(use || commitment)observe(current.onMark);
      }
    }
    const body=current.body;
    verify(current.tick===to && proof===hash && matches(command.pose,body) && matches(frame.actor,body));
    const support=registeredFooting(map.space,feet(body))??null;
    const checked=!!prior.mark && to>from;
    if(view.closed && !commitment.end){
      verify(inside===to-from && current.onMark && support===assigned.mark.support);
      // These are ordered owner observations, never a conversion between
      // native and World ticks. A mixed interval cannot establish footing.
      const held=view.commitment;
      if(!held.boundary){
        commitment.boundary={go:view.go,before:held.observed,from,priorProof:held.proof,
          after:view.tick,to,proof:hash};
      }else{
        // Retain the first distinct follow-up and stop. No race admission.
        commitment.end={reason:'signal',worldTick:view.tick,tick:to,proof:hash};
      }
    }
    const report={occurrence,seatId:seat.id,mark,from,to,proof,worldTick:view.tick,seq:command.seq,
      position:[body.x,body.y,body.z],grounded:body.grounded,support,
      onMark:checked?current.onMark:null,inside,first,...(commitment?{commitment}:{})};
    // Publish only after the full interval, resulting body and proof agree.
    if(commitment!==view.commitment)verify(recordStart(table,row,prior,commitment));
    seat.r11Driver={occurrence,mark,booked:mark?assigned.at:null,tick:to,body,hash,at:view.tick,retry:token,report};
    return report;
  }catch{
    const commitment=endStart(table,row,prior,now,'interrupted');
    return {interrupted:true,...(commitment?{commitment}:{})};
  }
}
