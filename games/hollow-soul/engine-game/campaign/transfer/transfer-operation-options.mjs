import {decodeLocalBody} from '../../../experiments/object-local-motion/fp32-wire.mjs';
import {isCombatActive} from '../../../experiments/object-local-motion/combat-state.mjs';
/** Read-only candidate selection from accepted local experiment snapshots.
 * Structural consistency is not replay authentication; caller owns saved-stream verification. */
export function inspectTransferOperationOptions(s,actorID){
 const missing=[],met=[],check=(name,ok)=>{(ok?met:missing).push(name);return ok;};
 const a=s?.actors?.[actorID];let p=null;try{if(a?.bodies.avatar.id===actorID)p=decodeLocalBody(a.bodies.avatar).position;}catch{}
 check('own-regulator-final-control',!!p&&a.travel.avatar.objectId==='campaign:regulator'&&p.u===334&&p.v===240&&a.mode==='on-foot'&&a.pocket.phase!=='inside'&&a.playerResources.hp>0&&!isCombatActive(a.combat));
 const rows=[['INSPECT_TRANSFER_EQUIPMENT','campaign:regulator',326,240],['TAKE_TRANSFER_EQUIPMENT','campaign:regulator',326,240],['INSPECT_TRANSFER_RECEIVER','campaign:dry-exit',330,220],['ISOLATE_TRANSFER_RECEIVER','campaign:dry-exit',330,220],['PICKUP_TRANSFER_COMPONENT','campaign:regulator',334,240],['SEAT_TRANSFER_COMPONENT','campaign:dry-exit',330,220]];
 let last=0;const records=Array.isArray(s?.records)?s.records:[];
 const history=rows.every(([type,room,u,v])=>{const hits=records.filter(r=>r.type===type&&r.actorID===actorID);if(hits.length!==1)return false;const r=hits[0];let point;try{point=decodeLocalBody({...a.bodies.avatar,positionBits:r.positionBits}).position;}catch{return false;}if(!Number.isSafeInteger(r.ordinal)||r.ordinal<=last||records[r.ordinal-1]!==r||r.objectId!==room||point.u!==u||point.v!==v)return false;last=r.ordinal;return true;});
 check('own-local-handling-records',history);
 check('own-insulated-equipment',s?.equipment?.ownerID===actorID&&s.equipment.insulationFor==='candidate:sealed-regulator-assembly');
 let seat=false;try{const q=decodeLocalBody({...a.bodies.avatar,positionBits:s.component.positionBits}).position;seat=s.component.id==='candidate:sealed-regulator-assembly'&&s.component.phase==='seated'&&s.component.carrierID===null&&s.component.objectId==='campaign:dry-exit'&&q.u===330&&q.v===220&&s.receiver.occupiedBy===s.component.id&&s.receiver.fit===s.component.fit&&s.receiver.fit==='candidate:single-sealed-regulator-fit'&&s.receiver.isolated===true;}catch{}
 check('matching-seated-isolated-receiver',seat);
 const c=s?.loadedCycle,rs=c?.records;
 const cycle=Array.isArray(rs)&&rs.length===8&&rs.every((r,i)=>{const tick=i+1,pos=tick<=4?658+tick:666-tick;return r.tick===tick&&r.positionHalfU===pos&&r.load===2+Math.abs(pos-658)&&r.actorID===actorID;})&&c.operatorID===actorID&&c.tick===8&&c.positionHalfU===658&&c.load===2&&c.peak===6&&c.limit===10&&c.fullCycle===true&&c.passed===true&&c.phase==='safe-waiting';
 check('full-loaded-cycle-and-safe-reset',cycle);
 // No source-supported service/maintenance plan is registered. A caller boolean
 // or arbitrary snapshot text must NEVER enable the final action.
 missing.push('supported-service-plan');
 return {operation:'TRANSFER',actorID,available:false,finalAction:null,met,missing,loadedStatus:cycle?'candidate-tested':c?.phase==='safe-waiting'?'aborted-or-invalid':c?.phase==='waiting'?'before-test':'in-progress-or-invalid',scope:'local candidate evidence only; no final grant or unlimited operating-capacity claim'};
}
