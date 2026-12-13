import {jungleRace} from './shared-jungle.js';
import {recoveredJungle} from './recovered-jungle.js';
import {sharedJungleGround} from './shared-jungle-ground.js';
import {surveyedTerrain,modelPoint,surveyPoint} from './recovered-terrain.js';
import {survey} from './recovered-blocks.js';
import {standingOn} from './survey-support.js';
import {spiralPlates,DEV_SPIRAL_LEVELS} from './dev-spiral-path.js';
import {translateTerrain} from './community-drift.js';
import {museumPlate} from './museum-anchors.js';
import {WORLD_PLACES} from './world-landmarks.js?v=void-20261202-1';
import {deviceSolid} from './arcade-court.js?v=void-20261202-1';
import {landmarkSolids} from './community-geometry.js';
import {restaurantCounter,restaurantSections} from './restaurant-sections.js';

const course=recoveredJungle(jungleRace);
const terrain=surveyedTerrain();
const firstSupport=terrain.footprints.get('s9-tee-01-005');
// Derive the recovery volume from the registered chamber itself. Keep
// the unbounded underside of the surrounding Spiral in the original Void.
function fluidBounds(points){
  const edge=(axis,combine)=>combine(...points.map(p=>p[axis]));
  return {minX:edge(0,Math.min),maxX:edge(0,Math.max),minZ:edge(2,Math.min),
    maxZ:edge(2,Math.max),bottom:edge(1,Math.max)};
}
function measuredChamber(){
  if(terrain.revision<9)return;
  const points=terrain.parts.filter(p=>/^s9-(wrap|wood)-/.test(p.assembly)).flatMap(p=>p.points);
  if(!points.length)return;
  const volume=fluidBounds(points);
  if(terrain.revision>=10){
    // R02, 08:34–08:39. Clip the long stone to the observed strip on the crest.
    // The deep exterior and the rest of the Spiral retain the existing Void.
    const bend=terrain.parts.filter(p=>p.assembly==='s9-cup-03').flatMap(p=>p.points);
    const ridge=survey.ridgeBand.map(surveyPoint);
    const corners=Object.freeze(ridge.map(([x,,z])=>Object.freeze([x,z])));
    volume.extensions=Object.freeze([Object.freeze(fluidBounds(bend)),
      Object.freeze({...fluidBounds(ridge),corners})]);
  }
  return Object.freeze(volume);
}
const chamber=measuredChamber();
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
  spiral:[115,-196.5],rat:[105,-207],house:[99,-201],peer:[81,-206]
};
// Four level joints of the eastern bend. The first two existing gangways
// end on the centre line. Each smaller floating landing extends into one
// edge of the walk. Keep the transverse route clear at both crossings.
const berths={
  'museum-dark-souls':[118,-184], 'museum-halo':[119,-358],
  'native-dock-crosswell':[120,-96], 'native-dock-tinwater':[121,96]
};
const museumOrigins=Object.freeze(Object.fromEntries(Object.entries(berths).map(([id,[n,dx]])=>{
  const {x,y,z}=DEV_SPIRAL_LEVELS[n-1].start;
  return [id,Object.freeze({x:x+dx,y,z})];
})));
function slip(id){
  const p=museumOrigins[id],anchor=museumPlate(id);
  return [p.x-anchor.x,p.z-anchor.z];
}
function translatedSlab(slab,id){
  const copy=structuredClone(slab);
  translateTerrain(copy,...slip(id));
  return copy;
}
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
  const places=[],projected=new Set();
  for(const place of source){
    // The original city object, local poses, Workshop attachments and
    // active drift share a single frame in the first turn of the Spiral.
    if(place.type==='city'||place.exampleOnly){places.push(place);continue;}
    if(place.museumGame && Object.hasOwn(museumOrigins,place.id)){
      const anchor=museumPlate(place.id);
      if(place.museumPositioned || place.driftTarget || place.x!==anchor.x || place.z!==anchor.z){
        places.push(place);continue;
      }
      const [dx,dz]=slip(place.id);
      const arrival={...place.arrival,x:place.arrival.x+dx,z:place.arrival.z+dz};
      projected.add(place.id);
      places.push({...place,...museumOrigins[place.id],arrival});
      continue;
    }
    const point=landmarks[place.id];
    if(!point)continue;
    const p=supported(...point);
    const arrival=place.id==='spiral'?{...p,x:p.x-32}:
       {...p,x:p.x+place.arrival.x-place.x,z:p.z+place.arrival.z-place.z};
    places.push({...place,...p,arrival});
  }
  return {places,projected};
}
function registeredExterior(hub,places,devices,projected){
  const original=hub.space;
  const plates=[...spiralPlates];
  const drifts=hub.worldLayout?.drifts;
  const named=new Set(places.filter(p=>p.type==='city'||p.exampleOnly||p.museumGame).map(p=>p.id));
  for(const slab of original.plates){
    if(slab.workshop || slab.region==='chat-plate'){plates.push(slab);continue;}
    if(slab.region==='museum-dock'){
      const id=slab.id.slice(0,-5);
      if(named.has(id) && Object.hasOwn(museumOrigins,id))plates.push(translatedSlab(slab,id));
      continue;
    }
    const id=slab.museumId??slab.dockId??slab.id;
    if(named.has(id))plates.push(projected.has(id)?translatedSlab(slab,id):slab);
  }
  // The drift owns the exact collision instances translated on every tick.
  const solids=[...devices.filter(d=>!d.workshop).flatMap(cabinetBodies),
    ...places.flatMap(p=>drifts?.get(p.id)?.carrying??landmarkSolids(p)),
    ...restaurantSections(places).filter(p=>p.placeId!=='backup-strats' && !drifts?.has(p.placeId)).map(restaurantCounter),
    ...original.solids.filter(p=>p.workshop)];
  const roundSolids=(original.roundSolids??[]).filter(p=>p.workshop);
  const {floor,radius}=original,fluid=original.gravityFluid;
  const gravityFluid=fluid && chamber && chamber.bottom>fluid.bottom ? {...fluid,chamber} : fluid;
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
  const {places,projected}=registeredPlaces(old?.places??WORLD_PLACES);
  const exterior=registeredExterior(hub,places,devices,projected);
  const worldLayout={...old,places,space:exterior,museumOrigins,drifts:old?.drifts??new Map(),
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
