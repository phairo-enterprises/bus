import {hollowSoulRooms} from './hollow-soul-rooms.js';

const directions=['north','west','south','east'];
const storyGroups=['story','imperialStory','worksStory','serviceRepairStory','finalStory','campaignStory',
  'sampleStory','inletStory','transferPreparationStory'];
const roomName=id=>hollowSoulRooms.get(id)?.[0] ?? id;
const title=id=>id.toLowerCase().replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());

function point(position) {
  if(!Number.isFinite(position?.u)||!Number.isFinite(position.v)) throw Error('Missing party location');
  return {x:position.u,y:position.v};
}

function center(polygon) {
  const points=polygon.map(point);
  return {x:points.reduce((sum,p)=>sum+p.x,0)/points.length,y:points.reduce((sum,p)=>sum+p.y,0)/points.length};
}

function journal(view,actorID) {
  return storyGroups.flatMap(group=>(view[group]??[]).filter(record=>
    (!record.actorID||record.actorID===actorID)&&(!record.actor||record.actor===actorID)&&record.lines?.length
  ).map(record=>{
    const id=record.interactionId??record.act??record.type??record.sceneId;
    return {id,label:record.label??(id?title(id):'Journal'),revision:record.sequence,lines:record.lines};
  })).sort((a,b)=>(a.revision??0)-(b.revision??0));
}

function project(view) {
  const actor=view.views.find(v=>v.active&&v.actorID===view.activeActorID);
  if(!actor||!Number.isSafeInteger(view.revision)||!actor.room?.id||actor.room.polygon?.length<3)
    throw Error('Incomplete party state');
  const polygon=actor.room.polygon.map(point);
  const room=actor.room.id;
  const bounds={minX:Math.min(...polygon.map(p=>p.x)),maxX:Math.max(...polygon.map(p=>p.x)),
    minY:Math.min(...polygon.map(p=>p.y)),maxY:Math.max(...polygon.map(p=>p.y))};
  if(!Number.isFinite(actor.avatar.heading)||!Number.isFinite(actor.bike.heading)) throw Error('Missing party heading');

  const choices=view.actions.map(choice=>({action:'choose '+view.revision+' '+choice.choice,
    label:choice.label??title(choice.payload?.interactionId??choice.type)}));
  const crossings=actor.contacts.filter(c=>c.offered).map(c=>({action:'contact '+c.id,label:'Cross to '+roomName(c.target)}));
  const contextual=[...choices,...crossings];
  const editionActions=[...directions,'wait'].map(action=>({action,label:title(action)}));
  // The yard authority uses "rest" to indicate that this actor is handling a load.
  if(actor.combatInput?.bound&&!view.actions.some(choice=>choice.yardAction==='rest')){
    editionActions.push({action:'attack',label:'Attack'},{action:'guard',label:'Guard'});
  }
  editionActions.push(...contextual);
  if(contextual.length===1) editionActions.push({action:'interact',label:'Use',shortcut:true});
  if(view.switchAvailable) {
    for(const other of view.views.filter(v=>!v.active))
      editionActions.push({action:'switch '+other.actorID,label:'Switch to '+other.protagonist});
  }

  const landmarks=actor.markers.map(m=>({id:m.id,label:m.label,...point(m.position)}));
  for(const c of actor.contacts){
    if(c.polygon?.length) landmarks.push({id:'contact:'+c.id,label:'To '+roomName(c.target),...center(c.polygon)});
  }
  const placed=(id,label,position)=>{if(position)landmarks.push({id,label,...point(position)});};
  for(const other of view.views.filter(v=>!v.active&&v.room.id===room))
    placed(other.actorID,other.protagonist,other.avatar.position);
  for(const m of actor.machinery??[]) placed(m.id,title(m.key),m.position);
  placed('sample-cartridge','Sample cartridge',actor.sample?.component);
  placed('shelter-brace','Shelter brace',actor.preparation?.brace);
  placed('residual-sled','Residual sled',actor.preparation?.sled);
  placed('T1','T1',actor.works?.piece?.position);
  if(actor.encounter?.local) placed(actor.encounter.opponent.id,'Opponent',actor.encounter.opponent.position);
  const lowWalks=[actor.barrier,actor.roadBarrier].filter(b=>b&&!b.open)
    .map(b=>({barred:true,bar:{from:point(b.a),to:point(b.b)}}));

  const editionDetails=[actor.protagonist+' · HP '+actor.resources.hp+'/'+actor.resources.maxHP+
    ' · Food portions '+actor.resources.remainingPortions];
  for(const other of view.views.filter(v=>!v.active)) {
    editionDetails.push(other.protagonist+' at '+roomName(other.room.id)+' · HP '+other.resources.hp+'/'+
      other.resources.maxHP+' · Food portions '+other.resources.remainingPortions+' · Bike resource '+other.bikeResource.units);
  }
  if(view.tinwaterYard?.guide) editionDetails.push(view.tinwaterYard.guide);
  if(actor.openingRepair) editionDetails.push('Bike repair · '+actor.openingRepair.phase);
  if(actor.recovery?.status==='needs-packet') editionDetails.push('Recovery packet needed for '+actor.recovery.targetBikeId);
  else if(actor.recovery?.packetId) editionDetails.push('Carrying '+actor.recovery.packetId+' for '+actor.recovery.targetBikeId);
  if(actor.encounter?.local) editionDetails.push('Encounter · '+actor.encounter.phase+' · Opponent HP '+actor.encounter.opponent.hp);
  if(actor.pocket?.phase==='inside'&&actor.pocket.lossUnimplemented)
    editionDetails.push('Saved inside the pocket. This edition has no recovery action here.');
  if(room==='campaign:regulator'||room==='campaign:dry-exit') {
    const prep=actor.transferPreparation;
    if(prep) editionDetails.push('Receiver '+(prep.isolated?'isolated':'connected')+
      ' · '+(prep.ownReceiverInspection?'Inspected by '+actor.protagonist:'Inspection pending'));
  }
  if(room==='campaign:shelter-gallery'&&actor.preparation)
    editionDetails.push('Shelter brace · '+actor.preparation.bracePhase);
  if(room==='campaign:test-gallery'&&actor.preparation)
    editionDetails.push('Residual sled · '+actor.preparation.sledPhase+' · '+actor.preparation.sledUpdates+'/10 advances');
  if(room==='campaign:reservoir'&&actor.sample)
    editionDetails.push('Sample '+actor.sample.level+'/'+actor.sample.capacity+' · Cartridge '+actor.sample.cartridge+
      ' · Valve '+actor.sample.valve+' · Drained '+actor.sample.drained);
  if((room.startsWith('old-service:')||room==='works:O0')&&actor.finalRelease)
    editionDetails.push('Exterior interlock '+(actor.finalRelease.released?'released':'closed')+
      ' · Archive notice '+(actor.finalRelease.ownNotice?'read':'unread'));
  if(room.startsWith('works:')&&actor.works)
    editionDetails.push('T1 · '+actor.works.phase+' · '+actor.works.updates+'/96 updates');
  if((room.startsWith('works:')||room.startsWith('service:'))&&actor.repair)
    editionDetails.push('T2 · '+actor.repair.phase+' · '+actor.repair.cycles+'/2 cycles · '+
      actor.repair.updates+'/96 updates · Feed '+(actor.repair.feedHeld?'held':'running'));
  const records=journal(view,actor.actorID);
  const works=actor.works;
  return {room,roomLabel:roomName(room),revision:view.revision,bounds,editionLocalGeometry:true,editionPolygon:polygon,
    ...(actor.yard?{editionYard:actor.yard}:{}),
    ...(actor.mode!=='riding'&&actor.bike.visible&&actor.bike.room===room?
      {editionParkedBike:{...point(actor.bike.position),heading:actor.bike.heading,id:actor.bike.id}}:{}),
    avatar:{name:actor.protagonist,...point(actor.avatar.position),facing:actor.avatar.heading},mode:actor.mode,
    bike:{room:actor.bike.room,facing:actor.bike.heading,...(actor.bike.position?point(actor.bike.position):{})},
    resourceUnits:actor.bikeResource.units,landmarks,lowWalks,records,editionDetails,editionActions,
    ...(records.at(-1)?.revision===view.revision?{conversation:records.at(-1)}:{}),
    ...(works?{returnWorks:{inspectionViews:{intact:works.ownIntact,damaged:works.ownDamaged},
      ...(works.piece?{piece:{id:works.piece.id,condition:works.piece.condition,phase:works.phase}}:{})}}:{}),
    primaryCommand:contextual.length===1?contextual[0].action:null,
    activeActorID:actor.actorID};
}

export function createPartyEdition({edition,request}) {
  if(!['tinwater','mill-verge'].includes(edition)) throw Error('Unknown party edition');
  const base='party/'+edition+'/';
  let current,pending;
  async function open() {
    const result=await request(base+'state');
    current=project(result.view);
    pending=null;
    return current;
  }
  async function retry() {
    if(!pending)return open();
    const result=await request(base+'command',{method:'POST',body:pending});
    current=project(result.view);
    pending=null;
    return current;
  }
  function input(action) {
    if(pending||!current?.editionActions.some(offer=>offer.action===action))
      throw Object.assign(Error('This action is unavailable'),{status:409});
    pending={requestId:crypto.randomUUID(),actorID:current.activeActorID,expectedRevision:current.revision,
      command:action==='interact'?current.primaryCommand:action};
    return retry();
  }
  return {open,input,retry};
}
