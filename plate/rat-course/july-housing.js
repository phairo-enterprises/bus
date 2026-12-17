// The Jungle is the shared home. The existing World "house" landmark is
// the direct entrance to the separate Jungle Skybox. No title, visitor,
// save, deed or occupancy is assigned by this geometry.
import {landmarkSolids,unitsPerMetre} from '../community-geometry.js';
import {standingOn} from '../survey-support.js';
import {arcadeColors as ink} from '../arcade-palette.js';

const audience='s9-tee-02-001',clearing='s9-basin-03-001';
// Two small apartments share one entry off the audience. These interior
// dimensions and side location are design placements. Leave the projecting
// T, both photographed openings and the curtain plane free.
// Keep the rail and the middle of the sloping audience visible from the rear.
const cx=2240,cz=-7064;
const homePlan=[
 ['steps',0,218],['shared-door',0,140],['lobby',0,72],
 ['west-entry',-104,72],['west-door',-104,0],['west-room',-104,-88],
 ['east-entry',104,72],['east-door',104,0],['east-room',104,-88]
];
export function apartmentParts(space,anchor){
 const rows=[],surface=new Map();
 // Roof and long panels interpolate independently rounded endpoint heights.
 // Set each wall, divider and header two units into the 6/8-unit roof.
 // R01 crosses immediately behind the shared rooms before reaching
 // the T. Keep the trailing wall inside that turn.
 const wallTop=90,back=-160;
 function bottom(x,z){
  const key=x+'/'+z;
  if(!surface.has(key)){
   const at=standingOn(space,x,z,audience,108,0);
   if(!at)throw Error('Absent apartment floor '+key);
   surface.set(key,Math.round(at[1]));
  }
  return surface.get(key);
 }
 function panel(name,x0,x1,z0,z1,low,high,tone){
  const points=[[x0,z0],[x1,z0],[x1,z0],[x0,z0],[x0,z1],[x1,z1],[x1,z1],[x0,z1]];
  const data=points.flatMap(([u,v],i)=>{
   const x=cx+u,z=cz+v;
   const rise=anchor.floor-bottom(x,z)+((i&2)?high:low);
   return [x-anchor.minX,rise,z-anchor.minZ];
  });
  rows.push(['s9-home-'+name,data,tone]);
 }
 function gate(name,x,z,width,open,tone){
  panel(name+'-left',x-width,x-open,z,z+6,-1,wallTop,tone);
  panel(name+'-right',x+open,x+width,z,z+6,-1,wallTop,tone);
  panel(name+'-head',x-open,x+open,z,z+6,68,wallTop,ink.wire);
 }
 // The walkable face continues under the walls. Cut windows in the side
 // panels and keep all three thresholds flush with the original slope.
 panel('back',-208,208,back,back+6,-1,wallTop,ink.cave);
 panel('divide',-3,3,back+6,-3,-1,wallTop,ink.neutral);
 for(const [key,x,tone]of [['west',-104,ink.blue],['east',104,ink.green]]){
  gate(key,x,-3,104,40,tone);
  const side=x<0?-208:202;
  panel(key+'-corner',side,side+6,back+6,-136,-1,wallTop,ink.cave);
  panel(key+'-sill',side,side+6,-136,-36,-1,25,ink.ambient);
  panel(key+'-eave',side,side+6,-136,-36,51,wallTop,tone);
  panel(key+'-post',side,side+6,-36,-3,-1,wallTop,ink.cave);
  panel(key+'-outer',side,side+6,3,134,-1,wallTop,ink.neutral);
 }
 gate('shared',0,134,208,52,ink.ambient);
 panel('ridge',-208,208,back,3,88,96,ink.cave);
 panel('porch',-208,208,3,140,88,94,ink.ambient);
 return rows;
}
// The World landmark has a single solid inside its silhouette. Substitute
// only that exact instance on this registration. The original World and
// its saved house, place coordinates and drift collections are untouched.
export function residence(hub){
 const base=hub.worldLayout,places=base?.places?.filter(p=>p.id==='house');
 if(places?.length!==1)return;
 const [place]=places;
 if(place.type!=='house'||place.museumCut||place.districtFloor)return;
 const exterior=hub.jungleGround.exterior;
 if(!place?.arrival||place.driftTarget||base.drifts?.has(place.id))return;
 const [stamp]=landmarkSolids(place);
 const hits=exterior.solids.filter(s=>!s.workshop&&!s.deviceId&&
  ['x','z','top','halfWidth','halfDepth'].every(k=>s[k]===stamp[k]));
 if(hits.length===1)return {place,shell:hits[0]};
}
export function supportedHouse(space,anchor,house){
 if(!house)return false;
 const {place:{arrival:p,y},shell:{x,z,halfWidth:w,halfDepth:r}}=house;
 // The original exterior remains intact whenever the address cannot use
 // this floor. Check the entire house and the landing outside its door.
 const onFloor=(u,v,d)=>u-d>=anchor.minX && u+d<=anchor.maxX &&
  v-d>=anchor.minZ && v+d<=anchor.maxZ &&
  standingOn(space,u,v,anchor.id,32,d)?.[1]===y;
 return p.y===y && y===anchor.floor && Math.abs(p.x-x)+space.radius<=25 &&
  p.z+space.radius<=z-r && onFloor(p.x,p.z,space.radius) &&
  onFloor(x,z,Math.max(w,r)) && onFloor(x,z-r,space.radius);
}
export function residentHub(hub,geometry){
 if(!geometry.house)return hub;
 const {shell}=geometry.house,exterior=hub.jungleGround.exterior;
 const next={...exterior,solids:exterior.solids.filter(s=>s!==shell)};
 const worldLayout={...hub.worldLayout,space:next};
 return {...hub,worldLayout,jungleGround:{...hub.jungleGround,exterior:next}};
}

// Keep the existing blue four-sided roof and the same front facing north.
// Widen the drawn door to fit an actual 32-unit body. No second lobby.
export function skyboxParts(anchor,house){
 const {shell:{x,z,top,halfWidth:w,halfDepth:r}}=house;
 const h=anchor.floor-top,parts=[],corner=[[-1,-1],[1,-1],[1,-1],[-1,-1],[-1,1],[1,1],[1,1],[-1,1]];
 function panel(name,west,east,north,south,lo,hi,tone){
  const data=corner.flatMap(([u,v],i)=>[x-anchor.minX+(u<0?west:east),(i&2)?hi:lo,
   z-anchor.minZ+(v<0?north:south)]);
  parts.push(['s9-home-skybox-'+name,data,tone]);
 }
 const jamb=25,clear=44,t=4;
 panel('west',-w,t-w,-r,r,0,h,ink.blue);
 panel('east',w-t,w,-r,r,0,h,ink.blue);
 panel('rear',t-w,w-t,r-t,r,0,h,ink.blue);
 panel('left',t-w,-jamb,-r,t-r,0,h,ink.blue);
 panel('right',jamb,w-t,-r,t-r,0,h,ink.blue);
 panel('lintel',-jamb,jamb,-r,t-r,clear,h,ink.blue);
 const roof=corner.flatMap(([u,v],i)=>{
  const a=Math.atan2(v,u)+((i&2) ? .15 : 0),radius=2.1*unitsPerMetre*((i&2) ? .04 : 1);
  return [x-anchor.minX+Math.round(Math.cos(a)*radius),
   h+((i&2)?Math.round(.91*unitsPerMetre):0),z-anchor.minZ+Math.round(Math.sin(a)*radius)];
 });
 parts.push(['s9-home-skybox-roof',roof,ink.blue]);
 return parts;
}
export function housingLandings(level,scene){
 const at=(name,x,z,support,role)=>{
  const p=standingOn(scene.space,x,z,support);
  if(!p)throw Error('Unoccupied housing approach '+name);
  return level.site(name,{x,y:p[1],z},support,role,{placement:'housing-on-survey'});
 };
 for(const [key,x,z] of homePlan)at('homes-'+key,cx+x,cz+z,audience,'apartment');
 const door=['deck','homes-steps','homes-shared-door','homes-lobby'];
 level.path('shared-apartments',door,{role:'housing',step:'shared'});
 for(const side of ['west','east'])level.path('apartment-'+side,
  ['homes-lobby',...['entry','door','room'].map(k=>'homes-'+side+'-'+k)],{role:'interior',step:'shared'});
 if(!scene.house)return;
 const {place:{arrival:p},shell:{x,z,halfDepth}}=scene.house;
 const entrance=at('skybox-approach',p.x,p.z,clearing,'house');
 entrance.landmark='house';
 entrance.placement='world-landmark';
 at('skybox-door',x,z-halfDepth,clearing,'house-door');
 at('skybox-room',x,z,clearing,'house-room');
 level.path('jungle-skybox',['skybox-approach','skybox-door','skybox-room'],{role:'housing',step:'shared'});
}
// The World owns the live exterior registry. Preserve its dynamic array
// across each terrain spread without copying homes or opening a new writer.
export function residentExterior(space,outer){
 if(!outer)return;
 Object.defineProperty(space,'housingPlates',{configurable:true,get:()=>outer.housingPlates});
}
