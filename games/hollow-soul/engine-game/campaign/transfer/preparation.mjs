/** Provisional roster adapter of transfer-live's three neutral, per-actor operations.
 * Original physical variables/anchors, no take, pickup, seating or final operation. */
import {firsthandCampaignInputs} from '../firsthand-bindings.mjs';
import {createSourceTransferGeometryV22} from './source-transfer-geometry-v22.mjs';
import {bitsToVector,decodeLocalBody} from '../../../experiments/object-local-motion/fp32-wire.mjs';
import {isCombatActive} from '../../../experiments/object-local-motion/combat-state.mjs';
import {canonicalJson} from '../../vendor/authority/state/canonical-json.js';
export const TRANSFER_PREPARATION_ACTIONS=['INSPECT_TRANSFER_EQUIPMENT','INSPECT_TRANSFER_RECEIVER','ISOLATE_TRANSFER_RECEIVER'];
export const TRANSFER_LIVE_FIXTURES=Object.freeze({rack:Object.freeze({objectId:'campaign:regulator',u:326,v:240}),assembly:Object.freeze({objectId:'campaign:regulator',u:334,v:240}),receiver:Object.freeze({objectId:'campaign:dry-exit',u:330,v:220})});
export const initialTransferPreparation=()=>({phase:'regulator',carrierID:null,ownerID:null,isolated:false,records:[]});
const need=(v,c)=>{if(!v)throw Error('NEUTRAL_TRANSFER_'+c);},same=(a,b)=>canonicalJson(a)===canonicalJson(b);
const inputCache = new WeakMap();
export function neutralTransferInputs(options = {}) {
 const base = firsthandCampaignInputs(options);
 if (inputCache.has(base)) return inputCache.get(base);
 const bindings = base.bindings;
 const travel = bindings.avatar.travel;
 const adapter = createSourceTransferGeometryV22({
   previous:travel.adapter, role:'avatar', startProfile:bindings.starterInitial.startProfile
 });
 const avatar = Object.freeze({...bindings.avatar,travel:Object.freeze({...travel,adapter:Object.freeze(adapter)})});
 const result = Object.freeze({...base,bindings:Object.freeze({...bindings,avatar})});
 inputCache.set(base,result);
 return result;
}
function feeds(r,time){return [['ISOLATE_PUBLIC_FEED','PUBLIC_FEED_ISOLATED','public-feed'],['ISOLATE_TEST_FLOOR','TEST_FLOOR_ISOLATED','test-floor-feed'],['SECURE_SHELTER_RETURN','SHELTER_FEED_ISOLATED','shelter-feed']].every(([i,t,m])=>r.campaign.records.some(e=>e.interactionId===i&&e.sequence<time)&&r.campaign.tokens.includes(t)&&r.campaign.mechanisms[m]==='isolated');}
function apply(s,e,r){need(TRANSFER_PREPARATION_ACTIONS.includes(e.type),'ACTION');const f=TRANSFER_LIVE_FIXTURES[e.type==='INSPECT_TRANSFER_EQUIPMENT'?'rack':'receiver'],p=bitsToVector(e.positionBits);need(e.objectId===f.objectId&&p.u===f.u&&p.v===f.v,'LOCAL');const has=type=>s.records.some(x=>x.actorID===e.actorID&&x.type===type);need(!has(e.type),'ALREADY_RECORDED');switch(e.type){case 'INSPECT_TRANSFER_EQUIPMENT':need(!s.ownerID||s.ownerID===e.actorID,'EQUIPMENT_NOT_AT_RACK');break;case 'INSPECT_TRANSFER_RECEIVER':need(s.phase!=='seated','RECEIVER_OCCUPIED');break;case 'ISOLATE_TRANSFER_RECEIVER':need(has('INSPECT_TRANSFER_RECEIVER')&&feeds(r,e.sequence),'ISOLATION_PREREQUISITE');s.isolated=true;break;}s.records.push(structuredClone(e));return s;}
export function assertTransferPreparation(r){const s=r.transferPreparation;need(s&&Array.isArray(s.records),'STATE');const fresh=initialTransferPreparation(),ids=new Set();let last=0;for(const e of s.records){need(Object.keys(e).sort().join(',')==='actionID,actorID,objectId,ordinal,positionBits,sequence,type'&&['recovery-avatar','unplayed-counterpart'].includes(e.actorID)&&typeof e.actionID==='string'&&e.actionID.length>0&&!ids.has(e.actionID)&&Number.isSafeInteger(e.sequence)&&e.sequence>last&&e.ordinal===fresh.records.length+1,'CAUSE');apply(fresh,e,r);ids.add(e.actionID);last=e.sequence;}need(same(s,fresh),'DERIVATION');return s;}
export function advanceTransferPreparation(r,a){assertTransferPreparation(r);need(a.characterId===r.bodies.avatar.id&&r.mode==='on-foot'&&r.pocket.phase!=='inside'&&r.playerResources.hp>0&&!isCombatActive(r.combat),'QUIET_FOOT');const s=apply(structuredClone(r.transferPreparation),{type:a.type,actorID:a.characterId,objectId:r.travel.avatar.objectId,positionBits:structuredClone(r.bodies.avatar.positionBits),ordinal:r.transferPreparation.records.length+1,actionID:a.actionId,sequence:a.logicalTime},r);assertTransferPreparation({...r,transferPreparation:s});return s;}
export function transferPreparationOptions(r){return TRANSFER_PREPARATION_ACTIONS.flatMap(type=>{try{advanceTransferPreparation(r,{type,characterId:r.bodies.avatar.id,actionId:'neutral-preview',logicalTime:Math.max(0,...r.transferPreparation.records.map(e=>e.sequence),...r.campaign.records.map(e=>e.sequence))+1});return [{type,payload:{}}];}catch{return [];}});}
export function transferPreparationHistory(r){return r.transferPreparation.records.filter(e=>e.actorID===r.bodies.avatar.id).map(e=>({...structuredClone(e),lines:[{speaker:'OWN ACTION',text:e.type==='INSPECT_TRANSFER_EQUIPMENT'?'Inspected the ordinary assembly-specific equipment at its rack; it remains unowned.':e.type==='INSPECT_TRANSFER_RECEIVER'?'Inspected the empty matching receiver.':'Isolated the receiver after my inspection and the three source feed isolations.'}],scope:'Neutral local preparation; operating load, final Transfer and credit unavailable.'}));}
