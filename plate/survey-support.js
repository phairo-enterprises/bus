import {PLATE_SCALE as scale} from './plate-movement.js';
import {plateFloorAtFixed,platesAtFixed,solidsInBounds} from './tectonic-plates.js';
import {workshopVerticalSpan} from './workshop-contacts.js';

// The native solver sweeps an axis-aligned footprint. A center-line height on an
// inclined face cannot place the feet at rest. Preserve the exact fixed-point top.
export function crossSection(space,x,z,radius=space.radius){
  const map={space},hits=[];
  const px=Math.round(x*scale),pz=Math.round(z*scale);
  for(const p of platesAtFixed(map,px,pz,scale)){
    const top=plateFloorAtFixed(p,px,pz,scale)/scale;
    hits.push({id:p.id,top,bottom:top+p.thickness});
  }
  for(const f of solidsInBounds(map,x-radius,x+radius,z-radius,z+radius,space.roundSolids)){
    const section=workshopVerticalSpan(f,px,pz,radius*scale,scale);
    if(section)hits.push({id:f.owner,top:section.top/scale,bottom:section.bottom/scale});
  }
  return hits.sort((a,b)=>a.top-b.top);
}
export function standingOn(space,x,z,support,height=32,radius=space.radius){
  const faces=crossSection(space,x,z,radius),floor=faces.find(q=>q.id===support);
  if(!floor)return;
  if(faces.some(f=>f.top<floor.top&&f.bottom>floor.top-height))return;
  return [x,floor.top,z];
}
