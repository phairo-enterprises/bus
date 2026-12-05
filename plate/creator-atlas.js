import {gameSupercuts,hollowSoulAnchor} from './creator-district.js';
import {hollowSoulPlaceAt} from './hollow-soul-world.js';
import {MUSEUM_PLATES} from './museum-anchors.js';
import {platesAtFixed,plateFloorAt} from './tectonic-plates.js';
import {startingDistrictNames} from './starting-district.js';
import {MAP_CATALOG} from './map-catalog.js';

export const creatorCourses=new Map(gameSupercuts.map(cut=>[cut.id,cut]));
// Old visit journals identify the destination, but never record which surface
// supported the body. Only its exact former arrival can identify a direct trip.
export function retiredWingArrival(id){
  for(const [campaign,wing,baseZ,direction] of [
    ['Subgame Zero','zero-wing',19500,-1],['Rat Race','rat-wing',20520,1]
  ]){
    const cut=gameSupercuts.find(c=>c.campaign===campaign);
    if(id===wing)return {cut,x:1000,y:430,z:baseZ-24};
    const index=MAP_CATALOG.filter(m=>m.campaign===campaign).findIndex(m=>'course-'+m.id===id)-1;
    if(index>=0)return {cut,x:1400+(index%10)*2130,y:430,z:baseZ+direction*Math.floor(index/10)*840};
  }
  return null;
}
// Each western district doorway opens onto the existing dock, so editor
// ownership, fixtures and native map identity remain shared with the arcade.
export const hollowDoorways=new Map();
for(const {id,cutId} of MUSEUM_PLATES.filter(p=>p.cutId)){
  const door='district-'+cutId.slice('hollow-soul-'.length);
  hollowDoorways.set(id,door);hollowDoorways.set(door,id);
}
export function creatorLocation(map,actor){
  let name='',nearest=Infinity;
  for(const piece of platesAtFixed(map,actor.x,actor.z,1)){
    const hollow=piece.region?.startsWith('hollow-'),course=creatorCourses.get(piece.region);
    const district=piece.region==='starting-district' && startingDistrictNames[piece.id];
    if(!piece.museumId && !hollow && !course && !district)continue;
    const distance=Math.abs(plateFloorAt(piece,actor.x,actor.z)-actor.y);
    if(distance>=nearest || (district && distance>1))continue;
    nearest=distance;
    name=district || (piece.museumId?piece.name:piece.sourceRoom?'Hollow Soul · '+piece.name:
      hollow?(hollowSoulPlaceAt(hollowSoulAnchor,actor.x,actor.z)??'Hollow Soul'):course.name);
  }
  return name;
}
