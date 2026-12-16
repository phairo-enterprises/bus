import {BASIS_SCALE as K} from '../../plate-movement.js';
// Accelerated travel is an opt-in practice course script. Use MAX's pace
// settings, native steering and the real support under the participant.
const plans=new WeakMap(),lanes=new WeakMap();
const valid=new Set([87,89]);
export const fastCourse=n=>valid.has(n);
export function scaledPlan(plan,gear){
 if(gear===(plan.paceEighths??8))return plan;
 let list=plans.get(plan);if(!list)plans.set(plan,list=new Map());
 if(!list.has(gear))list.set(gear,Object.freeze({...plan,paceEighths:gear}));
 return list.get(gear);
}
export function runningGear(n,b,input,plan){
 // Eighth steps keep the native signed fraction. Lean into a straight and
 // let it build. Neutral, light stick, clutch and takeoff restore control.
 if(!b.grounded||b.dashTicks||input.clutch||input.jump||input.dive||
   !(input.left||input.right||input.backward||input.forward||input.stick?.strength>=720))return plan;
 const m=b.motion;
 if(!m?.straight||m.speed<430)return plan;
 const gear=n===87?m.speed<452?13:m.speed<476?19:m.speed<491?24:32:
  n===89?m.speed<452?11:m.speed<476?14:m.speed<491?17:21:0;
 return gear?scaledPlan(plan,Math.max(gear,plan.paceEighths??8)):plan;
}
export function lane(model,n){
 if(!fastCourse(n))return null;
 let table=lanes.get(model);if(!table)lanes.set(model,table=new Map());
 if(!table.has(n)){
  const b=model.ctx.blocks.get(n),keys=new Set();
  for(const p of b.routes){
   for(const id of p.sites)keys.add(model.ctx.sites.get(id).support);
   for(const e of p.transitions)if(e.via)keys.add(e.via);
  }
  const list=new Set(keys);
  for(const p of model.pieces)if(p.id.includes('-span-')&&keys.has(p.id.slice(0,p.id.lastIndexOf('-span-'))))list.add(p.id);
  table.set(n,list);
 }
 return table.get(n);
}
export function carried(r,input,basis){
 const wake=r.slipstream;
 if(!wake||wake.duration-wake.ticks>=6||input.clutch)return input;
 // Rotate a world-space nudge back into the receiving player's basis.
 const x=basis.rightX??K,z=basis.rightZ??0;
 return {...input,left:false,right:false,forward:false,backward:false,stick:{
  x:Math.round((wake.x*x+wake.z*z)/K),z:Math.round((wake.z*x-wake.x*z)/K)*(basis.invertedPitch?-1:1),strength:K}};
}
export function gearFor(r,b,input,stock,roads){
 let plan=stock;
 if(roads){
  if(input.cruise&&!r.toggled)r.fast=!r.fast;
  r.toggled=!!input.cruise;
  if(r.fast&&roads.has(r.support))plan=runningGear(r.level,b,input,plan);
 }
 if(r.drag>0){plan=scaledPlan(plan,6);r.drag--;}
 if(r.slipstream?.ticks>0){
  const air=r.slipstream;
  if(!input.clutch)plan=scaledPlan(plan,Math.min(32,(plan.paceEighths??8)+Math.ceil(12*air.ticks/air.duration)));
  air.ticks--;
 }
 if(roads||r.slipstream)r.gear=plan.paceEighths??8;
 return plan;
}
