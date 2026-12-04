/** One accepted aggregate owns placements, receiver stroke and same-piece tests. */
import {canonicalJson} from '../../engine-game/vendor/authority/state/canonical-json.js';
import {encodeLocalBody,decodeLocalBody,vectorToBits} from './fp32-wire.mjs';
import {moveLocalBody} from './motion.mjs';
import {assertRegionalData} from './regional-story-state.mjs';
import {isCombatActive} from './combat-state.mjs';
import {playerHPAtSequence} from './player-resource-state.mjs';
import {getReturnWorksContent} from './return-works-state.mjs';
import {returnWorksPositionAt,RETURN_WORKS_PIECE} from './return-works-content.mjs';
import {SERVICE_ROUTE_CAPABILITY,SERVICE_ROUTE_GATE,SERVICE_ROUTE_OBJECT_IDS} from './service-route-data.mjs';
import {serviceRouteTravelEvidence} from './service-route-state.mjs';
import {RETURN_REPAIR_T2,RETURN_REPAIR_JAW,RETURN_REPAIR_STOP} from './return-repair-data.mjs';
import {exampleBinaryProfile} from './example-profile.mjs';
import {evaluateReceiverStroke} from './return-repair-contact.mjs';
import {RETURN_REPAIR_SCHEMA,RETURN_REPAIR_INTERACTION_PAYLOADS,RETURN_REPAIR_LABELS,RETURN_REPAIR_SCOPE,returnRepairLines} from './return-repair-content.mjs';
const copy=v=>structuredClone(v),same=(a,b)=>canonicalJson(a)===canonicalJson(b),need=(v,c)=>{if(!v)throw Error(c);};
const strict=(v,keys,c)=>need(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k)),c);
const validationNumeric=exampleBinaryProfile({id:RETURN_REPAIR_JAW.numericProfileId,quantum:.125,tie:'lower'});
const body=config=>encodeLocalBody({schema:'experimental-object-local-body.v1',...copy(config)});
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,160}$/.test(v);
const payload=type=>type.includes('RECEIVER_STOP')?{stopId:'return-works-receiver-stop'}:{pieceId:type==='STORE_DAMAGED_T1'?'return-works-T1':'return-works-T2'};
const anchor=(s,type)=>({objectId:'works:O0',avatar:{u:type==='START_VERIFICATION_CYCLE'?242:type==='LOAD_VERIFICATION_PIECE'||type==='INSPECT_VERIFICATION_PIECE'&&s.t2.placement==='rack'?246:244,v:type==='START_VERIFICATION_CYCLE'?166:164}});
const at=(r,a)=>r.travel.avatar.objectId===a.objectId&&same(r.bodies.avatar.positionBits,vectorToBits(a.avatar));
export function assertReturnRepairBindings(b){strict(b,['schema','numeric'],'RETURN_REPAIR_BINDINGS');need(b.schema==='unselected-return-repair-bindings.v1'&&b.numeric?.id===RETURN_REPAIR_JAW.numericProfileId&&typeof b.numeric.roundNearestSubsubpixel==='function','RETURN_REPAIR_BINDINGS');return b;}
export function createInitialReturnRepairState(actorID='recovery-avatar'){
 need(actorID==='recovery-avatar','RETURN_REPAIR_ACTOR');
 return {schema:RETURN_REPAIR_SCHEMA,actorID,phase:'idle',t1Placement:'tray',t2:{body:body(RETURN_REPAIR_T2),placement:'rack',condition:'intact'},jaw:{body:body(RETURN_REPAIR_JAW)},stop:{body:body(RETURN_REPAIR_STOP),placement:'displaced'},diagnosticReceipt:null,records:[],cycles:[],inspections:{baseline:null,returns:[]}};
}
const systemTypes=['DIAGNOSTIC_RECEIVER_STROKE','RETRACT_RECEIVER_JAW','VERIFICATION_NAVIGATION_UPDATE'];
const commands=Object.keys(RETURN_REPAIR_INTERACTION_PAYLOADS);
const prior=(s,type)=>s.records.find(c=>c.type===type);
function permitted(s,type){
 if(s.phase==='running')return false;
 if(type==='STORE_DAMAGED_T1')return s.diagnosticReceipt!==null&&prior(s,'RETRACT_RECEIVER_JAW')&&s.t1Placement==='tray';
 if(type==='INSPECT_RECEIVER_STOP')return s.t1Placement==='rack'&&!prior(s,type);
 if(type==='SEAT_RECEIVER_STOP')return !!prior(s,'INSPECT_RECEIVER_STOP')&&s.stop.placement==='displaced';
 if(type==='INSPECT_VERIFICATION_PIECE')return s.t2.placement==='rack'?s.inspections.baseline===null:s.cycles.length>0&&s.cycles.at(-1).updates.length===96&&s.inspections.returns.length<s.cycles.length;
 if(type==='LOAD_VERIFICATION_PIECE')return s.t1Placement==='rack'&&s.t2.placement==='rack'&&s.stop.placement==='seated'&&s.inspections.baseline!==null;
 if(type==='START_VERIFICATION_CYCLE')return s.t2.placement==='tray'&&s.stop.placement==='seated'&&s.cycles.length<2&&s.inspections.returns.length===s.cycles.length;
 return false;
}
function stroke(s,pieceBody,numeric=validationNumeric){return evaluateReceiverStroke({pieceBody,jawBody:s.jaw.body,stopBody:s.stop.body,stopPlacement:s.stop.placement,numeric});}
function apply(s,r,input){
 const c=copy(input),last=s.records.at(-1);need(c.previousActionID===(last?.actionID??null),'RETURN_REPAIR_PREDECESSOR');
 const cause={actionID:c.actionID,sequence:c.sequence,actorID:c.actorID};let receipt=null;
 if(c.type==='DIAGNOSTIC_RECEIVER_STROKE'){
  const end=r.returnWorks.cycle.updates.at(-1);need(!s.diagnosticReceipt&&r.returnWorks.cycle.updates.length===96&&c.actionID===end.actionID&&c.sequence===end.sequence,'RETURN_REPAIR_DIAGNOSTIC_CAUSE');
  const result=stroke(s,r.returnWorks.piece.body);s.jaw.body=copy(result.jawBody);receipt=copy(result.receipt);s.diagnosticReceipt=copy(receipt);need(result.condition==='damaged','RETURN_REPAIR_DIAGNOSTIC_OUTCOME');
 }else if(c.type==='RETRACT_RECEIVER_JAW'){
  const hold=r.serviceRoute.hold;need(s.diagnosticReceipt!==null&&!prior(s,c.type)&&hold?.actionID===c.actionID&&hold.sequence===c.sequence,'RETURN_REPAIR_HOLD_CAUSE');s.jaw.body=body(RETURN_REPAIR_JAW);
 }else if(c.type==='VERIFICATION_NAVIGATION_UPDATE'){
  need(s.phase==='running','RETURN_REPAIR_NOT_RUNNING');const cycle=s.cycles.at(-1),index=cycle.updates.length+1;need(index<=96,'RETURN_REPAIR_UPDATE_LIMIT');
  s.t2.body.positionBits=vectorToBits(returnWorksPositionAt(index));cycle.updates.push({...cause,index,positionBits:copy(s.t2.body.positionBits)});
  if(index===96){const result=stroke(s,s.t2.body);s.jaw.body=copy(result.jawBody);receipt=copy(result.receipt);s.t2.condition=result.condition;cycle.receipt=copy(receipt);s.phase='returned';need(result.condition==='intact','RETURN_REPAIR_VERIFICATION_DAMAGE');}
 }else{
  need(commands.includes(c.type)&&permitted(s,c.type),'RETURN_REPAIR_COMMAND_ORDER');
  const hold=r.serviceRoute.hold,damage=r.returnWorks.inspections.damaged;
  need(hold&&hold.sequence<c.sequence&&damage?.sequence<c.sequence&&r.returnWorks.piece.condition==='damaged','RETURN_REPAIR_SERVICE_PREREQUISITE');
  if(c.type==='STORE_DAMAGED_T1')s.t1Placement='rack';
  if(c.type==='SEAT_RECEIVER_STOP')s.stop.placement='seated';
  if(c.type==='INSPECT_VERIFICATION_PIECE'){
   if(s.t2.placement==='rack')s.inspections.baseline=cause;
   else {s.inspections.returns.push({...cause,cycle:s.cycles.length,condition:s.t2.condition});if(s.cycles.length===2)s.phase='verified';}
  }
  if(c.type==='LOAD_VERIFICATION_PIECE')s.t2.placement='tray';
  if(c.type==='START_VERIFICATION_CYCLE'){s.jaw.body=body(RETURN_REPAIR_JAW);s.phase='running';s.cycles.push({ordinal:s.cycles.length+1,start:cause,updates:[],receipt:null});}
 }
 need(same(c.receipt,receipt),'RETURN_REPAIR_RECEIPT');s.records.push(c);return s;
}
function record(s,r,c,numeric=validationNumeric){
 const system=systemTypes.includes(c.type),entry={...copy(c),objectId:system?null:r.travel.avatar.objectId,positionBits:system?null:copy(r.bodies.avatar.positionBits),previousActionID:s.records.at(-1)?.actionID??null,receipt:null};
 if(c.type==='DIAGNOSTIC_RECEIVER_STROKE')entry.receipt=copy(stroke(s,r.returnWorks.piece.body,numeric).receipt);
 if(c.type==='VERIFICATION_NAVIGATION_UPDATE'&&s.cycles.at(-1).updates.length===95){const piece=copy(s.t2.body);piece.positionBits=vectorToBits(returnWorksPositionAt(96));entry.receipt=copy(stroke(s,piece,numeric).receipt);}
 return entry;
}

/** Precompute the unchanged v44 source categories once per validated aggregate.
 * Snapshot only cause scalars so later caller mutations cannot change the check.
 * No runtime, state transition, permission or machine rule is selected here. */
function returnRepairCauseCheckerFromValidated(r){
 const exclusive=[...r.imperialStory.records,r.imperialStory.arrival,r.imperialStory.parking,...r.regionalStory.records,...r.regionalStory.recoveryPickups,r.regionalStory.firstDeparture,...r.storyRelease.steps,...r.playerResources.events.filter(e=>e.type!=='damage'),r.pocket.entry,r.pocket.return,r.encounter.started,r.pocketEncounter?.started,...r.laneTrial.attempts.flatMap(a=>a.events.filter(e=>e.type!=='NAVIGATION_UPDATE'))].filter(Boolean);
 const navigation=[...r.playerResources.events.filter(e=>e.type==='damage'),r.pocket.arrival,...r.encounter.hitLedger,...(r.pocketEncounter?.hitLedger??[]),...r.laneTrial.attempts.flatMap(a=>a.events.filter(e=>e.type==='NAVIGATION_UPDATE'))].filter(Boolean);
 const sources=[...exclusive.map(record=>({actionID:record.actionID,sequence:record.sequence,navigation:false})),...navigation.map(record=>({actionID:record.actionID,sequence:record.sequence,navigation:true}))];
 return (c,navigation=false)=>{
  assertRegionalData(c);need(typeof navigation==='boolean','RETURN_WORKS_CAUSE_MODE');
  for(const e of sources){if(e.actionID!==c.actionID&&e.sequence!==c.sequence)continue;need(navigation&&e.navigation&&e.actionID===c.actionID&&e.sequence===c.sequence,'RETURN_WORKS_CAUSE_REBOUND');}
  return true;
 };
}
/** Targeted compatibility utility, not an accepted-snapshot validator. */
export function createReturnRepairCauseChecker(r){assertRegionalData(r);return returnRepairCauseCheckerFromValidated(r);}

export function assertReturnRepairState(r,context={}){
 assertRegionalData(r);assertRegionalData(context);const s=r.returnRepair,checkCause=returnRepairCauseCheckerFromValidated(r);
 strict(s,['schema','actorID','phase','t1Placement','t2','jaw','stop','diagnosticReceipt','records','cycles','inspections'],'RETURN_REPAIR_STATE');
 need(s.schema===RETURN_REPAIR_SCHEMA&&s.actorID===r.bodies.avatar.id&&s.actorID==='recovery-avatar'&&Array.isArray(s.records)&&s.records.length<=204,'RETURN_REPAIR_STATE');
 let expected=createInitialReturnRepairState(s.actorID),last=0;const ids=new Set();
 for(const c of s.records){
  strict(c,['type','payload','actionID','sequence','actorID','objectId','positionBits','previousActionID','receipt'],'RETURN_REPAIR_RECORD');
  const system=systemTypes.includes(c.type),navigation=c.type==='DIAGNOSTIC_RECEIVER_STROKE'||c.type==='VERIFICATION_NAVIGATION_UPDATE';
  need((system||commands.includes(c.type))&&id(c.actionID)&&!ids.has(c.actionID)&&Number.isSafeInteger(c.sequence)&&c.sequence>last&&c.actorID===s.actorID,'RETURN_REPAIR_CAUSE');last=c.sequence;ids.add(c.actionID);
  need(same(c.payload,system?{}:payload(c.type)),'RETURN_REPAIR_PAYLOAD');
  if(context.logicalTime!==undefined){need(c.sequence<=context.logicalTime,'RETURN_REPAIR_FUTURE');if(c.sequence===context.logicalTime)need(c.actionID===context.lastActionId,'RETURN_REPAIR_LAST_ACTION');}
  checkCause(c,navigation);
  for(const other of [...r.returnWorks.records,...r.returnWorks.cycle.updates,...r.serviceRoute.records]){
   if(other.actionID!==c.actionID&&other.sequence!==c.sequence)continue;
   need((c.type==='DIAGNOSTIC_RECEIVER_STROKE'&&other===r.returnWorks.cycle.updates.at(-1)||c.type==='RETRACT_RECEIVER_JAW'&&other===r.serviceRoute.hold||c.type==='RETRACT_RECEIVER_JAW'&&other.type==='HOLD_RETURN_FEED')&&other.actionID===c.actionID&&other.sequence===c.sequence,'RETURN_REPAIR_CAUSE_REBOUND');
  }
  if(system)need(c.objectId===null&&c.positionBits===null,'RETURN_REPAIR_SYSTEM_POSITION');
  else {const a=anchor(expected,c.type);need(c.objectId===a.objectId&&same(c.positionBits,vectorToBits(a.avatar)),'RETURN_REPAIR_RECORD_POSITION');need(playerHPAtSequence(r.playerResources,c.sequence,{inclusive:false})>0,'RETURN_REPAIR_EXHAUSTED');if(c.sequence===context.logicalTime)need(r.mode==='on-foot'&&at(r,a),'RETURN_REPAIR_LAST_POSITION');}
  apply(expected,r,c);
 }
 need(same(s,expected),'RETURN_REPAIR_DERIVED_STATE');
 need((r.returnWorks.cycle.updates.length===96)===(s.diagnosticReceipt!==null),'RETURN_REPAIR_MISSING_DIAGNOSTIC');
 need((r.serviceRoute.hold!==null)===(!!prior(s,'RETRACT_RECEIVER_JAW')),'RETURN_REPAIR_MISSING_RETRACTION');
 if(s.phase==='running'){need(!SERVICE_ROUTE_OBJECT_IDS.includes(r.travel.avatar.objectId),'RETURN_REPAIR_OCCUPIED_SERVICE');if(r.travel.avatar.objectId===SERVICE_ROUTE_GATE.objectId){const b=decodeLocalBody(r.bodies.avatar);need(b.position.u+b.footprint.maxU<=SERVICE_ROUTE_GATE.avatarU,'RETURN_REPAIR_CLOSED_PLACEMENT');}}
 return s;
}
export function canReturnRepairInteract(r,type){
 assertRegionalData(r);const s=r.returnRepair;
 return commands.includes(type)&&r.mode==='on-foot'&&r.playerResources.hp>0&&!isCombatActive(r.combat)&&r.laneTrial.activeAttemptId===null&&r.serviceRoute.feedHeld&&r.serviceRoute.admission?.actorID===r.bodies.avatar.id&&r.returnWorks.inspections.damaged?.actorID===r.bodies.avatar.id&&at(r,anchor(s,type))&&!!permitted(s,type);
}
export function getReturnRepairInteractions(r){assertRegionalData(r);return commands.filter(type=>canReturnRepairInteract(r,type)).map(type=>({type,payload:payload(type),interactionId:type,label:RETURN_REPAIR_LABELS[type],objectId:anchor(r.returnRepair,type).objectId,anchor:copy(anchor(r.returnRepair,type).avatar)}));}
export function getReturnRepairContent(r,type=null){assertReturnRepairState(r);type??=r.returnRepair.records.findLast(c=>commands.includes(c.type))?.type;if(!type)return null;need(commands.includes(type),'RETURN_REPAIR_INTERACTION_TYPE');return {interactionId:type,label:RETURN_REPAIR_LABELS[type],...payload(type),lines:returnRepairLines(r,type)};}
export function advanceReturnRepair(r,c){
 assertRegionalData(c);strict(c,['type','payload','actionID','sequence','actorID'],'RETURN_REPAIR_ACTION');assertReturnRepairState(r);need(c.actorID===r.bodies.avatar.id&&canReturnRepairInteract(r,c.type)&&same(c.payload,payload(c.type)),'RETURN_REPAIR_INTERACTION_UNAVAILABLE');
 const s=copy(r.returnRepair);apply(s,r,record(s,r,c));return {state:s,duplicate:false,content:{interactionId:c.type,label:RETURN_REPAIR_LABELS[c.type],...payload(c.type),lines:returnRepairLines({...r,returnRepair:s},c.type)}};
}
/** Called after the retained T1 motion step or the accepted feed-hold action. */
export function recordReturnRepairDiagnostic(r,action,numeric=validationNumeric){
 const s=r.returnRepair;let type=null;
 if(action.type==='NAVIGATION_UPDATE'&&r.returnWorks.cycle.updates.length===96&&s.diagnosticReceipt===null)type='DIAGNOSTIC_RECEIVER_STROKE';
 if(action.type==='HOLD_RETURN_FEED'&&r.serviceRoute.hold?.actionID===action.actionId&&!prior(s,'RETRACT_RECEIVER_JAW'))type='RETRACT_RECEIVER_JAW';
 if(type)apply(s,r,record(s,r,{type,payload:{},actionID:action.actionId,sequence:action.logicalTime,actorID:action.characterId},numeric));
}
export function advanceReturnRepairCycle(r,action,numeric){
 const s=r.returnRepair;if(s.phase!=='running')return null;
 need(action.type==='NAVIGATION_UPDATE','RETURN_REPAIR_UPDATE_TYPE');
 const before=decodeLocalBody(s.t2.body),target=returnWorksPositionAt(s.cycles.at(-1).updates.length+1),delta={u:target.u-before.position.u,v:target.v-before.position.v};
 const profile={id:before.numericProfileId,roundNearestSubsubpixel:numeric.roundNearestSubsubpixel};const moved=moveLocalBody(before,delta,{numeric:profile});need(same(vectorToBits(moved.state.position),vectorToBits(target)),'RETURN_REPAIR_NUMERIC_PATH');
 apply(s,r,record(s,r,{type:'VERIFICATION_NAVIGATION_UPDATE',payload:{},actionID:action.actionId,sequence:action.logicalTime,actorID:action.characterId},numeric));
 return {type:'EXPERIMENT_RETURN_REPAIR_CYCLE_ACCEPTED',cycle:s.cycles.length,index:s.cycles.at(-1).updates.length,phase:s.phase,condition:s.t2.condition};
}
/** Fresh diagnostic reducer: same accepted local path, contact-derived damage. */
export function advanceReturnRepairDiagnosticCycle(r,action,numeric,receiverNumeric){
 if(r.returnWorks.phase!=='running')return null;need(action.type==='NAVIGATION_UPDATE','RETURN_REPAIR_DIAGNOSTIC_UPDATE');
 const s=r.returnWorks,index=s.cycle.updates.length+1,before=decodeLocalBody(s.piece.body),target=returnWorksPositionAt(index),delta={u:target.u-before.position.u,v:target.v-before.position.v};
 need(Math.abs(delta.u)+Math.abs(delta.v)===.5&&numeric.id===RETURN_WORKS_PIECE.numericProfileId,'RETURN_REPAIR_DIAGNOSTIC_BINDING');
 const moved=moveLocalBody(before,delta,{numeric});need(same(vectorToBits(moved.state.position),vectorToBits(target)),'RETURN_REPAIR_NUMERIC_PATH');s.piece.body=encodeLocalBody(moved.state);
 s.cycle.updates.push({type:'NAVIGATION_UPDATE',actionID:action.actionId,sequence:action.logicalTime,actorID:action.characterId,index,positionBits:copy(s.piece.body.positionBits)});
 if(index===96){s.phase='returned';s.piece.condition=stroke(r.returnRepair,s.piece.body,receiverNumeric).condition;}
 recordReturnRepairDiagnostic(r,action,receiverNumeric);
 return {type:'EXPERIMENT_RETURN_WORKS_CYCLE_ACCEPTED',pieceId:s.piece.body.id,index,phase:s.phase,condition:s.piece.condition,positionBits:copy(s.piece.body.positionBits)};
}
export function returnRepairTravelEvidence(r,role){const evidence=serviceRouteTravelEvidence(r,role);return r.returnRepair.phase==='running'?evidence.filter(e=>e!==SERVICE_ROUTE_CAPABILITY):evidence;}
export function summarizeReturnRepair(r,actorID=r.bodies.avatar.id){
 assertReturnRepairState(r);need(['recovery-avatar','unplayed-counterpart'].includes(actorID),'RETURN_REPAIR_UNKNOWN_ACTOR');const s=copy(r.returnRepair),own=actorID===s.actorID;
 const knownFacts=own?s.records.filter(c=>c.type.startsWith('INSPECT_')).map(c=>({factID:c.type==='INSPECT_RECEIVER_STOP'?'observed-displaced-receiver-stop':c.actionID===s.inspections.baseline?.actionID?'observed-T2-baseline':'observed-T2-return-intact',source:'firsthand',actionID:c.actionID,sequence:c.sequence})):[];
 if(own&&r.returnWorks.inspections.damaged){const c=r.returnWorks.inspections.damaged;knownFacts.unshift({factID:'observed-T1-crack-and-jaw-contact',source:'firsthand',actionID:c.actionID,sequence:c.sequence});}
 return {...s,actorID,inspections:own?s.inspections:{baseline:null,returns:[]},records:own?s.records:[],knownFacts,barrierOpen:r.serviceRoute.barrierOpen&&s.phase!=='running',scope:copy(RETURN_REPAIR_SCOPE)};
}

export const returnRepairNeedsUpdate=r=>{assertRegionalData(r);return r.returnRepair.phase==='running';};

/** New derivative wording follows actual accepted receiver pose, never patches v44. */
export function enrichReturnRepairDiagnosticContent(r,content){
 if(content?.interactionId!=='INSPECT_RETURN_PIECE'||r.returnWorks.piece.condition!=='damaged')return content;
 const s=r.returnRepair,touching=s.t1Placement==='tray'&&s.diagnosticReceipt?.plateContact===true&&same(s.jaw.body.positionBits,s.diagnosticReceipt.jawAfterBits);
 return {...copy(content),label:'Inspect T1 and receiver',lines:[...copy(content.lines),{speaker:'HERO',text:touching?'The receiving jaw is against the cracked edge.':s.t1Placement==='rack'?'T1 remains damaged on its rack.':'The receiving jaw has retracted. T1 remains damaged.'}]};
}
export function getReturnRepairDiagnosticContent(r,type=null){return enrichReturnRepairDiagnosticContent(r,getReturnWorksContent(r,type));}
