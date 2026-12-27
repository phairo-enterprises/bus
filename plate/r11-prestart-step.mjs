import {BASIS_SCALE,PLATE_SCALE,MOVEMENT_COMPONENTS,compileMovement,stepPlateBody} from './plate-movement.js';
import {occupiesR11Start} from './r11-start-footing.mjs';

const gravy=compileMovement(MOVEMENT_COMPONENTS.gravy);
const integer=Number.isSafeInteger;
// Plain movement data only. Keep signed zeros, own undefined values and pending samples.
const copy=v=>Array.isArray(v)?v.map(copy):v && typeof v==='object'?
  Object.fromEntries(Object.entries(v).map(([k,x])=>[k,copy(x)])):v;

// Internal ordinary Gravy motion only. The caller supplies its own trusted committed
// body, registered World, assignment, clocks and already resolved native invocation.
// No peer poses, admission decisions, branch steps, external effects or writes.
export function stepR11Prestart(map,number,prior,input,plan,limit,skills,basis,frame,worldTick){
  const b=prior?.body;
  if(!integer(frame)||frame<0||frame!==b?.logicTick||!integer(prior?.tick)||
     prior.tick<0||!integer(worldTick)||worldTick!==prior.tick+1)
    throw TypeError('Discontinuous committed R11 clocks.');
  if(plan!==gravy||!integer(limit)||limit!==map?.space?.width*PLATE_SCALE||
     !['groundJump','airJump','groundDash','airDash'].every(k=>skills?.[k]===true)||
     Object.keys(skills).length!==4)
    throw TypeError('Current World Gravy invocation required.');
  if(![b.x,b.y,b.z,b.vx,b.vy,b.vz,b.lookX,b.lookZ].every(integer)||
     typeof b.grounded!=='boolean'||!Object.hasOwn(b,'motion')||
     b.pendingLip||b.nookRide||b.nookCatch||b.voidTrail)
    throw TypeError('Ordinary native movement body required.');
  if(![basis?.rightX,basis?.rightZ].every(v=>integer(v)&&Math.abs(v)<=BASIS_SCALE)||
     typeof basis.invertedPitch!=='boolean'||!['left','right','forward','backward',
     'jump','jumpHeld','dive','diveHeld','teleport','dash','clutch','crawl','nookEngage']
       .every(k=>typeof input?.[k]==='boolean')||!Object.hasOwn(input,'stick')||input.nookEngage)
    throw TypeError('Resolved native movement and camera basis required.');
  const body=copy(b);
  stepPlateBody(body,copy(input),plan,map,limit,skills,basis,frame,worldTick);
  return {tick:worldTick,body,onMark:occupiesR11Start(map,number,body)};
}
