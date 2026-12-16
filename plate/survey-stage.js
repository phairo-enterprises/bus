import {mountSurveyGlass,indexSurveyCaps} from './survey-glass.js';
import {mountStartingBlocks} from './starting-blocks.js';
import {mountStartingPosts} from './starting-posts.js';

// The geometry module is loaded once at course entry. No function properties on saved map data.
const stages=new WeakMap();
export function registerSurvey(plates,draw,source){stages.set(plates,{draw,source});}
export function mountRegisteredSurvey(T,stage,own,map,showMaterials=false,foundation=false){
  const entry=stages.get(map.space?.plates);
  if(!entry)return false;
  const first=stage.children.length;
  entry.draw(T,stage,own,showMaterials);
  if(entry.source)indexSurveyCaps(stage,first,map,entry.source);
  if(foundation && map.id==='rat-001')mountStartingPosts(T,stage,own,map);
  if(foundation && entry.source)mountSurveyGlass(T,stage,own,map,entry.source);
  mountStartingBlocks(T,stage,own,map.lineup?.seats);
  return true;
}
