import {projectObserverView} from '../public/platformer-observer.mjs';
import {createCabinetBindings,CABINET_BINDING_IDS} from './cabinet-bindings.mjs';
import {projectStrawmanActor} from '../public/platformer-strawman.mjs';
/** Fresh physical fixture owner, optionally reconstructed from accepted inputs.
 * Network ownership stays volatile. Existing Nested choices/conditions/chat
 * are never read, mutated, adopted, or included in its replay. Existing HTTP seat
 * admission must provide recipient; request bodies cannot select an actor. */
import {randomUUID,createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {projectAvatarPerception} from '../public/platformer-perception.mjs';
import {SMB_REFERENCE_PLATFORMER_PROFILE} from '../public/platformer-reference-profile.mjs';
import {validatePlatformerProfile,validatePlatformerInput,createPlatformerState,stepPlatformer,serializePlatformerState,NEUTRAL_PLATFORMER_INPUT} from '../public/platformer-simulation.mjs';
const hash=v=>'sha256:'+createHash('sha256').update(v).digest('hex');
export const PLATFORMER_DOMAIN_ID='isolated-two-player-platformer-candidate.v1';
export const PLATFORMER_CODE_ID=hash(['../public/platformer-observer.mjs','./cabinet-bindings.mjs','../public/platformer-strawman.mjs','../public/platformer-max-impulse.mjs','../public/platformer-limit-break.mjs','../public/platformer-perception.mjs','../public/integer-geometry.mjs','../public/platformer-smb-motion.mjs','../public/platformer-reference-profile.mjs','../public/platformer-world1-1.mjs','../public/platformer-profile.mjs','../public/platformer-simulation.mjs','./room.mjs'].map(path=>readFileSync(new URL(path,import.meta.url))).reduce((a,b)=>Buffer.concat([a,b]),Buffer.alloc(0)));
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Reflect.ownKeys(v).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d&&d.enumerable&&Object.hasOwn(d,'value');});
const decimal=v=>typeof v==='string'&&/^(?:0|[1-9][0-9]{0,18})$/.test(v);
const seats=['a','b'];
export function createPlatformerRoom({profile=SMB_REFERENCE_PLATFORMER_PROFILE,replayFrames=null}={}){
 const config=validatePlatformerProfile(profile),configId=hash(JSON.stringify(config)),roomId=randomUUID(),initial=createPlatformerState(config);
 let state=initial,closed=false,epoch=0n;const cabinets=createCabinetBindings();const sessions=new Map(),pending=new Map(),frames=[];
 const result=(status,body)=>Object.freeze({status,body});
 let perceptions=new Map();
 function project(next){return new Map(seats.map(recipient=>{const projected=projectAvatarPerception({profile:config,state:next,recipient,roomId,memory:perceptions.get(recipient)?.memory??null});if(!projected.accepted)throw Error('PLATFORMER_PERCEPTION_TRANSITION');return [recipient,projected];}));}
 perceptions=project(initial);
 // Private verified-history construction: replay every state and both actors'
 // observations under this NEW room context. Never import state or possession.
 if(replayFrames!==null){
  if(!Array.isArray(replayFrames)||Object.getPrototypeOf(replayFrames)!==Array.prototype||replayFrames.length>65536||Reflect.ownKeys(replayFrames).length!==replayFrames.length+1)throw Error('EXACT_REPLAY_FRAMES_REQUIRED');
  for(let i=0;i<replayFrames.length;i++){
   const d=Object.getOwnPropertyDescriptor(replayFrames,String(i));if(!d?.enumerable||!Object.hasOwn(d,'value')||!exact(d.value,seats))throw Error('EXACT_REPLAY_FRAME_REQUIRED');
   const inputs=Object.freeze({a:validatePlatformerInput(d.value.a),b:validatePlatformerInput(d.value.b)}),next=stepPlatformer(config,state,inputs),nextPerceptions=project(next);
   state=next;perceptions=nextPerceptions;frames.push(inputs);
  }
 }
 function view(recipient){const actorId=sessions.get(recipient)?.actorId??recipient,registry=cabinets.snapshot(),cabinet=registry.cabinets.find(c=>c.occupant===recipient),context={domainId:PLATFORMER_DOMAIN_ID,codeId:PLATFORMER_CODE_ID,configId,roomId,epoch:epoch.toString()};return {strawman:projectStrawmanActor({profile:config,state,actorId,context}),...context,recipient,controlledActor:actorId,cabinetControl:{controller:recipient,actorId,cabinetId:cabinet?.id??null,fingerprint:cabinet?.fingerprint??null,epoch:epoch.toString()},cabinets:registry.cabinets,active:seats.filter(s=>sessions.has(s)),focused:seats.filter(s=>sessions.get(s)?.focused),waiting:seats.filter(s=>sessions.get(s)?.focused&&!pending.has(sessions.get(s).actorId)),profile:config,state,perception:{projection:perceptions.get(actorId).projection,relevantSignature:perceptions.get(actorId).relevantSignature},stateHash:hash(serializePlatformerState(state,config))};}
 function membership(){epoch++;pending.clear();}
 return Object.freeze({
  // Trusted owner-local predicate only; no HTTP route or secret-bearing result.
  matchesMembership(recipient,predicate){const session=sessions.get(recipient);return !closed&&seats.includes(recipient)&&!!session&&typeof predicate==='function'&&predicate(roomId,session.id)===true;},
  handle({recipient,method,path,body,observerMetadata}){
   if(closed||!seats.includes(recipient))return result(503,{status:'unavailable'});
   // Owner-supplied metadata is presentation only; HTTP bodies never supply it.
   if(path==='/platformer/observe'){if(method!=='GET')return result(405,{status:'method-not-allowed'});const full=view(recipient),metadata=typeof observerMetadata==='function'?observerMetadata(full):observerMetadata;return result(200,projectObserverView({...full,arcadeBot:metadata?.arcadeBot??null}));}
   if(path==='/platformer/state')return method==='GET'?result(200,{status:'observed',...view(recipient)}):result(405,{status:'method-not-allowed'});
   if(!['/platformer/input','/platformer/session','/platformer/cabinet'].includes(path))return result(404,{status:'not-found'});
   if(method!=='POST')return result(405,{status:'method-not-allowed'});
   if(!body||body.roomId!==roomId)return result(409,{status:'room-mismatch'});
   if(path==='/platformer/cabinet'){
    if(body.action==='enter'&&exact(body,['roomId','action','cabinetId','sessionId'])&&(body.sessionId===null||typeof body.sessionId==='string')){
     if(!CABINET_BINDING_IDS.includes(body.cabinetId))return result(400,{status:'invalid-cabinet'});const old=sessions.get(recipient);if(body.sessionId!==null&&body.sessionId!==old?.id)return result(409,{status:'session-mismatch'});
     const target=cabinets.snapshot().cabinets.find(c=>c.id===body.cabinetId),desired=target?.fingerprint?recipient:target?.actorBinding??recipient;if([...sessions].some(([controller,s])=>controller!==recipient&&s.actorId===desired&&s.focused))return result(409,{status:'actor-occupied',...view(recipient)});
     const claim=cabinets.enter({controller:recipient,cabinetId:body.cabinetId});if(!claim.accepted)return result(409,{status:claim.reason,...view(recipient)});
     if(claim.revokedController)sessions.delete(claim.revokedController);
     const session=old&&body.sessionId===old.id?old:{id:randomUUID(),sequence:0n,last:null};session.actorId=claim.actorId;session.focused=true;session.cabinetManaged=true;sessions.set(recipient,session);membership();return result(200,{status:'joined',sessionId:session.id,nextSequence:(session.sequence+1n).toString(),...view(recipient)});
    }
    const session=sessions.get(recipient);if(!session||body.sessionId!==session.id)return result(409,{status:'session-mismatch'});
    if(body.action==='fingerprint'&&exact(body,['roomId','action','sessionId','enabled'])&&typeof body.enabled==='boolean'){if(body.enabled&&[...sessions].some(([c,s])=>c!==recipient&&s.actorId===recipient&&s.focused))return result(409,{status:'actor-occupied',...view(recipient)});const change=cabinets.setFingerprint({controller:recipient,enabled:body.enabled});if(!change.accepted)return result(409,{status:change.reason,...view(recipient)});if(change.revokedController)sessions.delete(change.revokedController);session.actorId=change.actorId;membership();return result(200,{status:'fingerprint-changed',sessionId:session.id,nextSequence:(session.sequence+1n).toString(),...view(recipient)});}
    if(body.action==='logout'&&exact(body,['roomId','action','sessionId'])){const change=cabinets.logout({controller:recipient});if(!change.accepted)return result(409,{status:change.reason,...view(recipient)});sessions.delete(recipient);membership();return result(200,{status:'logged-out',...view(recipient)});}
    return result(400,{status:'invalid-cabinet'});
   }
   if(path==='/platformer/session'){
    if(exact(body,['roomId','sessionId','focused'])&&typeof body.focused==='boolean'){const session=sessions.get(recipient);if(!session||body.sessionId!==session.id)return result(409,{status:'session-mismatch'});if(body.focused&&session.cabinetManaged&&!cabinets.snapshot().cabinets.some(c=>c.occupant===recipient))return result(409,{status:'cabinet-entry-required',...view(recipient)});if(session.focused!==body.focused){session.focused=body.focused;if(!body.focused)cabinets.leave({controller:recipient});membership();}return result(200,{status:body.focused?'resumed':'suspended',sessionId:session.id,nextSequence:(session.sequence+1n).toString(),...view(recipient)});}
    if(body.active===true&&exact(body,['roomId','active'])){if(replayFrames!==null)return result(409,{status:'cabinet-entry-required',...view(recipient)});if(sessions.get(recipient)?.cabinetManaged&&sessions.get(recipient).actorId!==recipient)return result(409,{status:'cabinet-entry-required',...view(recipient)});if([...sessions].some(([controller,s])=>controller!==recipient&&s.actorId===recipient))return result(409,{status:'actor-owned',...view(recipient)});const sessionId=randomUUID();sessions.set(recipient,{id:sessionId,sequence:0n,last:null,focused:true,actorId:recipient,cabinetManaged:false});membership();return result(200,{status:'joined',sessionId,nextSequence:'1',...view(recipient)});}
    if(body.active===false&&exact(body,['roomId','active','sessionId'])){const session=sessions.get(recipient);if(!session||body.sessionId!==session.id)return result(409,{status:'session-mismatch'});sessions.delete(recipient);cabinets.leave({controller:recipient});membership();return result(200,{status:'left',...view(recipient)});}
    return result(400,{status:'invalid-session'});
   }
   if(!exact(body,['roomId','sessionId','epoch','tick','sequence','controls','confirm'])||!decimal(body.epoch)||!decimal(body.tick)||!decimal(body.sequence)||typeof body.confirm!=='boolean')return result(400,{status:'invalid-input'});
   const session=sessions.get(recipient);if(!session||body.sessionId!==session.id)return result(409,{status:'session-mismatch'});
   if(!session.focused)return result(409,{status:'session-suspended',...view(recipient)});
   let controls;try{controls=validatePlatformerInput(body.controls);}catch{return result(400,{status:'invalid-input'});}
   if(body.epoch!==epoch.toString())return result(409,{status:'epoch-mismatch',...view(recipient)});
   const fingerprint=JSON.stringify({epoch:body.epoch,tick:body.tick,sequence:body.sequence,controls,confirm:body.confirm}),sequence=BigInt(body.sequence);
   if(sequence===session.sequence&&session.last){return fingerprint===session.last?result(200,{status:'duplicate',nextSequence:(sequence+1n).toString(),...view(recipient)}):result(409,{status:'sequence-conflict',...view(recipient)});}
   if(sequence!==session.sequence+1n)return result(409,{status:'sequence-mismatch',nextSequence:(session.sequence+1n).toString(),...view(recipient)});
   if(body.tick!==state.tick)return result(409,{status:'tick-mismatch',...view(recipient)});
   if(pending.has(session.actorId))return result(409,{status:'input-pending',...view(recipient)});
   if(state.mode==='turn-based'&&!body.confirm)return result(409,{status:'confirmation-required',...view(recipient)});
   if(frames.length>=65536)return result(409,{status:'recording-full',...view(recipient)});
   const proposed=new Map(pending);proposed.set(session.actorId,controls);let inputs,next,nextPerceptions;
   if(seats.every(s=>!sessions.get(s)?.focused||proposed.has(sessions.get(s).actorId))){inputs=Object.freeze(Object.fromEntries(seats.map(s=>[s,proposed.get(s)??NEUTRAL_PLATFORMER_INPUT])));try{next=stepPlatformer(config,state,inputs);nextPerceptions=project(next);}catch{return result(409,{status:'transition-refused',...view(recipient)});}}
   session.sequence=sequence;session.last=fingerprint;pending.set(session.actorId,controls);
   if(next){state=next;perceptions=nextPerceptions;frames.push(inputs);pending.clear();return result(200,{status:'committed',nextSequence:(sequence+1n).toString(),...view(recipient)});}
   return result(200,{status:'queued',nextSequence:(sequence+1n).toString(),...view(recipient)});
  },
  inspectReplay(){return Object.freeze({domainId:PLATFORMER_DOMAIN_ID,codeId:PLATFORMER_CODE_ID,configId,profile:config,initial,frames:[...frames],final:state,perception:Object.fromEntries([...perceptions].map(([seat,value])=>[seat,{projection:value.projection,relevantSignature:value.relevantSignature,memory:value.memory}])),stateHash:hash(serializePlatformerState(state,config))});},
  close(){if(closed)return;closed=true;sessions.clear();pending.clear();perceptions.clear();frames.length=0;}
 });
}
