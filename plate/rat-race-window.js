import {PLATE_SCALE as S} from './plate-movement.js';
import {surveyWindow} from './rat-course/survey-window.js';

// Keep the registered surfaces and their order. Tall stacks of distant
// trusses account for most of the work on the start and end straights.
// An ordinary native step moves less than 32 units per axis. Expand the
// cell by a further body height and diameter, reverting to the standard
// survey window for moving geometry or a different motion regime.
const caches=new WeakMap();
export function raceWindow(map){
  const full=surveyWindow(map),solids=map.space.roundSolids;
  if(!solids?.length||map.space.radius!==16||solids.some(s=>s.drifting))return full;
  let cells=caches.get(map);
  if(!cells){cells=new Map();caches.set(map,cells);}
  const size=128,pad=96;
  return body=>{
    if(body.nookRide||Math.max(Math.abs(body.vx),Math.abs(body.vz),Math.abs(body.vy))>32*S)return full(body);
    const x=Math.floor(body.x/S/size)*size,y=Math.floor(body.y/S/size)*size,z=Math.floor(body.z/S/size)*size;
    const key=x+' '+y+' '+z;
    let view=cells.get(key);
    if(view)return view;
    const nearby=full(body).space.roundSolids.filter(s=>s.top<=y+size+pad&&s.bottom>=y-pad&&
      s.x-s.halfWidth<=x+size+pad&&s.x+s.halfWidth>=x-pad&&s.z-s.halfDepth<=z+size+pad&&s.z+s.halfDepth>=z-pad);
    view={...map,space:{...map.space,roundSolids:nearby}};
    cells.set(key,view);return view;
  };
}
