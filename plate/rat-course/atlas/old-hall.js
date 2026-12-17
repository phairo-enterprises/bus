// The wall and floor already exist in the second basement of the Temple.
// These are stations on one recorded floor. They add no terrain, ticket,
// plate ownership or separate course instance.
import {PLATE_SCALE as S} from '../../plate-movement.js';
const halls=new WeakMap();
export function recordsHall(model){
 if(!(model?.raceLine||model?.surveyLine)||!model.atlas)return null;
 if(halls.has(model))return halls.get(model);
 const fixtures=new Map(model.courses[10].plates.map(p=>[p.id,p]));
 const floor=fixtures.get('rat-011-records');
 if(!floor)throw Error('Missing Old Hall of Legends floor');
 const bays=model.atlas.table.map(t=>{
  const number=t.number,slot=fixtures.get('rat-011-bay-'+number);
  if(!slot)throw Error('Missing records bay '+number);
  const width=slot.maxX-slot.minX,x=(slot.minX+slot.maxX)/2;
  const row=(number-1)%10,column=Math.floor((number-1)/10);
  // The upper shelves are visible from the rear row. The lower shelves
  // are nearest the glass. Keep the through aisle clear behind row zero.
  const depth=32,z=slot.minZ-44-depth*(9-row);
  const pad={x,y:floor.floor,z,halfWidth:width/2,halfDepth:depth/2,support:floor.id};
  if(x-pad.halfWidth<floor.minX||x+pad.halfWidth>floor.maxX||z-depth/2<floor.minZ||z+depth/2>floor.maxZ)
   throw Error('Unsupported practice station '+number);
  return {number,name:t.area,slot,pad,row,column};
 });
 const hall={floor,bays};
 halls.set(model,hall);return hall;
}
export function stationAt(model,r){
 if(!onRecordsFloor(model,r))return null;
 const h=recordsHall(model),{x,z}=r.body;
 return h.bays.find(({pad:p})=>Math.abs(x-p.x*S)<p.halfWidth*S&&Math.abs(z-p.z*S)<p.halfDepth*S)??null;
}
export function onRecordsFloor(model,r){
 if(!r?.walk||r.phase!=='running'||!r.body.grounded||r.physical!==11)return false;
 const h=recordsHall(model);
 if(!h||r.support!==h.floor.id)return false;
 const f=h.floor,b=r.body;
 return b.y===f.floor*S&&b.x>=f.minX*S&&b.x<=f.maxX*S&&b.z>=f.minZ*S&&b.z<=f.maxZ*S;
}
