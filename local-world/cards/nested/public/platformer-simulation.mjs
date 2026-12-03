/** Deterministic fixture domain. No clock, render data, floating point, randomness,
 * network latency, or previous Nested game state participates in this reducer. */
import {exactGeometryRecord,geometryInteger,freezeGeometry,rectangleRelation} from './integer-geometry.mjs';
import {createSmbReferenceState,validateSmbReferenceState,advanceSmbReferenceMotion,validateSmbReferenceSelection,SMB_REFERENCE_GEAR_POLICY} from './platformer-smb-motion.mjs';
import {validateMovementPressurePolicy,createMovementPressureState,validateMovementPressureState,movementChunkComplexity,resolveMovementPressure,clampPressureVector,roundPressureRatio,createPressureActorClock,validatePressureActorClock,advancePressureActorClock} from './platformer-limit-break.mjs';
import {createMaxImpulseState,validateMaxImpulseState,idleMaxImpulseStep,installMaxImpulse,inspectMaxImpulseVelocity,advanceMaxImpulse,maxImpulseCompatibility,constrainMaxImpulse,resetMaxImpulseState,promoteReferenceMaxImpulse,dampMaxImpulseVelocity} from './platformer-max-impulse.mjs';
export const PLATFORMER_ENGINE_ID='platformer-exact-two-body.v4';
const fail=m=>{throw new TypeError(m);};
const keys=['schema','motionProfile','gearPolicyId','mapId','starMultiplier','id','provenance','unitsPerPixel','worldMinX','worldMaxX','fallY','bodyWidth','bodyHeight','acceleration','friction','walkSpeed','runSpeed','starSpeed','jumpVelocity','gravityHeld','gravityReleased','maxFallSpeed','starTicks','spawns','solids','star','interactionPolicy','limitBreakPolicy'];
const min=(a,b)=>a<b?a:b,max=(a,b)=>a>b?a:b,abs=a=>a<0n?-a:a,sign=a=>a<0n?-1n:a>0n?1n:0n;
const seatIds=['a','b'];
export const NEUTRAL_PLATFORMER_INPUT=Object.freeze({left:false,right:false,jump:false,run:false});
export function validatePlatformerInput(input){const r=exactGeometryRecord(input,['left','right','jump','run']);if(Object.values(r).some(v=>typeof v!=='boolean'))fail('PLATFORMER_BOOLEAN_INPUT_REQUIRED');return Object.freeze(r);}
function decimal(v,{positive=false,nonnegative=false}={}){const n=geometryInteger(v);if(abs(n)>(1n<<62n)||positive&&n<=0n||nonnegative&&n<0n)fail('PLATFORMER_INTEGER_BOUND');return n;}
function box(b,id=false){const r=exactGeometryRecord(b,id?['id','x','y','w','h']:['x','y','w','h']);if(id&&(typeof r.id!=='string'||! /^[a-z][a-z0-9-]{0,47}$/.test(r.id)))fail('PLATFORMER_BODY_ID');decimal(r.x);decimal(r.y);decimal(r.w,{positive:true});decimal(r.h,{positive:true});return r;}
export function validatePlatformerProfile(input){
 const p=exactGeometryRecord(input,keys);if(!['generic-motion.v1','smb-reference-motion.v1'].includes(p.motionProfile)||p.schema!=='platformer-candidate-profile.v1'||typeof p.id!=='string'||! /^[a-z0-9.-]{1,80}$/.test(p.id)||typeof p.provenance!=='string'||p.provenance.length>512)fail('PLATFORMER_PROFILE_REQUIRED');
 for(const k of keys.filter(k=>!['schema','motionProfile','gearPolicyId','mapId','id','provenance','spawns','solids','star','interactionPolicy','limitBreakPolicy'].includes(k)))decimal(p[k]);
 if(typeof p.mapId!=='string'||!/^[a-z0-9.-]{1,80}$/.test(p.mapId)||p.gearPolicyId!==(p.motionProfile==='smb-reference-motion.v1'?SMB_REFERENCE_GEAR_POLICY:'none'))fail('PLATFORMER_PROFILE_POLICY');
 if(p.motionProfile==='smb-reference-motion.v1'&&p.unitsPerPixel!=='256')fail('PLATFORMER_REFERENCE_SCALE');decimal(p.starMultiplier,{positive:true});if(decimal(p.starMultiplier)>64n)fail('PLATFORMER_STAR_MULTIPLIER_BOUND');
 for(const k of ['unitsPerPixel','bodyWidth','bodyHeight','acceleration','friction','walkSpeed','runSpeed','starSpeed','gravityHeld','gravityReleased','maxFallSpeed','starTicks'])decimal(p[k],{positive:true});
 if(decimal(p.jumpVelocity)>=0n||decimal(p.worldMaxX)<=decimal(p.worldMinX)+decimal(p.bodyWidth)||decimal(p.runSpeed)<decimal(p.walkSpeed)||decimal(p.starSpeed)<decimal(p.runSpeed))fail('PLATFORMER_PROFILE_RANGE');
 if(!Array.isArray(p.spawns)||p.spawns.length!==2||!Array.isArray(p.solids)||p.solids.length<1||p.solids.length>128)fail('PLATFORMER_MAP_BOUND');
 p.spawns=p.spawns.map(s=>{const v=exactGeometryRecord(s,['x','y']);decimal(v.x);decimal(v.y);return v;});
 p.solids=p.solids.map(s=>box(s,true)).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);if(new Set(p.solids.map(s=>s.id)).size!==p.solids.length)fail('PLATFORMER_DUPLICATE_SOLID');
 p.limitBreakPolicy=validateMovementPressurePolicy(p.limitBreakPolicy);
 p.star=box(p.star);p.interactionPolicy=exactGeometryRecord(p.interactionPolicy,['id','unitsPerInteraction','discreteAbove','turnBasedAbove','discreteStride']);
 if(p.interactionPolicy.id!=='candidate-distance-budget.v1')fail('PLATFORMER_EXPLICIT_CANDIDATE_POLICY_REQUIRED');for(const k of ['unitsPerInteraction','discreteAbove','turnBasedAbove','discreteStride'])decimal(p.interactionPolicy[k],{positive:true});
 if(decimal(p.interactionPolicy.turnBasedAbove)<=decimal(p.interactionPolicy.discreteAbove))fail('PLATFORMER_POLICY_ORDER');
 const compiled=p.solids.map(nativeBox);for(const s of p.spawns){const b={x:decimal(s.x),y:decimal(s.y),w:decimal(p.bodyWidth),h:decimal(p.bodyHeight)};if(b.x<decimal(p.worldMinX)||b.x+b.w>decimal(p.worldMaxX)||compiled.some(o=>overlap(b,o)))fail('PLATFORMER_SPAWN_BLOCKED');}
 if(overlap({...nativeBox({ ...p.spawns[0],w:p.bodyWidth,h:p.bodyHeight})},{...nativeBox({...p.spawns[1],w:p.bodyWidth,h:p.bodyHeight})}))fail('PLATFORMER_SPAWN_OVERLAP');
 return freezeGeometry(p);
}
function nativeBox(r){return {x:decimal(r.x),y:decimal(r.y),w:decimal(r.w),h:decimal(r.h)};}
function rect(b){return {minU:b.x,maxU:b.x+b.w,minV:b.y,maxV:b.y+b.h};}
function overlap(a,b){return rectangleRelation(rect(a),rect(b)).relation==='overlap';}
const interval=(a,aw,b,bw)=>a<b+bw&&b<a+aw;
function support(b,solids,other){return solids.some(o=>b.y+b.h===o.y&&interval(b.x,b.w,o.x,o.w))||!!(other&&b.y+b.h===other.y&&interval(b.x,b.w,other.x,other.w));}
function spawn(p,id){const s=p.spawns[id==='a'?0:1];return {id,facing:'right',x:s.x,y:s.y,vx:'0',vy:'0',grounded:false,jumpHeld:false,starRemaining:'0',phase:'air',baselineDelta:{x:'0',y:'0'},requestedDelta:{x:'0',y:'0'},preClampDelta:{x:'0',y:'0'},clampedDelta:{x:'0',y:'0'},limitBreak:createMovementPressureState(),actorClock:createPressureActorClock(p.limitBreakPolicy),maxImpulse:createMaxImpulseState(p.starMultiplier),resolvedDelta:{x:'0',y:'0'},gearSelection:null,gearSelectionLocalTick:null,referenceMotion:p.motionProfile==='smb-reference-motion.v1'?createSmbReferenceState({xp:s.x,yp:s.y,originY:(decimal(s.y)/256n).toString()}):null};}
export function createPlatformerState(profile){const p=validatePlatformerProfile(profile);return freezeGeometry({schema:'platformer-state.v2',engineId:PLATFORMER_ENGINE_ID,profileId:p.id,tick:'0',players:seatIds.map(id=>spawn(p,id)),starAvailable:true,mode:'realtime',contacts:[]});}
export function validatePlatformerState(input,profile){const p=validatePlatformerProfile(profile),s=exactGeometryRecord(input,['schema','engineId','profileId','tick','players','starAvailable','mode','contacts']);
 if(s.schema!=='platformer-state.v2'||s.engineId!==PLATFORMER_ENGINE_ID||s.profileId!==p.id||typeof s.starAvailable!=='boolean'||!['realtime','discrete','turn-based'].includes(s.mode))fail('PLATFORMER_STATE_DOMAIN');decimal(s.tick,{nonnegative:true});
 if(!Array.isArray(s.players)||s.players.length!==2||!Array.isArray(s.contacts)||s.contacts.length>520)fail('PLATFORMER_STATE_BOUND');
 s.players=s.players.map((v,i)=>{const b=exactGeometryRecord(v,['id','facing','x','y','vx','vy','grounded','jumpHeld','starRemaining','phase','baselineDelta','requestedDelta','preClampDelta','clampedDelta','resolvedDelta','limitBreak','actorClock','maxImpulse','referenceMotion','gearSelection','gearSelectionLocalTick']);if(b.id!==seatIds[i]||!['left','right'].includes(b.facing)||typeof b.grounded!=='boolean'||typeof b.jumpHeld!=='boolean'||!['ground','air','respawning'].includes(b.phase))fail('PLATFORMER_PLAYER_STATE');for(const k of ['x','y','vx','vy'])decimal(b[k]);decimal(b.starRemaining,{nonnegative:true});for(const k of ['baselineDelta','requestedDelta','preClampDelta','clampedDelta','resolvedDelta']){b[k]=exactGeometryRecord(b[k],['x','y']);decimal(b[k].x);decimal(b[k].y);}b.limitBreak=validateMovementPressureState(b.limitBreak);b.actorClock=validatePressureActorClock(b.actorClock);b.maxImpulse=validateMaxImpulseState(b.maxImpulse);if(b.maxImpulse.denominator!==p.starMultiplier)fail('PLATFORMER_MAX_IMPULSE_PROFILE');if(b.gearSelection!==null){b.gearSelection=validateSmbReferenceSelection(b.gearSelection);if(decimal(b.gearSelectionLocalTick,{positive:true})>decimal(b.actorClock.localTick)||decimal(b.actorClock.localTick)>decimal(s.tick))fail('PLATFORMER_SELECTION_TICK');}else if(b.gearSelectionLocalTick!==null)fail('PLATFORMER_SELECTION_TICK');if(p.motionProfile==='smb-reference-motion.v1'){b.referenceMotion=validateSmbReferenceState(b.referenceMotion);if(b.facing!==(b.referenceMotion.face==='1'?'right':'left'))fail('PLATFORMER_REFERENCE_FACING_SYNC');if(b.referenceMotion.xp!==b.x||b.referenceMotion.yp!==b.y)fail('PLATFORMER_REFERENCE_POSITION_SYNC');}else if(b.referenceMotion!==null)fail('PLATFORMER_REFERENCE_PROFILE_MISMATCH');return b;});
 for(const c of s.contacts)if(typeof c!=='string'||c.length>120)fail('PLATFORMER_CONTACT_BOUND');return freezeGeometry(s);
}
/** The overload interpretation is supported; these thresholds and distance-demand
 * formula are deliberately named test policy, NOT a canonical MAX gear table. */
export function candidateInteractionMode(requested,policy){const n=typeof requested==='bigint'?requested:decimal(requested,{nonnegative:true});if(n<0n)fail('PLATFORMER_DEMAND');return n>decimal(policy.turnBasedAbove)?'turn-based':n>decimal(policy.discreteAbove)?'discrete':'realtime';}
function axisSweep(b,delta,axis,solids,contacts){const vertical=axis==='y',o=vertical?'x':'y',size=vertical?'h':'w',osize=vertical?'w':'h';let move=delta;
 for(const obstacle of solids){if(!interval(b[o],b[osize],obstacle[o],obstacle[osize]))continue;
  if(delta>0n&&b[axis]+b[size]<=obstacle[axis]){const distance=obstacle[axis]-b[axis]-b[size];if(distance<move)move=distance;}
  if(delta<0n&&b[axis]>=obstacle[axis]+obstacle[size]){const distance=obstacle[axis]+obstacle[size]-b[axis];if(distance>move)move=distance;}
 }
 if(move!==delta)contacts.push(`${b.id}:${axis}:solid`);return move;
}
/** Simultaneous two-body sweep on one axis. Contact stops the remaining motion for
 * this tick. Signed division truncates toward zero; a one-unit correction goes to
 * the right/bottom body. Stable identity order and tie rule are part of v1. */
function pairSweep(bodies,moves,axis,contacts){const vertical=axis==='y',o=vertical?'x':'y',size=vertical?'h':'w',osize=vertical?'w':'h',a=bodies[0],b=bodies[1];
 if(a.phase==='respawning'||b.phase==='respawning'||!interval(a[o],a[osize],b[o],b[osize]))return;
 const [i,j]=a[axis]<=b[axis]?[0,1]:[1,0],left=bodies[i],right=bodies[j],gap=right[axis]-left[axis]-left[size],closing=moves[i]-moves[j];
 if(gap<0n)fail('PLATFORMER_INITIAL_OVERLAP');if(closing<=gap)return;
 const oldLeft=moves[i],oldRight=moves[j];moves[i]=oldLeft*gap/closing;moves[j]=oldRight*gap/closing;
 if(moves[i]-moves[j]>gap)moves[j]=moves[i]-gap;
 contacts.push(`a:b:${axis}`);bodies[i][axis==='x'?'vx':'vy']=0n;bodies[j][axis==='x'?'vx':'vy']=0n;
}
export function stepPlatformer(profile,state,inputs){
 const p=validatePlatformerProfile(profile),s=validatePlatformerState(state,p),inRecord=exactGeometryRecord(inputs,seatIds),controls=seatIds.map(id=>validatePlatformerInput(inRecord[id]));
 const solids=p.solids.map(o=>({...nativeBox(o),id:o.id})),w=decimal(p.bodyWidth),h=decimal(p.bodyHeight),contacts=[];
 const bodies=s.players.map(b=>({...b,startX:decimal(b.x),startY:decimal(b.y),x:decimal(b.x),y:decimal(b.y),vx:decimal(b.vx),vy:decimal(b.vy),starRemaining:decimal(b.starRemaining),w,h,retainedVx:decimal(b.vx),retainedVy:decimal(b.vy),actorClock:advancePressureActorClock(p.limitBreakPolicy,b.actorClock,b,s.players,controls[b.id==='a'?0:1],{w:p.bodyWidth,h:p.bodyHeight})}));
 for(let i=0;i<2;i++){let b=bodies[i],other=bodies[1-i],input=controls[i];b.maxImpulse=idleMaxImpulseStep(b.maxImpulse);b.starMultiplierUsed=b.starRemaining>0n?decimal(p.starMultiplier):1n;for(const key of ['baselineDelta','requestedDelta','preClampDelta','clampedDelta','resolvedDelta'])b[key]={x:'0',y:'0'};
  if(b.phase==='respawning'){const point=p.spawns[i],candidate={...b,x:decimal(point.x),y:decimal(point.y)};if(other.phase==='respawning'||!overlap(candidate,other)){Object.assign(b,candidate,{startX:candidate.x,startY:candidate.y,vx:0n,vy:0n,phase:'air',jumpHeld:false,facing:'right',limitBreak:createMovementPressureState(),maxImpulse:resetMaxImpulseState(b.maxImpulse),referenceMotion:p.motionProfile==='smb-reference-motion.v1'?createSmbReferenceState({xp:point.x,yp:point.y,originY:(decimal(point.y)/256n).toString()}):null});}else continue;}
  const grounded=support(b,solids,other.phase==='respawning'?null:other),direction=(input.right?1n:0n)-(input.left?1n:0n);
  if(!b.actorClock.advanced){b.vx=0n;b.vy=0n;}else if(p.motionProfile==='smb-reference-motion.v1'){
   let ref=b.referenceMotion;if(ref.mode==='GROUND'&&!grounded)ref={...ref,mode:'FALL'};
   const transition=advanceSmbReferenceMotion(ref,{direction:direction>0n?'right':direction<0n?'left':'none',jump:input.jump,run:input.run}),advanced=transition.state;b.gearSelection=transition.selection;b.gearSelectionLocalTick=b.actorClock.localTick;
   b.baselineDelta={x:(decimal(advanced.xp)-b.x).toString(),y:(decimal(advanced.yp)-b.y).toString()};b.starMultiplierUsed=b.starRemaining>0n?decimal(p.starMultiplier):1n;if(b.maxImpulse.active){b.maxImpulse=advanceMaxImpulse(b.maxImpulse,{selection:transition.selection,direction:direction.toString(),allowed:ref.allowed,boostFactor:b.starMultiplierUsed.toString()});b.vx=decimal(b.maxImpulse.step.emittedDelta.x);b.vy=decimal(b.maxImpulse.step.emittedDelta.y);}else{b.vx=decimal(b.baselineDelta.x)*b.starMultiplierUsed;b.vy=decimal(b.baselineDelta.y);}b.referenceMotion=advanced;b.facing=advanced.face==='1'?'right':'left';b.jumpHeld=input.jump;
  }else{
   const limit=b.starRemaining>0n?decimal(p.starSpeed):input.run?decimal(p.runSpeed):decimal(p.walkSpeed);
   b.vx=direction===0n?sign(b.vx)*max(0n,abs(b.vx)-decimal(p.friction)):max(-limit,min(limit,b.vx+direction*decimal(p.acceleration)));
   if(abs(b.vx)>limit)b.vx=sign(b.vx)*limit;
   if(input.jump&&!b.jumpHeld&&grounded)b.vy=decimal(p.jumpVelocity);
   b.vy=min(decimal(p.maxFallSpeed),b.vy+(input.jump&&b.vy<0n?decimal(p.gravityHeld):decimal(p.gravityReleased)));b.jumpHeld=input.jump;if(direction!==0n)b.facing=direction>0n?'right':'left';b.baselineDelta={x:b.vx.toString(),y:b.vy.toString()};
  }
  b.requestedDelta={x:b.vx.toString(),y:b.vy.toString()};
  const point={x:roundPressureRatio(b.x*2n+w,2n).toString(),y:roundPressureRatio(b.y*2n+h,2n).toString()},complexity=movementChunkComplexity(p.limitBreakPolicy,p.solids,point),limited=resolveMovementPressure(p.limitBreakPolicy,b.limitBreak,b.requestedDelta,point,complexity,b.actorClock.pressure);b.limitBreak=limited.state;b.preClampDelta=limited.preClampDelta;b.clampedDelta=limited.clampedDelta;b.vx=decimal(b.clampedDelta.x);b.vy=decimal(b.clampedDelta.y);if(b.limitBreak.excessMagnitude!=='0')contacts.push(`${b.id}:limit-break`);if(b.limitBreak.whiplash.applied)contacts.push(`${b.id}:whiplash`);
  if(b.actorClock.advanced)b.starRemaining=max(0n,b.starRemaining-1n);

 }
 for(const axis of ['x','y']){const velocity=axis==='x'?'vx':'vy',moves=bodies.map(b=>b.phase==='respawning'?0n:axisSweep(b,b[velocity],axis,solids,contacts));
  if(axis==='x')for(let i=0;i<2;i++)moves[i]=max(decimal(p.worldMinX)-bodies[i].x,min(decimal(p.worldMaxX)-bodies[i].x-w,moves[i]));
  pairSweep(bodies,moves,axis,contacts);
  bodies.forEach((b,i)=>{if(moves[i]!==decimal(b.clampedDelta[axis]))b[axis==='x'?'hitX':'hitY']=true;if(moves[i]!==b[velocity])b[velocity]=0n;b[axis]+=moves[i];});
 }
 let starAvailable=s.starAvailable;
 for(let i=0;i<2;i++){const b=bodies[i];if(b.y>decimal(p.fallY)){b.phase='respawning';b.vx=0n;b.vy=0n;b.starRemaining=0n;}else{b.grounded=support(b,solids,bodies[1-i].phase==='respawning'?null:bodies[1-i]);b.phase=b.grounded?'ground':'air';}
  b.resolvedDelta={x:(b.x-b.startX).toString(),y:(b.y-b.startY).toString()};
  if(b.referenceMotion){let r={...b.referenceMotion,xp:b.x.toString(),yp:b.y.toString()};
   if(b.limitBreak.whiplash.applied){const multiplier=b.starMultiplierUsed??1n;if(!b.maxImpulse.active)b.maxImpulse=promoteReferenceMaxImpulse(b.maxImpulse,{horizontalQ:(decimal(r.hx)*256n+decimal(r.hr)).toString(),verticalUnits:(decimal(r.vy)*256n+decimal(r.vr)).toString()});const damping=dampMaxImpulseVelocity(b.maxImpulse,b.limitBreak.whiplash.limit,multiplier.toString());b.maxImpulse=damping.state;const stored=inspectMaxImpulseVelocity(b.maxImpulse,multiplier.toString()),compatibility=maxImpulseCompatibility(b.maxImpulse),d=decimal(b.maxImpulse.denominator),cx=(decimal(compatibility.hx)*256n+decimal(compatibility.hr))*multiplier*d,cy=(decimal(compatibility.vy)*256n+decimal(compatibility.vr))*16n*d;
    b.limitBreak=validateMovementPressureState({...b.limitBreak,whiplash:{...b.limitBreak.whiplash,referenceProjection:{rule:p.limitBreakPolicy.whiplashRegisterProjection,stage:'post-whiplash-pre-contact',multiplier:multiplier.toString(),continuation:damping.continuation,sourceNumerator:damping.source.numerator,sourceDenominator:damping.source.denominator,ideal:damping.ideal,authoritativeNumerator:stored.numerator,authoritativeDenominator:stored.denominator,compatibility:{hx:compatibility.hx,hr:compatibility.hr,vy:compatibility.vy,vr:compatibility.vr},retainedNumerator:{x:(decimal(stored.numerator.x)-cx).toString(),y:(decimal(stored.numerator.y)-cy).toString()}}}});
   }
   if(b.maxImpulse.active){b.maxImpulse=constrainMaxImpulse(b.maxImpulse,{hitX:!!b.hitX,hitY:!!b.hitY,grounded:b.grounded,ceiling:!!b.hitY&&decimal(b.clampedDelta.y)<0n});const c=maxImpulseCompatibility(b.maxImpulse);Object.assign(r,{hx:c.hx,hr:c.hr,a:c.a,vy:c.vy,vr:c.vr});if(decimal(r.hx)>0n)r.move='1';else if(decimal(r.hx)<0n)r.move='2';}
   else{if(b.hitX){r.hx='0';r.hr='0';r.a='0';}if(b.grounded){r.vy='0';r.vr='0';}else if(b.hitY&&decimal(b.clampedDelta.y)<0n)r.vy='1';}
   if(b.grounded)r.mode='GROUND';else if(r.mode==='GROUND')r.mode='FALL';b.referenceMotion=validateSmbReferenceState(r);
  }
  if(!b.referenceMotion&&!b.actorClock.advanced){let retained={x:b.retainedVx.toString(),y:b.retainedVy.toString()};if(b.limitBreak.whiplash.applied)retained=clampPressureVector(retained,b.limitBreak.whiplash.limit);b.vx=decimal(retained.x);b.vy=decimal(retained.y);}
  const pickupPathX={x:min(b.startX,b.x),y:b.startY,w:w+abs(b.x-b.startX),h},pickupPathY={x:b.x,y:min(b.startY,b.y),w,h:h+abs(b.y-b.startY)};
  if(starAvailable&&b.phase!=='respawning'&&(overlap(pickupPathX,nativeBox(p.star))||overlap(pickupPathY,nativeBox(p.star)))){starAvailable=false;b.starRemaining=decimal(p.starTicks);contacts.push(`${b.id}:star`);}
 }
 const demand=bodies.reduce((total,b)=>total+(abs(b.vx)+decimal(p.interactionPolicy.unitsPerInteraction)-1n)/decimal(p.interactionPolicy.unitsPerInteraction),0n);
 const players=bodies.map(b=>({id:b.id,facing:b.facing,x:b.x.toString(),y:b.y.toString(),vx:b.vx.toString(),vy:b.vy.toString(),grounded:b.grounded,jumpHeld:b.jumpHeld,starRemaining:b.starRemaining.toString(),phase:b.phase,baselineDelta:b.baselineDelta,requestedDelta:b.requestedDelta,preClampDelta:b.preClampDelta,clampedDelta:b.clampedDelta,limitBreak:b.limitBreak,actorClock:b.actorClock,maxImpulse:b.maxImpulse,resolvedDelta:b.resolvedDelta,referenceMotion:b.referenceMotion,gearSelection:b.gearSelection,gearSelectionLocalTick:b.gearSelectionLocalTick}));
 return validatePlatformerState({schema:s.schema,engineId:s.engineId,profileId:s.profileId,tick:(decimal(s.tick)+1n).toString(),players,starAvailable,mode:candidateInteractionMode(demand,p.interactionPolicy),contacts:contacts.sort()},p);
}
export function serializePlatformerState(state,profile){return JSON.stringify(validatePlatformerState(state,profile));}
export function replayPlatformer(profile,initial,frames){let state=validatePlatformerState(initial,profile);for(const inputs of frames)state=stepPlatformer(profile,state,inputs);return state;}
