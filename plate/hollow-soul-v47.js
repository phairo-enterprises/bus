import {hollowSoulRooms} from './hollow-soul-native-geometry.js';
import {hollowSoulRooms as districtRooms} from './hollow-soul-rooms.js';
import {hollowWalkExits} from './hollow-soul-walk.js';
import {regionalScenes, regionalStoryLines, sceneLabels, imperialInteraction, returnWorksLabel, returnWorksLines,
  serviceRouteLines, returnRepairLines, finalControlLines} from './hollow-soul-v47-story.js';

const directions=['north','south','east','west'];
const labels={
  DISMOUNT:'Dismount', MOUNT:'Mount your bike', BEGIN_COURSE:'Begin the foot course',
  CHECK_COURSE_MARKER:'Check course marker', FINISH_COURSE:'Finish course', CANCEL_COURSE:'Cancel course',
  USE_FOOD:'Eat one portion', BEGIN_ENCOUNTER:'Begin encounter', COLLECT_PACKET:'Collect recovery packet',
  RESTORE_BIKE:'Restore your bike', ENTER_BIKE_POCKET:'Enter bike pocket', RETURN_TO_BIKE:'Return to your bike',
  INTERRUPT_FEED:'Interrupt feed', STABILIZE_REGULATOR:'Stabilize regulator', RELEASE_GATE:'Release gate',
  ...sceneLabels
};
const title=id=>id.charAt(0).toUpperCase()+id.slice(1).toLowerCase().replaceAll('_',' ');
const floatBuffer=new DataView(new ArrayBuffer(4));
function fp32(bits) {
  if(!Number.isInteger(bits)||bits<0||bits>0xffffffff) throw Error('Invalid v47 coordinate');
  floatBuffer.setUint32(0,bits);
  const value=floatBuffer.getFloat32(0);
  if(!Number.isFinite(value)) throw Error('Invalid v47 coordinate');
  return value;
}
function position(body) {
  return {x:fp32(body.positionBits.u),y:fp32(body.positionBits.v)};
}

function inspectionReceiverAt(repair,sequence,actorID) {
  // Later HOLD/storage/T2 motion must not rewrite an earlier T1 observation.
  const records=repair.records.filter(event=>event.actorID===actorID&&event.sequence<=sequence);
  const diagnostic=records.find(event=>event.type==='DIAGNOSTIC_RECEIVER_STROKE')?.receipt;
  if(!diagnostic)return undefined;
  const retracted=records.some(event=>event.type==='RETRACT_RECEIVER_JAW');
  return {t1Placement:records.some(event=>event.type==='STORE_DAMAGED_T1')?'rack':'tray',
    diagnosticReceipt:diagnostic,
    jaw:{body:{positionBits:retracted?diagnostic.jawBeforeBits:diagnostic.jawAfterBits}}};
}

function journal(rules) {
  const actor=rules.bodies.avatar.id, records=[];
  function add(record,id,lines,label=sceneLabels[id]) {
    if(record.actorID===actor) records.push({id,label,lines,revision:record.sequence,actionId:record.actionID});
  }
  for(const event of rules.regionalStory.records) {
    const id=event.interactionId;
    add(event,id,regionalStoryLines(id,event.variant),regionalScenes.get(id)?.label || title(id));
  }
  for(const event of rules.imperialStory.records) {
    const interaction=imperialInteraction(event.type,event.workApproach??rules.imperialStory.workApproach);
    if(interaction)add(event,event.type,interaction.lines,interaction.label);
  }
  const works=rules.returnWorks, repair=rules.returnRepair, inspected=works.inspections;
  for(const event of works.records) {
    const historical={...rules,returnWorks:{...works,piece:{condition:event.condition},
      inspections:{intact:inspected.intact?.actorID===event.actorID&&inspected.intact.sequence<=event.sequence?inspected.intact:null}},
      returnRepair:inspectionReceiverAt(repair,event.sequence,event.actorID)};
    add(event,event.type,returnWorksLines(historical,event.type,{knowledgeBranch:event.knowledgeBranch}),returnWorksLabel(historical,event.type));
  }
  for(const event of rules.serviceRoute.records) add(event,event.type,serviceRouteLines(rules,event.type));
  for(const event of repair.records) {
    if(!Object.hasOwn(sceneLabels,event.type))continue; // Internal actuator updates have no spoken lines.
    const cycles=repair.cycles.filter(cycle=>cycle.updates.at(-1)?.sequence<=event.sequence && cycle.receipt);
    const verified=repair.inspections.returns[1]?.sequence<=event.sequence;
    add(event,event.type,returnRepairLines({returnRepair:{phase:verified?'verified':'idle',cycles}},event.type));
  }
  const {record,notice}=rules.finalRelease;
  if(record)add(record,record.type,[...finalControlLines,{speaker:'CONTROL',text:'Exterior service-road interlock released. Return feed remains on HOLD.'}]);
  if(notice)add(notice,notice.type,[{speaker:'NOTICE N1',text:"Waterline shelter. Tovan's relief is recorded as complete. Notify contact Nell, Highfold. Issued on Corvin's authority. Notice N1."},
    {speaker:'HERO',text:'This records his relief as complete.'},...(notice.tovanConversationActionID?[{speaker:'HERO',text:'He was at Waterline when I spoke to him.'}]:[])]);
  return records.sort((a,b)=>a.revision-b.revision);
}

function returnWorksView(rules,room) {
  const w=rules.returnWorks, repair=rules.returnRepair, actor=rules.bodies.avatar.id;
  if(!w.request && !room.startsWith('works:'))return undefined;
  const t2=repair.t2.placement==='tray',cycle=repair.cycles.at(-1);
  return {piece:{id:t2?'T2':'T1',condition:t2?repair.t2.condition:w.piece.condition,
    phase:t2?repair.phase:repair.t1Placement==='rack'?'stored':w.phase==='initial'?'ready':w.phase,
    progress:(t2?(cycle?.updates.length??0):w.cycle.updates.length)/96},
    cycleNumber:t2?cycle?.ordinal:undefined,inspectionViews:{
      intact:w.inspections.intact?.actorID===actor,damaged:w.inspections.damaged?.actorID===actor}};
}

function editionCommands(snapshot,turnOnly) {
  const commands=new Map(), rules=snapshot.state.rules;
  if(snapshot.stopped || snapshot.error || snapshot.remainingActions<=0)return commands;
  const activeCourse=rules.laneTrial.activeAttemptId!==null;
  // The v47 course reserves the final one of its 2048 trace events for finish/cancel.
  const reserved=activeCourse && rules.laneTrial.attempts.reduce((n,a)=>n+a.events.length,0)>=2047;
  let first;
  function offer(id,label,type,payload) {
    commands.set(id,{label,type,payload});
    first??=id;
  }
  for(const {type,payload} of snapshot.interactions) {
    if(reserved && !['FINISH_COURSE','CANCEL_COURSE'].includes(type))continue;
    const id=[type,...Object.values(payload)].join(':');
    offer(id,regionalScenes.get(payload.interactionId)?.label ||
      imperialInteraction(type,rules.imperialStory.workApproach)?.label || returnWorksLabel(rules,type) || labels[type] || title(type),type,payload);
  }
  if(!reserved) {
    for(const contact of snapshot.contacts) {
      const destination=districtRooms.get(contact.objectId)?.[0] || contact.objectId;
      offer('cross:'+contact.contactId,'Enter '+destination,'HANDOFF_CONTACT',{contactId:contact.contactId});
    }
    function navigation(id,label,heading,move,attack=false,defend=false) {
      commands.set(id,{label,type:'NAVIGATION_UPDATE',payload:{heading,move,attack,defend}});
    }
    for(const dir of directions)navigation(dir,title(dir),dir,!turnOnly);
    commands.set('turn-only',{label:turnOnly?'Walk and face':'Face without moving'});
    navigation('advance','Advance one update',null,false);
    const room=rules.travel.avatar.objectId, inside=rules.pocket.phase==='inside';
    const combat=rules.mode==='on-foot' && (inside || snapshot.scenario.combatObjectIds.includes(room));
    const encounter=inside?rules.pocketEncounter:rules.encounter;
    if(combat && ((!inside && room!==snapshot.scenario.encounterObjectId) || ['ready','active'].includes(encounter.phase))) {
      navigation('strike','Attack',null,false,true);
      navigation('guard','Guard one update',null,false,false,true);
    }
  }
  if(first)commands.set('interact',{...commands.get(first),shortcut:true});
  return commands;
}

// The v47 authoring chart stores vertex coordinates as large decimal integers.
// Subtract the scene origin before converting to metres or FP64 loses the entire room.
function indexFloors(scene) {
  const origin={x:BigInt(scene.origin.x),y:BigInt(scene.origin.y),z:BigInt(scene.origin.z)};
  const rooms=new Map();
  for(const record of scene.records) {
    if(!record.topPolygon?.length)continue;
    const parts=rooms.get(record.objectId)??[];
    parts.push({vertices:record.vertices.map(p=>['x','y','z'].map(k=>Number(BigInt(p[k])-origin[k])/scene.unitsPerMeter)),
      triangles:record.triangles,polygon:record.topPolygon});
    rooms.set(record.objectId,parts);
  }
  return rooms;
}
function projectFloor(parts,offset,bounds,scale,floor) {
  const vertices=[],triangles=[],support=[];
  for(const part of parts) {
    const start=vertices.length;
    for(const [x,h,z] of part.vertices)
      vertices.push([(x-offset.offsetU-bounds.minX)*scale,h*scale-floor,(bounds.maxY+offset.offsetV-z)*scale]);
    for(let i=0;i<part.triangles.length;i+=3)triangles.push(start+part.triangles[i],start+part.triangles[i+2],start+part.triangles[i+1]);
    const corners=part.polygon.map(({x,z})=>[(x-offset.offsetU-bounds.minX)*scale,(bounds.maxY+offset.offsetV-z)*scale]);
    support.push({corners,floor,thickness:-Math.min(...part.vertices.map(p=>p[1]))*scale,
      minX:Math.min(...corners.map(p=>p[0])),maxX:Math.max(...corners.map(p=>p[0])),
      minZ:Math.min(...corners.map(p=>p[1])),maxZ:Math.max(...corners.map(p=>p[1]))});
  }
  return {id:'v47-floor',vertices,triangles,support};
}

function projection(snapshot,turnOnly,command,floors) {
  const {state,renderBindings}=snapshot, rules=state.rules, room=rules.travel.avatar.objectId;
  const actor=position(rules.bodies.avatar), riding=rules.mode==='riding';
  const bodies=renderBindings.bodies, bike=position(rules.bodies.bike);
  // The v47 avatar and bike have different local origins on the same surveyed room.
  bike.x+=bodies.bike.offsetU-bodies.avatar.offsetU;
  bike.y+=bodies.bike.offsetV-bodies.avatar.offsetV;
  bike.room=rules.travel.bike.objectId;
  const inside=rules.pocket.phase==='inside',source=hollowSoulRooms[room];
  let roomLabel=source?.label, bounds=source?.bounds;
  if(!source && districtRooms.has(room)) {
    const [label,,minX,minY,maxX,maxY]=districtRooms.get(room);
    roomLabel=label; bounds={minX,minY,maxX,maxY};
  }
  const landmarks=[];
  if(inside) {
    const anchor=position(rules.pocket.entry.avatarBody), chart=renderBindings.pocket.room;
    bounds={minX:anchor.x-chart.width/2,maxX:anchor.x+chart.width/2,
      minY:anchor.y+chart.centerV-chart.depth/2,maxY:anchor.y+chart.centerV+chart.depth/2};
    roomLabel='Mill road bike encounter';
  }else {
    if(!bounds || !floors.has(room))throw Error('Missing v47 room '+room);
    for(const [id,mark] of regionalScenes)if(mark.room===room)landmarks.push({id,...mark});
    for(const mark of renderBindings.imperialMarkers) {
      if(mark.objectId===room && (!mark.workApproach||mark.workApproach===rules.imperialStory.workApproach))
        landmarks.push({id:mark.id,label:mark.label,x:mark.position.x-bodies.avatar.offsetU,y:mark.position.z-bodies.avatar.offsetV});
    }
    for(const mark of [...renderBindings.machine.stages,...renderBindings.returnWorksProjection.cues]) {
      if(mark.objectId===room)landmarks.push({id:mark.type||mark.role,label:mark.label||labels[mark.type],
        x:mark.position.x-bodies.avatar.offsetU,y:mark.position.z-bodies.avatar.offsetV});
    }
    for(const exit of hollowWalkExits(room)) {
      if(snapshot.scenario.avatarContactIds.includes(exit.id)||snapshot.scenario.bikeContactIds.includes(exit.id))
        landmarks.push({id:exit.id,label:exit.label,x:exit.x,y:exit.y});
    }
  }
  const encounter=inside?rules.pocketEncounter:rules.encounter;
  if(encounter?.objectId===room) {
    const opp=position(encounter.opponent.body), offset=inside?renderBindings.pocket.opponent:renderBindings.opponent;
    const origin=inside?position(rules.pocket.entry.avatarBody):{x:-bodies.avatar.offsetU,y:-bodies.avatar.offsetV};
    if(!['opponent-fled','target-cleared'].includes(encounter.phase))
      landmarks.push({id:encounter.opponent.body.id,label:'Opponent',x:opp.x+offset.offsetU+origin.x,y:opp.y+offset.offsetV+origin.y});
  }
  const records=journal(rules), commands=editionCommands(snapshot,turnOnly), resources=rules.playerResources;
  let conversation=command?records.find(r=>r.actionId===command.requestId):undefined;
  // An accepted inspection selects the live original receiver content, including
  // repeats with no new record and duplicate receipts carrying a newer snapshot.
  if(command?.type==='INSPECT_RETURN_PIECE'&&
    records.some(record=>record.id===command.type&&record.revision<=snapshot.receipt.revision)) {
    conversation={id:command.type,label:returnWorksLabel(rules,command.type),lines:returnWorksLines(rules,command.type),
      revision:snapshot.receipt.revision,actionId:command.requestId};
  }
  // A new request after admission has transient speech, not another journal entry.
  // A transport retry of the first request still finds its original action above.
  if(!conversation && command?.type==='REQUEST_RETURN_WORKS' &&
    records.some(record=>record.id===command.type && record.revision<snapshot.receipt.revision)) {
    conversation={id:command.type,label:sceneLabels[command.type],
      lines:returnWorksLines(rules,command.type,{repeat:true}),
      revision:snapshot.receipt.revision,actionId:command.requestId};
  }
  if(!conversation && command?.type==='READ_ARCHIVE_NOTICE' &&
    rules.finalRelease.notice?.payload?.noticeId===command.payload.noticeId) {
    const original=records.find(record=>record.id===command.type && record.revision<snapshot.receipt.revision);
    if(original)conversation={...original,revision:snapshot.receipt.revision,actionId:command.requestId};
  }
  const view={room,roomLabel,bounds,avatar:{...actor,name:rules.bodies.avatar.id,facing:fp32((riding?rules.bikeNavigation:rules.combat).yawBits)},
    revision:state.revision,mode:rules.mode,bike,resourceUnits:rules.resource.units,landmarks,records,
    returnWorks:returnWorksView(rules,room),conversation,
    editionDetails:['HP '+resources.hp+' / '+resources.maxHP+' · Food portions '+resources.remainingPortions],
    editionActions:Array.from(commands,([action,{label,shortcut}])=>({action,label,...(shortcut?{shortcut:true}:{})}))};
  if(!inside)view.exploreFloor=(_view,scale,floor)=>projectFloor(floors.get(room),bodies.avatar,bounds,scale,floor);
  return {commands,view};
}

export function createV47Edition({edition,request}) {
  if(!['crosswell','waterline'].includes(edition))throw RangeError('Unknown v47 edition');
  const api='v47/'+edition+'/api/';
  let snapshot,commands,pending,floors,turnOnly=false;
  function accept(next,command) {
    if(next.schema!=='experimental-long-route-play.v1'||!Number.isSafeInteger(next.state?.revision))
      throw Error('Invalid v47 snapshot');
    if(command && (!next.accepted || next.receipt?.actionId!==command.requestId ||
      next.receipt?.revision!==command.expectedRevision+1 || next.state.revision<next.receipt.revision))
      throw Error('The v47 authority did not confirm this action');
    const result=projection(next,turnOnly,command,floors);
    snapshot=next; commands=result.commands; pending=null;
    return result.view;
  }
  async function open() {
    const [next,charts]=await Promise.all([request(api+'state'),floors || request(api+'scene').then(indexFloors)]);
    floors=charts;
    turnOnly=false;
    return accept(next);
  }
  async function retry() {
    if(!pending)return open();
    const command=pending;
    return accept(await request(api+'action',{method:'POST',body:command}),command);
  }
  async function input(action) {
    const offered=commands?.get(action);
    if(!offered || pending)throw Error('Action is unavailable in this v47 state');
    if(action==='turn-only') {turnOnly=!turnOnly;return accept(snapshot);}
    pending={requestId:crypto.randomUUID(),expectedRevision:snapshot.state.revision,type:offered.type,payload:offered.payload};
    return retry();
  }
  return {open,input,retry};
}
