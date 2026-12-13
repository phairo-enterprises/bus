import {mountSurveyGlass} from './survey-glass.js';
import {mountStartingBlocks} from './starting-blocks.js';

// The geometry module is loaded once at course entry. No function properties on saved map data.
const stages=new WeakMap();
export function registerSurvey(plates,draw,source){stages.set(plates,{draw,source});}
export function mountRegisteredSurvey(T,stage,own,map,showMaterials=false,foundation=false){
  const entry=stages.get(map.space?.plates);
  if(!entry)return false;
  entry.draw(T,stage,own,showMaterials);
  if(foundation && entry.source)mountSurveyGlass(T,stage,own,map,entry.source);
  mountStartingBlocks(T,stage,own,map.lineup?.seats);
  return true;
}
