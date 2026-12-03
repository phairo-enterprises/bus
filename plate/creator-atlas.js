import {MAP_CATALOG} from './map-catalog.js';
import {courseStart,hollowSoulAnchor} from './creator-district.js';
import {hollowSoulPlaceAt} from './hollow-soul-world.js';
import {hollowSoulSupercuts} from './hollow-soul-supercuts.js';
import {platesAtFixed,plateFloorAt} from './tectonic-plates.js';

export const creatorCourses=new Map();
// Each western district doorway opens onto the existing dock, so editor
// ownership, fixtures and native map identity remain shared with the arcade.
export const hollowDocks=new Map();
export const hollowDoorways=new Map();
for(const cut of hollowSoulSupercuts.filter(p=>p.entranceName)){
  const key=cut.supercutId.slice('hollow-soul-'.length),id='native-dock-'+key,door='district-'+key;
  const arrival={x:Math.round((cut.minX+cut.maxX)/2),y:cut.floor,z:cut.maxZ-32};
  hollowDocks.set(id,{id,type:'district',name:'Return to Hollow Soul district',arrival,...arrival});
  hollowDoorways.set(id,door);hollowDoorways.set(door,id);
}
for(const campaign of ['Subgame Zero','Rat Race']){
  const maps=MAP_CATALOG.filter(map=>map.campaign===campaign);
  for(const [index,map] of maps.entries()){
    const id='course-'+map.id,arrival=courseStart(campaign,index);
    creatorCourses.set(id,{id,name:map.name,type:'district',campaign,arrival,...arrival});
  }
}
export function creatorLocation(map,actor){
  let name='',nearest=Infinity;
  for(const piece of platesAtFixed(map,actor.x,actor.z,1)){
    const hollow=piece.region?.startsWith('hollow-'),course=creatorCourses.get(piece.region);
    if(!hollow && !course)continue;
    const distance=Math.abs(plateFloorAt(piece,actor.x,actor.z)-actor.y);
    if(distance>=nearest)continue;
    nearest=distance;
    name=piece.sourceRoom?'Hollow Soul · '+piece.name:
      hollow?(hollowSoulPlaceAt(hollowSoulAnchor,actor.x,actor.z)??'Hollow Soul'):course.name;
  }
  return name;
}
