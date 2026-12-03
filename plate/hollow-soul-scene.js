import {BASIS_SCALE, PLATE_HZ} from './plate-movement.js?v=void-20261202-1';
import {hollowSoulEntrance,projectHollowSoulApproaches,projectHollowSoulFloor,projectHollowSoulScenery} from './hollow-soul-floor.js';
import {hollowSoulFixtures} from './hollow-soul-native-fixtures.js';
import {hollowWalkView} from './hollow-soul-walk.js';

const guestBase = '/guest/api/hollow-soul/';
const firstOpenLock = 'hollow-soul:/guest/api/hollow-soul/session';
const directions = [
  {action:'north', label:'North', lookX:0, lookZ:-BASIS_SCALE},
  {action:'west', label:'West', lookX:-BASIS_SCALE, lookZ:0},
  {action:'south', label:'South', lookX:0, lookZ:BASIS_SCALE},
  {action:'east', label:'East', lookX:BASIS_SCALE, lookZ:0}
];
const mappedInput = {forward:'north', backward:'south', left:'west', right:'east', use:'interact'};
const plateUnitsPerCampaignUnit = 8;
const floor = 430;

async function loadCampaignClient() {
  const {createCampaignClient} = await import('/guest/plate/hollow-soul.js');
  return createCampaignClient(fetch, () => crypto.randomUUID(), () => ({api:guestBase, headers:{}}), firstOpenLock);
}

function campaignActions(view) {
  const offered = [...(view.guides ?? []), ...(view.offers ?? [])];
  const actions = [...(view.atLoadedControl ? [] : directions.map(({action,label}) => ({action,label}))), ...offered];
  if (view.offers?.length && !view.chooseByName) actions.push({action:'interact', label:'Use', shortcut:true});
  return actions;
}

function platePoint({x,y},bounds) {
  return {x:Math.round((x-bounds.minX)*plateUnitsPerCampaignUnit),
    z:Math.round((bounds.maxY-y)*plateUnitsPerCampaignUnit)};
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

function projectCampaign(view, heading,previous) {
  const {room, roomLabel, avatar, bounds} = view;
  if (typeof room !== 'string' || ![avatar?.x, avatar?.y, bounds?.minX, bounds?.maxX,
    bounds?.minY, bounds?.maxY].every(Number.isFinite) || bounds.maxX <= bounds.minX || bounds.maxY <= bounds.minY) {
    throw new Error('Hollow Soul did not supply the room geometry');
  }
  const point=mark=>platePoint(mark,bounds);
  const roomWidth = (bounds.maxX-bounds.minX)*plateUnitsPerCampaignUnit;
  const roomDepth = (bounds.maxY-bounds.minY)*plateUnitsPerCampaignUnit;
  const landmarks = (view.landmarks ?? []).map(mark => ({...point(mark), id:mark.id, label:mark.label}));
  if (view.bike?.room === room) landmarks.push({...point(view.bike), id:'bike', label:'Bike'});
  const barriers = (view.lowWalks ?? []).filter(walk=>walk.barred).map(walk => ({
    from:point(walk.bar.from), to:point(walk.bar.to)
  }));
  const signature=JSON.stringify([room,bounds,landmarks,barriers]);
  let map=previous;
  if(!map || map.room.signature!==signature) {
    const floorMesh=view.exploreFloor?.(view,plateUnitsPerCampaignUnit,floor)
      ??projectHollowSoulFloor(room,bounds,plateUnitsPerCampaignUnit,floor);
    const fixtures=(hollowSoulFixtures[room]??[]).map(mark=>({...point(mark),style:mark.style}));
    map={id:'hollow-soul:'+room,name:roomLabel || room,campaign:'Hollow Soul',
      platforms:[[0,floor,roomWidth]],spawn:[roomWidth/2,floor],
      room:{floor,width:roomWidth,depth:roomDepth,landmarks,barriers,fixtures,signature,
        ...(floorMesh ? {floorMesh,approaches:projectHollowSoulApproaches(room,bounds,plateUnitsPerCampaignUnit,floor),
          scenery:projectHollowSoulScenery(room,bounds,plateUnitsPerCampaignUnit)} : {})}};
  }
  const actor = {...point(avatar), y:floor-(view.exploreFloor ? avatar.height??0 : 0)*plateUnitsPerCampaignUnit,
    lookX:heading.lookX, lookZ:heading.lookZ,
    facing:heading.lookX<0 ? -1 : 1, grounded:true, name:avatar.name || 'Hollow Soul'};
  return {map, mapId:map.id, actor, devices:[], mode:'play', tick:view.revision*PLATE_HZ,
    notice:view.conversation?.label || roomLabel || room};
}

// The guest authority still owns the save and decides every admitted input.
// A cabinet visit only projects its committed view into the caller's MAX scene.
export function createHollowSoulScene({loadClient=loadCampaignClient, onChange=()=>{}}={}) {
  const clients=new Map(),operations=new Map();
  let mode='campaign',generation=0, visible=false, busy=false, view=null, plate=null, actions=[], heading=directions[0];
  let pending=Promise.resolve(), retry=null, status='';
  let cabinetView=hollowSoulEntrance(plateUnitsPerCampaignUnit,floor);

  function getState() {
    return {visible,busy,status,mode,canRetry:!!retry,view,actions,plate};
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
    } else client=await loadClient();
    clients.set(session,client);
    return client;
  }

  function run(operation, action, opening) {
    const visit=generation,session=mode;
    const prior=operations.get(session);
    busy=true;
    retry=null;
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
        plate=projectCampaign(next,nextHeading,plate?.map);
        cabinetView=plate;
        actions=campaignActions(next);
        view=next;
        heading=nextHeading;
        status='';
        return true;
      } catch (error) {
        if (!visible || visit!==generation) return false;
        const reopen=opening || [400,401,403,409,422].includes(error.status);
        retry=reopen ? () => run(api=>api.open(),null,true) : () => run(api=>api.retry(),action,false);
        status=opening ? 'Hollow Soul is currently unavailable.' :
          error.status===409 ? 'The campaign changed. Reopen the journal for the current position.' :
            'The campaign has not confirmed this action.';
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

  function prepareEntrance(session='campaign') {
    if(!['campaign','rooms','design'].includes(session))throw Error('Unknown Hollow Soul session');
    const opening=Promise.resolve(operations.get(session)).then(async()=>{
      const client=await clientFor(session);
      const view=await client.open();
      return {session,view,plate:projectCampaign(view,directions[0])};
    });
    operations.set(session,opening.catch(()=>{}));
    return opening;
  }

  function open(entrance='campaign') {
    const prepared=typeof entrance==='object'?entrance:null;
    const session=prepared?.session ?? (typeof entrance==='string'?entrance:'campaign');
    if (visible) return pending;
    if(!['campaign','rooms','design'].includes(session))return false;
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
    status='';
    view=null;
    plate=null;
    actions=[];
    onChange(getState());
  }

  function input(action) {
    const command=Object.hasOwn(mappedInput,action) ? mappedInput[action] : action;
    if (!visible || busy || retry || !actions.some(item=>item.action===command)) return false;
    return run(api=>api.input(command),command,false);
  }

  return {open,prepareEntrance,close,input,getState,cabinetView:()=>cabinetView,retry:()=>retry?.() ?? false};
}
