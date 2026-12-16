import {plateFloorAt,solidsInBounds} from './tectonic-plates.js';
import {crossSection,standingOn} from './survey-support.js';

// R11 placement study for the disposable Demo only. These are supported
// placements on the measured faces, not recovered original coordinates.
// Keep the survey, its starting line, World, tickets and practice unchanged.
const front=[
  [329,-4748,270,-4787], [407,-4852,355,-4878],
  [296,-4968,243,-4992], [297,-5110,212,-5078],
  [210,-5252,153,-5274], [216,-5380,156,-5410],
  [173,-5607,124,-5633], [147,-5693,100,-5716]
];
const board='s9-basin-04-001',deck='s9-tee-02-001',roof='s9-tee-01-002';

function unit(x,y,z){
  const length=Math.hypot(x,y,z);
  return [x/length,y/length,z/length];
}

export function mark(space,seat,x,z,support,fx=seat.forward[0],fz=seat.forward[2]){
  // Contact height includes the body footprint. The mark uses the surface
  // under the exact center, aligned to the local tangent of that same face.
  const foot=standingOn(space,x,z,support);
  if(!foot)return;
  const plate=space.plates.find(p=>p.id===support);
  if(plate){
    const dx=(plate.gradeX||0)/(plate.maxX-plate.minX),dz=(plate.gradeZ||0)/(plate.maxZ-plate.minZ);
    return {...seat,x,y:foot[1],z,support,surface:[x,plateFloorAt(plate,x,z),z],
      normal:unit(dx,-1,dz),forward:unit(fx,fx*dx+fz*dz,fz)};
  }
  // Use the exact upward survey triangle, including the diagonal of board
  // 001. The contact painter matches the unrounded point and plane normal.
  for(const face of solidsInBounds({space},x,x,z,z,space.roundSolids)){
    if(face.owner!==support||face.shape!=='triangle')continue;
    const [a,b,c]=face.vertices;
    const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2];
    const vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
    const area=uz*vx-ux*vz;
    if(area<=0)continue;
    const u=(z-a[2])*vx-(x-a[0])*vz,v=(x-a[0])*uz-(z-a[2])*ux;
    if(u<0||v<0||u+v>area)continue;
    const y=a[1]+(u*uy+v*vy)/area;
    const dx=(uz*vy-uy*vz)/area,dz=(uy*vx-ux*vy)/area;
    return {...seat,x,y:foot[1],z,support,surface:[x,y,z],
      normal:unit(dx,-1,dz),forward:unit(fx,fx*dx+fz*dz,fz)};
  }
}

export function pairedStartMap(map){
  const {space,sharedJungle:course}=map,original=course.lineup.seats;
  const seats=original.slice();
  for(const [i,[x,z,u,v]] of front.entries()){
    seats[2*i]=mark(space,original[2*i],x,z,board);
    seats[2*i+1]=mark(space,original[2*i+1],u,v,board);
  }
  // Leave the walk-in to 7 and the measured turn in place. Shift 50 just
  // enough for its full rim to clear the neighboring face.
  seats[49]=mark(space,original[49],original[49].x+4,original[49].z,board);
  // Use the diagonal axes of the narrow supported strip below the T.
  // 21 pairs, with alternating row offsets and a lead within each pair.
  // Preserve 93-100 on the separate plank. Neither join is inferred here.
  for(let i=0;i<21;i++){
    const along=7500-78*i,across=Math.round(-4842+(along-6000)*.025)+(i%2?8:-8);
    for(const sign of [1,-1]){
      const index=50+2*i+(sign<0?1:0);
      const a=along+12*sign,b=across-36*sign;
      const x=Math.round((a+b)/2),z=Math.round((b-a)/2);
      const placement=mark(space,original[index],x,z,deck,1,-1);
      if(!placement||!crossSection(space,x,z,0).some(p=>p.id===roof&&p.bottom<placement.y-32))return;
      seats[index]=placement;
    }
  }
  if(seats.some((seat,i)=>seat?.number!==i+1))return;
  const lineup={...course.lineup,seats,formation:'r11-pairs-2'};
  return {...map,sharedJungle:{...course,lineup}};
}
