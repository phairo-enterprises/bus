/** Browser-safe accepted first-region state. All public validation starts with
 * a descriptor walk, before getters, clones, spreads or nested state reads.
 * Scene facts belong to actors. Only the retained final release owns E1/credit.
 */
import {canonicalJson} from '../../engine-game/vendor/authority/state/canonical-json.js';
import {bitsToVector,vectorToBits,decodeLocalBody} from './fp32-wire.mjs';
import {isCombatActive,assertCombatState,COMBAT_OBJECT_IDS} from './combat-state.mjs';
import {BIKE_POCKET_OBJECT_ID,BIKE_POCKET_FIXTURE,activeJourneyEncounter,journeyInScope,assertBikePocketProgression} from './bike-pocket-state.mjs';
import {STARTER_ROOM_CONTRACTS} from './starter-route-data.mjs';
import {playerHPAtSequence} from './player-resource-state.mjs';
import {storyReleaseCatalog} from './story-release-state.mjs';
import {REGIONAL_RECOVERY_SOURCES,REGIONAL_STORY_SCHEMA,REGIONAL_STORY_RULE_SCHEMA,REGIONAL_STORY_PHASE,REGIONAL_STORY_INTERACTIONS,REGIONAL_STORY_NPCS,REGIONAL_STORY_SCOPE,regionalStoryLines} from './regional-story-content.mjs';
export {REGIONAL_STORY_RULE_SCHEMA,REGIONAL_STORY_PHASE} from './regional-story-content.mjs';
const copy=v=>structuredClone(v),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),need=(v,c)=>{if(!v)throw Error(c);};
const strict=(v,keys,c)=>{need(v&&typeof v==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(v))&&Reflect.ownKeys(v).length===keys.length&&Reflect.ownKeys(v).every(k=>typeof k==='string'&&keys.includes(k)),c);for(const k of keys){const d=Object.getOwnPropertyDescriptor(v,k);need(d?.enumerable&&Object.hasOwn(d,'value'),c);}};
const actors=['recovery-avatar','unplayed-counterpart'];
const freshFacts=()=>actors.map(actorID=>({actorID,known:[]}));
const freshMachines=()=>({sluice:'jammed',intake:'untested'});
export const assertRegionalData=value=>{canonicalJson(value);return value;};
export function createInitialRegionalStoryState(startProfile){need(['A','B'].includes(startProfile),'REGIONAL_START_PROFILE');return {schema:REGIONAL_STORY_SCHEMA,startProfile,records:[],facts:freshFacts(),mechanisms:freshMachines(),firstDeparture:null,recoveryPickups:[]};}
const fixture=id=>REGIONAL_STORY_INTERACTIONS.find(s=>s.id===id);
const inRange=(bits,s)=>{const p=bitsToVector(bits);return Math.abs(p.u-s.anchor.u)<=s.range&&Math.abs(p.v-s.anchor.v)<=s.range;};
const knows=(facts,actorID,id)=>facts.find(a=>a.actorID===actorID).known.some(f=>f.factID===id);
function variantFor(s,records,facts,machines,actorID,released,performer){
 if(s.id==='ASK_TOVAN'&&released)return knows(facts,actorID,'met-tovan')&&performer===actorID?'released-return':'released-first';
 if(s.id==='ASK_SELLA'&&machines.sluice==='restored')return 'restored';
 return records.some(r=>r.actorID===actorID&&r.interactionId===s.id)?'revisit':'first';
}
function applyRecord(previous,record){
 const s=fixture(record.interactionId),next=copy(previous);next.records.push(copy(record));
 if(s.machine)next.mechanisms[s.machine]=s.to;
 const actor=next.facts.find(a=>a.actorID===record.actorID);
 for(const factID of s.facts)if(!actor.known.some(f=>f.factID===factID))actor.known.push({factID,actionID:record.actionID,sequence:record.sequence});
 return next;
}
export function assertRegionalStoryState(r,context={}){
 assertRegionalData(r);assertRegionalData(context);const s=r.regionalStory;
 strict(s,['schema','startProfile','records','facts','mechanisms','firstDeparture','recoveryPickups'],'REGIONAL_STORY_STATE');
 need(s.schema===REGIONAL_STORY_SCHEMA&&['A','B'].includes(s.startProfile),'REGIONAL_STORY_PROFILE');
 need(Array.isArray(s.records)&&s.records.length<=1024,'REGIONAL_SCENE_RECORDS');
 let expected=createInitialRegionalStoryState(s.startProfile),last=0;const actions=new Set(),times=new Set();
 const other=s.startProfile==='A'?'B':'A';
 for(const record of s.records){
  strict(record,['interactionId','sceneId','variant','actionID','sequence','actorID','objectId','positionBits'],'REGIONAL_SCENE_RECORD');
  const f=fixture(record.interactionId);need(f&&f.sceneId===record.sceneId&&f.objectId===record.objectId&&!f.objectId.startsWith('starter:'+other),'REGIONAL_SCENE_IDENTITY');
  need(record.actorID===r.bodies.avatar.id&&actors.includes(record.actorID),'REGIONAL_SCENE_ACTOR');
  need(typeof record.actionID==='string'&&/^[A-Za-z0-9_.:-]{1,160}$/.test(record.actionID)&&!actions.has(record.actionID),'REGIONAL_SCENE_ACTION');
  need(Number.isSafeInteger(record.sequence)&&record.sequence>last,'REGIONAL_SCENE_ORDER');last=record.sequence;actions.add(record.actionID);times.add(record.sequence);
  if(context.logicalTime!==undefined){need(record.sequence<=context.logicalTime,'REGIONAL_SCENE_FUTURE');if(record.sequence===context.logicalTime)need(record.actionID===context.lastActionId,'REGIONAL_SCENE_LAST_ACTION');}
  need(playerHPAtSequence(r.playerResources,record.sequence,{inclusive:false})>0,'REGIONAL_SCENE_EXHAUSTED');
  if(!f.objectId.startsWith('starter:'+s.startProfile))need(s.firstDeparture!==null&&s.firstDeparture.sequence<record.sequence,'REGIONAL_SCENE_BEFORE_DEPARTURE');
  strict(record.positionBits,['u','v'],'REGIONAL_SCENE_POSITION');need(inRange(record.positionBits,f),'REGIONAL_SCENE_RANGE');
  const final=r.storyRelease.steps[2],released=final!==undefined&&final.sequence<record.sequence;
  if(f.requiresRelease)need(released,'REGIONAL_SCENE_GATE');
  if(f.machine)need(expected.mechanisms[f.machine]===f.from,'REGIONAL_MECHANISM_ORDER');
  if(f.requiresMachine)need(expected.mechanisms[f.requiresMachine]===f.requiresPhase,'REGIONAL_MECHANISM_REQUIRED');
  if(f.npcId){const npc=REGIONAL_STORY_NPCS.find(n=>n.id===f.npcId);need(npc?.status==='present'&&npc.objectId===record.objectId&&inRange(record.positionBits,{anchor:npc.anchor,range:1}),'REGIONAL_NPC_RANGE');}
  need(record.variant===variantFor(f,expected.records,expected.facts,expected.mechanisms,record.actorID,released,final?.actorID),'REGIONAL_SCENE_VARIANT');
  expected=applyRecord(expected,record);
 }
 need(same(s.mechanisms,expected.mechanisms)&&same(s.facts,expected.facts),'REGIONAL_SCENE_DERIVED_FACTS');

 const pickups=s.recoveryPickups;need(Array.isArray(pickups)&&pickups.length===r.packetLedger.length,'REGIONAL_RECOVERY_PROVENANCE');let lastPickup=0;
 for(let i=0;i<pickups.length;i++){
  const p=pickups[i],packet=r.packetLedger[i];strict(p,['actionID','sequence','actorID','sourceId','objectId','positionBits','packetId'],'REGIONAL_RECOVERY_PICKUP');
  const source=[REGIONAL_RECOVERY_SOURCES.J0,REGIONAL_RECOVERY_SOURCES[s.startProfile]].find(v=>v.id===p.sourceId);
  need(source&&source.objectId===p.objectId&&p.actorID===r.bodies.avatar.id&&p.packetId===packet.id&&packet.sourceId===source.id,'REGIONAL_RECOVERY_SOURCE');
  need(same(p.positionBits,vectorToBits(source.anchor)),'REGIONAL_RECOVERY_SOURCE_POSITION');
  if(p.objectId==='node:J0')need(s.firstDeparture!==null&&s.firstDeparture.sequence<p.sequence,'REGIONAL_PICKUP_BEFORE_DEPARTURE');
  need(typeof p.actionID==='string'&&/^[A-Za-z0-9_.:-]{1,160}$/.test(p.actionID)&&Number.isSafeInteger(p.sequence)&&p.sequence>lastPickup&&!actions.has(p.actionID)&&!times.has(p.sequence),'REGIONAL_RECOVERY_PICKUP_CAUSE');lastPickup=p.sequence;
  if(context.logicalTime!==undefined){need(p.sequence<=context.logicalTime,'REGIONAL_RECOVERY_PICKUP_FUTURE');if(p.sequence===context.logicalTime)need(p.actionID===context.lastActionId,'REGIONAL_RECOVERY_PICKUP_LAST_ACTION');}
  actions.add(p.actionID);times.add(p.sequence);
 }
 const causes=[...r.storyRelease.steps,...r.playerResources.events,r.pocket.arrival,r.pocket.entry,r.pocket.return,r.encounter.started,r.pocketEncounter?.started].filter(Boolean);
 for(const c of causes)need(!actions.has(c.actionID)&&!times.has(c.sequence),'REGIONAL_SCENE_CAUSE_REBOUND');
 if(s.firstDeparture!==null){
  const d=s.firstDeparture;strict(d,['actionID','sequence','actorID','fromObjectId','objectId','contactId','avatarPositionBits','bikePositionBits'],'REGIONAL_DEPARTURE');
  need(d.actorID===r.bodies.avatar.id&&d.fromObjectId==='starter:'+s.startProfile+'W'&&d.objectId==='node:J0'&&d.contactId==='starter:'+s.startProfile+'W:to','REGIONAL_DEPARTURE_ROUTE');
  need(typeof d.actionID==='string'&&/^[A-Za-z0-9_.:-]{1,160}$/.test(d.actionID)&&Number.isSafeInteger(d.sequence)&&d.sequence>0&&!actions.has(d.actionID)&&!times.has(d.sequence),'REGIONAL_DEPARTURE_CAUSE');
  const a=bitsToVector(d.avatarPositionBits),b=bitsToVector(d.bikePositionBits);need(a.u-b.u===100&&a.v-b.v===80,'REGIONAL_DEPARTURE_BIKE');
  if(s.startProfile==='A')need(a.u>=197.5&&a.u<=202.5&&a.v>=18.5&&a.v<=29.5,'REGIONAL_DEPARTURE_CONTACT');
  else need(a.u>=200.5&&a.u<=211.5&&a.v>=27.5&&a.v<=32.5,'REGIONAL_DEPARTURE_CONTACT');
  if(context.logicalTime!==undefined){need(d.sequence<=context.logicalTime,'REGIONAL_DEPARTURE_FUTURE');if(d.sequence===context.logicalTime)need(d.actionID===context.lastActionId,'REGIONAL_DEPARTURE_LAST_ACTION');}
  for(const c of causes)need(d.actionID!==c.actionID&&d.sequence!==c.sequence,'REGIONAL_DEPARTURE_CAUSE_REBOUND');
 }
 // World-bound history cannot be moved before the accepted own-bike
 // departure by relabelling that departure as a later unrelated action. Only
 // verified outside/encounter contexts imply this order: starter-city food
 // and future contexts do not acquire an invented universal departure gate.
 const worldContexts=new Set(['node:J0','edge:C10',...COMBAT_OBJECT_IDS,'edge:G1R','node:J1','starter:K10','starter:K0',BIKE_POCKET_OBJECT_ID]);
 if(r.encounter.objectId==='node:R1I')worldContexts.add(r.encounter.id);
 if(r.pocketEncounter?.objectId===BIKE_POCKET_OBJECT_ID)worldContexts.add(r.pocketEncounter.id);
 const worldCauses=[...r.storyRelease.steps,r.encounter.objectId==='node:R1I'?r.encounter.started:null,r.pocket.arrival,r.pocket.entry,r.pocket.return,r.pocketEncounter?.objectId===BIKE_POCKET_OBJECT_ID?r.pocketEncounter.started:null,
  ...r.playerResources.events.filter(event=>worldContexts.has(event.contextID))].filter(Boolean);
 for(const cause of worldCauses)need(s.firstDeparture!==null&&s.firstDeparture.sequence<cause.sequence,'REGIONAL_WORLD_CAUSE_BEFORE_DEPARTURE');
 const ownPrefix='starter:'+s.startProfile;
 for(const role of ['avatar','bike']){
  const objectId=r.travel[role].objectId;need(!objectId.startsWith('starter:'+other),'REGIONAL_OTHER_START_DISABLED');
  if(!objectId.startsWith(ownPrefix))need(s.firstDeparture!==null,'REGIONAL_OWN_BIKE_DEPARTURE_REQUIRED');
 }
 return s;
}
export function regionalRecoverySourceAt(r){
 assertRegionalData(r);const position=bitsToVector(r.bodies.avatar.positionBits);
 return [REGIONAL_RECOVERY_SOURCES.J0,REGIONAL_RECOVERY_SOURCES[r.regionalStory.startProfile]].find(source=>r.travel.avatar.objectId===source.objectId&&position.u===source.anchor.u&&position.v===source.anchor.v)??null;
}
export function canRegionalStoryInteract(r,interactionId){
 assertRegionalData(r);const f=fixture(interactionId);if(r.regionalStory.records.length>=1024||!f||r.mode!=='on-foot'||r.pocket.phase==='inside'||r.playerResources.hp<=0||isCombatActive(r.combat)||r.travel.avatar.objectId!==f.objectId||!inRange(r.bodies.avatar.positionBits,f))return false;
 const encounter=activeJourneyEncounter(r);if(journeyInScope(r)&&(['active','retreating'].includes(encounter.phase)||encounter.opponent.clipUpdates!==-1))return false;
 if(f.requiresRelease&&r.storyRelease.phase!=='released')return false;
 if(f.machine&&r.regionalStory.mechanisms[f.machine]!==f.from)return false;
 if(f.requiresMachine&&r.regionalStory.mechanisms[f.requiresMachine]!==f.requiresPhase)return false;
 if(f.npcId){const npc=REGIONAL_STORY_NPCS.find(n=>n.id===f.npcId);if(!npc||npc.status!=='present'||npc.objectId!==r.travel.avatar.objectId||!inRange(r.bodies.avatar.positionBits,{anchor:npc.anchor,range:1}))return false;}
 return !f.objectId.startsWith('starter:'+(r.regionalStory.startProfile==='A'?'B':'A'));
}
export function getRegionalStoryInteractions(r){
 assertRegionalData(r);return REGIONAL_STORY_INTERACTIONS.filter(s=>canRegionalStoryInteract(r,s.id)).map(s=>({type:'STORY_INTERACT',payload:{interactionId:s.id},label:s.label,sceneId:s.sceneId,objectId:s.objectId,anchor:copy(s.anchor),kind:s.kind}));
}
export function getRegionalStoryContent(r,interactionId=null){
 assertRegionalData(r);const record=interactionId===null?r.regionalStory.records.at(-1):null;
 if(record)return {...copy(record),label:fixture(record.interactionId).label,lines:regionalStoryLines(record.interactionId,record.variant)};
 if(interactionId===null)return null;
 need(canRegionalStoryInteract(r,interactionId),'REGIONAL_SCENE_UNAVAILABLE');const f=fixture(interactionId),variant=variantFor(f,r.regionalStory.records,r.regionalStory.facts,r.regionalStory.mechanisms,r.bodies.avatar.id,r.storyRelease.phase==='released',r.storyRelease.steps[2]?.actorID);
 return {interactionId,sceneId:f.sceneId,label:f.label,variant,lines:regionalStoryLines(interactionId,variant)};
}
export function advanceRegionalStory(r,cause){
 assertRegionalData(cause);strict(cause,['interactionId','actionID','sequence','actorID'],'REGIONAL_SCENE_CAUSE');const {interactionId,actionID,sequence,actorID}=cause;
 assertRegionalStoryState(r);need(actorID===r.bodies.avatar.id,'REGIONAL_SCENE_ACTOR');need(canRegionalStoryInteract(r,interactionId),'REGIONAL_SCENE_UNAVAILABLE');
 const f=fixture(interactionId),record={interactionId,sceneId:f.sceneId,variant:variantFor(f,r.regionalStory.records,r.regionalStory.facts,r.regionalStory.mechanisms,actorID,r.storyRelease.phase==='released',r.storyRelease.steps[2]?.actorID),actionID,sequence,actorID,objectId:r.travel.avatar.objectId,positionBits:copy(r.bodies.avatar.positionBits)};
 const state=applyRecord(r.regionalStory,record);assertRegionalStoryState({...r,regionalStory:state});return {state,record,content:{...copy(record),label:f.label,lines:regionalStoryLines(interactionId,record.variant)}};
}
export function summarizeRegionalStory(r,actorID){
 assertRegionalStoryState(r);actorID??=r.bodies.avatar.id;need(actors.includes(actorID),'REGIONAL_UNKNOWN_ACTOR');const s=r.regionalStory,known=copy(s.facts.find(a=>a.actorID===actorID).known);
 const has=id=>known.some(f=>f.factID===id),worldReleased=r.storyRelease.phase==='released';
 return {schema:'experimental-regional-story-summary.v1',startProfile:s.startProfile,actorID,knownFacts:known,mechanisms:copy(s.mechanisms),worldGateReleased:worldReleased,storyPerformer:r.storyRelease.steps[2]?.actorID??null,
  firstDeparture:copy(s.firstDeparture),sceneAcknowledgments:s.records.filter(v=>v.actorID===actorID).length,lastScene:s.records.filter(v=>v.actorID===actorID).at(-1)??null,
  missions:[{id:'optional-local-mechanism',status:s.startProfile==='A'?(s.mechanisms.sluice==='restored'?'complete':'optional'):(s.mechanisms.intake==='proven'?'complete':'optional')},
   {id:'open-mill-road',status:worldReleased?'world-complete':has('pump-return-instruction')?'instruction-learned':'not-learned'},
   {id:'ask-about-return-line',status:has('measure-gate-lead')?'lead-learned':'not-learned'}],scope:copy(REGIONAL_STORY_SCOPE)};
}

// Explicit own-local room rectangles, matching the new map binding. These
// candidate checks are independent from render transforms. Full source session
// also applies its retained per-object polygon and contact validators.
export const REGIONAL_ROOM_BOUNDS=Object.freeze(Object.fromEntries(Object.entries(STARTER_ROOM_CONTRACTS).map(([id,c])=>[id,[c.bounds.minU-c.avatarOffset[0],c.bounds.minV-c.avatarOffset[1],c.bounds.maxU-c.avatarOffset[0],c.bounds.maxV-c.avatarOffset[1]]])));
export const REGIONAL_BIKE_ROOMS=Object.freeze(Object.values(STARTER_ROOM_CONTRACTS).filter(c=>c.access.bike).map(c=>c.objectId));
export function assertRegionalPlacements(r){
 assertRegionalData(r);
 for(const role of ['avatar','bike']){
  const id=r.travel[role].objectId,b=decodeLocalBody(r.bodies[role]),bounds=REGIONAL_ROOM_BOUNDS[id];
  if(bounds){need(role==='avatar'||REGIONAL_BIKE_ROOMS.includes(id),'REGIONAL_BIKE_CITY');const p={u:b.position.u+(role==='bike'?100:0),v:b.position.v+(role==='bike'?80:0)},f=b.footprint;
   need(p.u+f.minU>=bounds[0]&&p.v+f.minV>=bounds[1]&&p.u+f.maxU<=bounds[2]&&p.v+f.maxV<=bounds[3],'REGIONAL_ROOM_PLACEMENT');
   if(!REGIONAL_BIKE_ROOMS.includes(id))need(r.mode==='on-foot','REGIONAL_CITY_ON_FOOT');
  }
  if(['edge:G1R','node:J1','starter:K10','starter:K0'].includes(id))need(r.storyRelease.phase==='released'&&same(r.storyEvidence,['E1']),'REGIONAL_UNEARNED_GATE');
 }
 return r;
}
export function assertRegionalStoryPresentationState(state,fixtureRole='hollow'){
 assertRegionalData(state);
 const r=state?.rules,id=v=>typeof v==='string'&&v.length>0&&v.length<=256,unit=(v,c)=>need(Number.isSafeInteger(v)&&v>=0,c);
 need(id(state?.matchId)&&Number.isSafeInteger(state.revision)&&state.revision>=0&&state.logicalTime===state.revision&&(state.revision===0?state.lastActionId===null:id(state.lastActionId)),'BIKE_POCKET_PRESENTATION_ENVELOPE');
 need(r?.schema===REGIONAL_STORY_RULE_SCHEMA&&state.phase===REGIONAL_STORY_PHASE&&state.lifecycle==='ACTIVE'&&id(r.bindingHash),'BIKE_POCKET_PRESENTATION_PROFILE');
 strict(r,['schema','bindingHash','bodies','travel','mode','resource','parkedAnchor','episodeSerial','activeEpisode','packetLedger','storyProgressionUnits','combat','encounter','pocketEncounter','playerResources','pocket','coreTasks','storyRelease','storyEvidence','regionalStory'],'BIKE_POCKET_RULES');
 strict(r.bodies,['avatar','bike'],'BIKE_POCKET_BODIES');strict(r.travel,['avatar','bike'],'BIKE_POCKET_TRAVEL');need(['riding','on-foot'].includes(r.mode),'BIKE_POCKET_MODE');
 const bodies={},identities={avatar:['recovery-avatar','recovery-avatar-own-plane','UNSELECTED-recovery-avatar-eighth'],bike:['recovery-own-bike','recovery-bike-own-plane','UNSELECTED-recovery-own-bike-eighth']};
 for(const role of ['avatar','bike']){const b=bodies[role]=decodeLocalBody(r.bodies[role]);need(['id','universeId','numericProfileId'].every((k,i)=>b[k]===identities[role][i])&&same(b.footprint,{minU:-.5,minV:-.5,maxU:.5,maxV:.5}),'BIKE_POCKET_BODY_IDENTITY');strict(r.travel[role],['objectId','storyEvidence'],'BIKE_POCKET_TRAVEL');const allowed=role==='avatar'?['node:J0','edge:C10',...COMBAT_OBJECT_IDS,'edge:G1R','node:J1',BIKE_POCKET_OBJECT_ID,...Object.keys(REGIONAL_ROOM_BOUNDS)]:['node:J0','edge:C10','edge:G1R','node:J1',...REGIONAL_BIKE_ROOMS];need(allowed.includes(r.travel[role].objectId)&&same(r.travel[role].storyEvidence,[]),'BIKE_POCKET_TRAVEL');}
 assertCombatState(r.combat);const e=activeJourneyEncounter(r),inside=r.pocket.phase==='inside';
 need((r.travel.avatar.objectId===BIKE_POCKET_OBJECT_ID)===inside,'BIKE_POCKET_MEMBERSHIP');
 if(isCombatActive(r.combat))need(r.mode==='on-foot'&&(inside||COMBAT_OBJECT_IDS.includes(r.travel.avatar.objectId)),'BIKE_POCKET_COMBAT_SCOPE');
 for(const encounter of [r.encounter,...(r.pocketEncounter?[r.pocketEncounter]:[])])if(encounter.defense.held)need(encounter===e&&journeyInScope(r)&&!isCombatActive(r.combat),'BIKE_POCKET_GUARD_SCOPE');
 if(inside){const origin=bitsToVector(r.pocket.entry.originBits),a=bodies.avatar,f=a.footprint,b=BIKE_POCKET_FIXTURE.bounds;need(a.position.u-origin.u+f.minU>=b.minU&&a.position.u-origin.u+f.maxU<=b.maxU&&a.position.v-origin.v+f.minV>=b.minV&&a.position.v-origin.v+f.maxV<=b.maxV,'BIKE_POCKET_FOOTPRINT');}
 strict(r.resource,['units','capacityUnits'],'BIKE_POCKET_BIKE_RESOURCE');unit(r.resource.units,'BIKE_POCKET_BIKE_RESOURCE');need(Number.isSafeInteger(r.resource.capacityUnits)&&r.resource.capacityUnits>0&&r.resource.units<=r.resource.capacityUnits,'BIKE_POCKET_BIKE_RESOURCE');unit(r.episodeSerial,'BIKE_POCKET_RECOVERY');unit(r.storyProgressionUnits,'BIKE_POCKET_RECOVERY');
 need(Array.isArray(r.packetLedger),'BIKE_POCKET_PACKETS');let consumed=0,carried=0;
 for(let i=0;i<r.packetLedger.length;i++){const p=r.packetLedger[i],ordinal=i+1;strict(p,['id','episodeId','ordinal','targetBikeId','sourceId','restoreUnits','status'],'BIKE_POCKET_PACKET');need(p.id==='recovery-packet-'+ordinal&&p.episodeId==='recovery-episode-'+ordinal&&p.ordinal===ordinal&&p.targetBikeId===bodies.bike.id&&[REGIONAL_RECOVERY_SOURCES.J0.id,REGIONAL_RECOVERY_SOURCES[r.regionalStory.startProfile]?.id].includes(p.sourceId)&&Number.isSafeInteger(p.restoreUnits)&&p.restoreUnits>0&&p.restoreUnits<=r.resource.capacityUnits,'BIKE_POCKET_PACKET');if(p.status==='consumed'){need(carried===0,'BIKE_POCKET_PACKET_ORDER');consumed++;}else{need(p.status==='carried','BIKE_POCKET_PACKET_STATUS');carried++;}}
 need(consumed===r.storyProgressionUnits&&carried<=1,'BIKE_POCKET_RECOVERY');if(r.activeEpisode!==null){const a=r.activeEpisode;strict(a,['id','ordinal','targetBikeId','status','packetId'],'BIKE_POCKET_EPISODE');need(a.ordinal===r.episodeSerial&&a.id==='recovery-episode-'+r.episodeSerial&&a.targetBikeId===bodies.bike.id&&r.episodeSerial===consumed+1&&r.resource.units===0,'BIKE_POCKET_EPISODE');need(a.status==='needs-packet'?(a.packetId===null&&carried===0&&r.packetLedger.length===consumed):(a.status==='carrying'&&a.packetId==='recovery-packet-'+a.ordinal&&carried===1&&r.packetLedger.length===r.episodeSerial),'BIKE_POCKET_EPISODE_PACKET');}else need(r.episodeSerial===consumed&&carried===0&&r.resource.units>0,'BIKE_POCKET_EPISODE');
 if(r.mode==='on-foot'||r.activeEpisode!==null)need(same(r.parkedAnchor,{body:r.bodies.bike,travel:r.travel.bike}),'BIKE_POCKET_PARKED_ANCHOR');else need(r.parkedAnchor===null,'BIKE_POCKET_PARKED_ANCHOR');
 if(r.mode==='riding')need(r.travel.avatar.objectId===r.travel.bike.objectId&&bodies.avatar.position.u-bodies.bike.position.u===100&&bodies.avatar.position.v-bodies.bike.position.v===80,'BIKE_POCKET_DOCKING');
 assertRegionalPlacements(r);assertRegionalStoryState(r,{logicalTime:state.logicalTime,lastActionId:state.lastActionId});
 return assertBikePocketProgression(r,storyReleaseCatalog(fixtureRole),{logicalTime:state.logicalTime,lastActionId:state.lastActionId});
}
