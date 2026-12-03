import {BASIS_SCALE, PLATE_HZ} from './plate-movement.js?v=void-20261202-1';
import {hollowSoulEntrance,projectHollowSoulFloor} from './hollow-soul-floor.js';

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

function projectCampaign(view, heading) {
  const {room, roomLabel, avatar, bounds} = view;
  if (typeof room !== 'string' || ![avatar?.x, avatar?.y, bounds?.minX, bounds?.maxX,
    bounds?.minY, bounds?.maxY].every(Number.isFinite) || bounds.maxX <= bounds.minX || bounds.maxY <= bounds.minY) {
    throw new Error('Hollow Soul did not supply the room geometry');
  }
  const point = ({x,y}) => ({x:Math.round((x-bounds.minX)*plateUnitsPerCampaignUnit),
    z:Math.round((bounds.maxY-y)*plateUnitsPerCampaignUnit)});
  const roomWidth = (bounds.maxX-bounds.minX)*plateUnitsPerCampaignUnit;
  const roomDepth = (bounds.maxY-bounds.minY)*plateUnitsPerCampaignUnit;
  const landmarks = (view.landmarks ?? []).map(mark => ({...point(mark), id:mark.id, label:mark.label}));
  if (view.bike?.room === room) landmarks.push({...point(view.bike), id:'bike', label:'Bike'});
  const barriers = (view.lowWalks ?? []).filter(walk=>walk.barred).map(walk => ({
    from:point(walk.bar.from), to:point(walk.bar.to)
  }));
  const floorMesh=projectHollowSoulFloor(room,bounds,plateUnitsPerCampaignUnit,floor);
  const layout = {floor, width:roomWidth, depth:roomDepth, landmarks, barriers,
    ...(floorMesh ? {floorMesh} : {})};
  const map = {id:'hollow-soul:'+room, name:roomLabel || room, campaign:'Hollow Soul',
    platforms:[[0,floor,roomWidth]], spawn:[roomWidth/2,floor],
    room:{...layout, signature:JSON.stringify(layout)}};
  const actor = {...point(avatar), y:floor, lookX:heading.lookX, lookZ:heading.lookZ,
    facing:heading.lookX<0 ? -1 : 1, grounded:true, name:avatar.name || 'Hollow Soul'};
  return {map, mapId:map.id, actor, devices:[], mode:'play', tick:view.revision*PLATE_HZ,
    notice:view.conversation?.label || roomLabel || room};
}

// The guest authority still owns the save and decides every admitted input.
// A cabinet visit only projects its committed view into the caller's MAX scene.
export function createHollowSoulScene({loadClient=loadCampaignClient, onChange=()=>{}}={}) {
  let client, generation=0, visible=false, busy=false, view=null, plate=null, actions=[], heading=directions[0];
  let pending=Promise.resolve(), retry=null, status='';
  let cabinetView=hollowSoulEntrance(plateUnitsPerCampaignUnit,floor);

  function getState() {
    return {visible,busy,status,canRetry:!!retry,view,actions,plate};
  }

  function run(operation, action, opening) {
    const visit=generation;
    const prior=pending;
    busy=true;
    retry=null;
    status=opening ? 'Opening Hollow Soul…' : 'Waiting for Hollow Soul…';
    onChange(getState());
    pending=(async()=>{
      await prior;
      if (!visible || visit!==generation) return false;
      try {
        client ??= await loadClient();
        if (!visible || visit!==generation) return false;
        const next=await operation(client);
        if (!visible || visit!==generation) return false;
        const nextHeading=directions.find(direction=>direction.action===action) ?? heading;
        plate=projectCampaign(next,nextHeading);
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
    return pending;
  }

  function open() {
    if (visible) return pending;
    visible=true;
    generation++;
    return run(api=>api.open(),null,true);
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

  return {open,close,input,getState,cabinetView:()=>cabinetView,retry:()=>retry?.() ?? false};
}
