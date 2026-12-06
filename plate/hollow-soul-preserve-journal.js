import {digest} from './hollow-soul-opening-import.js';
import {checkpoint} from './hollow-soul-preserve-campaign-checkpoint.js';
import {charts,contacts} from './hollow-soul-preserve-campaign-map.js';
import {scenes} from './hollow-soul-preserve-campaign-scenes.js';
import {openPreserveCheckpoint} from './hollow-soul-preserve-campaign.js';

const seedRevision=3814;
const historicalBinding='sha256:7c9ff9bd908146d7d45b5f4f15e17478ce5262588dad68ff1792dc52b75fbda1';
const allContacts=new Set([...charts.keys()].flatMap(id=>contacts(id).map(exit=>exit.id)));
const courier=['take-address','deliver-address','confirm-address'];
function incompatible(){
  throw Object.assign(Error('This Quiet Station journal includes a chapter outside the MAX Preserve continuation. Open edition to continue its original history.'),{cabinetMessage:true});
}
function fp(bits){
  if(!Number.isInteger(bits) || bits<0 || bits>0xffffffff)incompatible();
  const wire=new DataView(new ArrayBuffer(4));wire.setUint32(0,bits);
  const n=wire.getFloat32(0);if(!Number.isFinite(n))incompatible();return n;
}
function supported(request){
  if(request.actorID!=='recovery-avatar')return false;
  switch(request.type){
    case 'NAVIGATION_UPDATE':return !request.payload.attack && !request.payload.defend;
    case 'HANDOFF_CONTACT':return allContacts.has(request.payload.contactId);
    case 'CAMPAIGN_INTERACT':return Object.hasOwn(scenes,request.payload.interactionId);
    case 'MOUNT':case 'DISMOUNT':case 'COLLECT_PACKET':case 'RESTORE_BIKE':
    case 'INSPECT_TRANSFER_EQUIPMENT':case 'INSPECT_TRANSFER_RECEIVER':return true;
    default:return false;
  }
}
function journalRows(r,requests){
  const rows=[];
  const actor=r.bodies.avatar.id;
  function add(id,receipt,placement){
    const scene=scenes[id],request=requests[receipt.sequence-1];
    if(!scene || request?.requestId!==receipt.actionID || request.actorID!==actor)incompatible();
    rows.push({id,interactionId:scene.interactionId??id,actionID:receipt.actionID,actorID:actor,
      sequence:receipt.sequence,revision:receipt.sequence,objectId:placement?.objectId??scene.anchor[0],
      x:placement?fp(placement.positionBits.u):scene.anchor[1],y:placement?fp(placement.positionBits.v):scene.anchor[2],
      label:scene.label,lines:scene.lines});
  }
  const places=new Map(r.campaign.records.map(row=>[row.actionID,row]));
  for(const receipt of r.campaign.dialogueReceipts){
    if(receipt.actorID!==actor || !Object.hasOwn(scenes,receipt.interactionId))continue;
    const choice=courier.find(id=>receipt.actionID==='second-knock-'+id+'-'+receipt.sequence);
    if(choice && scenes[choice].interactionId!==receipt.interactionId)incompatible();
    add(choice??receipt.interactionId,receipt,places.get(receipt.actionID));
  }
  for(const row of r.transferPreparation.records)if(row.actorID===actor)add(row.type,row,row);
  return rows.sort((a,b)=>a.sequence-b.sequence);
}
async function restore(request){
  let source;
  try{source=await request('quiet-station/preserve-journal');}
  catch(error){
    if(error.status===404)throw Object.assign(Error('This seat has no original Quiet Station journal.'),{cabinetMessage:true});
    throw error;
  }
  const {replay,acceptedState,revision}=source,{party,rules:r}=acceptedState;
  if(source.schema!=='max.quiet-station-journal.v1' || source.edition!=='quiet-station' ||
    source.sourceSha256!==checkpoint.sourceSha256 || revision<seedRevision || acceptedState.revision!==revision ||
    replay.journal.length!==revision || !replay.journal.slice(seedRevision).every(supported))incompatible();
  // The unchanged r3814 seed uses the older binding. Every subsequent save
  // has the digest of the current restored party, as checked by its launcher.
  const validationParty=revision===seedRevision?{...party,world:{...party.world,bindingHash:historicalBinding}}:party;
  const {replayHash,...history}=replay;
  const [head,archive]=await Promise.all([digest(validationParty),digest(history)]);
  if(head!==replay.stateHash || archive!==replayHash)incompatible();
  const avatar=r.bodies.avatar,vehicle=r.bodies.bike,room=r.travel.avatar.objectId,park=r.travel.bike.objectId;
  if(party.activeActorID!==avatar.id || avatar.id!=='recovery-avatar' || vehicle.id!=='recovery-own-bike' ||
    !charts.has(room) || !charts.has(park) || !['riding','on-foot'].includes(r.mode) || r.pocket.phase==='inside' ||
    !r.finalRelease.record || r.laneTrial.activeAttemptId || r.playerResources.hp<=0 ||
    r.transferPreparation.phase!=='regulator' || r.transferPreparation.ownerID || r.transferPreparation.carrierID ||
    r.transferPreparation.isolated)incompatible();
  const mounted=r.mode==='riding',actorFacing=fp(mounted?r.bikeNavigation.yawBits:r.combat.yawBits);
  const actors={
    [avatar.id]:{id:avatar.id,name:'Hollow',component:'walk',plateId:room,
      x:fp(avatar.positionBits.u),y:fp(avatar.positionBits.v),facing:actorFacing,hp:r.playerResources.hp},
    [vehicle.id]:{id:vehicle.id,component:'ride',plateId:park,x:fp(vehicle.positionBits.u)+100,y:fp(vehicle.positionBits.v)+80,
      facing:fp(r.bikeNavigation.yawBits),units:r.resource.units,capacity:r.resource.capacityUnits}
  };
  if(mounted && (room!==park || actors[avatar.id].x!==actors[vehicle.id].x || actors[avatar.id].y!==actors[vehicle.id].y))incompatible();
  const records=journalRows(r,replay.journal);
  const state={privateJournal:true,revision,sourceRevision:revision,sourceSha256:source.sourceSha256,player:avatar.id,
    vehicle:vehicle.id,mount:mounted?vehicle.id:null,actors,records,lastRecord:records.at(-1)?.sequence===revision?records.length-1:null,
    facts:r.campaign.facts,mechanisms:r.campaign.mechanisms,tokens:r.campaign.tokens,ownership:r.coreTasks.story.ownership,
    sourceRelease:r.finalRelease.record,sourceRecords:r.campaign.records,equipment:r.transferPreparation,
    recovery:r.activeEpisode?{bikeId:vehicle.id,status:r.activeEpisode.status==='carrying'?'carried':'needs-packet'}:null};
  return {state,source};
}
export async function importPreserveJournal(connection){
  const request=await connection.bind();
  if(!request.saveScope)throw Object.assign(Error('Reopen the original private seat to continue its journal.'),{cabinetMessage:true});
  return openPreserveCheckpoint({slot:request.saveScope+'/quiet-station',load:()=>restore(request)});
}
