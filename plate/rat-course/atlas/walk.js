// A walk uses the same 120 Hz Gravy controls as Jungle practice. No event
// enrollment, collection callback, transfer of a ticket or change of skin.
import {BASIS_SCALE,PLATE_SCALE as S,compileMovement,MOVEMENT_COMPONENTS,
 spawnPlateBody,stepPlateBody,bodyInVoid} from '../../plate-movement.js';
import {footing} from '../race.js';
import {surveyWindow} from '../survey-window.js';

let gravity;
const moves={groundJump:true,airJump:true,groundDash:true,airDash:true};
const north={rightX:BASIS_SCALE,rightZ:0,invertedPitch:false};
// Some passages reuse a surveyed floor. A footprint affects the locator,
// never collision, host membership or the name of the underlying plate.
const footprints=new WeakMap();
function sharedFloor(model){
 if(footprints.has(model))return footprints.get(model);
 const parts=new Map();
 const add=(support,n,test)=>{
  if(!parts.has(support))parts.set(support,[]);
  parts.get(support).push({n,test});
 };
 for(const n of [25,23,24,99]){
  const b=model.ctx.blocks.get(n);
  for(const p of Object.values(b.sites)){
   if(!p.support.startsWith('s9-'))continue;
   if(n===99){
    if(/^s9-(cup|wrap)-/.test(p.support))add(p.support,n,()=>true);
    continue;
   }
   const box=b.contacts[p.id];
   if(!box)continue;
   add(p.support,n,(x,z)=>x>=box.minX&&x<=box.maxX&&z>=box.minZ&&z<=box.maxZ);
  }
  for(const path of b.routes)for(const step of path.transitions){
   const a=model.ctx.sites.get(step.from),b=model.ctx.sites.get(step.to);
   if(step.mode!=='shared'||a.support!==b.support||!a.support.startsWith('s9-basin-'))continue;
   const u=b.x-a.x,v=b.z-a.z,d=u*u+v*v||1;
   add(a.support,n,(x,z)=>{
    const k=Math.min(1,Math.max(0,((x-a.x)*u+(z-a.z)*v)/d));
    return Math.hypot(x-a.x-k*u,z-a.z-k*v)<=135;
   });
  }
 }
 footprints.set(model,parts);return parts;
}
export function districtAt(model,body,floor){
 const area=sharedFloor(model).get(floor.support);
 return area?.find(p=>p.test(body.x/S,body.z/S))?.n??floor.area;
}
export function walkBody(map,entry){
 const body=spawnPlateBody(entry.x,entry.y,{...map,space:{...map.space,spawnZ:entry.z}});
 if(!body.grounded)throw Error('Unsupported walk entry '+entry.id);
 return body;
}
// Standalone route checks and trials have no live player.
export function walkingStep(map){
 gravity??=compileMovement(MOVEMENT_COMPONENTS.gravy);
 const survey=surveyWindow(map),edge=map.space.width*S;
 return (body,input,basis=north,tick=0)=>{
  const here=survey(body);
  stepPlateBody(body,{...input,teleport:false},gravity,here,edge,moves,basis,tick,tick+1);
  if(body.warpSequence||bodyInVoid(map,body))return null;
  return here;
 };
}
export function startWalk(map,number,inspectionEntry,player,track){
 const level=map.ratWorld.atlas.table[number-1];
 if(!Number.isInteger(number)||!level)throw Error('Unknown itinerary');
 const {path}=level,entry=inspectionEntry??level.entry;
 const body=player?player.enterAtlas(map,entry,track):walkBody(map,entry);
 const floor=footing(map,body);
 if(floor?.support!==entry.support){
  player?.leaveAtlas();
  throw Error('Walk needs its registered landing '+entry.id);
 }
 const face=path.find(p=>Math.hypot(p.x-entry.x,p.z-entry.z)>10)??entry;
 const x=face.x-entry.x,z=face.z-entry.z,d=Math.hypot(x,z)||1;
 body.lookX=Math.round(x/d*BASIS_SCALE);body.lookZ=Math.round(z/d*BASIS_SCALE);
 const r={owner:'You',body,level:number,physical:floor.area,support:floor.support,phase:'running',
  district:districtAt(map.ratWorld,body,floor),start:entry,clock:0,landings:0,visited:new Set(),walk:true};
 if(r.district)r.visited.add(r.district);
 // A live visit only observes the surface resolved by the main game.
 function trackSurface(here){
  if(r.phase!=='running')return;
  r.clock++;
  if(!here){r.phase='void';r.support=null;r.physical=null;r.district=null;return;}
  const q=footing(here,body);
  if(q){
   if(q.support!==r.support)r.landings++;
   r.support=q.support;r.physical=q.area;
   r.district=districtAt(map.ratWorld,body,q);
   if(r.district)r.visited.add(r.district);
  }
 }
 if(player)return {r,trackSurface,leave:player.leaveAtlas};
 const step=walkingStep(map);
 function advance(input,basis=north){
  if(r.phase==='running')trackSurface(step(body,input,basis,r.clock));
 }
 return {r,advance};
}
