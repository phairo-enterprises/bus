/** Candidate read-only simplified actor representation. The room remains the
 * authority and still sends full diagnostics. This is not client-led Strawman,
 * bandwidth reduction, Rationalizer auditing, or a Layer model. */
import {exactGeometryRecord,geometryInteger,freezeGeometry} from './integer-geometry.mjs';
import {validatePlatformerProfile,validatePlatformerState} from './platformer-simulation.mjs';
const fail=code=>{throw new TypeError(code);};
export const STRAWMAN_ACTOR_SCHEMA='candidate-strawman-actor.v1';
const contextKeys=['domainId','codeId','configId','roomId','epoch'];
function validateContext(value){const c=exactGeometryRecord(value,contextKeys);for(const k of ['domainId','roomId'])if(typeof c[k]!=='string'||! /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(c[k]))fail('STRAWMAN_CONTEXT');for(const k of ['codeId','configId'])if(typeof c[k]!=='string'||! /^sha256:[a-f0-9]{64}$/.test(c[k]))fail('STRAWMAN_CONTEXT_HASH');const e=geometryInteger(c.epoch);if(e<0n||e>(1n<<62n))fail('STRAWMAN_EPOCH');return c;}
export function projectStrawmanActor({profile,state,actorId,context}){
 const p=validatePlatformerProfile(profile),s=validatePlatformerState(state,p),c=validateContext(context);
 if(!['a','b'].includes(actorId))fail('STRAWMAN_ACTOR');const b=s.players.find(x=>x.id===actorId),clock=b.actorClock,spike=b.limitBreak;
 if(geometryInteger(clock.localTick)>geometryInteger(s.tick))fail('STRAWMAN_LOCAL_TICK');
 return freezeGeometry({schema:STRAWMAN_ACTOR_SCHEMA,context:c,actorId,tick:s.tick,localTick:clock.localTick,x:b.x,y:b.y,w:p.bodyWidth,h:p.bodyHeight,unitsPerPixel:p.unitsPerPixel,facing:b.facing,phase:b.phase,starRemaining:b.starRemaining,gearPolicyId:p.gearPolicyId,lastExecutedSelection:b.gearSelection===null?null:{localTick:b.gearSelectionLocalTick,selection:b.gearSelection},appliedExposure:{sourceIds:[...clock.sourceIds],pressure:clock.pressure,rateNumerator:clock.rateNumerator,rateDenominator:clock.rateDenominator,advanced:clock.advanced},ownSpike:{phase:spike.phase,anchor:{...spike.anchor},radius:spike.radius,intensity:spike.intensity,remainingTicks:spike.remainingTicks}});
}
// Compare data descriptors recursively against the validated canonical projection.
// No getter, toJSON, prototype coercion, float conversion or unknown field is read.
function sameData(actual,expected){
 if(expected===null||typeof expected!=='object')return actual===expected;
 if(!actual||typeof actual!=='object')return false;
 if(Array.isArray(expected)){if(!Array.isArray(actual)||Object.getPrototypeOf(actual)!==Array.prototype)return false;}
 else if(![Object.prototype,null].includes(Object.getPrototypeOf(actual)))return false;
 const keys=Reflect.ownKeys(expected);if(Reflect.ownKeys(actual).length!==keys.length)return false;
 return keys.every(k=>{const a=Object.getOwnPropertyDescriptor(actual,k),e=Object.getOwnPropertyDescriptor(expected,k);return a&&a.enumerable===e.enumerable&&Object.hasOwn(a,'value')&&sameData(a.value,e.value);});
}
export function validateStrawmanActor(record,binding){const expected=projectStrawmanActor(binding);if(!sameData(record,expected))fail('STRAWMAN_RECORD_MISMATCH');return expected;}
export function strawmanContextFromView(value){const c={};for(const k of contextKeys){const d=Object.getOwnPropertyDescriptor(value,k);if(!d||!Object.hasOwn(d,'value'))fail('STRAWMAN_CONTEXT_DATA');c[k]=d.value;}return validateContext(c);}
export function admitStrawmanView(value,{recipient,previous=null,allowNewRoom=false}={}){
 if(!value||value.recipient!==recipient)fail('STRAWMAN_RECIPIENT');
 const ownership=exactGeometryRecord(value.cabinetControl,['controller','actorId','cabinetId','fingerprint','epoch']);const actorId=value.controlledActor;if(!['a','b'].includes(actorId)||ownership.controller!==recipient||ownership.actorId!==actorId||ownership.epoch!==value.epoch||!([null,'platformer-cabinet','platformer-cabinet-west','platformer-cabinet-bot'].includes(ownership.cabinetId))||!(ownership.cabinetId===null?ownership.fingerprint===null:typeof ownership.fingerprint==='boolean'))fail('STRAWMAN_CABINET_CONTROL');
 const context=strawmanContextFromView(value),record=Object.getOwnPropertyDescriptor(value,'strawman');if(!record||!Object.hasOwn(record,'value'))fail('STRAWMAN_RECORD_REQUIRED');
 const admitted=validateStrawmanActor(record.value,{profile:value.profile,state:value.state,actorId,context});
 if(previous&&previous.roomId!==value.roomId&&!allowNewRoom)fail('STRAWMAN_ROOM');
 if(previous&&previous.roomId===value.roomId){
  if(previous.recipient!==recipient||context.domainId!==previous.domainId||context.codeId!==previous.codeId||context.configId!==previous.configId||geometryInteger(context.epoch)<geometryInteger(previous.epoch))fail('STRAWMAN_IDENTITY_OR_EPOCH');
  if(actorId!==previous.controlledActor&&geometryInteger(context.epoch)<=geometryInteger(previous.epoch))fail('STRAWMAN_CONTROL_EPOCH');
  const before=geometryInteger(previous.state.tick),after=geometryInteger(admitted.tick);
  if(after<before||after===before&&JSON.stringify(validatePlatformerState(value.state,value.profile))!==JSON.stringify(validatePlatformerState(previous.state,previous.profile)))fail('STRAWMAN_STALE_OR_CONFLICT');
 }
 return admitted;
}
