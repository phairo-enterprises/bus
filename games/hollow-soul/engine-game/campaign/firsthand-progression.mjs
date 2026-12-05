// Versioned reservoir progression; legacy progression.mjs remains byte-identical.
import {hasEarlierSampleObservation} from './sample-fixture/integration.mjs';
/** Reconstructed candidate continuation. No action can be offered until its
 * source-backed placement exists. This module is NOT restored route acceptance. */
import {CAMPAIGN_EXTENSION as defaultData} from './data/firsthand-extension.mjs';
import {campaignOccurrence,campaignWorldOccurrences} from './catalog.mjs';
import {selectCampaignDialogue} from './firsthand-dialogue.mjs';
import {reduceCoreTaskLedger} from '../../experiments/object-local-motion/core-task-ledger.mjs';
import {vectorToBits} from '../../experiments/object-local-motion/fp32-wire.mjs';
const copy=structuredClone,same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),need=(v,c)=>{if(!v)throw Error(c);};
/** Explicit candidate binding; default callers retain unavailable placement. */
export function createCampaignProgression(data=defaultData){
 need(data&&Array.isArray(data.interactions)&&Array.isArray(data.mechanisms)&&data.offsets,'CAMPAIGN_BINDING');
 data=copy(data); // Caller mutation must never change an already selected rule binding.
 const semantic=i=>{const {objectId,anchor,anchorSpace,...rest}=i;return rest;};
 need(same(data.interactions.map(semantic),defaultData.interactions.map(semantic)),'CAMPAIGN_BINDING_SEMANTICS');
 const ids=data.interactions.map(i=>i.id);need(new Set(ids).size===ids.length,'CAMPAIGN_BINDING_IDS');
const initialMechanisms=()=>Object.fromEntries(data.mechanisms.map(m=>[m.id,m.initial]));
function createInitialCampaignState(){return {records:[],tokens:[],facts:[],mechanisms:initialMechanisms(),dialogueReceipts:[]};}
function campaignAnchor(i){if(!i.objectId||!i.anchor)return null;const offset=i.anchorSpace==='room'?data.offsets[i.objectId]:[0,0];if(!offset)return null;return {u:i.anchor.u-offset[0],v:i.anchor.v-offset[1]};}
function ownsPreserveForObservation(records,id,actorID){
 return id!=='OBSERVE_TOVAN_ON_DUTY'||records.some(record=>record.actorID===actorID&&record.interactionId==='COMMIT_PRESERVE');
}
function eligible(r,i){const anchor=campaignAnchor(i);return ownsPreserveForObservation(r.campaign.records,i.id,r.bodies.avatar.id)&&(i.id!=='TEST_SAFE_SAMPLE'||hasEarlierSampleObservation(r))&&!!anchor&&r.finalRelease.record!==null&&r.mode==='on-foot'&&r.playerResources.hp>0&&r.pocket.phase!=='inside'&&r.combat.attack.currentClipIndex<0&&r.laneTrial.activeAttemptId===null&&![r.encounter,r.pocketEncounter].filter(Boolean).some(e=>['active','retreating'].includes(e.phase))&&r.travel.avatar.objectId===i.objectId&&same(r.bodies.avatar.positionBits,vectorToBits(anchor))&&(i.requires??[]).every(t=>[...r.campaign.tokens,...r.campaign.facts.filter(f=>f.actorID===r.bodies.avatar.id).map(f=>f.fact)].includes(t))&&(!i.credit||!r.campaign.records.some(c=>c.interactionId===i.id));}
function getCampaignInteractions(r){return data.interactions.filter(i=>eligible(r,i)).map(i=>({type:'CAMPAIGN_INTERACT',payload:{interactionId:i.id},interactionId:i.id,label:i.label,objectId:i.objectId,anchor:campaignAnchor(i)}));}
function advanceCampaign(r,action){
 const i=data.interactions.find(i=>i.id===action.payload?.interactionId);need(i&&action.type==='CAMPAIGN_INTERACT'&&action.characterId===r.bodies.avatar.id&&eligible(r,i),'CAMPAIGN_UNAVAILABLE');need(typeof action.actionId==='string'&&action.actionId.length>0&&Number.isSafeInteger(action.logicalTime)&&action.logicalTime>0&&!r.campaign.dialogueReceipts.some(c=>c.actionID===action.actionId||c.sequence>=action.logicalTime),'CAMPAIGN_ACTION_CAUSE');
 const record={interactionId:i.id,actorID:action.characterId,actionID:action.actionId,sequence:action.logicalTime,objectId:i.objectId,positionBits:copy(r.bodies.avatar.positionBits)},dialogue=selectCampaignDialogue(r,i.id,action.logicalTime,r.campaign.dialogueReceipts),first=!r.campaign.records.some(c=>c.actorID===record.actorID&&c.interactionId===i.id),worldFirst=!r.campaign.records.some(c=>c.interactionId===i.id);
 if(first){r.campaign.records.push(record);for(const fact of i.facts??[])if(!r.campaign.facts.some(f=>f.actorID===record.actorID&&f.fact===fact))r.campaign.facts.push({actorID:record.actorID,fact,actionID:record.actionID});if(worldFirst){for(const effect of i.effects??[])r.campaign.mechanisms[effect.mechanismId]=effect.state;for(const token of i.grants??[])if(!r.campaign.tokens.includes(token))r.campaign.tokens.push(token);}}
 r.campaign.dialogueReceipts.push({interactionId:i.id,actorID:record.actorID,actionID:record.actionID,sequence:record.sequence,variant:dialogue.variant,evidence:dialogue.evidence});
 if(first&&i.credit)r.coreTasks=reduceCoreTaskLedger(r.coreTasks,campaignOccurrence(record),r.coreTasks.catalog);return {record:first?record:null,content:dialogue};
}
function assertCampaignState(state,{actorIDs=[state.rules.bodies.avatar.id],viewForActor=id=>{need(id===state.rules.bodies.avatar.id,'CAMPAIGN_VIEW_ACTOR');return state.rules;}}={}){
 const r=state.rules,c=r.campaign;need(c&&same(Object.keys(c).sort(),['dialogueReceipts','facts','mechanisms','records','tokens'])&&Array.isArray(c.records)&&Array.isArray(c.dialogueReceipts),'CAMPAIGN_STATE');need(new Set(actorIDs).size===actorIDs.length&&actorIDs.includes(r.bodies.avatar.id),'CAMPAIGN_ROSTER');
 const expected=createInitialCampaignState(),seen=new Set(),worldSeen=new Set(),causes=new Set();let last=0;
 for(const record of c.records){const i=data.interactions.find(i=>i.id===record.interactionId),anchor=i&&campaignAnchor(i);need(i&&anchor,'CAMPAIGN_PLACEMENT_UNAVAILABLE');need(same(Object.keys(record).sort(),['actionID','actorID','interactionId','objectId','positionBits','sequence'])&&actorIDs.includes(record.actorID)&&!seen.has(record.actorID+':'+i.id)&&typeof record.actionID==='string'&&record.actionID.length>0&&!causes.has(record.actionID)&&Number.isSafeInteger(record.sequence)&&record.sequence>last&&record.sequence<=state.logicalTime,'CAMPAIGN_RECORD');need(record.objectId===i.objectId&&same(record.positionBits,vectorToBits(anchor)),'CAMPAIGN_ANCHOR');if(record.sequence===state.logicalTime)need(record.actorID===r.bodies.avatar.id&&record.actionID===state.lastActionId&&eligible({...r,campaign:{...r.campaign,records:r.campaign.records.filter(x=>x.sequence<record.sequence)}},i),'CAMPAIGN_LAST_RECORD');need(i.id!=='TEST_SAFE_SAMPLE'||r.sampleFixture.observations.some(o=>o.actorID===record.actorID&&o.sequence<record.sequence),'SAMPLE_OWN_PRIOR_OBSERVATION');need(ownsPreserveForObservation(c.records.filter(x=>x.sequence<record.sequence),i.id,record.actorID),'CAMPAIGN_OBSERVATION_OWNER');need(i.requires.every(t=>[...expected.tokens,...expected.facts.filter(f=>f.actorID===record.actorID).map(f=>f.fact)].includes(t)),'CAMPAIGN_PREREQUISITE');
 for(const fact of i.facts??[])if(!expected.facts.some(f=>f.actorID===record.actorID&&f.fact===fact))expected.facts.push({actorID:record.actorID,fact,actionID:record.actionID});if(!worldSeen.has(i.id)){for(const effect of i.effects??[])expected.mechanisms[effect.mechanismId]=effect.state;for(const token of i.grants??[])if(!expected.tokens.includes(token))expected.tokens.push(token);}seen.add(record.actorID+':'+i.id);worldSeen.add(i.id);causes.add(record.actionID);last=record.sequence;
 }
 campaignWorldOccurrences(c.records);for(const key of ['tokens','facts','mechanisms'])need(same(c[key],expected[key]),'CAMPAIGN_RECONSTRUCTION');
 last=0;causes.clear();for(const receipt of c.dialogueReceipts){need(same(Object.keys(receipt).sort(),['actionID','actorID','evidence','interactionId','sequence','variant'])&&actorIDs.includes(receipt.actorID)&&Number.isSafeInteger(receipt.sequence)&&typeof receipt.actionID==='string'&&!causes.has(receipt.actionID)&&receipt.sequence>last&&receipt.sequence<=state.logicalTime,'CAMPAIGN_DIALOGUE_CAUSE');const view=viewForActor(receipt.actorID);need(view.bodies.avatar.id===receipt.actorID&&same(view.campaign,c),'CAMPAIGN_VIEW_CONTEXT');const d=selectCampaignDialogue(view,receipt.interactionId,receipt.sequence,c.dialogueReceipts.filter(x=>x.sequence<receipt.sequence));need(same(receipt.variant,d.variant)&&same(receipt.evidence,d.evidence),'CAMPAIGN_DIALOGUE_EVIDENCE');need(c.records.some(x=>x.actorID===receipt.actorID&&x.interactionId===receipt.interactionId&&x.sequence<=receipt.sequence),'CAMPAIGN_DIALOGUE_OPERATION');causes.add(receipt.actionID);last=receipt.sequence;}
 for(const record of c.records)need(c.dialogueReceipts.some(d=>d.actionID===record.actionID&&d.sequence===record.sequence&&d.actorID===record.actorID&&d.interactionId===record.interactionId),'CAMPAIGN_OPERATION_DIALOGUE');return c;
}
function getCampaignContent(r,interactionId=null){const last=r.campaign.dialogueReceipts.findLast(d=>d.actorID===r.bodies.avatar.id&&(!interactionId||d.interactionId===interactionId));if(!last)return null;return {...selectCampaignDialogue(r,last.interactionId,last.sequence,r.campaign.dialogueReceipts),actorID:last.actorID,sequence:last.sequence};}

return {createInitialCampaignState,campaignAnchor,getCampaignInteractions,advanceCampaign,assertCampaignState,getCampaignContent};
}
export const {createInitialCampaignState,campaignAnchor,getCampaignInteractions,advanceCampaign,assertCampaignState,getCampaignContent}=createCampaignProgression();
