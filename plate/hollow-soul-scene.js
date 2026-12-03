import {BASIS_SCALE, PLATE_HZ} from './plate-movement.js?v=void-20261202-1';
import {hollowSoulEntrance,projectHollowSoulApproaches,projectHollowSoulFloor,projectHollowSoulScenery} from './hollow-soul-floor.js';
import {hollowSoulFixtures} from './hollow-soul-native-fixtures.js';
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
  const signature=JSON.stringify([room,bounds,landmarks,barriers,view.editionPolygon,view.editionYard,view.editionParkedBike]);
  let map=previous;
  if(!map || map.room.signature!==signature) {
    const local=view.editionLocalGeometry;
    const floorMesh=local ? projectEditionFloor(view,point) : view.exploreFloor?.(view,plateUnitsPerCampaignUnit,floor)
      ??projectHollowSoulFloor(room,bounds,plateUnitsPerCampaignUnit,floor);
    const fixtures=(local?[]:hollowSoulFixtures[room]??[]).map(mark=>({...point(mark),style:mark.style}));
    map={id:'hollow-soul:'+room,name:roomLabel || room,campaign:'Hollow Soul',
      platforms:[[0,floor,roomWidth]],spawn:[roomWidth/2,floor],
      room:{floor,width:roomWidth,depth:roomDepth,landmarks,barriers,fixtures,signature,
        ...(local?{floorMesh,editionYard:view.editionYard,editionParkedBike:view.editionParkedBike,
          editionTransform:{minX:bounds.minX,maxY:bounds.maxY,scale:plateUnitsPerCampaignUnit}}:floorMesh ? {floorMesh,approaches:projectHollowSoulApproaches(room,bounds,plateUnitsPerCampaignUnit,floor),
          scenery:projectHollowSoulScenery(room,bounds,plateUnitsPerCampaignUnit)} : {})}};
  }
  // Campaign yaw zero faces +v. The plate displays +v toward -Z.
  const campaign=session==='campaign' || isLocalEdition(session);
  const yaw=campaign && Number.isFinite(avatar.facing) ? Math.PI-avatar.facing : Math.atan2(heading.lookX,heading.lookZ);
  const lookX=Math.round(Math.sin(yaw)*BASIS_SCALE) || 0,lookZ=Math.round(Math.cos(yaw)*BASIS_SCALE) || 0;
  const actor = {...point(avatar), y:floor-(view.exploreFloor ? avatar.height??0 : 0)*plateUnitsPerCampaignUnit,
    lookX,lookZ,facing:lookX<0 ? -1 : 1, grounded:true, name:avatar.name || 'Hollow Soul'};
  if(campaign) actor.hollowSoulTraveler={heading:yaw,seated:view.mode==='riding',
    seatHeading:Number.isFinite(view.bike?.facing)?Math.PI-view.bike.facing:yaw};
  return {map, mapId:map.id, actor, devices:[], mode:'play', tick:view.revision*PLATE_HZ,
    notice:view.conversation?.label || roomLabel || room};
}

// The guest authority still owns the save and decides every admitted input.
// A cabinet visit only projects its committed view into the caller's MAX scene.
export function createHollowSoulScene({loadClient=createHollowSoulSession,connection=createEditionConnection(),onChange=()=>{}}={}) {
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
    } else if(isLocalEdition(session)) client=await createLocalEditionClient(session,connection);
    else client=await loadClient();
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
    if(!['campaign','rooms','design'].includes(session) && !isLocalEdition(session))throw Error('Unknown Hollow Soul session');
    const opening=Promise.resolve(operations.get(session)).then(async()=>{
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
    if(!['campaign','rooms','design'].includes(session) && !isLocalEdition(session))return false;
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

  return {open,prepareEntrance,close,input,getState,cabinetView:()=>cabinetView,retry:()=>retry?.() ?? false};
}
