// Original T, audience and green start in the connected Rat Race field.
// The roof has its own survey frame. The four existing adjustments above
// the start and the lower wood return affect both the mesh and contact.
export const filmId='rat-001/s9-stage-2';
export const openingId='rat-001/safe-side-practice-2';
const mix=(a,b,t)=>a.map((v,k)=>Math.round(v+(b[k]-v)*t));
export function fitOpening(id,q){
 if(id==='s9-turnback-01-001'){
  // Keep the measured outside edge. The fitted inside lip crossed the
  // moss walk at foot height. Leave headroom right up to the west wall.
  for(const i of [0,3,4,7])q[i^1]=mix(q[i],q[i^1],.62);
  return q;
 }
 if(!['s9-tee-01-001','s9-tee-01-002','s9-tee-02-004','s9-basin-04-008'].includes(id))return q;
 if(id==='s9-tee-01-001'){
  // Set the low transverse support back from the northeast entrance.
  for(const i of [0,3,4,7]){
   const u=q[i],v=q[i^1];q[i]=mix(u,v,.42);q[i^1]=mix(v,u,.125);
  }
 }else if(id==='s9-tee-01-002'){
  // Keep every upper vertex of the diagonal T. Thin its leading edge
  // so there is a body-height passage down the audience slope.
  for(const i of [0,4])q[i]=mix(q[i],q[i+3],.84);
 }else if(id==='s9-tee-02-004'){
  // Leave headroom on the low turn. Preserve the upper ridge.
  for(const i of [4,5])q[i]=mix(q[i],q[11-i],.88);
 }else{
  for(const i of [0,1,4,5])q[i]=mix(q[i],q[i^3],.78);
 }
 return q;
}
