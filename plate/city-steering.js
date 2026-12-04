import {court} from './arcade-court.js';
import {landmarkPlate,unitsPerMetre} from './community-geometry.js';

export const validCompilationId=id=>typeof id==='string' && id.length>0 && id.length<=192 &&
  id===id.trim() && !/[\u0000-\u001f\u007f]/u.test(id);

export function validPlatePlay(action) {
  if(typeof action!=='string' || !action.startsWith('platePlay:'))return false;
  const place=action.slice(10);
  if(/^(?:halo|gears|link-[1-9]\d{0,15})$/.test(place))return true;
  if(!place.startsWith('example/'))return false;
  const encoded=place.slice(8);
  try{
    const id=decodeURIComponent(encoded);
    return validCompilationId(id) && encodeURIComponent(id)===encoded;
  }catch{return false;}
}

export function canReachCityHelm(pose,city) {
  return Boolean(pose && city && Number.isFinite(city.halfWidth) && Number.isFinite(city.halfDepth) &&
    Math.abs(pose.x-city.x)<=city.halfWidth+court.radius &&
    Math.abs(pose.z-city.z)<=city.halfDepth+court.radius && Math.abs(pose.y-court.floor)<=2*unitsPerMetre);
}

export function helmFootprint(place) {
  if(!place?.cityProfile)return null;
  const city=place.cityTectonics;
  if(city)return {x:place.x,z:place.z,halfWidth:city.halfWidth,halfDepth:city.halfDepth};
  const slab=landmarkPlate(place);
  return {x:place.x,z:place.z,halfWidth:Math.max(slab.maxX-place.x,place.x-slab.minX),
    halfDepth:Math.max(slab.maxZ-place.z,place.z-slab.minZ)};
}

// A cardinal command leaves enough room to clear another equal-sized foundation.
export function clearanceTarget(city,axis,direction) {
  const distance=2*(axis==='x'?city.halfWidth:city.halfDepth)+2*unitsPerMetre;
  return {x:Math.round(city.x+(axis==='x'?direction*distance:0)),
    z:Math.round(city.z+(axis==='z'?direction*distance:0))};
}
