import {canonicalJson} from '../local-world/cards/referee/state/canonical-json.js';
import {openHollowSoulOpening,openingContains,openingActorStart,restoreParty} from './hollow-soul-opening.js';
import {REGIONAL_STORY_INTERACTIONS,regionalStoryLines} from './hollow-soul-opening-scenes.js';
import {freshYard,yardJournalRecords} from './hollow-soul-yard.js';

const binding='sha256:e4d478f7f96d30107adbaa685293c4c67e0c0dab8405640ec6ea18720ed6a686';
const supported=new Set(['MOUNT','DISMOUNT','COLLECT_PACKET','RESTORE_BIKE','INTERRUPT_FEED',
  'STABILIZE_REGULATOR','RELEASE_GATE','NAVIGATION_UPDATE','HANDOFF_CONTACT','STORY_INTERACT']);
const scenes=new Map(REGIONAL_STORY_INTERACTIONS.map(s=>[s.id,s]));
const releaseLabels={INTERRUPT_FEED:'Interrupt the feed',STABILIZE_REGULATOR:'Stabilize the regulator',RELEASE_GATE:'Release the mill gate'};
export async function digest(value){
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonicalJson(value)));
  return 'sha256:'+Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,'0')).join('');
}
function mismatch(){
  throw Object.assign(Error('This journal includes campaign actions beyond the MAX opening. Use Open edition to continue its complete history.'),{cabinetMessage:true});
}
function fp32(bits){
  if(!Number.isInteger(bits)||bits<0||bits>0xffffffff)mismatch();
  const data=new DataView(new ArrayBuffer(4));data.setUint32(0,bits);
  const value=data.getFloat32(0);if(!Number.isFinite(value))mismatch();
  return value;
}
const point=bits=>({x:fp32(bits.u),y:fp32(bits.v)});
function checkActions(actions,party=false){
  for(const action of actions){
    if(party && action.type==='SWITCH_ACTOR')continue;
    if(!supported.has(action.type) || (action.type==='NAVIGATION_UPDATE'&&(action.payload.attack||action.payload.defend)) ||
      (action.type==='STORY_INTERACT'&&!scenes.has(action.payload.interactionId)))mismatch();
  }
}
export function restoreActor(r,revision,origins){
  if(!['A','B'].includes(r.regionalStory.startProfile)||!openingContains(r.travel.avatar.objectId)||!openingContains(r.travel.bike.objectId)||
    !['on-foot','riding'].includes(r.mode) || r.pocket.phase!=='unentered' || r.laneTrial.activeAttemptId!=null)mismatch();
  const restored=openingActorStart(r.regionalStory.startProfile),actor=restored.actors[restored.player],vehicle=restored.actors[restored.vehicle];
  if(actor.id!==r.bodies.avatar.id || vehicle.id!==r.bodies.bike.id)mismatch();
  Object.assign(actor,point(r.bodies.avatar.positionBits),{plateId:r.travel.avatar.objectId,facing:fp32(r.combat.yawBits),
    targetFacing:fp32(r.combat.targetYawBits),hp:r.playerResources.hp});
  const p=point(r.bodies.bike.positionBits);
  Object.assign(vehicle,{x:p.x+origins.bike.offsetU-origins.avatar.offsetU,y:p.y+origins.bike.offsetV-origins.avatar.offsetV,
    plateId:r.travel.bike.objectId,facing:fp32(r.bikeNavigation.yawBits),targetFacing:fp32(r.bikeNavigation.targetYawBits),
    units:r.resource.units,capacity:r.resource.capacityUnits});
  restored.mount=r.mode==='riding'?vehicle.id:null;
  restored.recovery=r.activeEpisode?{bikeId:vehicle.id,status:r.activeEpisode.status==='carrying'?'carried':'needs-packet'}:null;
  restored.departed=Boolean(r.regionalStory.firstDeparture);
  restored.release=r.storyRelease.steps.length;
  restored.releaseOwner=r.storyRelease.steps[2]?.actorID;
  restored.facts=[...r.regionalStory.facts.find(f=>f.actorID===actor.id).known.map(f=>f.factID),...r.storyEvidence];
  restored.mechanisms=structuredClone(r.regionalStory.mechanisms);
  restored.kilnreach={arrival:r.imperialStory.arrival,parking:r.imperialStory.parking};
  const record=(value,id,label,lines)=>({id,label,lines,actor:value.actorID,plateId:value.objectId,
    ...point(value.positionBits),revision:value.sequence,sourceActionId:value.actionID});
  restored.records=[
    ...r.regionalStory.records.map(row=>record(row,row.interactionId,scenes.get(row.interactionId).label,
      regionalStoryLines(row.interactionId,row.variant))),
    ...r.storyRelease.steps.map(row=>record(row,row.type,releaseLabels[row.type],[{speaker:'ACTION',text:releaseLabels[row.type]+'.'}]))
  ].sort((a,b)=>a.revision-b.revision);
  restored.revision=revision;
  restored.sourceRevision=revision;
  return restored;
}

async function readSingle(request,edition){
  const path='v47/'+edition+'/api/';
  for(let attempt=0;attempt<2;attempt++){
    const [snapshot,replay]=await Promise.all([request(path+'state'),request(path+'replay')]);
    const {replayHash,...history}=replay;
    if(snapshot.schema!=='experimental-long-route-play.v1'||!Array.isArray(replay.actions)||
      replay.actions.length!==snapshot.state.revision)continue;
    const [head,archive]=await Promise.all([digest(snapshot.state),digest(history)]);
    if(head!==replay.stateHash || archive!==replayHash)continue;
    if(replay.schema!=='experimental-object-local-long-route-replay.v1'||replay.bindingHash!==binding||
      snapshot.state.rules.regionalStory.startProfile!=='A')mismatch();
    checkActions(replay.actions.map(row=>row.action));
    return {state:restoreActor(snapshot.state.rules,snapshot.state.revision,snapshot.renderBindings.bodies),
      source:{edition,replay,acceptedState:snapshot.state}};
  }
  throw Object.assign(Error('The saved journal changed during import. Reopen it to use its latest revision.'),{cabinetMessage:true});
}

const partyBindings={
  tinwater:'76e74a30ccc72b6a531db5174087876f4471c4e5d03e27c90028f73c39986b61',
  'mill-verge':'21b44f89eff1dfcd2017bb69e3ceb7bed42266592509fa18d5f330d35ce9c2d0'
};
async function readParty(request,edition){
  let packet;
  try{packet=await request('party/'+edition+'/opening-journal');}
  catch(error){
    if(error.status===404)throw Object.assign(Error('This seat has no original journal for this edition.'),{cabinetMessage:true});
    throw error;
  }
  const {revision,source,party}=packet,{replayHash,...history}=source.replay;
  if(packet.edition!==edition || history.schema!=='reconstructed-party-private-pocket-replay.r1' || history.journal.length!==revision ||
    source.sourceBinding!==partyBindings[edition] ||
    history.stateHash!==await digest(party) || replayHash!==await digest(history))mismatch();
  checkActions(history.journal,true);
  const origins={avatar:{offsetU:0,offsetV:0},bike:{offsetU:100,offsetV:80}};
  const actors=Object.fromEntries(Object.entries(party.actors).map(([id,actor])=>
    [id,restoreActor({...party.world,...actor},revision,origins)]));
  const other=Object.keys(actors).find(id=>id!==party.activeActorID);
  const yard=edition==='tinwater'?packet.yard??freshYard():null;
  const state=restoreParty(actors[party.activeActorID],actors[other],party.markers,yard);
  if(yard)state.records.push(...yardJournalRecords(yard));
  state.records.sort((a,b)=>a.revision-b.revision);
  return {state,source:packet};
}

// Copy the authenticated original on first use. Once started, a MAX fork
// continues at its own head when the original seat plays further elsewhere.
export async function importOpeningJournal(edition,connection){
  const party=Object.hasOwn(partyBindings,edition);
  if(!party && !['crosswell','waterline'].includes(edition))throw Error('Unknown journal.');
  const request=await connection.bind();
  if(!request.saveScope)throw Object.assign(Error('Reopen the original private seat to continue its journal.'),{cabinetMessage:true});
  return openHollowSoulOpening(party?'B':'A',{slot:request.saveScope+'/'+edition,
    load:()=>party?readParty(request,edition):readSingle(request,edition)});
}
