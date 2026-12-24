// One bounded collision vocabulary for local staging and reconnect checks.
import {resolveWorkshopPackage} from './workshop-package.js';
import {expandWorkshopParts} from './workshop-parts.js';
import {physicalWorkshopPart} from './community-workshop-geometry.js';
import {court} from './arcade-court.js';
// The laptop's existing seat lease also bounds the lifetime of a held spectator frame.
export const seatLeaseMs=12000;
export const blank={schema:1,id:'level-one-live',name:'Level One local layer',items:[],placements:[]};
const verify=(ok,message)=>{if(!ok)throw Error(message);};

export function parts(file){
  const doc=resolveWorkshopPackage(file);
  verify(doc.id===blank.id && !file.origin && !doc.subscriptionId && doc.items.length<=128,'Use this room’s Workshop plate.');
  const list=expandWorkshopParts(doc);
  verify(list.length<=128 && doc.items.every(row=>row.parts.every(p=>
    (p.asset==='shape/box' || p.asset==='shape/ramp') &&
    (p.size??[]).every(n=>n<=4096) && (p.rise??[]).every(n=>Math.abs(n)<=4096))) &&
    list.every(p=>[p.x,p.y,p.z].every(n=>Math.abs(n)<=65536)),'Use up to 128 local box or ramp pieces.');
  return list;
}
function changedVolumes(active,next){
  const previous=parts(active),chosen=parts(next),identities=list=>new Set(list.map(p=>JSON.stringify(p)));
  const before=identities(previous),after=identities(chosen);
  return [...previous.filter(p=>!after.has(JSON.stringify(p))),...chosen.filter(p=>!before.has(JSON.stringify(p)))]
    .map(p=>physicalWorkshopPart(p,court.floor).plates[0]);
}
// Both removing a supporting part and placing one across a player require
// them to step clear. Include both extremes of a ramp in the conservative test.
export function safeTransition(active,next,actors){
  const volumes=changedVolumes(active,next);
  return actors.every(({x,y,z})=>volumes.every(v=>{
    const r=court.radius,low=v.floor+Math.min(0,v.gradeX)+Math.min(0,v.gradeZ);
    const high=v.floor+Math.max(0,v.gradeX)+Math.max(0,v.gradeZ)+v.thickness;
    return x+r<v.minX || x-r>v.maxX || z+r<v.minZ || z-r>v.maxZ || y<low || y-2*r>high;
  }));
}
