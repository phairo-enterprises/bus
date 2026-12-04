// The physical car moves one courtyard body from read-only trip coordinates.
// The other body belongs to the ordinary game simulation and keeps its own input.
import {PLATE_SCALE, BASIS_SCALE} from './plate-movement.js?v=void-20261202-1';
import {PLATE_UNITS_PER_METRE} from './plate-fields.js?v=void-20261202-1';

const hub='backup-strats';
const ticksPerMetre=PLATE_SCALE*PLATE_UNITS_PER_METRE;
const displacement=millimetres=>Math.round(millimetres*ticksPerMetre/1000);
const pointKeys=['tMs','xMm','yMm','zMm','yawMrad'];

export function createDrivingAvatars(settings, manualOverride=()=>false) {
  const prefs=settings && typeof settings==='object'?settings:{};
  let enabled=prefs.car!==false, manualPreference=typeof prefs.manual==='boolean'?prefs.manual:null;
  let details=prefs.details===true, car=null, anchor=null, route=null, stale=true, preview=null, telemetry=null;
  let revision=0;
  const controlsManual=()=>!enabled || !car || manualPreference===true || manualOverride();
  const resetDetails=()=>{preview=null;telemetry=null;};
  function configure(changes) {
    if(typeof changes.car==='boolean' && changes.car!==enabled) {
      enabled=changes.car;anchor=null;stale=true;resetDetails();
      if(!enabled)manualPreference=true;
    }
    if(typeof changes.manual==='boolean' && (changes.manual || enabled && car))manualPreference=changes.manual;
    if(typeof changes.details==='boolean'){
      details=changes.details;
      if(!details)resetDetails();
    }
    revision++;
  }
  function accept({trip,segment,sample,preview:lines}={},spawn) {
    if(!enabled || typeof trip!=='string' || !Number.isSafeInteger(segment) || !sample ||
       !pointKeys.every(k=>Number.isSafeInteger(sample[k])))return false;
    const sameTrip=route?.trip===trip;
    if(sameTrip && (segment<route.segment || (segment===route.segment && sample.tMs<=route.time)))return false;
    if(!anchor || !sameTrip || segment!==route.segment) {
      const p=car??spawn;
      if(!p || ![p.x,p.y,p.z].every(Number.isFinite))return false;
      anchor={x:Math.round(p.x*PLATE_SCALE),y:Math.round(p.y*PLATE_SCALE),z:Math.round(p.z*PLATE_SCALE),
        forward:sample.xMm,right:sample.yMm,up:sample.zMm};
    }
    // Positive local forward maps to -Z, right to +X, height to decreasing plate Y.
    const x=anchor.x+displacement(sample.yMm-anchor.right),y=anchor.y-displacement(sample.zMm-anchor.up);
    const z=anchor.z-displacement(sample.xMm-anchor.forward),yaw=sample.yawMrad/1000;
    car={id:'local-comma-car',kind:'vehicle',name:'Gravy Guy · Car',x:x/PLATE_SCALE,y:y/PLATE_SCALE,z:z/PLATE_SCALE,
      lookX:Math.round(Math.sin(yaw)*BASIS_SCALE),lookZ:-Math.round(Math.cos(yaw)*BASIS_SCALE),
      facing:Math.sin(yaw)<0?-1:1,grounded:true};
    route={trip,segment,time:sample.tMs};
    stale=false;preview=details?lines??null:null;telemetry=details?sample.telemetry??null:null;revision++;
    return true;
  }
  function view(state) {
    if(!enabled || !car || state.mapId!==hub || state.map.waitRoom || state.mode!=='play')return state;
    const manual=controlsManual();
    return {...state,actor:manual?state.actor:car,
      drivingBodies:{car,manual:manual?{...state.actor,id:'local-comma-manual',kind:'player',name:'Gravy Guy · Manual',manualDrivingBody:true}:null},
      ...(manual?{}:{arrival:String(state.arrival)+'/car',castMember:null}),
      commaRoad:details && !stale && preview?{actor:car,preview}:null};
  }
  return {accept,configure,view,markStale(){if(!stale){stale=true;resetDetails();revision++;}},
    get pose(){return enabled?car:null;},get enabled(){return enabled;},get manual(){return controlsManual();},
    get details(){return details;},get fresh(){return enabled && !!car && !stale;},
    get reading(){return telemetry;},get revision(){return revision;},
    preferences:()=>({car:enabled,manual:manualPreference,details})};
}

// The two local game entities are independent of the multiplayer roster. In
// first person only the camera's own body is hidden, exactly once.
export function forEachDrivingBody(state,firstPerson,draw) {
  const bodies=state.drivingBodies;
  if(!bodies)return;
  if(!firstPerson || bodies.manual)draw(bodies.car);
  if(!firstPerson && bodies.manual)draw(bodies.manual);
}
