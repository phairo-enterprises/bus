import {fetchGuestJournal} from './hollow-soul-session.js';
import {openHollowSoulOpening} from './hollow-soul-opening.js';
import {digest,restoreActor} from './hollow-soul-opening-import.js';
import {kilnreachRooms,kilnreachDoors,packingMarks,packingTopics} from './hollow-soul-kilnreach.js';

const openingRevision=1250;
const openingJournal='sha256:0bc53b25def1651448462a407043cff339965bfb9c6c333dddef0f7a02b100d2';
const sourceHash='sha256:8b5d0447f7152a97641b5202d3255131cb0714a790a6f5d8ba858cef71a3b350';
const boardOrBrin=new Set(['READ_KILNREACH_BOARD','ASK_BRIN']);
const origins={avatar:{offsetU:0,offsetV:0},bike:{offsetU:100,offsetV:80}};
function incompatible(){
  throw Object.assign(Error('This guest journal continues beyond the Kilnreach forecourt and White Road chapter. Open guest journal to resume it.'),{cabinetMessage:true});
}
function supported(request){
  if(request.actorID!=='recovery-avatar')return false;
  switch(request.type){
    case 'NAVIGATION_UPDATE':return !request.payload.attack && !request.payload.defend;
    case 'STORY_INTERACT':return boardOrBrin.has(request.payload.interactionId);
    case 'HANDOFF_CONTACT':return kilnreachDoors.has(request.payload.contactId);
    case 'MOUNT':case 'DISMOUNT':case 'COLLECT_PACKET':case 'RESTORE_BIKE':return true;
    default:return false;
  }
}
function importSpoken(state,archive){
  const owner=state.player;
  // The legacy host stores the first packing-yard exchange alongside the
  // ordinary Brin receipt, and stores optional examinations as read-only inputs.
  for(const reply of archive.replies){
    const row=state.records.find(r=>r.id==='ASK_BRIN' && r.actor===owner && r.revision===reply.revision);
    if(row && reply.exchange?.label==='The price at the kiln' && Array.isArray(reply.exchange.lines)){
      row.label=reply.exchange.label;row.lines=reply.exchange.lines;
    }
  }
  for(const input of archive.inputs){
    const mark=packingMarks.find(m=>m.id===input.action);
    if(!mark)continue;
    state.records.push({id:mark.id,label:mark.label,actor:owner,plateId:'starter:K0',revision:input.expected,
      sourceRequestId:input.request_id,lines:packingTopics[mark.id]});
  }
  state.records.sort((a,b)=>a.revision-b.revision);
}
async function restore(archive){
  const {edition,revision,acceptedState,view,replay,inputs,replies}=archive;
  if(edition!=='kilnreach-forecourt-r1250' || replay.schema!=='reconstructed-party-private-pocket-replay.r1' ||
    replay.sourceHash!==sourceHash || revision<openingRevision || !Array.isArray(replay.journal) ||
    replay.journal.length!==revision || acceptedState.revision!==revision || view.revision!==revision ||
    view.journalHead!==replay.stateHash || view.replayHash!==replay.replayHash || !Array.isArray(inputs) ||
    !Array.isArray(replies) || !replay.journal.slice(openingRevision).every(supported))incompatible();
  const {replayHash,...history}=replay;
  const [opening,partyHash,historyHash]=await Promise.all([digest(replay.journal.slice(0,openingRevision)),
    digest(acceptedState.party),digest(history)]);
  if(opening!==openingJournal || partyHash!==replay.stateHash || historyHash!==replayHash)incompatible();
  const {rules:r,party}=acceptedState;
  if(party.activeActorID!=='recovery-avatar' || party.switches.length || r.finalRelease.record ||
    !kilnreachRooms.includes(r.travel.avatar.objectId) || !kilnreachRooms.includes(r.travel.bike.objectId) ||
    r.imperialStory.records.length || r.imperialStory.request || r.imperialStory.admission || r.imperialStory.clue ||
    r.regionalStory.startProfile!=='A' || r.storyRelease.phase!=='released' || !r.storyEvidence.includes('E1'))incompatible();
  const state=restoreActor(r,revision,origins);
  const actor=state.actors[state.player],bike=state.actors[state.vehicle];
  if(actor.x!==view.avatar.x || actor.y!==view.avatar.y || actor.plateId!==view.room ||
    state.player!==view.actorId || bike.plateId!==view.bike.room || bike.x!==view.bike.x+100 ||
    bike.y!==view.bike.y+80 || bike.units!==view.resourceUnits)incompatible();
  state.guestKilnreach={knowledge:structuredClone(r.regionalStory.facts.find(f=>f.actorID===state.player).known),
    ownership:structuredClone(r.coreTasks.story.ownership)};
  state.kilnreach={arrival:r.imperialStory.arrival,parking:r.imperialStory.parking};
  importSpoken(state,archive);
  return {state,source:archive};
}
export async function importKilnreachJournal(){
  const archive=await (await fetchGuestJournal()).json();
  if(archive.schema!=='max.kilnreach-journal.v1' || !/^[a-f0-9]{64}$/.test(archive.scope))incompatible();
  return openHollowSoulOpening('A',{slot:'kilnreach/'+archive.scope,load:()=>restore(archive)});
}
