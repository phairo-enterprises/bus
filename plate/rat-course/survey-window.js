// Stationary Workshop geometry in the native film survey contains over
// a thousand very long trusses. Index a padded neighborhood once. MAX still
// performs the full precision sweep and height tests on the original faces.
import {solidsInBounds} from '../tectonic-plates.js';
import {PLATE_SCALE as S} from '../plate-movement.js';
const tiles=new WeakMap();
const width=2048,pad=512;
export function surveyWindow(world){
 const all=world.space?.roundSolids;
 if(!all?.length||world.space.radius>64||all.some(s=>s.drifting))return ()=>world;
 let local=tiles.get(world);
 if(!local){
  local=new Map();
  tiles.set(world,local);
 }
 const take=(i,j,key)=>{
  const nearby=new Set(solidsInBounds(world,i*width-pad,(i+1)*width+pad,j*width-pad,(j+1)*width+pad,all));
  // Retain native array order, including the large-object pass. With
  // four or fewer candidates the native index may switch to a linear scan
  // on a cell corner. In that rare mixed case leave the full list installed.
  const visible=nearby.size?all.filter(s=>nearby.has(s)):[];
  const map=visible.length&&visible.length<=4?world:{...world,space:{...world.space,roundSolids:visible}};
  local.set(key,map);return map;
 };
 return b=>{
  // Each regular Gravy sweep travels at most a small fraction of the pad.
  // Unknown fast entries and rail motion take the ordinary unrestricted path.
  if(b.nookRide||Math.abs(b.vx)>128*S||Math.abs(b.vz)>128*S)return world;
  const i=Math.floor(b.x/S/width),j=Math.floor(b.z/S/width),k=i+','+j;
  return local.get(k)??take(i,j,k);
 };
}
