import {createPlateCampaign} from './plate-campaign.js';
import {face,idle,canMove,moved} from './hollow-soul-travel.js';
import {checkpoint} from './hollow-soul-preserve-campaign-checkpoint.js';
import {charts,contacts,dryReturn,waterlineRoad,stationReturn,stationDoors} from './hollow-soul-preserve-campaign-map.js';
import {scenes} from './hollow-soul-preserve-campaign-scenes.js';

const verify='VERIFY_PRESERVE_CIRCUIT',release='COMMIT_PRESERVE',receiver='INSPECT_TRANSFER_RECEIVER';
const home='COMPLETE_PROVISIONAL_ROUTE',observe='OBSERVE_TOVAN_ON_DUTY',report='REPORT_TOVAN_ON_DUTY';
const milestone='UNSELECTED-final-preserve';
const grantFact={[home]:'PROVISIONAL_ROUTE_COMPLETE',[observe]:'SAW_TOVAN_ON_DUTY',[report]:'REPORTED_TOVAN_ON_DUTY'};
const feeds=[
  ['ISOLATE_TEST_FLOOR','TEST_FLOOR_ISOLATED','test-floor-feed'],
  ['ISOLATE_PUBLIC_FEED','PUBLIC_FEED_ISOLATED','public-feed'],
  ['SECURE_SHELTER_RETURN','SHELTER_FEED_ISOLATED','shelter-feed']
];
const road=[...dryReturn,...waterlineRoad.slice(1)];
const interior=new Set(dryReturn.slice(0,4));
const traveler=s=>s.actors[s.player];
const bike=s=>s.actors[s.vehicle];
const hasReceipt=(s,id)=>s.records.some(row=>row.actorID===s.player && row.id===id);
const hasFact=(s,fact)=>s.facts.some(row=>row.actorID===s.player && row.fact===fact);
const ownsRelease=s=>s.ownership.some(row=>row.actorID===s.player && row.milestoneID===milestone);
const at=(actor,anchor)=>actor.plateId===anchor[0] && actor.x===anchor[1] && actor.y===anchor[2];

function start(){
  const source=structuredClone(checkpoint),{avatar,bike:vehicle}=source.actors;
  // The donor bike's own (u,v) plane is displaced by (+100,+80) in
  // avatar coordinates. MAX stores both bodies in the same physical chart.
  return {revision:source.revision,sourceRevision:source.revision,sourceSha256:source.sourceSha256,
    player:avatar.id,vehicle:vehicle.id,mount:null,records:[],lastRecord:null,facts:[],
    mechanisms:source.mechanisms,tokens:source.tokens,ownership:source.ownership,
    equipment:{phase:'regulator',ownerID:null,carrierID:null,isolated:false,records:[]},
    sourceRelease:source.release,sourceRecords:source.records,
    actors:{[avatar.id]:{id:avatar.id,name:'Hollow',component:'walk',plateId:avatar.objectId,
      x:avatar.u,y:avatar.v,facing:avatar.heading},
    [vehicle.id]:{id:vehicle.id,component:'ride',plateId:vehicle.objectId,
      x:vehicle.u+100,y:vehicle.v+80,facing:vehicle.heading,units:vehicle.units,capacity:vehicle.capacity}}};
}
function canCross(s,exit){
  if(stationDoors.has(exit.id))return s.privateJournal===true && !s.mount && s.tokens.includes('DRY_EXIT_OPEN');
  if(s.mount && !bike(s).units)return false;
  if(s.mount && interior.has(exit.to))return false;
  if(!s.sourceRelease || !s.tokens.includes('RESERVOIR_APPROACH_OPEN'))return false;
  if(interior.has(exit.to) || interior.has(traveler(s).plateId))return s.tokens.includes('DRY_EXIT_OPEN');
  return true;
}
function ready(s,id){
  if(hasReceipt(s,id))return false;
  switch(id){
    case verify:return feeds.every(([action,token,key])=>s.mechanisms[key]==='isolated' && s.tokens.includes(token) &&
      s.sourceRecords.some(row=>row.interactionId===action && row.actorID===s.player));
    case release:return s.tokens.includes('PRESERVE_VERIFIED') && !ownsRelease(s);
    case home:return ownsRelease(s) && !hasFact(s,grantFact[home]);
    case observe:return ownsRelease(s) && hasFact(s,grantFact[home]) && !hasFact(s,grantFact[observe]) && !hasReceipt(s,'take-address');
    case report:return hasFact(s,grantFact[observe]) && !hasFact(s,grantFact[report]) && !hasReceipt(s,'take-address');
    case 'take-address':return ownsRelease(s) && hasReceipt(s,receiver);
    case 'deliver-address':return hasReceipt(s,'take-address');
    case 'confirm-address':return hasReceipt(s,'deliver-address');
    default:return true;
  }
}
function offers(s){
  const actor=traveler(s),vehicle=bike(s);
  if(s.mount)return [{id:'DISMOUNT',label:'Park and dismount'}];
  const offered=Object.entries(scenes).filter(([id,scene])=>at(actor,scene.anchor) && ready(s,id))
    .map(([id,scene])=>({id,label:scene.label}));
  const docked=at(actor,[vehicle.plateId,vehicle.x,vehicle.y]);
  if(docked && vehicle.units>0)offered.push({id:'MOUNT',label:'Mount your hover bike'});
  if(s.recovery?.status==='needs-packet' && at(actor,scenes[observe].anchor))
    offered.push({id:'COLLECT_PACKET',label:'Collect a recovery packet for your bike'});
  if(docked && s.recovery?.status==='carried')offered.push({id:'RESTORE_BIKE',label:'Restore your bike with the recovery packet'});
  return offered;
}
function perform(s,{id}){
  const vehicle=bike(s);
  switch(id){
    case 'MOUNT':s.mount=vehicle.id;return;
    case 'DISMOUNT':s.mount=null;return;
    case 'COLLECT_PACKET':s.recovery.status='carried';return;
    case 'RESTORE_BIKE':vehicle.units=vehicle.capacity;s.recovery=null;return;
  }
  const scene=scenes[id],interactionId=scene.interactionId??id,actor=traveler(s),sequence=s.revision+1;
  const actionID=scene.interactionId?'second-knock-'+id+'-'+sequence:'player-'+sequence;
  const cause=id==='confirm-address'?'deliver-address':id==='deliver-address'?'take-address':
    id===report?observe:id===release?verify:null;
  const source=cause && s.records.find(row=>row.id===cause && row.actorID===s.player);
  const entry={id,interactionId,actionID,actorID:s.player,sequence,objectId:actor.plateId,
    x:actor.x,y:actor.y,label:scene.label,lines:scene.lines,revision:sequence,...(source?{priorActionID:source.actionID}:{})};
  s.records.push(entry);
  s.lastRecord=s.records.length-1;
  if(id==='INSPECT_TRANSFER_EQUIPMENT' || id===receiver){
    const equipment=s.equipment??={phase:'regulator',ownerID:null,carrierID:null,isolated:false,records:[]};
    const bytes=new DataView(new ArrayBuffer(8));bytes.setFloat32(0,actor.x);bytes.setFloat32(4,actor.y);
    equipment.records.push({type:id,actorID:s.player,objectId:actor.plateId,positionBits:{u:bytes.getUint32(0),v:bytes.getUint32(4)},
      ordinal:equipment.records.length+1,actionID,sequence});
  }
  if(id===verify){
    s.tokens.push('PRESERVE_VERIFIED');
    s.mechanisms['preserve-circuit']='verified';
  }
  if(id===release){
    s.tokens.push('FINAL_PRESERVE_COMMITTED','DRY_EXIT_OPEN');
    s.mechanisms['preserve-circuit']='holding';
    s.ownership.push({milestoneID:milestone,actorID:s.player,eventID:'campaign-occurrence:'+actionID,sequence,soulRole:'hollow'});
  }
  const fact=grantFact[interactionId];
  if(fact && !hasFact(s,fact))s.facts.push({fact,actorID:s.player,actionID});
}

function nextScene(s){
  if(!s.tokens.includes('PRESERVE_VERIFIED'))return verify;
  if(!ownsRelease(s))return release;
  if(!hasFact(s,grantFact[home]))return home;
  if(hasReceipt(s,'take-address')){
    if(!hasReceipt(s,'deliver-address'))return 'deliver-address';
    return hasReceipt(s,'confirm-address')?null:'confirm-address';
  }
  if(!hasFact(s,grantFact[observe]))return observe;
  return hasFact(s,grantFact[report])?null:report;
}
function center(exit){
  const n=exit.region.length;
  return {x:exit.region.reduce((v,p)=>v+p[0],0)/n,y:exit.region.reduce((v,p)=>v+p[1],0)/n};
}
function guide(s,room,next){
  if(!next)return 'The Waterline report is in Nell’s hands.';
  const scene=scenes[next],[destination,x,y]=scene.anchor;
  if(room===destination)return (s.mount?'Dismount. ':'')+scene.label+' ('+x+', '+y+').';
  // A private journal can be partway through the older westbound return.
  const path=stationReturn.slice(1,-1).includes(room)?[...stationReturn,...road.slice(road.indexOf('campaign:crane')+1)]:road;
  const index=path.indexOf(room),target=path[index+Math.sign(path.indexOf(destination)-index)];
  const door=contacts(room).find(exit=>exit.to===target),point=center(door);
  return 'To '+charts.get(destination).label+' · cross to '+charts.get(target).label+' near ('+point.x+', '+point.y+').';
}
function view(s){
  const actor=traveler(s),vehicle=bike(s),room=charts.get(actor.plateId);
  const next=nextScene(s),landmarks=contacts(room.id).filter(exit=>canCross(s,exit))
    .map(exit=>({id:exit.id,label:'To '+charts.get(exit.to).label,...center(exit)}));
  const seenSites=new Set();
  for(const [id,scene] of Object.entries(scenes)){
    const [plateId,x,y]=scene.anchor,key=x+','+y;
    if(plateId!==room.id || seenSites.has(key) || !ready(s,id))continue;
    seenSites.add(key);
    landmarks.push({id,label:scene.label,x,y});
  }
  const details=['Quiet Station · '+(s.privateJournal?'private journal copied at r':'authored checkpoint r')+s.sourceRevision+' · '+actor.name,
    guide(s,room.id,next),'Position ('+actor.x+', '+actor.y+') · Bike '+vehicle.units+'/'+vehicle.capacity+' at '+charts.get(vehicle.plateId).label+'.'];
  if(room.id==='campaign:dry-exit' && !hasReceipt(s,receiver))details.push('The empty matching receiver is at (330, 220).');
  if(ownsRelease(s))details.push('Preserve release credited to Hollow at r'+s.ownership.find(c=>c.milestoneID===milestone).sequence+'.');
  if(s.records[s.lastRecord]?.interactionId===home)details.push('The public system runs. Preserving service is not proof of freeing Tovan.');
  return {landmarks,editionDetails:details,conversation:s.records[s.lastRecord],bike:{...vehicle,room:vehicle.plateId},
    resourceUnits:vehicle.units,...(!room.vertices?{editionLocalGeometry:true,lightingChart:'preserve',editionPolygon:room.polygon.map(([x,y])=>({x,y}))}:{})};
}

export function openPreserveCheckpoint(imported){
  return createPlateCampaign({id:'hollow-soul/quiet-station-checkpoint-v1',scale:8,radius:.5,ticks:4,
    components:{walk:{id:'walk',name:'On foot',script:[['stride',16]]},ride:{id:'ride',name:'Hover bike',script:[['stride',32]]}},
    chart:id=>charts.get(id),contacts,canCross,start,view,offers,perform,face,idle,canMove,moved,
    interval:s=>s.mount?250:50},'A',imported);
}
