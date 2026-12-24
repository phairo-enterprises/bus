// A projected exhibition on the registered tee. The native shells and glass
// are temporary like the map avatar. Never insert them in the saved device
// registry, collision source, workshop or competitive course.
import {arcadeColors} from './arcade-palette.js';
import {standingOn} from './survey-support.js';
const plans=[
 ['atlas','Rat Race atlas','Atlas',401,arcadeColors.cyan,1],
 ['hall','Old Hall proposal','Old Hall',471,arcadeColors.orange,11],
 ['park','Rat Race Land approach','Park',541,arcadeColors.yellow,1],
 ['main','Integrated map','Main',611,arcadeColors.green,11]
];
const banks=new WeakMap(),none=Object.freeze([]);
export function arrivalBank(state){
 const map=state?.map;
 if(!map?.worldFoundation||map.entryPlate?.id!=='s9-tee-01-005'||state.mapId!=='backup-strats'||
    state.mode!=='play'||map.waitRoom||map.worldActivity||state.ratRaceActive||(map.ratWorld&&!map.levelOneDoors)||
    state.terrainLoading||state.courseLoading)return none;
 if(map.levelOneDoors)return map.levelOneDoors;
 if(!banks.has(map)){
  const doors=[];
  for(const [view,name,badge,x,color,level] of plans){
   const p=standingOn(map.space,x,-6654,map.entryPlate.id,100,27);
   if(!p)continue;
   doors.push(Object.freeze({id:'arrival-'+view,view,name,title:name,badge,x,y:p[1],z:p[2],level,
    slot:null,kind:'cabinet',bank:'north',yaw:0,normalX:0,normalZ:1,color,prompt:'Inspect '+name}));
  }
  banks.set(map,Object.freeze(doors));
 }
 return banks.get(map);
}
export function atArrival(state){
 const a=state?.actor;
 if(!a||state.arcadeRide||state.drivingBodies?.camera)return null;
 let best=null,gap=69;
 for(const d of arrivalBank(state)){
  if(d.blank)continue;
  const dx=a.x-d.x,dz=a.z-d.z,ahead=dx*d.normalX+dz*d.normalZ;
  if(ahead<0||ahead>=gap||Math.abs(a.y-d.y)>58)continue;
  const distance=Math.hypot(dx,dz);
  if(distance<gap){best=d;gap=distance;}
 }
 return best;
}
export function withArrivalBank(state){
 const doors=arrivalBank(state);
 return !doors.length?state:{...state,devices:state.devices.concat(doors)};
}

// Defer the reviewed footprint table and model assembly until Use.
export async function loadInspection(id){
 const [{inspectMap},study]=await Promise.all([import('./rat-course/atlas/inspection.js'),
  id==='arrival-park'?import('./rat-course/atlas/progress-park.json',{with:{type:'json'}}):null]);
 return {inspectMap,park:study?.default};
}
