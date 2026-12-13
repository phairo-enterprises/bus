// Shared digital input and fixed-point contact basis for local Runner traffic.
import {PLATE_SCALE as u} from './plate-movement.js';
import {surveyedTerrain} from './recovered-terrain.js';
import {crossSection} from './survey-support.js';

export const digitalCommand=mask=>({left:!!(mask&1),right:!!(mask&2),forward:!!(mask&4),backward:!!(mask&8)});
export const validDirection=mask=>Number.isSafeInteger(mask)&&mask>=0&&mask<16&&(mask&3)!==3&&(mask&12)!==12;
export const feet=b=>({x:b.x/u,y:b.y/u,z:b.z/u,grounded:b.grounded});

// Resolve the complete body against each measured box, not an XZ tile or
// the nearest label. A buried centre cannot become an observation anchor.
export function registeredFooting(space,p){
  if(!p||p.grounded===false||![p.x,p.y,p.z].every(n=>Number.isSafeInteger(n*u)))return;
  const spans=new Map(),height=space.radius*2;
  for(const hit of crossSection(space,p.x,p.z)){
    const prev=spans.get(hit.id);
    if(!prev)spans.set(hit.id,hit);
    else{prev.top=Math.min(prev.top,hit.top);prev.bottom=Math.max(prev.bottom,hit.bottom);}
  }
  let support;
  for(const q of spans.values()){
    if(q.top<p.y&&q.bottom>p.y-height)return;
    if(q.top===p.y&&surveyedTerrain().footprints.has(q.id))support??=q.id;
  }
  return support;
}
