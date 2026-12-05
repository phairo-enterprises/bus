import {handlingView} from './handling.mjs';
import {inspectTransferOperationOptions} from './transfer-operation-options.mjs';

// The selected edition replays its own records. Only the last test stroke
// belongs on the regulator reading after an interrupted attempt and rearm.
function controlReading(r,cycleView,cycle) {
  const actor=r.bodies.avatar.id;
  const first=r.loadedCycle.findLastIndex(row=>row.type==='START_TRANSFER_LOADED_CYCLE');
  const records=[];
  for(let i=first+1;i<r.loadedCycle.length;i++){
    if(r.loadedCycle[i].type!=='ADVANCE_TRANSFER_LOADED_CYCLE') continue;
    const {tick,positionHalfU,load}=cycleView({...r,loadedCycle:r.loadedCycle.slice(0,i+1)});
    records.push({tick,positionHalfU,load,actorID:r.loadedCycle[i].actorID});
  }
  const snapshot={...handlingView(r),actors:{[actor]:r},records:r.transferPreparation.records,
    loadedCycle:{...cycle,records,fullCycle:cycle.tick===8}};
  return inspectTransferOperationOptions(snapshot,actor);
}
export function regulatorReturn(r,position,contacts,cycleView) {
  if(r.loadedCycle.at(-1)?.type!=='RESET_TRANSFER_LOADED_CYCLE') return null;
  const cycle=cycleView(r);
  if(!cycle.passed || cycle.operatorID!==r.bodies.avatar.id) return null;
  const room=r.travel.avatar.objectId, passage='campaign:dry-exit';
  if(room!==passage && room!=='campaign:regulator') return null;
  const destination='the regulator control', target={u:room===passage?330:334,v:240};
  // Align to the centre of the passage before approaching its north end.
  const axes=room===passage?['u','v']:['v','u'];
  for(const axis of axes){
    if(position[axis]===target[axis]) continue;
    const positive=position[axis]<target[axis];
    const heading=axis==='u'?(positive?'east':'west'):(positive?'north':'south');
    return {destination,target,heading,text:'Walk '+heading+' toward '+(room===passage?'the inner passage.':'the regulator control.')};
  }
  if(room===passage){
    if(contacts().some(c=>c.contactId===passage)) return {destination,target,contact:passage,text:'Cross the inner passage to the regulator.'};
    return {destination,target,text:'The inner passage is unavailable here.'};
  }
  const review=controlReading(r,cycleView,cycle);
  const requirements={
    'own-regulator-final-control':'Approach the control on foot once the area is quiet.',
    'own-local-handling-records':'The control could not verify the rack, receiver, pickup and seating records in sequence.',
    'own-insulated-equipment':'The control could not confirm ownership of the matching insulated harness.',
    'matching-seated-isolated-receiver':'The control could not confirm the assembly in the isolated receiver.',
    'full-loaded-cycle-and-safe-reset':'The control could not confirm a complete load test and reset.'
  };
  const outstanding=review.missing.filter(key=>key!=='supported-service-plan');
  const text=outstanding.length===0
    ? 'The sealed assembly is seated and the receiver passed its load test. Transfer awaits a service plan.'
    : outstanding.map(key=>requirements[key]).join(' ')+' Transfer also requires a service plan.';
  return {destination,target,review,text};
}
