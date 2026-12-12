import {mountStartingBlocks} from './starting-blocks.js';

// The geometry module is loaded once at course entry. No function properties on saved map data.
const stages=new WeakMap();
export function registerSurvey(plates,draw){stages.set(plates,draw);}
export function mountRegisteredSurvey(T,stage,own,map,showMaterials=false){
  const draw=stages.get(map.space?.plates);
  if(!draw)return false;
  draw(T,stage,own,showMaterials);
  mountStartingBlocks(T,stage,own,map.lineup?.seats);
  return true;
}
