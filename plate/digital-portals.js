// Positions use the shared World's Fastest wire coordinates (millimetres, Y up).
export const WORLD_REALM='world';
export const PORTAL_RULES=Object.freeze({distinctPointVisitors:2,distinctLinkVisitors:2,hubSlots:12,
  slotSpacing:3000,clearance:2500,reach:850,height:2300,maxStep:6500});
const authored=(id,label,x,z,kind)=>({id,label,x,y:0,z,kind,realm:WORLD_REALM,owner:'architect',open:true});
export const starterPoint=authored('first-point','Point trial',-6900,-10200,'point');
const threshold=authored('architect-gate','Architect digital world portal',-12600,-7400,'digital');
// The central court is wide enough for distinct, two-way arrival berths.
export function hubSlot(index){
  if(!Number.isInteger(index)||index<0||index>=PORTAL_RULES.hubSlots)return null;
  return {x:-8200+(index%4)*PORTAL_RULES.slotSpacing,y:0,z:-5350-Math.floor(index/4)*PORTAL_RULES.slotSpacing};
}
const centre={...authored('architect-hub','Architect hub · return',0,0,'digital'),...hubSlot(0)};
export const ARCHITECT_GATES=Object.freeze([starterPoint,{...threshold,to:{...centre}},{...centre,to:{...threshold}}]);
export function crossesAperture(before,after,gate){
  const dz=after.z-before.z;
  if(!dz || (before.z<gate.z)===(after.z<gate.z))return false;
  const dx=after.x-before.x,dy=after.y-before.y;
  if(dx*dx+dy*dy+dz*dz>PORTAL_RULES.maxStep**2)return false;
  const f=(gate.z-before.z)/dz;
  return Math.abs(before.x+dx*f-gate.x)<=PORTAL_RULES.reach &&
    before.y+dy*f>=gate.y-700 && before.y+dy*f<=gate.y+PORTAL_RULES.height;
}
export function portalExit(destination,direction){
  return {x:destination.x,y:destination.y,z:destination.z+(direction<0?-1:1)*1100};
}
