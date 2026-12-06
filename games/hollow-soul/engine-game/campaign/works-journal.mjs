import {postRepairObjective} from './post-repair-objective.mjs';
import {worksCycleReadout} from "./works-cycle-readout.mjs";
/** Historical RW scenes from accepted own causes, never reconstructed from today's condition. */
import {returnWorksLines,RETURN_WORKS_LABELS} from '../../experiments/object-local-motion/return-works-content.mjs';
import {serviceRouteLines,SERVICE_ROUTE_LABELS} from '../../experiments/object-local-motion/service-route-content.mjs';
import {returnRepairLines,RETURN_REPAIR_LABELS} from '../../experiments/object-local-motion/return-repair-content.mjs';
import {getFinalReleaseContent} from '../../experiments/object-local-motion/final-release-state.mjs';
const copy=structuredClone;
export function worksJournal(r){const who=r.bodies.avatar.id,entries=[];
 const append=(e,label,lines)=>{if(e.actorID!==who)return;if(!e.actionID||!Number.isSafeInteger(e.sequence)||e.sequence<1||!e.objectId)throw Error('WORKS_JOURNAL_RECEIPT');entries.push({...copy(e),label,lines:copy(lines),scope:'Recorded own scene; no new knowledge, credit, repair or remote speech.'});};
 for(const e of r.returnWorks.records){if(e.actorID!==who||!RETURN_WORKS_LABELS[e.type])continue;
 const old={...r,returnWorks:{...r.returnWorks,piece:{...r.returnWorks.piece,condition:e.condition},inspections:{intact:r.returnWorks.inspections.intact?.sequence<e.sequence?r.returnWorks.inspections.intact:null}}};const lines=returnWorksLines(old,e.type,{knowledgeBranch:e.knowledgeBranch});
 if(e.type==='INSPECT_RETURN_PIECE' && e.condition==='damaged' && r.returnRepair.diagnosticReceipt?.plateContact &&
    (!r.serviceRoute.hold || e.sequence<r.serviceRoute.hold.sequence)){
   lines.push({speaker:'HERO',text:'The receiving jaw is against the cracked edge.'});
 }
 append(e,RETURN_WORKS_LABELS[e.type],lines);}
 for(const e of r.serviceRoute.records)if(SERVICE_ROUTE_LABELS[e.type])append(e,SERVICE_ROUTE_LABELS[e.type],serviceRouteLines(r,e.type));
 for(const e of r.returnRepair.records){if(e.actorID!==who||!RETURN_REPAIR_LABELS[e.type])continue;
 const returns=r.returnRepair.inspections.returns.filter(i=>i.actorID===who&&i.sequence<=e.sequence),cycles=r.returnRepair.cycles.filter(c=>c.updates.at(-1)?.sequence<e.sequence),old={...r,returnRepair:{...r.returnRepair,phase:returns.length===2?'verified':'historical',cycles}};
 let lines=returnRepairLines(old,e.type);
 if(e.type==='INSPECT_VERIFICATION_PIECE'){
 const base=r.returnRepair.inspections.baseline,observed=returns.find(i=>i.actionID===e.actionID);
 if(base?.actionID===e.actionID&&base.actorID===who)lines=[{speaker:'T2',text:'T2 identity mark. Its marked edge is intact before the first test.'}];
 else if(observed)lines=[{speaker:'T2',text:observed.cycle===2?'The same T2 has returned intact twice. This verifies the repair; final release is still pending.':'The same T2 has returned intact once. A second tested return and inspection are still needed.'},{speaker:'HERO',text:'The jaw is against the seated stop, clear of T2. The marked edge is intact.'}];
 else throw Error('WORKS_JOURNAL_INSPECTION');
 }
 append(e,RETURN_REPAIR_LABELS[e.type],lines);
 }
 if(r.finalRelease.record?.actorID===who)append(r.finalRelease.record,'Release Old Service Road',getFinalReleaseContent(r,'RELEASE_SERVICE_ROAD').lines);
 if(r.finalRelease.notice?.actorID===who)append(r.finalRelease.notice,'Read Archive notice N1',getFinalReleaseContent(r,'READ_ARCHIVE_NOTICE').lines);
 entries.sort((a,b)=>a.sequence-b.sequence);if(entries.some((e,i)=>i&&e.sequence<=entries[i-1].sequence))throw Error('WORKS_JOURNAL_ORDER');return entries;
}

export function worksJournalPage(r, page, interactionId) {
  if (!r.returnWorks.request) return page;
  const entry = worksJournal(r).findLast(row => !interactionId || row.type === interactionId);
  if (!entry || (page && page.sequence >= entry.sequence)) return page;
  const result = {...entry, interactionId:entry.type, variant:entry.type};
  if (interactionId) return result;
  const objective = postRepairObjective(r);
  const lines = [...result.lines];
  if (objective) lines.push({speaker:'OBJECTIVE',text:objective.text});
  if (r.travel.avatar.objectId.startsWith('works:')) {
    lines.push({speaker:'STATUS',text:worksCycleReadout(r)});
  }
  return objective ? {...result,objective,lines} : {...result,lines};
}
