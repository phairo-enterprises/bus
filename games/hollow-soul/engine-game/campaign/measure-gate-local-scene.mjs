import {IMPERIAL_ROUTE_ANCHORS,IMPERIAL_WORK_APPROACHES} from '../../experiments/object-local-motion/imperial-route-data.mjs';
import {IMPERIAL_CLUES} from '../../experiments/object-local-motion/imperial-story-content.mjs';
import {decodeLocalBody} from '../../experiments/object-local-motion/fp32-wire.mjs';
import {isCombatActive} from '../../experiments/object-local-motion/combat-state.mjs';
/** Draft9 MG01–03 contextual local speech, not a new earned event or remote
 * witness. Existing source request/admission/inspection authority is unchanged. */
export function measureGateLocalScene(r){
 const who=r.bodies.avatar.id,s=r.imperialStory;
 if(r.pocket.phase==='inside'||r.playerResources.hp<=0||isCombatActive(r.combat)||r.laneTrial.activeAttemptId!==null||[r.encounter,r.pocketEncounter].filter(Boolean).some(e=>['active','retreating'].includes(e.phase))||r.storyRelease.phase!=='released')return null;
 if(!s||s.actorID!==who||!IMPERIAL_WORK_APPROACHES[s.workApproach])return null;
 const p=decodeLocalBody(r.bodies.avatar).position,at=(objectId,point)=>r.travel.avatar.objectId===objectId&&p.u===point.u&&p.v===point.v;
 // Gauge Cut is shared by the White Road and the public foot entrance.
 // Only the accepted riding handoff and exact dismount can establish parking history.
 const park=IMPERIAL_ROUTE_ANCHORS.parking;
 if(r.travel.avatar.objectId===park.objectId && !r.finalRelease?.record && !s.request){
  const riding=r.mode==='riding';
  const arrived=s.arrival?.actorID===who && s.arrival.type==='HANDOFF_CONTACT' &&
    s.arrival.contactId==='imperial:W0:to' && s.arrival.objectId===park.objectId;
  const bikeHere=r.travel.bike.objectId===park.objectId;
  if(riding && (!arrived || !bikeHere))return null;
  if(!riding && (r.mode!=='on-foot' || !at(park.objectId,park.avatar)))return null;
  const bike=bikeHere && decodeLocalBody(r.bodies.bike).position;
  const parked=!riding && bike && bike.u===park.bike.u && bike.v===park.bike.v &&
    s.parking?.actorID===who && s.parking.type==='DISMOUNT' && s.parking.objectId===park.objectId;
  const lines=[];
  if(riding){
   lines.push({speaker:'SIGN',text:'Gauge Cut · Bike parking'});
   lines.push({speaker:'DIRECTION',text:at(park.objectId,park.avatar)
     ? 'Dismount here. The east passage is for foot traffic.'
     : 'The bike stand is at the center of Gauge Cut. The public entrance lies east of the stand.'});
  }else{
   if(parked)lines.push({speaker:'OBSERVATION',text:'The bike is parked at Gauge Cut.'});
   lines.push({speaker:'SIGN',text:'Measure Gate · Public entrance east · Work requests at the counter'});
  }
  return {source:'Gauge Cut',actorID:who,objectId:park.objectId,lines,scope:'Local parking and entrance signs only.'};
 }
 if(r.mode!=='on-foot')return null;
 const own=(record,type)=>!!record&&record.actorID===who&&s.records.some(x=>x.actorID===who&&x.type===type&&x.actionID===record.actionID&&x.sequence===record.sequence&&x.workApproach===s.workApproach);
 const request=own(s.request,'REQUEST_IMPERIAL_WORK'),admission=own(s.admission,'ACCEPT_IMPERIAL_ADMISSION')&&s.admission.active&&s.admission.requestActionID===s.request?.actionID;
 let lines=null,source=null;
 if(at(IMPERIAL_ROUTE_ANCHORS.admission.objectId,IMPERIAL_ROUTE_ANCHORS.admission.avatar)){
  source='MG02';lines=!request?[{speaker:'GATE WORKER',text:'Ask at the public counter first.'},{speaker:'DIRECTION',text:`The public counter is here in ${IMPERIAL_ROUTE_ANCHORS.request.objectId}, at own-plane ${IMPERIAL_ROUTE_ANCHORS.request.avatar.u}, ${IMPERIAL_ROUTE_ANCHORS.request.avatar.v}.`}]:admission?[{speaker:'GATE WORKER',text:'Your assigned floor only. The return passage stays open.'},{speaker:'GATE WORKER',text:s.workApproach==='dispatch'?'The records are at the counter.':'The test report is at the bench.'}]:null;
 }else if(at(IMPERIAL_ROUTE_ANCHORS.request.objectId,IMPERIAL_ROUTE_ANCHORS.request.avatar)){source='MG01';lines=request?[{speaker:'CLERK',text:'Your request is already on the board.'}]:[{speaker:'CLERK',text:'I can open a local request for your assigned floor.'},{speaker:'DIRECTION',text:'Request work explicitly, or leave by the existing public passage. Looking at the desk submits nothing.'}];}
 else{const clue=IMPERIAL_CLUES[s.workApproach];if(at(clue.objectId,clue.anchor)&&own(s.clue,'INSPECT_IMPERIAL_CLUE')){source=s.workApproach==='dispatch'?'MG03A':'MG03B';lines=[...structuredClone(clue.lines),{speaker:'HERO',text:s.workApproach==='dispatch'?'This entry sends the inspection to the return floor.':'The return floor is the next place to check.'}];}}
 if(lines&&source==='MG02'&&admission){const clue=IMPERIAL_CLUES[s.workApproach];lines.push({speaker:'DIRECTION',text:`Your permitted inspection is in ${clue.objectId}, at own-plane ${clue.anchor.u}, ${clue.anchor.v}. Reach it through the existing floor passage.`});}
 if(lines&&source==='MG01'&&request&&!admission){const gate=IMPERIAL_ROUTE_ANCHORS.admission;lines.push({speaker:'DIRECTION',text:`Have this request checked in ${gate.objectId}, at own-plane ${gate.avatar.u}, ${gate.avatar.v}.`});}
 return lines?{source,actorID:who,objectId:r.travel.avatar.objectId,lines,scope:'Present-location candidate dialogue; no new request, clue, access or credit recorded.'}:null;
}
