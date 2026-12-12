import {jungleRace} from './shared-jungle.js';
import {recoveredJungle} from './recovered-jungle.js';
import {sharedJungleGround} from './shared-jungle-ground.js';
import {surveyedTerrain,modelPoint} from './recovered-terrain.js';
import {standingOn} from './survey-support.js';
import {spiralPlates} from './dev-spiral-path.js';
import {WORLD_PLACES} from './world-landmarks.js?v=void-20261202-1';
import {deviceSolid} from './arcade-court.js?v=void-20261202-1';
import {landmarkSolids} from './community-geometry.js';
import {restaurantCounter,restaurantSections} from './restaurant-sections.js';

const course=recoveredJungle(jungleRace);
const terrain=surveyedTerrain();
const firstSupport=terrain.footprints.get('s9-tee-01-005');
const entryPlate={id:firstSupport.id,...firstSupport.box};
const origin=terrain.space.plates.find(p=>p.id==='s9-basin-03-001');
// Keep the native geometry as the sole floor. Device, use position and
// collision are registered together, away from the stage and the race line.
const cabinets={
  'subgame-0':[101,-211], 'subgame-2':[109,-209], 'subgame-3':[87,-211],
  'subgame-1':[81,-211], 'subgame-4':[67,-211], 'subgame-5':[61,-211],
  'subgame-6':[55,-211], 'subgame-7':[49,-211], 'subgame-8':[41,-211],
  'backup-strats-card':[83,-199], 'backup-strats-pocket':[103,-197],
  'hollow-soul':[41,-195],
  'drive-rat-race':[111,-203], 'drive-revive':[75,-201], 'propeller-ride':[69,-195]
};
const landmarks={
  spiral:[115,-196.5],rat:[105,-207],house:[99,-201],peer:[81,-206],
  halo:[63,-204],gears:[47,-201]
};
function supported(x,z,height=224,radius=125){
  const [px,,pz]=modelPoint([x,0,z]);
  const support=terrain.space.plates.find(p=>p.region==='basin' && px>=p.minX&&px<=p.maxX&&pz>=p.minZ&&pz<=p.maxZ);
  const feet=support&&standingOn(terrain.space,px,pz,support.id,height,radius);
  if(!feet)throw Error('Unregistered site at '+x+', '+z);
  return {x:feet[0],y:feet[1],z:feet[2]};
}
function registeredStation(device){
  const location=cabinets[device.id];
  if(!location || device.workshop)return device;
  return {...device,...supported(...location)};
}
function cabinetBodies(device){
  const mount={deviceId:device.id,bottom:device.y};
  const shell={...deviceSolid(device),...mount};
  if(device.form==='cockpit')return [shell,{...mount,x:device.x,z:device.z+62,halfWidth:18,halfDepth:5,top:device.y-39}];
  if(device.form==='propeller')return [shell,...[-31,31].map(dx=>({...mount,x:device.x+57+dx,
    z:device.z-13,halfWidth:3,halfDepth:3,top:device.y-206}))];
  return [shell];
}
function registeredPlaces(source){
  const places=[];
  let extra=0;
  for(const place of source){
    const point=landmarks[place.id];
    if(!point && !place.exampleOnly)continue;
    const i=point?-1:extra++;
    const site=point??[41+i%6*6,-172+Math.floor(i/6)*5];
    const p=supported(...site);
    const arrival=place.id==='spiral'?{...p,x:p.x-32}:
       {...p,x:p.x+place.arrival.x-place.x,z:p.z+place.arrival.z-place.z};
    places.push({...place,...p,arrival});
  }
  return places;
}
function registeredExterior(hub,places,devices){
  const original=hub.space;
  const plates=[...spiralPlates,...original.plates.filter(p=>p.workshop || p.region==='chat-plate')];
  const solids=[...devices.filter(d=>!d.workshop).flatMap(cabinetBodies),...places.flatMap(landmarkSolids),
    ...restaurantSections(places).filter(p=>p.placeId!=='backup-strats').map(restaurantCounter),
    ...original.solids.filter(p=>p.workshop)];
  const roundSolids=(original.roundSolids??[]).filter(p=>p.workshop);
  const {floor,radius,gravityFluid}=original;
  let {minX,width,minZ,maxZ}=course.space;
  for(const p of plates){
    minX=Math.min(minX,p.minX);width=Math.max(width,p.maxX);
    minZ=Math.min(minZ,p.minZ);maxZ=Math.max(maxZ,p.maxZ);
  }
  for(const s of [...solids,...roundSolids]){
    minX=Math.min(minX,s.x-s.halfWidth);width=Math.max(width,s.x+s.halfWidth);
    minZ=Math.min(minZ,s.z-s.halfDepth);maxZ=Math.max(maxZ,s.z+s.halfDepth);
  }
  return {floor,radius,gravityFluid,spawnZ:course.space.spawnZ,minX,width,minZ,maxZ,
    plates,solids,roundSolids,terrainRevision:terrain.digest};
}

export function sharedJungleWorld(hub){
  if(hub.worldFoundation===true)return hub;
  const old=hub.worldLayout;
  const devices=hub.devices.map(registeredStation);
  const places=registeredPlaces(old?.places??WORLD_PLACES);
  const exterior=registeredExterior(hub,places,devices);
  const worldLayout={...old,places,space:exterior,drifts:new Map(),
    signature:'s9-'+terrain.digest+';'+(old?.signature??'')};
  const world=sharedJungleGround({...hub,devices,worldFoundation:true,entryPlate,worldLayout,
    space:exterior,spawn:course.spawn},course);
  // Existing homes resolve their fallback support from the first terrain
  // plate. The measured basin covers the original saved home coordinates.
  const s=world.space;
  s.plates=[origin,...s.plates.filter(p=>p!==origin)];
  s.populationSites=s.plates;
  s.residentSupport=new Map(s.plates.map(p=>[p.id,p]));
  world.platforms=s.plates.map(p=>[p.minX,p.floor,p.maxX-p.minX]);
  return world;
}
