import {communitySlot,rankedCities,unitsPerMetre} from './community-geometry.js';
import {PLATE_SCALE} from './plate-movement.js';

// Trial pace for a newly assigned city destination. Store it on the route so
// later tuning cannot alter an existing trip. Unmarked routes predate this pace.
export const CITY_TICKS_PER_SUBPIXEL=16;
export function cityTargets(linkPlates,support){
  const cities=rankedCities([{id:'halo'},{id:'gears'},...linkPlates],support);
  return new Map(cities.map((city,i)=>{
    const slot=communitySlot(i);
    return [city.id,{x:slot.x*unitsPerMetre,z:slot.z*unitsPerMetre}];
  }));
}
export function cityAnchor(route,target,tick){
  if(!route)return target;
  const elapsed=Math.max(0,tick-route.tick);
  const limit=route.stepTicks?Math.floor(elapsed/route.stepTicks)/PLATE_SCALE:elapsed;
  const approach=(start,end)=>start+Math.sign(end-start)*Math.min(Math.abs(end-start),limit);
  return {x:approach(route.x+(route.subX??0)/PLATE_SCALE,target.x),
    z:approach(route.z+(route.subZ??0)/PLATE_SCALE,target.z)};
}
export function restoreCityRoute(route,tick){
  if(!route||![route.x,route.z,route.tick].every(Number.isSafeInteger)||route.tick<0||route.tick>tick||
      Math.max(Math.abs(route.x),Math.abs(route.z))>2**30)throw Error('Invalid city travel record.');
  const {x,z,tick:start,stepTicks,subX=0,subZ=0}=route;
  if(stepTicks===undefined && subX===0 && subZ===0)return {x,z,tick:start};
  if(!Number.isSafeInteger(stepTicks)||stepTicks<1||!Number.isSafeInteger(2**31*PLATE_SCALE*stepTicks)||
      ![subX,subZ].every(v=>Number.isSafeInteger(v)&&v>=0&&v<PLATE_SCALE))throw Error('Invalid city travel pace.');
  return {x,z,tick:start,stepTicks,subX,subZ};
}

export function forecastCityMotion(x,z,target,clock,horizon){
  const phase=clock?.phase??0;
  const distance=Math.max(Math.abs(x-target.x),Math.abs(z-target.z));
  const remainingTicks=clock?distance*PLATE_SCALE*clock.stepTicks-phase:distance;
  const projected=cityAnchor({x,z,tick:-phase,stepTicks:clock?.stepTicks},target,Math.min(horizon,remainingTicks));
  return {projected,remainingTicks};
}

export function retargetCities(before,after,routes,tick){
  const next={};
  for(const [id,target] of after){
    const old=before.get(id);
    if(!old)continue;
    const route=routes[id],position=cityAnchor(route,old,tick);
    if(position.x===target.x&&position.z===target.z)continue;
    if(route && old.x===target.x && old.z===target.z){next[id]=route;continue;}
    const x=Math.floor(position.x),z=Math.floor(position.z);
    next[id]={x,z,tick,stepTicks:CITY_TICKS_PER_SUBPIXEL,
      subX:(position.x-x)*PLATE_SCALE,subZ:(position.z-z)*PLATE_SCALE};
  }
  return next;
}
export function translateTerrain(piece,x,z){
  piece.minX+=x;piece.maxX+=x;piece.minZ+=z;piece.maxZ+=z;
  if(piece.corners)for(const corner of piece.corners){corner[0]+=x;corner[1]+=z;}
  if(piece.markers)for(const {point} of piece.markers){point[0]+=x;point[1]+=z;}
  if(piece.fixtures)for(const fixture of piece.fixtures){fixture.x+=x;fixture.z+=z;}
}
export function translateCity(drift,x,z){
  const {place,slab,carrying}=drift;
  for(const body of [place,place.arrival,...carrying]){body.x+=x;body.z+=z;}
  for(const piece of drift.movingSlabs??[slab])translateTerrain(piece,x,z);
}

// OBS retains the static courtyard across BroadcastChannel samples.
export function syncCityGeometry(previous,next){
  if(!previous?.drifts?.size)return;
  const samples=new Map(next.places.map(place=>[place.id,place]));
  for(const [id,drift] of previous.drifts){
    const sample=samples.get(id);
    if(sample)translateCity(drift,sample.x-drift.place.x,sample.z-drift.place.z);
    if(!next.drifts?.has(id))previous.drifts.delete(id);
  }
}
