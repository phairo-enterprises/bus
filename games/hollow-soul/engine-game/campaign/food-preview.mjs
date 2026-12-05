/** Read-only hypothetical next successful eat; returns scalars/text, never an event or changed state. */
import {coreBalanceGuidance} from './core-balance-guidance.mjs';
import {canUseJourneyFood,activeJourneyEncounter,journeyInScope} from '../../experiments/object-local-motion/bike-pocket-state.mjs';
import {consumePlayerFood,assertPlayerResources} from '../../experiments/object-local-motion/player-resource-state.mjs';
import {reduceCoreTaskLedger,summarizeCoreTaskLedger} from '../../experiments/object-local-motion/core-task-ledger.mjs';
export function previewFood(state){
 const r=state.rules,p=r.playerResources,who=r.bodies.avatar.id;assertPlayerResources(p);const actor=r.coreTasks.catalog.actors.find(a=>a.actorID===who);if(p.actorID!==who||!actor)throw Error('FOOD_PREVIEW_ACTOR');const summary=summarizeCoreTaskLedger(r.coreTasks,r.coreTasks.catalog);
 const unavailable=reason=>({available:false,actorID:who,reason,text:'Eat unavailable: '+reason+'. No portion or task occurrence will be spent.'});
 if(p.hp<=0)return unavailable('exhausted');if(p.hp>=p.maxHP)return unavailable('HP is full');if(p.remainingPortions<=0)return unavailable('no food portions');if(!canUseJourneyFood(r))return unavailable('must be idle on foot');
 const sequence=state.logicalTime+1;if(!Number.isSafeInteger(sequence)||sequence<=r.coreTasks.lastSequence||p.events.some(e=>e.sequence>=sequence))throw Error('FOOD_PREVIEW_CLOCK');let suffix=0,actionID;do{actionID='read-only-food-preview-'+suffix++;}while(p.events.some(e=>e.actionID===actionID)||r.coreTasks.occurrences.some(e=>e.causeID==='food-action:'+actionID));
 const simulated=consumePlayerFood(p,{actionID,sequence,actorID:who,contextID:journeyInScope(r)?activeJourneyEncounter(r).id:r.travel.avatar.objectId,foodId:p.foodId});
 const next=reduceCoreTaskLedger(r.coreTasks,simulated.occurrence,r.coreTasks.catalog),after=summarizeCoreTaskLedger(next,r.coreTasks.catalog),old=summary.currentCoreTask?.taskID??null,leader=after.currentCoreTask?.taskID??null;
 const eatingBefore=summary.tasks.find(t=>t.taskID==='eating').count,eatingAfter=after.tasks.find(t=>t.taskID==='eating').count;
 let coreText;if(actor.soulRole==='real')coreText='Real soul: hollow core and counts unchanged.';else if(leader==='eating')coreText=old==='eating'?'Eating remains the hollow core.':'Eating becomes the hollow core'+(summary.currentCoreTask?.count===eatingAfter?' (newest occurrence wins the tie)':'')+'.';else coreText=(leader??'No task')+' remains the hollow core; eating does not lead yet.';
 const storyOpportunity=actor.soulRole==='hollow'?coreBalanceGuidance(next):null;
 return {available:true,storyOpportunity,actorID:who,soulRole:actor.soulRole,hpBefore:p.hp,hpAfter:simulated.state.hp,portionsBefore:p.remainingPortions,portionsAfter:simulated.state.remainingPortions,eatingBefore,eatingAfter,coreBefore:old,coreAfter:leader,text:`If eaten: HP ${p.hp} → ${simulated.state.hp} / ${p.maxHP}; portions ${p.remainingPortions} → ${simulated.state.remainingPortions}. ${coreText} Current test balance, not final tuning.${storyOpportunity?" After this food: "+storyOpportunity.text:""}`};
}
