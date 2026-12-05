/** Accepted-state advisory only. Never returns an occurrence or commits a finish. */
import {getImperialLaneTrialInteractions} from '../../experiments/object-local-motion/imperial-course-capacity.mjs';
import {recordLaneTrialAction} from '../../experiments/object-local-motion/imperial-lane-trial-state.mjs';
import {reduceCoreTaskLedger,summarizeCoreTaskLedger} from '../../experiments/object-local-motion/core-task-ledger.mjs';
import {isCombatActive} from '../../experiments/object-local-motion/combat-state.mjs';
export function previewCourseFinish(state){
 const r=state.rules,who=r.bodies.avatar.id,a=r.laneTrial.attempts.find(x=>x.attemptId===r.laneTrial.activeAttemptId),actor=r.coreTasks.catalog.actors.find(x=>x.actorID===who);
 if(!actor||r.playerResources.actorID!==who||a&&a.actorID!==who)throw Error('COURSE_PREVIEW_ACTOR');
 const unavailable=reason=>({available:false,reason,text:'Finish preview unavailable: '+reason+'. No racing occurrence is recorded.'});
 if(!a)return unavailable('no active attempt');
 if(r.mode!=='on-foot'||r.playerResources.hp<=0||isCombatActive(r.combat)||r.pocket?.phase==='inside')return unavailable('finish requires an eligible on-foot context');
 const option=getImperialLaneTrialInteractions(r).find(x=>x.type==='FINISH_COURSE');
 if(!option)return unavailable(a.markerReached?'return to the exact start/finish marker':'check the turnaround, then return to the start');
 const sequence=state.logicalTime+1;if(!Number.isSafeInteger(sequence)||sequence<=r.coreTasks.lastSequence||a.events.some(e=>e.sequence>=sequence))throw Error('COURSE_PREVIEW_CLOCK');
 let i=0,actionId;do{actionId='read-only-course-preview-'+i++;}while(r.laneTrial.attempts.some(x=>x.events.some(e=>e.actionID===actionId))||r.coreTasks.occurrences.some(e=>e.causeID==='lane-trial-action:'+actionId));
 const copy=structuredClone(r),event=recordLaneTrialAction(r,copy,{type:'FINISH_COURSE',payload:option.payload,characterId:who,actionId,logicalTime:sequence});
 const before=summarizeCoreTaskLedger(r.coreTasks,r.coreTasks.catalog),after=summarizeCoreTaskLedger(reduceCoreTaskLedger(r.coreTasks,event,r.coreTasks.catalog),r.coreTasks.catalog);
 const old=before.currentCoreTask?.taskID??null,leader=after.currentCoreTask?.taskID??null,b=before.tasks.find(t=>t.taskID==='racing').count,n=after.tasks.find(t=>t.taskID==='racing').count;
 const effect=actor.soulRole==='real'?'Real soul: hollow counts and core stay unchanged.':leader==='racing'?(old==='racing'?'Racing remains the hollow core.':'Racing becomes the hollow core'+(before.currentCoreTask?.count===n?' (newest occurrence wins the tie)':'')+'.'):`${leader??'No task'} remains the hollow core; racing does not lead yet.`;
 return {available:true,actorID:who,soulRole:actor.soulRole,racingBefore:b,racingAfter:n,coreBefore:old,coreAfter:leader,text:`If Finish is accepted now: one completed-participation occurrence; hollow racing ${b} → ${n}. ${effect} Faster, equal or slower benchmark results do not change this effect. No resource, currency or story reward. Provisional completion rule.`};
}
