// Crosswell single-protagonist edition of the v381 transfer-recoverable experiment.
// Each saved action is replayed against its predecessor and the seating receipt.
import {decodeLocalBody} from '../../../experiments/object-local-motion/fp32-wire.mjs';
import {isCombatActive} from '../../../experiments/object-local-motion/combat-state.mjs';
import {sweepContactPlane} from '../../../experiments/object-local-motion/motion.mjs';

const start='START_TRANSFER_LOADED_CYCLE', advance='ADVANCE_TRANSFER_LOADED_CYCLE', reset='RESET_TRANSFER_LOADED_CYCLE';
const returnSled='RETURN_TRANSFER_SLED', rearm='REARM_TRANSFER_TEST';
export const cycleLabels = {
  [returnSled]:'Return the sled one half-step',
  [rearm]:'Rearm the receiver for another test',
  [start]:'Start the receiver load test',
  [advance]:'Advance the loaded sled one half-step',
  [reset]:'Stop the test and reset the control'
};
const room='campaign:dry-exit';
const need=(ok,code)=>{if(!ok) throw Error('TRANSFER_CYCLE_'+code);};
function reading(records) {
  let phase='waiting', tick=0, positionHalfU=658, load=0, peak=0, passed=false;
  let operatorID=null, interruptedAttempts=0;
  for(const {type,actorID} of records) {
    if(type===start) {
      need(phase==='waiting','START');
      phase='running';
      operatorID=actorID;
    } else if(type===advance) {
      need(phase==='running','ADVANCE');
      tick++;
      positionHalfU=tick<=4?658+tick:666-tick;
      load=2+Math.abs(positionHalfU-658);
      peak=Math.max(peak,load);
      if(tick===8) phase='completed';
    } else if(type===returnSled || type===rearm) {
      need(phase==='safe-waiting' && !passed && actorID===operatorID,'INTERRUPTED_TEST_REQUIRED');
      if(type===returnSled) {
        need(positionHalfU>658,'ALREADY_AT_START');
        positionHalfU--;
        load=2+positionHalfU-658;
      } else {
        need(positionHalfU===658,'RETURN_REQUIRED');
        interruptedAttempts++;
        phase='waiting'; operatorID=null; tick=0; load=0; peak=0;
      }
    } else {
      need(type===reset && ['running','completed'].includes(phase),'RESET');
      passed=phase==='completed' && peak<10 && positionHalfU===658;
      phase='safe-waiting';
    }
  }
  return {phase,tick,positionHalfU,load,peak,limit:10,passed,operatorID,interruptedAttempts};
}
export function cycleView(rules){return reading(rules.loadedCycle);}
export function validateCycle(r,state) {
  need(Array.isArray(r.loadedCycle),'LENGTH');
  if(!r.loadedCycle.length) return;
  const actor=r.bodies.avatar.id;
  const seat=r.transferPreparation.records.find(row=>row.type==='SEAT_TRANSFER_COMPONENT');
  need(seat?.actorID===actor && r.transferPreparation.phase==='seated' && r.transferPreparation.ownerID===actor,'SEAT');
  let last=seat.sequence;
  const ids=new Set(r.transferPreparation.records.map(row=>row.actionID));
  for(const row of r.loadedCycle) {
    need(row.actorID===actor && typeof row.actionID==='string' && !ids.has(row.actionID) &&
      Number.isSafeInteger(row.sequence) && row.sequence>last && row.sequence<=state.logicalTime,'CAUSE');
    if(row.sequence===state.logicalTime) need(row.actionID===state.lastActionId,'LAST');
    last=row.sequence; ids.add(row.actionID);
  }
  cycleView(r);
}
export function cycleOptions(r){
  if(r.travel.avatar.objectId!==room || r.transferPreparation.phase!=='seated' ||
      !r.transferPreparation.isolated || r.transferPreparation.ownerID!==r.bodies.avatar.id ||
      r.mode!=='on-foot' || r.pocket.phase==='inside' || r.playerResources.hp<=0 || isCombatActive(r.combat)) return [];
  const p=decodeLocalBody(r.bodies.avatar).position;
  if(p.u!==330 || p.v!==220) return [];
  // The control is outside the entire swept track and only one actor is present.
  const {phase,passed,operatorID,positionHalfU}=cycleView(r);
  if (phase==='safe-waiting' && !passed && operatorID===r.bodies.avatar.id) {
    return [{type:positionHalfU>658?returnSled:rearm,payload:{}}];
  }
  const actions=phase==='waiting'?[start]:phase==='running'?[advance,reset]:phase==='completed'?[reset]:[];
  return actions.map(type=>({type,payload:{}}));
}
export function checkLoadedMovement(before,after,action){
  if(action.type!=='NAVIGATION_UPDATE' || before.travel.avatar.objectId!==room || before.transferPreparation.phase!=='seated') return;
  need(!action.payload.attack && !action.payload.defend,'QUIET_FOOT');
  const {position:p,footprint:f}=decodeLocalBody(before.bodies.avatar);
  const q=decodeLocalBody(after.bodies.avatar).position;
  const delta={u:q.u-p.u,v:q.v-p.v};
  if(!delta.u && !delta.v) return;
  const x=cycleView(before).positionHalfU/2;
  const corners=[{u:x-.5,v:213.5},{u:x+.5,v:213.5},{u:x+.5,v:214.5},{u:x-.5,v:214.5}];
  const barriers=corners.map((a,i)=>({id:'loaded-track-'+i,a,b:corners[(i+1)%4]}));
  const hit=sweepContactPlane({body:{u:p.u+f.minU,v:p.v+f.minV,width:f.maxU-f.minU,depth:f.maxV-f.minV},delta,barriers});
  need(hit.delta.u===delta.u && hit.delta.v===delta.v,'COLLISION');
}
export function cyclePage(r,id){
  const i=r.loadedCycle.findLastIndex(row=>!id || row.type===id);
  if(i<0) return null;
  const row=r.loadedCycle[i],v=reading(r.loadedCycle.slice(0,i+1));
  const recoveryHint=v.positionHalfU===658?'Rearm the test at the control.':'Return the sled to the starting mark one half-step at a time.';
  const text=row.type===returnSled?'The sled moved back half a step. '+recoveryHint:
    row.type===rearm?'The receiver is ready for another load test. The previous attempt remains recorded.':
    row.type===start?'The receiver takes the load. Advance the sled or stop the test.':
    row.type===reset?(v.passed?'The sled returned to its starting mark. The receiver passed this load test.':'Test stopped. '+recoveryHint):
    'Step '+v.tick+' of 8. Load '+v.load+' of '+v.limit+'. '+(v.tick===8?'Reset the control to record the result.':'The sled is '+(v.tick<4?'moving outward.':v.tick===4?'at the outer mark.':'returning.'));
  return {...row,variant:row.type,label:cycleLabels[row.type],lines:[{speaker:'RECEIVER',text}]};
}
