import {creatorLocation} from './creator-atlas.js';
import {unitsPerMetre} from './community-geometry.js';

// The text view sends the same inputs as the command board. Positions are
// sampled from the current world or cabinet authority after the input arrives.
const hub = 'backup-strats';
const directionLabels = [
  ['forward','Step forward'], ['backward','Step backward'],
  ['left','Step left'], ['right','Step right']
];

export function createTextNavigation({game,world,maps,districtCourses,devices,guestScene,
  enterMap,selectDevice,hold,use,setManualDriving,dismountCar,prepareMovement,isOpen,setTimer=setTimeout,clearTimer=clearTimeout}) {
  const pulses = new Map();

  function lift(action) {
    if (!pulses.has(action)) return;
    clearTimer(pulses.get(action));
    pulses.delete(action);
    hold(action,'text-world',false);
  }
  function release() {
    for (const action of pulses.keys()) lift(action);
  }
  function pulse(action) {
    // A second press extends its step. Reversing direction cancels the first.
    const opposite = {left:'right',right:'left',forward:'backward',backward:'forward'}[action];
    lift(opposite);
    if (pulses.has(action)) clearTimer(pulses.get(action));
    else hold(action,'text-world',true);
    pulses.set(action,setTimer(()=>lift(action),300));
    return true;
  }
  function entries() {
    const guest = guestScene();
    const destinations = [], controls = [];
    const add = (list,id,label,run,info={}) => list.push({id,label,run,...info});
    const destination = (id,label,group,run,info) => add(destinations,id,label,run,{group,...info});
    const control = (id,label,run) => add(controls,id,label,run);
    if (guest) {
      destination('return:cabinet','Return to cabinet','Cabinet',guest.leave);
      for (const item of guest.actions) control(item.id,item.label,item.run);
      if (guest.movable) {
        for (const [id,label] of directionLabels) control(id,label,()=>pulse(id));
      }
      return {state:guest.state,guest:true,destinations,controls,notice:guest.notice};
    }

    const state = game.driving.view(world.view(game.getState()));
    const session = world.status();
    const rooms = world.waitRooms;
    const inRoom = rooms.available() && rooms.state().currentId;
    const digital = world.portalState?.realm && world.portalState.realm!=='world';
    const ready = !session.holdScene && !['interrupted','joining'].includes(session.mode);
    const moving = ready && state.mode==='play';
    if (moving && state.drivingBodies) {
      const focused=Boolean(state.drivingBodies.camera);
      const {mounted}=state.drivingBodies;
      if (focused || game.driving.available) {
        const label=focused?(mounted?'Seat view':'Avatar view'):'View Car';
        control(focused?'manual-avatar':'car-avatar',label,()=>setManualDriving(focused));
      }
      if (mounted) {
        control('dismount-car','Dismount',()=>{release();dismountCar();});
        return {state,guest:false,destinations,controls,notice:state.notice};
      }
    }
    if (moving) {
      for (const [id,label] of directionLabels) {
        if (['left','right'].includes(id) || state.map.depthCourse || state.map.space)
          control(id,label,()=>pulse(id));
      }
      for (const [admitted,id,label] of [
        [state.hasJump,'jump','Jump'], [state.hasDash,'dash','Dash'], [state.hasClutch,'clutch','Roll'],
        [state.canWarp,'teleport',state.canRecall?'Recall':'Warp'], [state.canDive,'dive','Dive'],
        [state.equipment?.gun,'shoot','Fire'], [state.equipment?.modeCount>1,'switchMode','Change weapon mode']
      ]) if (admitted) control(id,label,()=>pulse(id));
      control('use','Use nearby object',use);
    }

    if (ready && !inRoom && !digital && !state.map.cabinetExhibit) {
      const plate = world.activePlateId || world.sharedPlateId;
      if (plate) {
        destination('return:plate','Leave current plate','Destinations',()=>world.live()?world.leaveSharedPlate():world.leavePlate());
      } else {
        if (state.map.worldActivity || state.mapId===hub) {
          for (const [label,id] of world.actions)
            destination('activity:'+id,label,'Activities',()=>world.action(id));
        }
        if (!state.map.worldActivity) {
          const travelInfo=place=>{
            const reason=world.travelUnavailable?.(place);
            return reason?{available:false,reason}:{};
          };
          for (const place of world.places) {
            const address=place.exampleRouteId??place.id,info=travelInfo(place);
            if(address!==place.id)info.alias='place:'+place.id;
            destination('place:'+address,place.name,place.exampleId?'Featured compilations':place.type==='city'?'Community plates':'Places',
              ()=>world.go({id:address}),info);
            if(place.exampleDestination)
              destination('play:'+address,'Enter '+place.name,'Playable excerpts',()=>world.playCityExample(place.exampleId,place.exampleDestination));
            if (place.type==='city' && world.canEditPlaces() && (!world.live() || world.canPlaySharedPlate))
              destination('play:'+place.id,'Play on '+place.name,'Plate play',()=>world.live()?world.playSharedPlate(place.id):world.enterPlate(place.id));
          }
          for (const place of districtCourses)
            destination('place:'+place.id,place.name,place.campaign+' supercut',()=>world.go(place),travelInfo(place));
          if (!world.live()) {
            for (const device of devices)
              destination('cabinet:'+device.id,device.name,'Cabinets',()=>selectDevice(device.id));
            if (state.mapId!==hub)
              destination('map:'+hub,'Return to courtyard','Destinations',()=>enterMap(hub));
            for (const map of maps) {
              if (map.id===state.mapId) continue;
              const locked = map.campaign==='Dev Spiral' && !state.unlocked;
              destination('map:'+map.id,map.name,map.campaign || 'Maps',()=>enterMap(map.id),
                locked?{available:false,reason:'Find the secret in Subgame Zero to unlock the Dev Spiral.'}:{});
            }
          }
        }
      }
    }
    return {state,guest:false,destinations,controls,notice:state.notice};
  }
  const publicEntry = ({run,...entry})=>entry;
  function read() {
    const {state,guest,destinations,controls,notice} = entries();
    const actor = state?.actor;
    let location=state?.map.name || 'Cabinet entrance';
    if (!guest && state.mapId===hub && !state.map.waitRoom) {
      const plateId=world.sharedPlateId || world.activePlateId;
      const place=world.places.find(p=>p.id===plateId) || world.nearby(actor) ||
        world.places.find(p=>p.arrival && Math.hypot(p.arrival.x-actor.x,p.arrival.y-actor.y,p.arrival.z-actor.z)<unitsPerMetre);
      const area=place?.name || creatorLocation(state.map,actor);
      if (area) location+=' · '+area;
    }
    return {location, guest, actorName:actor?.name || '',
      position:actor?{x:actor.x,y:actor.y,z:actor.z}:null, notice:notice || '',
      destinations:destinations.map(publicEntry),controls:controls.map(publicEntry)};
  }
  async function perform(key,id) {
    if (!isOpen()) throw Error('Open the world text view to navigate.');
    const scene = entries();
    const item = scene[key].find(entry=>entry.id===id || entry.alias===id);
    if (!item || item.available===false)
      throw Error(item?.reason || 'This action is unavailable at the current location.');
    if (key==='destinations') release();
    else if (!scene.guest && id!=='car-avatar' && id!=='manual-avatar') prepareMovement();
    const result = await item.run();
    if (result===false) throw Error(id==='use'?'Nothing is within reach.':'The world did not accept this action.');
    return true;
  }
  return {read,travel:id=>perform('destinations',id),act:id=>perform('controls',id),release};
}
