import {communitySlot,rankedCities,unitsPerMetre} from './community-geometry.js';

// One authored pixel per axis per 120 Hz simulation tick.
export const COMMUNITY_DRIFT_PER_TICK=1;
export function cityTargets(linkPlates,support){
  const cities=rankedCities([{id:'halo'},{id:'gears'},...linkPlates],support);
  return new Map(cities.map((city,i)=>{
    const slot=communitySlot(i);
    return [city.id,{x:slot.x*unitsPerMetre,z:slot.z*unitsPerMetre}];
  }));
}
export function cityAnchor(route,target,tick){
  if(!route)return target;
  const limit=Math.max(0,tick-route.tick)*COMMUNITY_DRIFT_PER_TICK;
  const approach=(start,end)=>start+Math.sign(end-start)*Math.min(Math.abs(end-start),limit);
  return {x:approach(route.x,target.x),z:approach(route.z,target.z)};
}
export function retargetCities(before,after,routes,tick){
  const next={};
  for(const [id,target] of after){
    const old=before.get(id);
    if(!old)continue;
    const position=cityAnchor(routes[id],old,tick);
    if(position.x!==target.x||position.z!==target.z)next[id]={...position,tick};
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
