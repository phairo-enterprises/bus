/** In-game cabinet script only. Controller identity comes from the existing
 * admitted endpoint, never from a game actor requested by the browser.
 * No real account credential, biometric, OS security or remote grant exists here.
 * Sequential owner admission is the explicit local prototype ordering policy. */
export const CABINET_BINDING_IDS=Object.freeze(['platformer-cabinet','platformer-cabinet-west','platformer-cabinet-bot']);
export const CABINET_BINDING_SCHEMA='local-cabinet-fingerprint.v1';
const controllers=Object.freeze(['a','b']);
const freeze=value=>{if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value;};
function exact(value,keys){
 if(!value||typeof value!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(value))||Reflect.ownKeys(value).length!==keys.length)throw new TypeError('CABINET_EXACT_REQUEST');
 const out={};for(const key of keys){const d=Object.getOwnPropertyDescriptor(value,key);if(!d||!d.enumerable||!Object.hasOwn(d,'value'))throw new TypeError('CABINET_DATA_REQUEST');out[key]=d.value;}
 if(!controllers.includes(out.controller))throw new TypeError('CABINET_CONTROLLER');return out;
}
export function createCabinetBindings({cabinetIds=CABINET_BINDING_IDS}={}){
 if(!Array.isArray(cabinetIds)||cabinetIds.length<1||cabinetIds.length>8||new Set(cabinetIds).size!==cabinetIds.length||cabinetIds.some(id=>typeof id!=='string'||! /^[a-z][a-z0-9-]{0,63}$/.test(id)))throw new TypeError('CABINET_IDS');
 const cabinets=new Map([...cabinetIds].map(id=>[id,{id,fingerprint:true,actorBinding:null,occupant:null}]));
 const seats=new Map(controllers.map(id=>[id,{actorId:id,cabinetId:null}]));let generation=0n;
 const result=(accepted,fields={})=>freeze({accepted,generation:generation.toString(),...fields});
 function current(controller){return seats.get(controller);}
 function vacant(controller){const seat=current(controller);if(seat.cabinetId!==null)cabinets.get(seat.cabinetId).occupant=null;seat.cabinetId=null;}
 function enter(value){const {controller,cabinetId}=exact(value,['controller','cabinetId']);if(!cabinets.has(cabinetId))throw new TypeError('CABINET_ID');const cabinet=cabinets.get(cabinetId),seat=current(controller);
  if(cabinet.occupant!==null&&cabinet.occupant!==controller)return result(false,{reason:'cabinet-occupied',cabinetId});
  const actorId=cabinet.fingerprint?controller:cabinet.actorBinding??controller;
  const previousOwner=controllers.find(id=>id!==controller&&current(id).actorId===actorId)??null;
  // A failed claim is atomic: never vacate the caller's previous cabinet first.
  if(previousOwner!==null&&current(previousOwner).cabinetId!==null)return result(false,{reason:'actor-in-use',cabinetId,actorId});
  if(seat.cabinetId===cabinetId&&seat.actorId===actorId&&cabinet.actorBinding===actorId)return result(true,{actorId,cabinetId,revokedController:null,fingerprint:cabinet.fingerprint});
  vacant(controller);
  if(previousOwner!==null)current(previousOwner).actorId=null;
  seat.actorId=actorId;seat.cabinetId=cabinetId;cabinet.actorBinding=actorId;cabinet.occupant=controller;generation++;
  return result(true,{actorId,cabinetId,revokedController:previousOwner,fingerprint:cabinet.fingerprint});
 }
 function leave(value){const {controller}=exact(value,['controller']),seat=current(controller),cabinetId=seat.cabinetId;if(cabinetId!==null){vacant(controller);generation++;}return result(true,{actorId:seat.actorId,cabinetId,revokedController:null});}
 function logout(value){const {controller}=exact(value,['controller']),seat=current(controller),cabinetId=seat.cabinetId;if(cabinetId===null)return result(false,{reason:'not-at-cabinet',cabinetId:null});const actorId=seat.actorId;cabinets.get(cabinetId).actorBinding=null;vacant(controller);seat.actorId=null;generation++;return result(true,{actorId,cabinetId,revokedController:null});}
 function setFingerprint(value){
 const {controller,enabled}=exact(value,['controller','enabled']);if(typeof enabled!=='boolean')throw new TypeError('CABINET_FINGERPRINT_BOOLEAN');
 const seat=current(controller),cabinetId=seat.cabinetId;if(cabinetId===null)return result(false,{reason:'not-at-cabinet',cabinetId:null});const cabinet=cabinets.get(cabinetId);
 if(!enabled){if(cabinet.fingerprint){cabinet.fingerprint=false;generation++;}return result(true,{actorId:seat.actorId,cabinetId,fingerprint:false,revokedController:null});}
 // Enabling the script immediately resolves the seated avatar's own actor.
 // Determine every refusal before changing flag, binding or ownership.
 const actorId=controller,previousOwner=controllers.find(id=>id!==controller&&current(id).actorId===actorId)??null;
 if(previousOwner!==null&&current(previousOwner).cabinetId!==null)return result(false,{reason:'actor-in-use',cabinetId,actorId});
 if(cabinet.fingerprint&&seat.actorId===actorId&&cabinet.actorBinding===actorId)return result(true,{actorId,cabinetId,fingerprint:true,revokedController:null});
 if(previousOwner!==null)current(previousOwner).actorId=null;
 cabinet.fingerprint=true;cabinet.actorBinding=actorId;seat.actorId=actorId;generation++;
 return result(true,{actorId,cabinetId,fingerprint:true,revokedController:previousOwner});
 }
 const snapshot=()=>freeze({schema:CABINET_BINDING_SCHEMA,generation:generation.toString(),cabinets:[...cabinets.values()].map(c=>({...c})),controllers:Object.fromEntries([...seats].map(([id,seat])=>[id,{...seat}]))});
 return Object.freeze({enter,leave,logout,setFingerprint,snapshot});
}
