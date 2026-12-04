import {forecastCityMotion} from './community-drift.js';
import {forecastTectonicCity} from './city-tectonics.js';
import {court} from './arcade-court.js';

const terrainCache=new WeakMap();

// The streaming courtyard's populationSites contains the full terrain registry,
// including unloaded tiles, authored foundations and assembled workshop plates.
function chartTerrain(space,tectonicIds){
  let entry=terrainCache.get(space);
  const cityKey=JSON.stringify([...tectonicIds]);
  if(!entry || entry.cityKey!==cityKey){
    const fixed=[],moving=[];
    for(const plate of space.plates){
      (plate.drifting || tectonicIds.has(plate.cityId??plate.id)?moving:fixed).push(plate);
    }
    if(space.populationSites){
      // Only the missing tile records come from the overview. The current
      // physical layout owns custom plates, carried slabs and joined rooms.
      const loaded=new Set(space.plates.map(p=>p.id));
      for(const p of space.populationSites)if(p.owner && !loaded.has(p.id))fixed.push(p);
    }
    const bounds={minX:space.minX??Infinity,maxX:space.width??-Infinity,
      minZ:space.minZ??Infinity,maxZ:space.maxZ??-Infinity};
    for(const plate of fixed)includeRect(bounds,plate);
    entry={fixed,moving,bounds,cityKey};
    terrainCache.set(space,entry);
  }
  return entry;
}

function includeRect(bounds,rect,dx=0,dz=0){
  bounds.minX=Math.min(bounds.minX,rect.minX+dx);
  bounds.maxX=Math.max(bounds.maxX,rect.maxX+dx);
  bounds.minZ=Math.min(bounds.minZ,rect.minZ+dz);
  bounds.maxZ=Math.max(bounds.maxZ,rect.maxZ+dz);
}

function survey(physical){
  const {halfWidth,halfDepth,footprint,attachments}=physical;
  const foundation=halfWidth>0 && halfDepth>0?{minX:-halfWidth,maxX:halfWidth,minZ:-halfDepth,maxZ:halfDepth}:null;
  // Current samples supply all occupied rectangles. Earlier body samples
  // stored the outer bound and the individual wings in separate fields.
  const parts=Array.isArray(footprint)?footprint:
    foundation && Array.isArray(attachments)?[foundation,...attachments]:null;
  const bounds=physical.bounds??(!Array.isArray(footprint)?footprint:null)??foundation;
  return {halfWidth,halfDepth,bounds:bounds?{...bounds}:null,...(parts?{footprint:parts}:{})};
}

function samplePlace(place,support,horizon,projections){
  const {id,name,type,x,y,z,color,museumGame,gameTitle}=place;
  const carrier=place.carrier??place;
  const physics=carrier.cityTectonics;
  if(physics && !projections.has(carrier))projections.set(carrier,forecastTectonicCity(carrier,horizon));
  const projection=projections.get(carrier);
  const offsetX=x-carrier.x,offsetZ=z-carrier.z;
  const destination=projection && physics.target?
    {x:physics.target.x+offsetX,z:physics.target.z+offsetZ}:place.driftTarget;
  const moving=destination&&(x!==destination.x||z!==destination.z);
  const target=moving?{x:destination.x,z:destination.z}:null;
  const movable=type==='city'||type==='community'||Boolean(museumGame)||Boolean(destination);
  const route=projection?{projected:{x:projection.projected.x+offsetX,z:projection.projected.z+offsetZ},
    remainingTicks:projection.remainingTicks}:moving?forecastCityMotion(x,z,target,place.driftClock,horizon):
      {projected:{x,z},remainingTicks:movable?0:null};
  const physical=place.cityTectonics;
  const cityTectonics=physical?{mass:physical.mass,visits:physical.visits,damage:physical.damage,
    genreId:physical.genreId,genreLabel:place.cityProfile?.genres?.find(g=>g.id===physical.genreId)?.label??
      place.cityProfile?.genres?.[0]?.label??physical.genreId,
    ...survey(physical),
    target:physical.target?{...physical.target}:null}:null;
  return {id,name,type,landmarkType:type,x,y,z,color,museumGame,gameTitle,
    exampleId:place.exampleId,exampleBasis:place.exampleBasis,exampleScope:place.exampleScope,
    subscribers:place.exampleRow?.subscribers??null,usage:place.exampleRow?.usage??null,
    support:type==='city'?(support?.(id)??null):null,
    target,...route,...(physical?{cityTectonics}:{}),
    ...(physical && projection?{projectedTectonics:{mass:projection.mass,damage:projection.damage}}:{})};
}

// A published selection can consist of many parts. Its first authored part
// provides one map pin per plate, including groups with no city of their own.
function communityPlaces(parts){
  const places=[],seen=new Set();
  for(const part of parts??[]){
    if(!part.community || seen.has(part.plateId))continue;
    seen.add(part.plateId);
    const ride=part.travel;
    const x=part.x+(ride?ride.city.x-ride.x:0),z=part.z+(ride?ride.city.z-ride.z:0);
    const goal=ride?.city.driftTarget;
    places.push({id:part.plateId,name:part.community.handle??part.community.title+' · '+part.community.ordinal,
      type:'community',gameTitle:part.community.title,
      x,y:court.floor-part.y,z,color:ride?.city.color??'#86b7ce',
      carrier:ride?.city,
      driftClock:ride?.city.driftClock,
      driftTarget:goal?{x:x+goal.x-ride.city.x,z:z+goal.z-ride.city.z}:null});
  }
  return places;
}

// Predict simulation time conditional on the currently committed route.
// Reading a forecast never steps the world or reassigns support.
export function newsroomForecast(map,{places=map.worldLayout?.places??[],support,horizonTicks=0}={}){
  const horizon=Number.isSafeInteger(horizonTicks)?Math.max(0,horizonTicks):0;
  const projections=new Map();
  const samples=[...places,...communityPlaces(map.worldLayout?.workshopParts)].map(place=>samplePlace(place,support,horizon,projections));
  const cities=new Map(samples.map(place=>[place.id,place]));
  const tectonicIds=new Set(places.filter(p=>p.cityTectonics).map(p=>p.id));
  const source=chartTerrain(map.space,tectonicIds),bounds={...source.bounds};
  // Keep the frame of reference stable across the time slider, even if a
  // museum is pushed beyond the previous edge of the map.
  for(const p of samples){
    const end=p.target??p;
    includeRect(bounds,{minX:Math.min(p.x,end.x),maxX:Math.max(p.x,end.x),minZ:Math.min(p.z,end.z),maxZ:Math.max(p.z,end.z)});
    const outer=p.cityTectonics?.bounds;
    if(outer){
      includeRect(bounds,outer,p.x,p.z);
      includeRect(bounds,outer,p.projected.x,p.projected.z);
      includeRect(bounds,outer,end.x,end.z);
    }
  }
  const housing=map.space.housingPlates;
  const terrain=source.moving.length || housing?.length?[...source.fixed]:source.fixed;
  for(const home of housing??[]){
    terrain.push(home);
    includeRect(bounds,home);
  }
  for(const plate of source.moving){
    const city=cities.get(plate.cityId??plate.id);
    const dx=city?city.projected.x-city.x:0,dz=city?city.projected.z-city.z:0;
    includeRect(bounds,plate);
    includeRect(bounds,plate,dx,dz);
    if(city?.target)includeRect(bounds,plate,city.target.x-city.x,city.target.z-city.z);
    const shifted={id:plate.id,region:plate.region,color:plate.color,floor:plate.floor,
      minX:plate.minX+dx,maxX:plate.maxX+dx,minZ:plate.minZ+dz,maxZ:plate.maxZ+dz};
    if(plate.corners)shifted.corners=plate.corners.map(([x,z])=>[x+dx,z+dz]);
    terrain.push(shifted);
  }
  return {bounds,terrain,places:samples,horizonTicks:horizon};
}
