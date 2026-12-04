import {cityAnchor,COMMUNITY_DRIFT_PER_TICK} from './community-drift.js';
import {court} from './arcade-court.js';

const terrainCache=new WeakMap();

// The streaming courtyard's populationSites contains the full terrain registry,
// including unloaded tiles, authored foundations and assembled workshop plates.
function chartTerrain(space){
  let entry=terrainCache.get(space);
  if(!entry){
    const fixed=[],moving=[];
    for(const plate of space.plates)(plate.drifting?moving:fixed).push(plate);
    if(space.populationSites){
      // Only the missing tile records come from the overview. The current
      // physical layout owns custom plates, carried slabs and joined rooms.
      const loaded=new Set(space.plates.map(p=>p.id));
      for(const p of space.populationSites)if(p.owner && !loaded.has(p.id))fixed.push(p);
    }
    const bounds={minX:space.minX??Infinity,maxX:space.width??-Infinity,
      minZ:space.minZ??Infinity,maxZ:space.maxZ??-Infinity};
    for(const plate of fixed)includeRect(bounds,plate);
    entry={fixed,moving,bounds};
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

function samplePlace(place,support,horizon){
  const {id,name,type,x,y,z,color,museumGame,gameTitle}=place;
  const destination=place.driftTarget;
  const moving=destination&&(x!==destination.x||z!==destination.z);
  const target=moving?{x:destination.x,z:destination.z}:null;
  const projected=moving?cityAnchor({x,z,tick:0},target,horizon):{x,z};
  const movable=type==='city'||type==='community'||Boolean(museumGame)||Boolean(destination);
  const remainingTicks=moving?Math.ceil(Math.max(Math.abs(x-target.x),Math.abs(z-target.z))/COMMUNITY_DRIFT_PER_TICK):movable?0:null;
  // A compilation can rotate between a tower city and a district entrance.
  // Its participation travels with the compilation. The vote stays with the berth.
  return {id,name,type,x,y,z,color,museumGame,gameTitle,
    exampleId:place.exampleId,exampleBasis:place.exampleBasis,exampleScope:place.exampleScope,
    subscribers:place.exampleRow?.subscribers??null,usage:place.exampleRow?.usage??null,
    support:type==='city'?(support?.(id)??null):null,
    target,projected,remainingTicks};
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
      driftTarget:goal?{x:x+goal.x-ride.city.x,z:z+goal.z-ride.city.z}:null});
  }
  return places;
}

// Predict simulation time conditional on the currently committed route.
// Reading a forecast never steps the world or reassigns support.
export function newsroomForecast(map,{places=map.worldLayout?.places??[],support,horizonTicks=0}={}){
  const horizon=Number.isSafeInteger(horizonTicks)?Math.max(0,horizonTicks):0;
  const samples=[...places,...communityPlaces(map.worldLayout?.workshopParts)].map(place=>samplePlace(place,support,horizon));
  const cities=new Map(samples.map(place=>[place.id,place]));
  const source=chartTerrain(map.space),bounds={...source.bounds};
  // Keep the frame of reference stable across the time slider, even if a
  // museum is pushed beyond the previous edge of the map.
  for(const p of samples){
    const end=p.target??p;
    includeRect(bounds,{minX:Math.min(p.x,end.x),maxX:Math.max(p.x,end.x),minZ:Math.min(p.z,end.z),maxZ:Math.max(p.z,end.z)});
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
    if(city?.target)includeRect(bounds,plate,city.target.x-city.x,city.target.z-city.z);
    const shifted={id:plate.id,region:plate.region,color:plate.color,floor:plate.floor,
      minX:plate.minX+dx,maxX:plate.maxX+dx,minZ:plate.minZ+dz,maxZ:plate.maxZ+dz};
    if(plate.corners)shifted.corners=plate.corners.map(([x,z])=>[x+dx,z+dz]);
    terrain.push(shifted);
  }
  return {bounds,terrain,places:samples,horizonTicks:horizon};
}
