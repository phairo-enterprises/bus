import {worldToPlate,WORLD_COORDINATE_LIMIT} from './world-coordinates.js';
import {court} from './arcade-court.js';
import {cityAnchor} from './community-drift.js';
import {COMMUNITY_HANDLE_FEE} from './community-plate-names.js';
import {unitsPerMetre} from './community-geometry.js';

export const MUSEUM_PLATES=[
  {id:'museum-dark-souls',gameId:'dark-souls',name:'Dark Souls · Parish shortcut',x:-360,z:-554},
  {id:'museum-halo',gameId:'halo',name:'Halo · The Silent Cartographer',x:-222,z:900},
  {id:'native-dock-crosswell',gameId:'hollow-soul',cutId:'hollow-soul-crosswell',name:'Hollow Soul · Crosswell',x:144,z:-266},
  {id:'native-dock-tinwater',gameId:'hollow-soul',cutId:'hollow-soul-tinwater',name:'Hollow Soul · Tinwater',x:674,z:-266}
];

// The editor uses the same whole-Glob denomination as a community plate handle.
export const MUSEUM_TELEPORT_FEE=COMMUNITY_HANDLE_FEE;
export const museumPlate=id=>MUSEUM_PLATES.find(plate=>plate.id===id);
const wireMetres=WORLD_COORDINATE_LIMIT/1000;
const low=worldToPlate(-wireMetres,0,-wireMetres),high=worldToPlate(wireMetres,0,wireMetres);
export const museumPoint=p=>p&&Number.isInteger(p.x)&&p.x>=low.x&&p.x<=high.x&&
  Number.isInteger(p.z)&&p.z>=low.z&&p.z<=high.z;
export function museumPosition(id,route,tick){
  const anchor=museumPlate(id);
  return route?cityAnchor(route,route.target,tick):{x:anchor.x,z:anchor.z};
}
export function validMuseumRoute(row,tick){
  return museumPoint(row)&&museumPoint(row.target)&&Number.isSafeInteger(row.tick)&&row.tick>=0&&row.tick<=tick;
}
export function atMuseumEntrance(actor,entrance){
  return actor&&[actor.x,actor.y,actor.z].every(Number.isFinite)&&
    (actor.x-entrance.x)**2+(actor.z-entrance.z)**2<=(2*unitsPerMetre)**2&&
    Math.abs(actor.y-court.floor)<=unitsPerMetre;
}
export function museumMove(id,route,tick,mode,x,z,actor){
  if(!museumPlate(id)||!museumPoint({x,z}))throw Error('Choose a museum plate and whole coordinates within the World.');
  const current=museumPosition(id,route,tick);
  if(mode==='push'){
    if(route&&(current.x!==route.target.x||current.z!==route.target.z))throw Error('Wait for this push to finish.');
    if(Math.abs(x)+Math.abs(z)!==1)throw Error('Choose one push direction.');
    if(!atMuseumEntrance(actor,current))throw Error('Walk up to the exhibit entrance to push its plate.');
    const target={x:current.x+x*unitsPerMetre,z:current.z+z*unitsPerMetre};
    if(!museumPoint(target))throw Error('This push would leave the museum placement range.');
    return {...current,tick,target};
  }
  if(mode!=='teleport')throw Error('Choose a plate move.');
  if(current.x===x&&current.z===z)throw Error('The plate is already at that position.');
  return {x,z,tick,target:{x,z}};
}
