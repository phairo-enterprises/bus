import {createPlateCampaign} from './plate-campaign.js';
import {freshYard,yardScene,yardPlacements,handleYardAction,moveYardLoad} from './hollow-soul-yard.js';
import {face,idle,canMove,moved} from './hollow-soul-travel.js';
import {kilnreachRooms,kilnreachDoors,packingMarks,packingExchange,packingTopics,canSeeYard,kilnreachGuide,noteImperialTravel} from './hollow-soul-kilnreach.js';
import {hollowSoulRooms as sourceRooms,hollowSoulContacts,hollowSoulProfiles} from './hollow-soul-native-geometry.js';
import {hollowSoulRooms as namedRooms} from './hollow-soul-rooms.js';
import {openingRooms,openingContacts,openingFixtures,openingScripts} from './hollow-soul-room-packets.js';
import {hollowSoulCriticalRooms,hollowSoulCriticalContacts} from './hollow-soul-critical-geometry.js';
import {createCriticalWalkExtension,planarPoint,heightAt} from './hollow-soul-critical-walk.js';
import {REGIONAL_STORY_INTERACTIONS,regionalStoryLines} from './hollow-soul-opening-scenes.js';

// Opening profiles and room registrations are shared with the retained v47
// edition. Tinwater's bench and stand use the later two-body repair script.
const pumpIds=['edge:C10','node:R1E','edge:C11','node:R1I','edge:C12','node:R1K',
  'edge:G1X','node:R1X','edge:C14'];
const roadIds=['node:J0','edge:G1R','node:J1'];
const rooms=new Map(),contacts=new Map();
const critical=createCriticalWalkExtension();
for(const id of new Set([...Object.keys(openingRooms),...hollowSoulProfiles.A,...hollowSoulProfiles.B,...pumpIds,...roadIds,...kilnreachRooms])){
  const source=openingRooms[id]??sourceRooms[id];
  const geometry=hollowSoulCriticalRooms[id];
  if(source && geometry && pumpIds.includes(id))rooms.set(id,{...source,heightAt:(x,y)=>heightAt(geometry,x,y)});
  else if(source)rooms.set(id,source);
  else{
    const polygon=geometry.localPolygon.map(point=>planarPoint(geometry,point));
    const xs=polygon.map(p=>p[0]),ys=polygon.map(p=>p[1]);
    rooms.set(id,{id,label:namedRooms.get(id)?.[0]??geometry.role,polygon,landmarks:[],heightAt:(x,y)=>heightAt(geometry,x,y),
      bounds:{minX:Math.min(...xs),maxX:Math.max(...xs),minY:Math.min(...ys),maxY:Math.max(...ys)}});
  }
  contacts.set(id,[]);
}
function bind(contact,regions){
  if(!contact.rooms.every(id=>rooms.has(id)))return;
  for(const [side,id] of contact.rooms.entries()){
    if(!contact.bidirectional && (contact.id.endsWith(':to')?side!==1:side!==0))continue;
    contacts.get(id).push({id:contact.id,to:contact.rooms[1-side],region:regions[side],arrival:regions[1-side],
      requires:contact.requires});
  }
}
const packetContactIds=new Set(openingContacts.map(contact=>contact.id));
for(const contact of openingContacts)bind(contact,contact.regions);
for(const contact of hollowSoulContacts){
  if(!packetContactIds.has(contact.id))bind(contact,contact.regions);
}
for(const contact of hollowSoulCriticalContacts){
  if(packetContactIds.has(contact.id) || !contact.rooms.some(id=>pumpIds.includes(id)) || !contact.rooms.every(id=>rooms.has(id)))continue;
  bind(contact,contact.localRegions.map((poly,i)=>poly.map(p=>planarPoint(hollowSoulCriticalRooms[contact.rooms[i]],p))));
}

const releaseSteps=[openingScripts.INTERRUPT_FEED,openingScripts.STABILIZE_REGULATOR,openingScripts.RELEASE_GATE];
const exterior=new Set(['starter:A2','starter:AW','starter:B2','starter:BW','imperial:W0','imperial:P0',...roadIds]);
const player=state=>state.actors[state.player];
const bike=state=>state.actors[state.vehicle];
const near=(a,b,radius)=>Math.abs(a.x-b.u)<=radius && Math.abs(a.y-b.v)<=radius;
const privateFields=['player','vehicle','profile','mount','recovery','departed','facts','mechanisms','kilnreach'];
const privateState=state=>Object.fromEntries(privateFields.map(key=>[key,state[key]]));
function atPartyMarker(actor,markers){
  return markers.some(m=>m.objectId===actor.plateId && actor.x-.5>=m.minU && actor.x+.5<=m.maxU &&
    actor.y-.5>=m.minV && actor.y+.5<=m.maxV);
}
function switchTarget(state){
  if(!state.party || state.mount || state.recovery || state.yard?.held)return null;
  const other=state.party.parked,party=state.party;
  if(other.mount || other.recovery || ![state.player,other.player].every(id=>
    state.actors[id].hp>0 && atPartyMarker(state.actors[id],party.markers[id])))return null;
  return other.player;
}
function canCross(state,exit){
  if(state.guestKilnreach && !kilnreachDoors.has(exit.id))return false;
  if(state.yard?.held || (state.mount && !bike(state).units))return false;
  if(exit.requires.some(fact=>!state.facts.includes(fact)))return false;
  const other=state.profile==='A'?'B':'A';
  if(exit.to.startsWith('starter:'+other))return false;
  if(state.mount && !exterior.has(exit.to))return false;
  return state.departed || state.mount || exit.to!=='node:J0';
}
function offers(state){
  const actor=player(state),vehicle=bike(state);
  if(state.mount)return [{id:'DISMOUNT',label:'Park and dismount'}];
  const yard=state.yard && actor.plateId==='starter:B0'?yardScene(state.yard,actor).actions:[];
  if(state.yard?.held)return yard;
  const available=REGIONAL_STORY_INTERACTIONS.filter(scene=>scene.objectId===actor.plateId &&
    near(actor,scene.anchor,scene.range) && (!scene.requiresFact || state.facts.includes(scene.requiresFact)) &&
    (!scene.requiresRelease || state.facts.includes('E1')) &&
    (!scene.machine || state.mechanisms[scene.machine]===scene.from) &&
    (!scene.requiresMachine || state.mechanisms[scene.requiresMachine]===scene.requiresPhase));
  const next=releaseSteps[state.release];
  if(next?.objectId===actor.plateId && near(actor,next.anchor,next.range))available.unshift(next);
  const docked=vehicle.plateId===actor.plateId && actor.x===vehicle.x && actor.y===vehicle.y;
  if(docked && vehicle.units>0 && (state.profile!=='B' || !state.mechanisms.tinwaterBike || state.mechanisms.tinwaterBike==='repaired'))
    available.unshift({id:'MOUNT',label:'Mount your hover bike'});
  if(state.recovery?.status==='needs-packet'){
    const stand=state.profile==='B'?{u:264,v:30}:{u:200,v:-34};
    if((actor.plateId==='starter:'+state.profile+'2' && near(actor,stand,0)) ||
      (actor.plateId==='node:J0' && near(actor,{u:200,v:30},0)))
      available.unshift({id:'COLLECT_PACKET',label:'Collect a recovery packet for your bike'});
  }else if(state.recovery?.status==='carried' && docked){
    available.unshift({id:'RESTORE_BIKE',label:'Restore your bike with the recovery packet'});
  }
  const other=switchTarget(state);
  const packing=canSeeYard(state)?packingMarks.filter(mark=>Math.hypot(actor.x-mark.x,actor.y-mark.y)<=6):[];
  return [...available,...yard,...packing,...(other?[{id:'switch:'+other,label:'Switch to '+state.actors[other].name,other}]:[])];
}
function perform(state,script){
  const actor=player(state),vehicle=bike(state);
  if(script.other){
    const parked=privateState(state);
    Object.assign(state,state.party.parked);
    state.party.parked=parked;
    if(state.release===releaseSteps.length && !state.facts.includes('E1'))state.facts.push('E1');
    state.motion=null;
    return;
  }
  if(script.id==='MOUNT'){
    state.mount=vehicle.id;
    return;
  }
  if(script.id==='DISMOUNT'){noteImperialTravel(state,'parking');state.mount=null;return;}
  if(script.id==='COLLECT_PACKET'){state.recovery.status='carried';return;}
  if(script.id==='RESTORE_BIKE'){vehicle.units=vehicle.capacity;state.recovery=null;return;}
  let lines;
  if(Object.hasOwn(packingTopics,script.id)){
    lines=packingTopics[script.id];
  }else if(script.act){
    lines=handleYardAction(state.yard,script.act,actor,state.revision+1);
    if(!lines.length)return;
  }else if(script===releaseSteps[state.release]){
    state.release++;
    if(state.release===releaseSteps.length){state.facts.push('E1');state.releaseOwner=actor.id;}
    lines=[{speaker:'ACTION',text:script.label+'.'}];
  }else{
    let variant=state.records.some(row=>row.id===script.id && row.actor===actor.id)?'revisit':'first';
    if(script.id==='ASK_TOVAN' && state.facts.includes('E1'))
      variant=state.facts.includes('met-tovan') && state.releaseOwner===actor.id?'released-return':'released-first';
    if(script.id==='ASK_SELLA' && state.mechanisms.sluice==='restored')variant='restored';
    lines=regionalStoryLines(script.id,variant);
    if(script.id==='ASK_BRIN' && variant==='first')lines=[...packingExchange,...lines];
    if(script.machine)state.mechanisms[script.machine]=script.to;
    for(const fact of script.facts)if(!state.facts.includes(fact))state.facts.push(fact);
  }
  const actionID='max-story-'+(state.revision+1);
  if(state.guestKilnreach && script.facts){
    for(const factID of script.facts)if(!state.guestKilnreach.knowledge.some(f=>f.factID===factID))
      state.guestKilnreach.knowledge.push({factID,actorID:actor.id,actionID,sequence:state.revision+1});
  }
  state.records.push({id:script.id,label:script.label,lines,actor:actor.id,plateId:actor.plateId,actionID,
    x:actor.x,y:actor.y,revision:state.revision+1});
  state.lastRecord=state.records.length-1;
}
export function openingActorStart(profile){
  const tinwater=profile==='B',x=tinwater?328:200,y=tinwater?30:-98;
  const id=tinwater?'unplayed-counterpart':'recovery-avatar',vehicle=tinwater?'counterpart-bike':'recovery-own-bike';
  const capacity=tinwater?6400:160;
  return {revision:0,profile,player:id,vehicle,mount:null,departed:false,release:0,records:[],facts:[],lastRecord:null,
    mechanisms:{tinwaterBike:tinwater?'unrepaired':'repaired',sluice:'jammed',intake:'untested',waterlineSurvey:'unstarted'},
    ...(tinwater?{yard:freshYard()}:{}),
    actors:{[id]:{id,name:tinwater?'Soul':'Hollow Soul',hp:3,component:'walk',plateId:'starter:'+profile+'0',x,y,facing:0},
      [vehicle]:{id:vehicle,component:'ride',plateId:'starter:'+profile+'2',x:tinwater?264:200,y:tinwater?30:-34,facing:0,
        units:capacity,capacity}}};
}
export function openingStart(profile){
  const state=openingActorStart(profile);
  if(profile==='B'){
    const other=openingActorStart('A');
    other.actors[other.vehicle].units=other.actors[other.vehicle].capacity=6400;
    Object.assign(state.actors,other.actors);
    state.party={parked:privateState(other),markers:{}};
    for(const id of [state.player,other.player]){
      const body=state.actors[id];
      state.party.markers[id]=[{objectId:body.plateId,minU:body.x-1,maxU:body.x+1,minV:body.y-1,maxV:body.y+1}];
    }
  }
  return state;
}
export function restoreParty(active,parked,markers,yard){
  Object.assign(active.actors,parked.actors);
  active.party={parked:privateState(parked),markers};
  active.yard=yard;
  const records=new Map([...active.records,...parked.records].map(r=>[r.actor+'/'+r.revision+'/'+r.id,r]));
  active.records=[...records.values()].sort((a,b)=>a.revision-b.revision);
  return active;
}
function view(state){
  const actor=player(state),vehicle=bike(state),room=rooms.get(actor.plateId);
  const landmarks=[...room.landmarks,...contacts.get(room.id).filter(exit=>canCross(state,exit)).map(exit=>{
    const n=exit.region.length;
    return {id:exit.id,label:'To '+rooms.get(exit.to).label,x:exit.region.reduce((a,p)=>a+p[0],0)/n,
      y:exit.region.reduce((a,p)=>a+p[1],0)/n};
  })];
  const interactables=[...REGIONAL_STORY_INTERACTIONS,...releaseSteps].filter(s=>s.objectId===room.id &&
    (!s.machine || Object.hasOwn(state.mechanisms,s.machine)));
  for(const s of interactables)if(!landmarks.some(p=>p.id===s.id))landmarks.push({id:s.id,label:s.label,x:s.anchor.u,y:s.anchor.v});
  const yard=state.yard && room.id==='starter:B0'?yardScene(state.yard,actor):null;
  if(canSeeYard(state))landmarks.push(...packingMarks);
  const kilnGuide=kilnreachGuide(state);
  return {landmarks,packetRoom:openingRooms[room.id],packetFixtures:openingFixtures[room.id],
    bike:{...vehicle,room:vehicle.plateId},resourceUnits:vehicle.units,conversation:state.records[state.lastRecord],
    mapPlacements:state.yard?yardPlacements(state.yard):[],
    ...(yard?{editionYard:yard.props,editionYardOrigin:{x:328,y:30}}:{}),
    ...(pumpIds.includes(room.id)?{exploreFloor:critical.projectFloor,lightingChart:'critical'}:{}),
    editionDetails:[state.recovery ? (state.recovery.status==='carried'?
      'Return to your parked bike with the packet.':'Collect a recovery packet on foot at your exterior bike stand or the Waterline rail.'):
      state.profile==='B' && state.mechanisms.tinwaterBike && state.mechanisms.tinwaterBike!=='repaired'?
      (state.mechanisms.tinwaterBike==='prepared'?'The repair is prepared. Take it to your bike at the exterior stand.':
        'Inspect the mark and prepare the bike repair at the Tinwater parts bench.'):
      !state.release?'At Waterline, park the bike and follow the pump feed to the mill gate.':
      state.release===1?'Follow the regulator approach and stabilize the regulator.':
      state.release===2?'Follow the approach to the final mill gate control.':
      kilnGuide??'The mill road is open. Return to your parked bike to ride to Mill Verge.',
      ...(yard?[yard.guide]:[]),...(Number.isSafeInteger(state.sourceRevision)?[
        'Private journal copied into MAX at original revision '+state.sourceRevision+'.']:[])]};
}
export function openHollowSoulOpening(profile,imported){
  if(!['A','B'].includes(profile))throw RangeError('Unknown opening profile.');
  return createPlateCampaign({id:'hollow-soul/opening-v1',scale:8,radius:.5,ticks:4,
    components:{walk:{id:'walk',name:'On foot',script:[['stride',16]]},
      ride:{id:'ride',name:'Hover bike',script:[['stride',32]]}},
    chart:id=>rooms.get(id),contacts:id=>contacts.get(id),canCross,start:openingStart,view,offers,perform,
    interval:state=>state.mount?250:50,
    face,idle,canMove,moved(state,mover,before){
      moved(state,mover,before);
      if(state.yard?.held)moveYardLoad(state.yard,player(state));
    },
    crossed(state,exit){
      if(state.mount && player(state).plateId==='node:J0')state.departed=true;
      if(exit.id==='imperial:W0:to')noteImperialTravel(state,'arrival');
    }
  },profile,imported);
}
export function openingContains(room){return rooms.has(room);}
