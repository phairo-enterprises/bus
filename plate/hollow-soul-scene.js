import {BASIS_SCALE, PLATE_HZ} from './plate-movement.js?v=void-20261202-1';
import {hollowSoulEntrance,projectHollowSoulApproaches,projectHollowSoulFloor,projectHollowSoulScenery} from './hollow-soul-floor.js';
import {hollowSoulFixtures} from './hollow-soul-native-fixtures.js';
import {roomLightCatalog} from './room-light-catalog.js';
import {hollowWalkView} from './hollow-soul-walk.js';
import {createHollowSoulSession} from './hollow-soul-session.js';
import {createLocalEditionClient,createEditionConnection,isLocalEdition} from './hollow-soul-local.js';

const directions = [
  {action:'north', label:'North', lookX:0, lookZ:-BASIS_SCALE},
  {action:'west', label:'West', lookX:-BASIS_SCALE, lookZ:0},
  {action:'south', label:'South', lookX:0, lookZ:BASIS_SCALE},
  {action:'east', label:'East', lookX:BASIS_SCALE, lookZ:0}
];
const mappedInput = {forward:'north', backward:'south', left:'west', right:'east', use:'interact'};
const plateUnitsPerCampaignUnit = 8;
const floor = 430;
const lightRooms=new Map(roomLightCatalog.map(row=>[row[0],row]));

function campaignActions(view) {
  if(view.editionActions)return view.editionActions;
  const offered = [...(view.guides ?? []), ...(view.offers ?? [])];
  const actions = [...(view.atLoadedControl ? [] : directions.map(({action,label}) => ({action,label}))), ...offered];
  if (view.offers?.length && !view.chooseByName) actions.push({action:'interact', label:'Use', shortcut:true});
  return actions;
}

function platePoint({x,y},bounds) {
  return {x:Math.round((x-bounds.minX)*plateUnitsPerCampaignUnit),
    z:Math.round((bounds.maxY-y)*plateUnitsPerCampaignUnit)};
}

// The private room projections return the original convex walk surface in
// perimeter order. MAX uses -Z for positive campaign v and +Y for mesh height.
function projectEditionFloor(view,point){
  const corners=view.editionPolygon.map(p=>{const {x,z}=point(p);return [x,z];});
  const vertices=corners.map(([x,z])=>[x,-floor,z]);
  const triangles=[];
  for(let i=1;i<vertices.length-1;i++){
    const [ax,az]=corners[0],[bx,bz]=corners[i],[cx,cz]=corners[i+1];
    if((bx-ax)*(cz-az)-(bz-az)*(cx-ax)>0)triangles.push(0,i+1,i);
    else triangles.push(0,i,i+1);
  }
  return {id:'floor-'+view.room,vertices,triangles,support:[{corners,floor,thickness:0,
    minX:Math.min(...corners.map(p=>p[0])),maxX:Math.max(...corners.map(p=>p[0])),
    minZ:Math.min(...corners.map(p=>p[1])),maxZ:Math.max(...corners.map(p=>p[1]))}]};
}

export function hollowExplorationPeers(view,visits) {
  return visits.filter(visit=>visit.space==='exploration' && visit.walk?.room===view.room)
    .map(visit=>({...platePoint(visit.walk,view.bounds),id:visit.residentId,
      name:visit.residentId.replace('sandbox-',''),kind:'approximation',approximate:true,bot:true,
      ordinal:visit.ordinal,y:floor,grounded:true}));
}

export function hollowResidentScreen(visits,previous){
  const first=visits.find(visit=>visit.space==='exploration');
  if(!first)return null;
  const view=hollowWalkView(first.walk);
  const map=previous?.map.id==='hollow-soul:'+view.room?previous.map:projectCampaign(view,directions[0]).map;
  return {map,peers:hollowExplorationPeers(view,visits)};
}

function projectCampaign(view, heading,previous, session) {
  const {room, roomLabel, avatar, bounds} = view;
  if (typeof room !== 'string' || ![avatar?.x, avatar?.y, bounds?.minX, bounds?.maxX,
    bounds?.minY, bounds?.maxY].every(Number.isFinite) || bounds.maxX <= bounds.minX || bounds.maxY <= bounds.minY) {
    throw new Error('Hollow Soul did not supply the room geometry');
  }
  const point=mark=>platePoint(mark,bounds);
  const roomWidth = (bounds.maxX-bounds.minX)*plateUnitsPerCampaignUnit;
  const roomDepth = (bounds.maxY-bounds.minY)*plateUnitsPerCampaignUnit;
  const landmarks = (view.landmarks ?? []).map(mark => ({...point(mark), id:mark.id, label:mark.label}));
  if (view.bike?.room === room && view.mode!=='riding' && Number.isFinite(view.bike.x) && Number.isFinite(view.bike.y))
    landmarks.push({...point(view.bike), id:'bike', label:'Bike'});
  const barriers = (view.lowWalks ?? []).filter(walk=>walk.barred).map(walk => ({
    from:point(walk.bar.from), to:point(walk.bar.to)
  }));
  const vehicle=view.bike;
  const parked=view.editionParkedBike ?? (vehicle?.room===room && view.mode!=='riding' &&
    Number.isFinite(vehicle.x) && Number.isFinite(vehicle.y)?
    {id:vehicle.id??'hover-bike',x:vehicle.x,y:vehicle.y,heading:vehicle.facing??0,plateId:room,
      wireState:view.bodyStates?.find(body=>body.id===vehicle.id)}:null);
  const occupants=(view.bodyStates??[]).filter(body=>body.plateId===room && body.id!==avatar.id && body.id!==vehicle?.id);
  const signature=JSON.stringify([room,bounds,landmarks,barriers,view.editionPolygon,view.editionYard,parked,occupants]);
  let map=previous;
  if(!map || map.room.signature!==signature) {
    const local=view.editionLocalGeometry;
    const lightKey=view.lightingChart?view.lightingChart+'/'+room:room;
    const light=lightRooms.get(lightKey);
    const standardRoom=light && (view.lightingChart || !local && !view.exploreFloor) && (session==='rooms' || session==='guest' || view.bodyStates) &&
      light[1]===bounds.minX && light[2]===bounds.maxX && light[3]===bounds.minY && light[4]===bounds.maxY;
    const floorMesh=local ? projectEditionFloor(view,point) : view.exploreFloor?.(view,plateUnitsPerCampaignUnit,floor)
      ??projectHollowSoulFloor(room,bounds,plateUnitsPerCampaignUnit,floor);
    const fixtures=(local?[]:hollowSoulFixtures[room]??[]).map(mark=>({...point(mark),style:mark.style}));
    map={id:'hollow-soul:'+room,name:roomLabel || room,campaign:'Hollow Soul',
      platforms:[[0,floor,roomWidth]],spawn:[roomWidth/2,floor],
      room:{floor,plateId:room,width:roomWidth,depth:roomDepth,landmarks,barriers,fixtures,signature,
        ...(standardRoom?{lightPlates:[{id:'hollow-soul/'+lightKey,minX:0,maxX:roomWidth,minZ:0,maxZ:roomDepth,
          floor,receiverFloors:floorMesh?.support,lightRevision:light[5]}]}:{}),
        editionYard:view.editionYard,editionYardOrigin:view.editionYardOrigin,editionParkedBike:parked,occupants,
        editionTransform:{minX:bounds.minX,maxY:bounds.maxY,scale:plateUnitsPerCampaignUnit},
        ...(local?{floorMesh}:floorMesh ? {floorMesh,approaches:projectHollowSoulApproaches(room,bounds,plateUnitsPerCampaignUnit,floor),
          scenery:projectHollowSoulScenery(room,bounds,plateUnitsPerCampaignUnit)} : {})}};
  }
  // Campaign yaw zero faces +v. The plate displays +v toward -Z.
  const campaign=isNativeCampaign(session,view) || session==='guest' || isLocalEdition(session);
  const yaw=campaign && Number.isFinite(avatar.facing) ? Math.PI-avatar.facing : Math.atan2(heading.lookX,heading.lookZ);
  const lookX=Math.round(Math.sin(yaw)*BASIS_SCALE) || 0,lookZ=Math.round(Math.cos(yaw)*BASIS_SCALE) || 0;
  const actor = {...point(avatar), y:floor-(view.exploreFloor ? avatar.height??0 : 0)*plateUnitsPerCampaignUnit,
    lookX,lookZ,facing:lookX<0 ? -1 : 1, grounded:true, name:avatar.name || 'Hollow Soul'};
  if(campaign) actor.hollowSoulTraveler={heading:yaw,seated:view.mode==='riding',plateId:room,bodyStates:view.bodyStates,
    travelerState:view.bodyStates?.find(body=>body.id===avatar.id)??{id:avatar.id??avatar.name??'traveler',plateId:room,...avatar},
    bikeState:view.bodyStates?.find(body=>body.id===vehicle?.id)??(vehicle?{id:vehicle.id??'hover-bike',plateId:vehicle.room,...vehicle}:null),
    seatHeading:Number.isFinite(view.bike?.facing)?Math.PI-view.bike.facing:yaw};
  return {map, mapId:map.id, actor, devices:[], mode:'play', tick:view.revision*PLATE_HZ,
    notice:view.conversation?.label || roomLabel || room};
}

const journalEdition=new Map(['crosswell','waterline','tinwater','mill-verge','quiet-station'].map(edition=>[edition+'-journal',edition]));
export const isNativeCampaign=(session,view)=>view?.plateCampaign===true ||
  ['campaign','crosswell-opening','preserve-checkpoint','kilnreach-journal'].includes(session) || journalEdition.has(session);
const validSession=session=>isNativeCampaign(session)||['guest','rooms','design'].includes(session)||isLocalEdition(session);
export function createHollowSoulScene({loadClient,connection=createEditionConnection(),onChange=()=>{}}={}) {
  const clients=new Map(),operations=new Map();
  let mode='campaign',generation=0, visible=false, busy=false, view=null, plate=null, actions=[], heading=directions[0];
  let pending=Promise.resolve(), retry=null, retryLabel='', status='';
  let cabinetView=hollowSoulEntrance(plateUnitsPerCampaignUnit,floor);

  function getState() {
    return {visible,busy,status,mode,canRetry:!!retry,retryLabel,view,actions,plate};
  }

  async function clientFor(session) {
    if(clients.has(session))return clients.get(session);
    let client;
    if(session==='rooms') {
      const {createNativeMapClient}=await import('./hollow-soul-walk.js');
      client=await createNativeMapClient();
    } else if(session==='design') {
      const {createDesignMapClient,projectDesignFloor}=await import('./hollow-soul-design.js');
      const explorer=createDesignMapClient();
      const withFloor=async result=>({...await result,exploreFloor:projectDesignFloor});
      client={open:()=>withFloor(explorer.open()),input:action=>withFloor(explorer.input(action)),
        retry:()=>withFloor(explorer.retry())};
    } else if(session==='preserve-checkpoint'){
      const {openPreserveCheckpoint}=await import('./hollow-soul-preserve-campaign.js');
      client=openPreserveCheckpoint();
    } else if(session==='kilnreach-journal'){
      const {importKilnreachJournal}=await import('./hollow-soul-kilnreach-journal.js');
      client=await importKilnreachJournal();
    } else if(session==='quiet-station-journal'){
      const {importPreserveJournal}=await import('./hollow-soul-preserve-journal.js');
      client=await importPreserveJournal(connection);
    } else if(journalEdition.has(session)){
      const {importOpeningJournal}=await import('./hollow-soul-opening-import.js');
      client=await importOpeningJournal(journalEdition.get(session),connection);
    } else if(isLocalEdition(session)) client=await createLocalEditionClient(session,connection);
    else if(session==='guest' || (session==='campaign' && loadClient))client=await (loadClient??createHollowSoulSession)();
    else{
      const {openHollowSoulOpening}=await import('./hollow-soul-opening.js');
      client=openHollowSoulOpening(session==='crosswell-opening'?'A':'B');
    }
    clients.set(session,client);
    return client;
  }

  function run(operation, action, opening) {
    const visit=generation,session=mode;
    const prior=operations.get(session);
    busy=true;
    retry=null;
    retryLabel='';
    status=opening ? 'Opening Hollow Soul…' : 'Waiting for Hollow Soul…';
    onChange(getState());
    pending=(async()=>{
      await prior;
      if (!visible || visit!==generation) return false;
      try {
        const client=await clientFor(session);
        if (!visible || visit!==generation) return false;
        const next=await operation(client);
        if (!visible || visit!==generation) return false;
        const nextHeading=directions.find(direction=>direction.action===action) ?? heading;
        plate=projectCampaign(next,nextHeading,plate?.map,session);
        cabinetView=plate;
        actions=campaignActions(next);
        view=next;
        heading={lookX:plate.actor.lookX,lookZ:plate.actor.lookZ};
        status='';
        return true;
      } catch (error) {
        if (!visible || visit!==generation) return false;
        const denied=error.status===401 || error.status===403;
        const reopen=opening || [400,409,422].includes(error.status);
        retry=reopen ? () => run(api=>api.open(),null,true) : () => run(api=>api.retry(),action,false);
        retryLabel=opening ? 'Reconnect' : reopen ? 'Reopen journal' : 'Retry action';
        if (denied) status='The campaign did not admit this request. Check your guest session and try again.';
        else if (opening) status='The campaign is unavailable. Reconnect here to open your journal.';
        else if (reopen) status='The campaign could not accept this action. Reopen the journal for the current position.';
        else status='The campaign has not confirmed this action. Retry to check it.';
        return false;
      } finally {
        if (visible && visit===generation) {
          busy=false;
          onChange(getState());
        }
      }
    })();
    operations.set(session,pending);
    return pending;
  }

  function prepareEntrance(session='campaign',onRestore) {
    if(!validSession(session))throw Error('Unknown Hollow Soul session');
    const opening=Promise.resolve(operations.get(session)).then(async()=>{
      if(journalEdition.has(session) || session==='kilnreach-journal')clients.delete(session);
      const client=await clientFor(session);
      const view=await client.open(onRestore);
      return {session,view,plate:projectCampaign(view,directions[0],undefined,session)};
    });
    operations.set(session,opening.catch(()=>{}));
    return opening;
  }

  function open(entrance='campaign') {
    const prepared=typeof entrance==='object'?entrance:null;
    const session=prepared?.session ?? (typeof entrance==='string'?entrance:'campaign');
    if (visible) return pending;
    if(!validSession(session))return false;
    mode=session;
    heading=directions[0];
    visible=true;
    generation++;
    return run(api=>prepared?.view ?? api.open(),null,true);
  }

  function close() {
    if (!visible) return;
    generation++;
    visible=false;
    busy=false;
    retry=null;
    retryLabel='';
    status='';
    view=null;
    plate=null;
    actions=[];
    onChange(getState());
  }

  function input(action) {
    const command=Object.hasOwn(mappedInput,action) ? mappedInput[action] : action;
    if (!visible || busy) return false;
    if (retry) return command==='interact' ? retry() : false;
    if (!actions.some(item=>item.action===command)) return false;
    return run(api=>api.input(command),command,false);
  }

  function submitTurn(action,duration){
    const command=mappedInput[action]??action;
    if(!visible || busy || retry || !clients.get(mode)?.submitTurn)return false;
    return run(api=>api.submitTurn(command,duration),command,false);
  }
  function* predictTurn(action,duration){
    const client=clients.get(mode);
    if(!visible || !plate || !client?.predictTurn)return;
    for(const pose of client.predictTurn(mappedInput[action]??action,duration)){
      const yaw=Math.PI-pose.facing,lookX=Math.round(Math.sin(yaw)*BASIS_SCALE),lookZ=Math.round(Math.cos(yaw)*BASIS_SCALE);
      yield {...plate.actor,...platePoint(pose,view.bounds),y:floor-(pose.height??0)*plateUnitsPerCampaignUnit,lookX,lookZ,facing:lookX<0?-1:1,
        hollowSoulTraveler:{...plate.actor.hollowSoulTraveler,heading:yaw,seatHeading:pose.bikeFacing==null?yaw:Math.PI-pose.bikeFacing}};
    }
  }
  return {open,prepareEntrance,close,input,submitTurn,predictTurn,getState,cabinetView:()=>cabinetView,retry:()=>retry?.() ?? false};
}
