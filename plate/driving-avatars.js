// One local measured entity. Player controls, saves and multiplayer keep the
// existing World avatar. Only a deliberate ride attaches the local view to a seat.
import {stationSeat,stationApproach} from './arcade-district.js';
import {createCinematicCamera} from './cinematic-camera.js';
import {crossSection} from './survey-support.js';
import {solidsInBounds} from './tectonic-plates.js';
import {wallProfiles,wallsAt} from './chamber-collision.js';
import {PLATE_SCALE, BASIS_SCALE, restsOnSurface} from './plate-movement.js?v=void-20261202-1';
import {PLATE_UNITS_PER_METRE} from './plate-fields.js?v=void-20261202-1';

const hub='backup-strats';
export const cockpitSeatHeight=-stationSeat({form:'cockpit',x:0,y:0,z:0}).y;
const ticksPerMetre=PLATE_SCALE*PLATE_UNITS_PER_METRE;
const displacement=millimetres=>Math.round(millimetres*ticksPerMetre/1000);
const pointKeys=['tMs','xMm','yMm','zMm','yawMrad'];

export function createDrivingAvatars(settings) {
  const prefs=settings && typeof settings==='object'?settings:{};
  let enabled=prefs.car!==false, mounted=false, camera=null;
  let details=prefs.details===true, car=null, anchor=null, route=null, stale=true, preview=null, telemetry=null;
  let revision=0;
  function selectCamera(next){
    if(next!==null && (!enabled || !car || (stale && !camera) || !['director','follow'].includes(next)))return false;
    if(next!==camera){camera=next;revision++;}
    return true;
  }
  function setMounted(next){
    if(next && (!enabled || !car || stale))return false;
    if(mounted!==next){mounted=next;revision++;}
    return true;
  }
  const resetDetails=()=>{preview=null;telemetry=null;};
  function configure(changes) {
    if(typeof changes.car==='boolean' && changes.car!==enabled) {
      enabled=changes.car;anchor=null;stale=true;resetDetails();
      if(!enabled){mounted=false;camera=null;car=null;route=null;}
    }
    if(typeof changes.manual==='boolean')selectCamera(changes.manual?null:'director');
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
      if(!car && (!spawn || ![spawn.x,spawn.y,spawn.z].every(Number.isFinite)))return false;
      const norm=spawn?Math.hypot(spawn.lookX,spawn.lookZ):0;
      const p=car??{...spawn,...stationApproach({...spawn,normalX:norm?spawn.lookX/norm:0,normalZ:norm?spawn.lookZ/norm:-1})};
      anchor={x:Math.round(p.x*PLATE_SCALE),y:Math.round(p.y*PLATE_SCALE),z:Math.round(p.z*PLATE_SCALE),
        forward:sample.xMm,right:sample.yMm,up:sample.zMm};
    }
    // Positive local forward maps to -Z, right to +X, height to decreasing plate Y.
    const x=anchor.x+displacement(sample.yMm-anchor.right),y=anchor.y-displacement(sample.zMm-anchor.up);
    const z=anchor.z-displacement(sample.xMm-anchor.forward),yaw=sample.yawMrad/1000;
    if(![x,y,z].every(Number.isSafeInteger))return false;
    car={id:'local-comma-car',kind:'vehicle',name:'Comma · Local origin',x:x/PLATE_SCALE,y:y/PLATE_SCALE,z:z/PLATE_SCALE,
      lookX:Math.round(Math.sin(yaw)*BASIS_SCALE),lookZ:-Math.round(Math.cos(yaw)*BASIS_SCALE),
      facing:Math.sin(yaw)<0?-1:1,grounded:true};
    route={trip,segment,time:sample.tMs};
    stale=false;preview=details?lines??null:null;telemetry=details?sample.telemetry??null:null;revision++;
    return true;
  }
  function view(state) {
    if(!enabled || !car || state.mapId!==hub || state.map.waitRoom ||
       (state.mode!=='play' && !(camera && state.mode==='demo')))return state;
    // Only the display and local text navigation receive the seated pose.
    // Keep identity, appearance and control ownership separate from telemetry.
    const actor=mounted?{...state.actor,x:car.x,y:car.y-cockpitSeatHeight,z:car.z,
      lookX:car.lookX,lookZ:car.lookZ,facing:car.facing,lookPitch:0,lookRoll:0,
      vx:0,vy:0,vz:0,grounded:true,inVoid:false,eyeManeuver:false}:state.actor;
    return {...state,actor,drivingBodies:{car,manual:actor,mounted,camera},
      commaRoad:details && !stale && preview?{actor:car,preview}:null};
  }
  function presentDemo(demo,resident){
    if(!camera || !car || resident.mapId!==hub || resident.map.waitRoom)return demo;
    // The selected runner joins the other Demo actors for this frame.
    // Only the resident supplies the visibility origin. Keep the Demo's
    // cinematic shot out of the car director's independent shot history.
    return view({...demo,actor:resident.actor,peers:[demo.actor,...demo.peers],demoCamera:undefined});
  }
  return {accept,configure,view,presentDemo,selectCamera,setMounted,markStale(){if(!stale){stale=true;resetDetails();revision++;}},
    get pose(){return enabled?car:null;},get enabled(){return enabled;},get manual(){return !mounted;},
    get mounted(){return mounted;},get camera(){return camera;},
    get details(){return details;},get fresh(){return enabled && !!car && !stale;},
    get reading(){return telemetry;},get revision(){return revision;},
    // A previous view selection never boards or moves the player on reload.
    preferences:()=>({car:enabled,details})};
}

// The regular player pass already draws the resident. The local car uses
// the existing peer sphere, hidden only from inside the occupied seat.
export function forEachDrivingBody(state,firstPerson,draw) {
  const bodies=state.drivingBodies;
  if(bodies?.car && !(firstPerson && bodies.mounted))draw(bodies.car);
}

// The lens can follow a subject without borrowing the subject's eyes.
// The regular avatar still supplies clipping, depth, controls and the map.
export function drivingLens(state,options){
  const bodies=state.drivingBodies;
  if(!bodies?.camera || options.opticalEye || options.newsroomExpanded || options.scoped ||
      options.program || state.demoCamera)return null;
  return {view:bodies.camera,zoom:1,target:bodies.car};
}
// Keep automatic cuts separate from the resident director's pinned station
// and orbit. Only the shot solver sees a different subject on this frame.
export function createCarDirector(){
  const director=createCinematicCamera();
  let scene;
  return (lens,camera,center,map,aspect)=>{
    if(map!==scene){scene=map;director.mount(scene,[]);}
    const car=lens.target;
    const shot=director.frame(camera,center,{map,actor:car},'auto',false,aspect);
    // Keep the selected station, but aim at the measured seat. A station's
    // authored area target can leave the car behind the touch controls.
    const target={x:car.x,y:car.y-cockpitSeatHeight,z:car.z};
    center.set(target.x,-target.y,target.z);
    return {...shot,target};
  };
}
export function followDrivingTarget(lens,camera,center,actor){
  if(lens?.view!=='follow')return;
  const p=lens.target;
  for(const v of [camera.position,center]){
    v.x+=p.x-actor.x;v.y+=actor.y-p.y;v.z+=p.z-actor.z;
  }
  camera.updateMatrixWorld();
}

const interactionReach=69,interactionHeight=58;
// Use the existing cabinet interaction reach and seating height.
// The simulation body stays parked during an observation ride, so a recording,
// network snapshot or autosave never acquires measured car coordinates.
export function createCarVisit(game,local){
  const d=game.driving;
  let parked=null;
  function available(state){
    return state.mode==='play' && state.mapId===hub && !state.map.waitRoom && !state.map.worldActivity &&
      !state.arcadeRide && !state.worldFlight && !state.courseLoading &&
      !state.actor.nookTrack && local(state);
  }
  function sync(state){
    if(!d.mounted)parked=null;
    if(d.mounted && (!parked || !available(state) || state.arrival!==parked.arrival)){
      d.setMounted(false);parked=null;game.clearInput();d.selectCamera(null);
    }
    if(d.camera && (state.mapId!==hub || state.map.waitRoom))d.selectCamera(null);
  }
  function canVisit(state=game.getState()){
    return !d.mounted && d.fresh && !state.terrainLoading && available(state);
  }
  function canBoard(state=game.getState()){
    const {actor}=state,car=d.pose;
    return canVisit(state) && actor.grounded && !actor.inVoid &&
      Math.hypot(actor.x-car.x,actor.z-car.z)<interactionReach && Math.abs(actor.y-car.y)<=interactionHeight;
  }
  function visit(action){
    const state=game.getState();
    sync(state);
    if(action==='dismount'){
      if(!d.mounted)return false;
      // If the last sample expired or ended over a gap, the parked body
      // already occupies the previous supported surface.
      const landing=d.fresh && besideCar(state.map,d.pose);
      d.setMounted(false);d.selectCamera(null);game.clearInput();parked=null;
      if(landing)game.placeActor(landing,{arrival:true});
      return true;
    }
    if(action==='ride'){
      if(!canBoard(state))return false;
      game.clearInput();parked={arrival:state.arrival};
      return d.setMounted(true);
    }
    if(action!=='teleport' || !canVisit(state))return false;
    const landing=besideCar(state.map,d.pose);
    return Boolean(landing && game.placeActor({...landing,lookX:d.pose.lookX,lookZ:d.pose.lookZ},{arrival:true}));
  }
  return {canVisit,canBoard,visit,sync};
}

export function besideCar(map,car){
  if(!map?.space?.plates || !car)return null;
  const {space}=map,{radius}=space;
  const norm=Math.hypot(car.lookX,car.lookZ);
  if(!norm)return null;
  const rightX=-car.lookZ/norm,rightZ=car.lookX/norm;
  // Keep the original 48-unit separation on either side. The cabinet
  // approach provides a third candidate behind the car.
  const rear=stationApproach({...car,normalX:-car.lookX/norm,normalZ:-car.lookZ/norm});
  const points=[[car.x+48*rightX,car.z+48*rightZ],[car.x-48*rightX,car.z-48*rightZ],[rear.x,rear.z]];
  for(const [px,pz] of points){
    const x=Math.round(px*PLATE_SCALE)/PLATE_SCALE,z=Math.round(pz*PLATE_SCALE)/PLATE_SCALE;
    const walls=wallProfiles(space,PLATE_SCALE);
    const hits=crossSection(space,x,z);
    const faces=hits.filter(f=>Math.abs(f.top-car.y)<=interactionHeight)
      .sort((a,b)=>Math.abs(a.top-car.y)-Math.abs(b.top-car.y));
    for(const {top:y} of faces){
      if(hits.some(h=>h.top<y && h.bottom>y-radius*2))continue;
      if([...solidsInBounds(map,x-radius,x+radius,z-radius,z+radius)].some(s=>
          s.top<y && Math.abs(s.x-x)<s.halfWidth+radius && Math.abs(s.z-z)<s.halfDepth+radius))continue;
      if(walls && [...wallsAt(walls,x*PLATE_SCALE,z*PLATE_SCALE)].some(w=>
          w.top<y*PLATE_SCALE && w.bottom>(y-radius*2)*PLATE_SCALE))continue;
      if(restsOnSurface(map,{x:x*PLATE_SCALE,y:y*PLATE_SCALE,z:z*PLATE_SCALE}))return {x,y,z};
    }
  }
  return null;
}
