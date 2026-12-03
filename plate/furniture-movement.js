import {PLATE_SCALE,stepPlateBody} from './plate-movement.js?v=void-20261202-1';
import {plateAtFixed,plateFloorAtFixed,solidsInBounds} from './tectonic-plates.js';
import {wallProfiles,wallsAt} from './chamber-collision.js';
import {workshopVerticalSpan} from './workshop-contacts.js';

// Authored world pixels. A carrier step still runs on the engine's 4096-unit lattice.
export const FURNITURE_MOVEMENT_RULES=Object.freeze({
  plateHalfSize:8,contentHalfSize:4,plateThickness:2,contentHeight:12,
  contactDistance:24,verticalContact:6,maxHeightChange:2,maxHaulPerTick:8
});
const rules=FURNITURE_MOVEMENT_RULES,scale=PLATE_SCALE;
const observations=new WeakMap(),latest=new WeakMap(),receipts=new WeakMap();
const samePoint=(a,b)=>a.x===b.x && a.z===b.z;

// Look through the moving load to its supporting landscape, even when its own
// plate occupies this cell. Static layout arrays already have a spatial index.
const terrainMaps=new WeakMap();
function terrainMap(map){
  const plates=map?.space?.plates;
  if(!plates)return null;
  let terrain=terrainMaps.get(plates);
  if(!terrain){terrain={space:{plates}};terrainMaps.set(plates,terrain);}
  return terrain;
}
function surface(terrain,x,z){
  const fx=x*scale,fz=z*scale,slab=plateAtFixed(terrain,fx,fz,scale);
  return slab ? plateFloorAtFixed(slab,fx,fz,scale) : null;
}
export function furnitureFoundation(item,map){
  const terrain=terrainMap(map);
  if(!terrain || !item)return null;
  const x=item.plateX,z=item.plateZ,y=surface(terrain,x,z),half=rules.plateHalfSize;
  if(y===null)return null;
  return {id:item.plateId,furnitureId:item.id,x,z,minX:x-half,maxX:x+half,
    minZ:z-half,maxZ:z+half,floor:y/scale,thickness:rules.plateThickness,hp:1};
}

export function furnitureRoute(item){
  const order=item?.delivery;
  if(!order)return null;
  const plate={x:item.plateX,z:item.plateZ};
  if(!samePoint(plate,order.dock))return {leg:'plate',from:plate,target:{...order.dock}};
  const contents={x:item.x,z:item.z},destination={x:order.x,z:order.z};
  return samePoint(contents,destination) ? null : {leg:'furniture',from:contents,target:destination};
}

// Measure only the displacement inside a single ground movement call. An editor
// pose, mobile-platform ride, map change, blink or void recall cannot bridge calls.
export function stepFurnitureCarrier(body,input,plan,map,maxX,abilities,basis,tick,worldTick){
  latest.delete(body);
  const x=body.x,y=body.y,z=body.z,grounded=body.grounded;
  stepPlateBody(body,input,plan,map,maxX,abilities,basis,tick,worldTick);
  if(!grounded || !body.grounded || input.teleport || !map.space?.plates)return null;
  const dx=Math.floor(body.x/scale)-Math.floor(x/scale),dz=Math.floor(body.z/scale)-Math.floor(z/scale);
  if(!dx && !dz)return null;
  const sample={};
  observations.set(sample,{body,map,x,y,z,dx,dz,endX:body.x,endY:body.y,endZ:body.z,logicTick:body.logicTick});
  latest.set(body,sample);
  return sample;
}

// Accept either the exact step or a stop at the destination crossed by that step.
function advance(at,delta,goal,approachingOtherAxis){
  const move=Math.sign(delta)*Math.min(Math.abs(delta),rules.maxHaulPerTick);
  const remaining=goal-at;
  // A diagonal push can finish one axis first. Keep that alignment while the
  // other axis closes in; pushing sideways alone still allows a detour.
  if(!remaining && approachingOtherAxis)return at;
  return remaining && Math.sign(remaining)===Math.sign(move) && Math.abs(move)>Math.abs(remaining) ? goal : at+move;
}
function clearAt(map,terrain,x,z,feet,half,height){
  const bottom=feet-height*scale;
  for(const solid of solidsInBounds(map,x-half,x+half,z-half,z+half)){
    if(feet>solid.top*scale && bottom<(solid.bottom??Infinity)*scale &&
       Math.abs(x-solid.x)<half+solid.halfWidth && Math.abs(z-solid.z)<half+solid.halfDepth)return false;
  }
  if(map.space.roundSolids)for(const s of solidsInBounds(map,x-half,x+half,z-half,z+half,map.space.roundSolids)){
    const span=workshopVerticalSpan(s,x*scale,z*scale,half*scale,scale);
    if(span && feet>span.top && bottom<span.bottom)return false;
  }
  const walls=wallProfiles(map.space,scale);
  if(walls)for(const wall of wallsAt(walls,x*scale,z*scale))if(feet>wall.top && bottom<wall.bottom)return false;
  for(const sx of [x-half,x+half])for(const sz of [z-half,z+half]){
    const floor=surface(terrain,sx,sz);
    if(floor===null || Math.abs(floor-feet)>rules.verticalContact*scale)return false;
  }
  return true;
}

function canTravel(map,terrain,from,to,half,height,carrierY){
  let floor=surface(terrain,from.x,from.z);
  if(floor===null || Math.abs(floor-carrierY)>rules.verticalContact*scale)return false;
  const dx=to.x-from.x,dz=to.z-from.z,length=Math.max(Math.abs(dx),Math.abs(dz));
  for(let i=1;i<=length;i++){
    const x=from.x+Math.round(dx*i/length),z=from.z+Math.round(dz*i/length),next=surface(terrain,x,z);
    if(next===null || Math.abs(next-floor)>rules.maxHeightChange*scale || !clearAt(map,terrain,x,z,next,half,height))return false;
    floor=next;
  }
  return true;
}

// Passive transport is applied outside the character step. The rider travels
// with the tectonic plate but this displacement cannot be spent on a second sale.
export function carryFurnitureRider(map,body,before,after){
  if(!body?.grounded || !before || !after || before.id!==after.id ||
    body.y!==before.floor*scale || body.x<before.minX*scale || body.x>before.maxX*scale ||
    body.z<before.minZ*scale || body.z>before.maxZ*scale)return false;
  const dx=after.x-before.x,dz=after.z-before.z;
  if(!dx && !dz)return false;
  const position={x:body.x/scale,z:body.z/scale},next={x:position.x+dx,z:position.z+dz};
  if(!canTravel(map,terrainMap(map),position,next,map.space.radius,32,body.y))return false;
  body.x+=dx*scale;body.z+=dz*scale;body.y=after.floor*scale;
  return true;
}

export function moveFurniture(economy,itemId,carrierId,sample){
  const observed=observations.get(sample);
  if(!observed)return false;
  observations.delete(sample);
  const {body,map,x,y,z,dx,dz}=observed;
  if(latest.get(body)!==sample || body.logicTick!==observed.logicTick ||
    body.x!==observed.endX || body.y!==observed.endY || body.z!==observed.endZ)return false;
  const item=economy.item(itemId),route=furnitureRoute(item);
  if(!route || item.delivery.carrierId!==carrierId)return false;
  const {from,target,leg}=route,hx=from.x*scale-x,hz=from.z*scale-z;
  if(hx*hx+hz*hz>(rules.contactDistance*scale)**2)return false;
  const approachingX=Math.sign(target.x-from.x)*Math.sign(observed.endX-x)>0;
  const approachingZ=Math.sign(target.z-from.z)*Math.sign(observed.endZ-z)>0;
  const to={x:advance(from.x,dx,target.x,approachingZ),z:advance(from.z,dz,target.z,approachingX)};
  const terrain=terrainMap(map),plate=leg==='plate';
  if(samePoint(from,to) || !canTravel(map,terrain,from,to,plate?rules.plateHalfSize:rules.contentHalfSize,
    plate?rules.plateThickness:rules.contentHeight,y))return false;
  if(plate){
    const payloadTo={x:item.x+to.x-from.x,z:item.z+to.z-from.z};
    if(!canTravel(map,terrain,item,payloadTo,rules.contentHalfSize,rules.contentHeight,y))return false;
  }
  const proof={};
  receipts.set(proof,{itemId,carrierId,leg,from:{...from},to:{...to}});
  try{return economy.haul(itemId,carrierId,leg,from,to,proof);}
  finally{receipts.delete(proof);}
}

export function consumeFurnitureStep(proof,{itemId,carrierId,leg,from,to}){
  const evidence=receipts.get(proof);
  receipts.delete(proof);
  return !!evidence && evidence.itemId===itemId && evidence.carrierId===carrierId && evidence.leg===leg &&
    samePoint(evidence.from,from) && samePoint(evidence.to,to);
}
