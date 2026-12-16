// One local car. Player controls, saves and multiplayer keep the
// existing World avatar. Only a deliberate ride attaches the local view to a seat.
import {stationSeat,stationApproach} from './arcade-district.js';
import {createCinematicCamera} from './cinematic-camera.js';
import {createCameraViewState} from './plate-camera.js';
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
function carOrigin(spawn){
  const norm=Math.hypot(spawn.lookX,spawn.lookZ);
  return {...stationApproach({...spawn,normalX:norm?spawn.lookX/norm:0,normalZ:norm?spawn.lookZ/norm:-1}),y:spawn.y};
}
const carBody={id:'local-comma-car',kind:'vehicle',name:'Comma · Local origin'};

export function createDrivingAvatars(settings) {
  const prefs=settings && typeof settings==='object'?settings:{};
  let enabled=prefs.car!==false, mounted=false, camera=null;
  let details=prefs.details===true, car=null, anchor=null, route=null, stale=true, preview=null, telemetry=null;
  let revision=0;
  // A mounted renderer supplies the same state used by pinch, wheel,
  // keyboard, bumper and the camera page. Standalone playback has no renderer.
  let lens=null,activeCamera=null,bearing=0,pan=0,tilt=0;
  function bindCamera(read){activeCamera=read;}
  function selectCamera(next){
    if(next!==null && (!enabled || !car || (stale && !camera) || !['director','follow'].includes(next)))return false;
    if(next!==camera){
      if(activeCamera){
        if(!next)lens?.focusVehicle(null);
        else {
          const current=activeCamera();
          if(lens && lens!==current)lens.focusVehicle(null);
          current.focusVehicle(next);
          lens=current;
        }
        if(!next)lens=null;
      }else lens=next?createCameraViewState(next):null;
      camera=next;
      pan=tilt=0;revision++;
    }
    return true;
  }
  function orbitCamera(dx,dy){
    if(!camera)return false;
    if(Number.isFinite(dx))pan=(pan-dx*.008)%(Math.PI*2);
    if(Number.isFinite(dy))tilt=(tilt+dy*.006)%(Math.PI*2);
    revision++;return true;
  }
  function zoomCamera(value){
    if(!lens)return false;
    const before=lens.zoom;
    lens.setZoom(value);
    if(before!==lens.zoom)revision++;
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
      if(!enabled){mounted=false;selectCamera(null);car=null;route=null;}
    }
    if(typeof changes.manual==='boolean')selectCamera(changes.manual?null:'director');
    if(typeof changes.details==='boolean'){
      details=changes.details;
      if(!details)resetDetails();
    }
    revision++;
  }
  // A confirmed connection can precede the first observation. Use the same
  // local approach as a measured arrival, without inventing an observed
  // position, heading, trip, preview or clock.
  function park({actor,map,mapId}){
    if(!enabled||route||mapId!==hub||map.waitRoom||![actor.x,actor.y,actor.z].every(Number.isFinite))return false;
    if(!car){
      const p=carOrigin(actor);
      const support=supportedPoint(map,p.y,[[p.x,p.z]])??besideCar(map,actor);
      car={...carBody,...(support??p),grounded:!!support};
      // Before the first fix, retain the resident's viewing direction
      // without adding a heading to the unmeasured body.
      bearing=Math.atan2(-actor.lookX,-actor.lookZ)||0;
    }
    if(stale){stale=false;revision++;}
    return true;
  }
  function accept({trip,segment,sample,preview:lines}={},spawn) {
    if(!enabled || typeof trip!=='string' || !Number.isSafeInteger(segment) || !sample ||
       !pointKeys.every(k=>Number.isSafeInteger(sample[k])))return false;
    const sameTrip=route?.trip===trip;
    if(sameTrip && (segment<route.segment || (segment===route.segment && sample.tMs<=route.time)))return false;
    if(!anchor || !sameTrip || segment!==route.segment) {
      if(!car && (!spawn || ![spawn.x,spawn.y,spawn.z].every(Number.isFinite)))return false;
      const p=car??carOrigin(spawn);
      anchor={x:Math.round(p.x*PLATE_SCALE),y:Math.round(p.y*PLATE_SCALE),z:Math.round(p.z*PLATE_SCALE),
        forward:sample.xMm,right:sample.yMm,up:sample.zMm};
    }
    // Positive local forward maps to -Z, right to +X, height to decreasing plate Y.
    const x=anchor.x+displacement(sample.yMm-anchor.right),y=anchor.y-displacement(sample.zMm-anchor.up);
    const z=anchor.z-displacement(sample.xMm-anchor.forward),yaw=sample.yawMrad/1000;
    if(![x,y,z].every(Number.isSafeInteger))return false;
    bearing=-yaw;
    car={...carBody,x:x/PLATE_SCALE,y:y/PLATE_SCALE,z:z/PLATE_SCALE,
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
      lookX:car.lookX??state.actor.lookX,lookZ:car.lookZ??state.actor.lookZ,facing:car.facing??state.actor.facing,lookPitch:0,lookRoll:0,
      vx:0,vy:0,vz:0,grounded:true,inVoid:false,eyeManeuver:false}:state.actor;
    return {...state,actor,drivingBodies:{car,manual:actor,mounted,camera,bearing,
      zoom:lens?.zoom,yaw:camera==='follow'?bearing+pan:pan,pitch:tilt},
      commaRoad:details && !stale && preview?{actor:car,preview}:null};
  }
  function presentDemo(demo,resident){
    if(!camera || !car || resident.mapId!==hub || resident.map.waitRoom)return demo;
    // The selected runner joins the other Demo actors for this frame.
    // Only the resident supplies the visibility origin. Keep the Demo's
    // cinematic shot out of the car director's independent shot history.
    return view({...demo,actor:resident.actor,peers:[demo.actor,...demo.peers],demoCamera:undefined});
  }
  function markStale(){
    if(stale)return;
    stale=true;resetDetails();
    // A parked placeholder has no last measurement. The resident remains on
    // the supported boarding surface even while the seat supplies the view.
    if(!route){car=null;selectCamera(null);mounted=false;}
    revision++;
  }
  // Change only the local presentation origin. The next relative delta,
  // original sample, clock and stale interval keep their previous meaning.
  function locate({x,y,z}){
    if(!enabled || !car || stale || mounted || ![x,y,z].every(Number.isFinite))return false;
    if(anchor)for(const [axis,value] of Object.entries({x,y,z}))
      anchor[axis]+=Math.round((value-car[axis])*PLATE_SCALE);
    car={...car,x,y,z,grounded:true};revision++;
    return true;
  }
  return {park,accept,configure,view,presentDemo,bindCamera,selectCamera,setMounted,markStale,locate,orbitCamera,zoomCamera,
    get cameraZoom(){return lens?.zoom;},
    get pose(){return enabled?car:null;},get enabled(){return enabled;},get manual(){return !mounted;},
    get mounted(){return mounted;},get camera(){return camera;},
    get details(){return details;},get available(){return enabled && !!car && !stale;},
    get fresh(){return enabled && !!route && !stale;},
    get reading(){return telemetry;},get revision(){return revision;},
    // A previous view selection never boards or moves the player on reload.
    preferences:()=>({car:enabled,details})};
}

// The regular player pass already draws the resident. Hide the local car
// only from the occupied seat. A parked heading stays presentation-only.
export function forEachDrivingBody(state,firstPerson,draw) {
  const bodies=state.drivingBodies;
  if(bodies?.car && !(firstPerson && bodies.mounted))draw(bodies.car,bodies.bearing??0);
}

// The lens can follow a subject without borrowing the subject's eyes.
// The regular avatar still supplies clipping, depth, controls and the map.
export function drivingLens(state,options){
  const bodies=state.drivingBodies;
  if(!bodies?.camera || options.opticalEye || options.newsroomExpanded || options.scoped ||
      options.program || state.demoCamera)return null;
  return {view:bodies.camera,zoom:bodies.zoom??1,yaw:bodies.yaw??0,pitch:bodies.pitch??0,target:bodies.car};
}
// Keep automatic cuts separate from the resident director's pinned station
// and orbit. Only the shot solver sees a different subject on this frame.
export function createCarDirector(){
  const director=createCinematicCamera();
  let scene;
  return (lens,camera,center,map,aspect)=>{
    if(map!==scene){scene=map;director.mount(scene,[]);}
    const car=lens.target;
    director.restore(lens.yaw??0,lens.pitch??0);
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
export function atCarDoor(actor,car){
  return car.grounded && actor.grounded && !actor.inVoid &&
    Math.hypot(actor.x-car.x,actor.z-car.z)<interactionReach && Math.abs(actor.y-car.y)<=interactionHeight;
}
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
    return !d.mounted && d.available && !state.terrainLoading && available(state);
  }
  function canBoard(state=game.getState()){
    const {actor}=state,car=d.pose;
    return canVisit(state) && atCarDoor(actor,car);
  }
  function visit(action){
    const state=game.getState();
    sync(state);
    if(action==='dismount'){
      if(!d.mounted)return false;
      // If the last sample expired or ended over a gap, the parked body
      // already occupies the previous supported surface.
      const landing=d.available && besideCar(state.map,d.pose,d.fresh?d.pose:state.actor);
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
    const facing=d.fresh?d.pose:state.actor;
    const landing=besideCar(state.map,d.pose,facing);
    return Boolean(landing && game.placeActor({...landing,lookX:facing.lookX,lookZ:facing.lookZ},{arrival:true}));
  }
  return {canVisit,canBoard,visit,sync};
}

export function besideCar(map,car,facing=car){
  if(!map?.space?.plates || !car)return null;
  const norm=Math.hypot(facing.lookX,facing.lookZ);
  if(!norm)return null;
  const rightX=-facing.lookZ/norm,rightZ=facing.lookX/norm;
  // Keep the original 48-unit separation on either side. The cabinet
  // approach provides a third candidate behind the car.
  const rear=stationApproach({...car,normalX:-facing.lookX/norm,normalZ:-facing.lookZ/norm});
  const points=[[car.x+48*rightX,car.z+48*rightZ],[car.x-48*rightX,car.z-48*rightZ],[rear.x,rear.z]];
  return supportedPoint(map,car.y,points);
}
function supportedPoint(map,level,points){
  const {space}=map,{radius}=space;
  for(const [px,pz] of points){
    const x=Math.round(px*PLATE_SCALE)/PLATE_SCALE,z=Math.round(pz*PLATE_SCALE)/PLATE_SCALE;
    const walls=wallProfiles(space,PLATE_SCALE);
    const hits=crossSection(space,x,z);
    const faces=hits.filter(f=>Math.abs(f.top-level)<=interactionHeight)
      .sort((a,b)=>Math.abs(a.top-level)-Math.abs(b.top-level));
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
