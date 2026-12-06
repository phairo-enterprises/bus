import {RETURN_WORKS_ANCHORS} from '../../experiments/object-local-motion/return-works-route-data.mjs';
import {RETURN_WORKS_LABELS,RETURN_WORKS_PATH} from '../../experiments/object-local-motion/return-works-content.mjs';
import {RETURN_REPAIR_ANCHORS} from '../../experiments/object-local-motion/return-repair-data.mjs';
import {RETURN_REPAIR_LABELS} from '../../experiments/object-local-motion/return-repair-content.mjs';
import {SERVICE_ROUTE_ANCHORS} from '../../experiments/object-local-motion/service-route-data.mjs';
import {SERVICE_ROUTE_LABELS} from '../../experiments/object-local-motion/service-route-content.mjs';

const labels={...RETURN_WORKS_LABELS,...RETURN_REPAIR_LABELS,...SERVICE_ROUTE_LABELS,
  RELEASE_SERVICE_ROAD:'Release the Old Service Road with production still held'};

function nextStep(r){
  const w=r.returnWorks, t=r.returnRepair;
  const {tray,rack,control}=RETURN_REPAIR_ANCHORS;
  if(w.phase==='initial' && w.inspections.intact) return [RETURN_WORKS_ANCHORS.control,'START_RETURN_CYCLE','the T1 control'];
  if(!w.inspections.damaged) return [RETURN_WORKS_ANCHORS.inspection,'INSPECT_RETURN_PIECE','the T1 receiving tray'];
  if(!r.serviceRoute.feedHeld) return [SERVICE_ROUTE_ANCHORS.hold,'HOLD_RETURN_FEED','Davi in the public alcove'];
  if(t.t1Placement==='tray') return [tray,'STORE_DAMAGED_T1','the damaged T1'];
  if(!t.records.some(e=>e.actorID===r.bodies.avatar.id && e.type==='INSPECT_RECEIVER_STOP'))
    return [tray,'INSPECT_RECEIVER_STOP','the receiver stop'];
  if(t.stop.placement!=='seated') return [tray,'SEAT_RECEIVER_STOP','the receiver stop'];
  if(!t.inspections.baseline) return [rack,'INSPECT_VERIFICATION_PIECE','the T2 rack'];
  if(t.t2.placement==='rack') return [rack,'LOAD_VERIFICATION_PIECE','the T2 rack'];
  if(t.cycles.length>t.inspections.returns.length) return [tray,'INSPECT_VERIFICATION_PIECE','the returned T2'];
  if(t.phase==='verified') return [control,'RELEASE_SERVICE_ROAD','the road release control'];
  return [control,'START_VERIFICATION_CYCLE','the manual test control'];
}

export function worksRoute(r,game){
  const w=r.returnWorks,t=r.returnRepair,room=r.travel.avatar.objectId;
  if(w.request?.actorID!==r.bodies.avatar.id || r.finalRelease.record || r.mode!=='on-foot' ||
     r.pocket.phase==='inside' || !['works:P0','works:O0'].includes(room)) return null;
  const first=w.phase==='running';
  if(first || t.phase==='running'){
    const cycle=first?w.cycle:t.cycles.at(-1);
    const waitUpdates=RETURN_WORKS_PATH.totalUpdates-cycle.updates.length;
    const destination=first?'T1':'T2';
    return {destination,waitUpdates,text:'Wait for '+destination+' to return. '+waitUpdates+' updates remain before inspection.'};
  }
  const [anchor,command,destination]=nextStep(r);
  const crossing=room!==anchor.objectId;
  const target=crossing?{u:238,v:166}:{...anchor.avatar};
  const p=game.getAcceptedBodies().avatar.position;
  const axis=p.u!==target.u?'u':'v';
  if(p[axis]!==target[axis]){
    const positive=p[axis]<target[axis];
    const heading=axis==='u'?(positive?'east':'west'):(positive?'north':'south');
    return {destination,target,heading,text:'Walk '+heading+' toward '+destination+'.'};
  }
  if(crossing){
    const contact='works:O0:from';
    return game.getAvailableContacts().some(c=>c.contactId===contact)
      ? {destination,target,contact,text:'Cross toward '+destination+'.'}:null;
  }
  return game.getAvailableInteractions().some(o=>o.type===command)
    ? {destination,target,command,text:labels[command]+'.'}:null;
}
