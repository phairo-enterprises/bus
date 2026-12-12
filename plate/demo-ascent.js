import {BASIS_SCALE,PLATE_HZ,PLATE_SCALE as scale} from './plate-movement.js?v=void-20261202-1';
import {residentPathBlocked} from './resident-navigation.js';
import {worldToPlate} from './world-coordinates.js';
import {basinAscents} from './world-basin.js';
import {plateFloorAtFixed,platesAtFixed} from './tectonic-plates.js?v=void-20261202-1';

// A lower-floor tour uses ordinary movement in a basis aligned with the
// next physical seam. The display camera never supplies the steering.
function walkToward(dx,dz,crawl=false,jump=false){
  const length=Math.hypot(dx,dz);
  if(!length)return;
  return {forward:true,crawl,jump,basis:{
    rightX:Math.round(-dz*BASIS_SCALE/length),rightZ:Math.round(dx*BASIS_SCALE/length)}};
}

// Each landing comprises three panels. Aim along the outgoing flight from
// the shared landing center so the path turns inside the octagon.
const ascents=new Map();
for(const {id,dock,stops} of basinAscents){
  const path=stops.map(s=>worldToPlate(...s));
  for(let i=1;i<path.length;i++){
    const from=path[i-1],to=path[i];
    ascents.set('basin-return-'+id+'-flight-'+i,{dock,from,to,back:to,down:from});
    if(i>1)for(let panel=0;panel<3;panel++){
      ascents.set('basin-return-'+id+'-landing-'+(i-1)+'-'+panel,{dock,from,to,back:from,down:path[i-2]});
    }
  }
}
function climbBasin(p,x,z,radius,connected){
  const leg=ascents.get(p.id);
  if(!leg)return;
  const {from,to}=connected(leg.dock)?leg:{from:leg.back,to:leg.down};
  const dx=to.x-from.x,dz=to.z-from.z,length=Math.hypot(dx,dz);
  const along=((x-from.x)*dx+(z-from.z)*dz)/length;
  const target=p.basinReturn==='landing'?Math.max(0,along)+radius*2:length+radius;
  return walkToward(from.x+dx*target/length-x,from.z+dz*target/length-z);
}

// A shelf crossing the outer bowl can take support partway down the
// slope. If the shelf has no court path, follow the steeper downhill
// axis until the sloping floor takes over again.
export function leaveBasinShelf(map,body){
  if(!body.grounded)return;
  for(const p of platesAtFixed(map,body.x,body.z,scale)){
    if(p.region!=='basin-skin' || p.basinReturn || (!p.gradeX && !p.gradeZ))continue;
    const dx=p.gradeX/(p.maxX-p.minX),dz=p.gradeZ/(p.maxZ-p.minZ);
    return Math.abs(dx)>Math.abs(dz)?walkToward(dx,0):walkToward(0,dz);
  }
}
function boardRoutes(map,connected){
  const plates=map.space.plates;
  const ends=[],closed=[],previous=new Map(),tracks=new Map(),down=new Set();
  for(const p of plates)if(p.nookTrack){
    tracks.set(p.id,p);
    for(const id of p.nookTrack.next)if(!previous.has(id))previous.set(id,p);
  }
  // Some crowns are islands. Follow the ribbon downhill there and choose
  // a runout with a walkable connection back to the original court tour.
  function descend(p){
    if(!p || down.has(p.id))return;
    down.add(p.id);
    for(const id of p.nookTrack.next)descend(tracks.get(id));
  }
  for(const p of tracks.values())if(!previous.has(p.id)){
    const [x,y,z]=p.nookTrack.from;
    const doors=[...platesAtFixed(map,x,z,1)].filter(q=>!q.nookTrack && q.region!=='basin-skin' &&
      Math.abs(plateFloorAtFixed(q,x,z,1)-y)<=1);
    if(doors.length && !doors.some(q=>connected(q.id)))descend(p);
  }
  // Keep the departing ball outside an island ramp until it has passed
  // one lip corner. A direct line to another runout may recross the seam.
  function avoid([x,,z],[u,,v],a,b){
    const ex=b[0]-a[0],ez=b[1]-a[1],len=Math.hypot(ex,ez);
    closed.push({x,z,ex,ez,len,s:Math.sign(ez*(x-u)-ex*(z-v))});
  }
  for(const p of tracks.values())if(!p.nookTrack.next.length){
    if(down.has(p.id))avoid(p.nookTrack.to,p.nookTrack.from,p.corners[1],p.corners[2]);
    else ends.push(p);
  }
  for(const p of plates)if(p.basinReturn==='flight' && p.id.endsWith('-flight-1')){
    const leg=ascents.get(p.id);
    if(leg && !connected(leg.dock))avoid([leg.from.x,leg.from.y,leg.from.z],
      [leg.to.x,leg.to.y,leg.to.z],p.corners[0],p.corners[1]);
  }
  return {plates,ends,closed,previous,tracks,down};
}

function nearestRunout(ends,x,z){
  let board,best=Infinity;
  for(const p of ends){
    const [u,,v]=p.nookTrack.to,d=(x-u)**2+(z-v)**2;
    if(d<best){best=d;board=p;}
  }
  return board;
}

function passLip(closed,board,x,z,r){
  for(const {x:u,z:v,ex,ez,len,s} of closed){
    const ox=x-u,oz=z-v;
    if(ox*ox+oz*oz>(len+4*r)**2)continue;
    const out=s*(ez*ox-ex*oz)/len;
    if(out>r*3 || out< -r || Math.abs(ex*ox+ez*oz)>len*(len/2+r*2))continue;
    const dx=board.nookTrack.to[0]-u,dz=board.nookTrack.to[2]-v;
    const side=Math.sign(dx*ex+dz*ez)||1;
    return walkToward(side*ex+s*ez*(r-out)/r,side*ez-s*ex*(r-out)/r);
  }
}

function descendBoard(board,next,x,z,radius){
  const t=board.nookTrack;
  const [a,b]=next?[next.corners[0],next.corners[3]]:[board.corners[1],board.corners[2]];
  let dx=(a[0]+b[0])/2-x,dz=(a[1]+b[1])/2-z;
  if(Math.hypot(dx,dz)<radius){
    const end=next?.nookTrack.to??t.to;
    dx=end[0]-t.from[0];dz=end[2]-t.from[2];
  }
  return walkToward(dx,dz,Math.hypot(x-t.to[0],z-t.to[2])<radius*2);
}

export function createDemoAscent(map,connected){
  const court=map.space.plates;
  const eastRoof=court.find(p=>p.id==='nook-basin-east-return-shelf-1-approach');
  const stair=court.find(p=>p.id==='east-dock-stair');
  const ramp=court.find(p=>p.id==='south-climb');
  const plaza=court.find(p=>p.id==='creator-plaza');
  const hollow=court.find(p=>p.id==='creator-hollow-walk');
  const arch=court.find(p=>p.id==='hollow-C0-land-header');
  const west=court.find(p=>p.id==='hollow-O1-0-prop-3');
  const east=court.find(p=>p.id==='hollow-O1-1-prop-0');
  const bank=court.find(p=>p.id==='hollow-D2-land-outer-bank');
  const inlet=court.find(p=>p.id==='hollow-D2-2');
  const radius=map.space.radius;
  // The normal walkway graph does not represent headroom, overlapping
  // stair edges or short jumps. Steer from the actual authored edges.
  function crossDeck(p,body,x,z,canJump){
    // Exit from under South Climb before the run-up. Turn up the ramp
    // during the jump so a fast profile does not overshoot the far side.
    if(p===plaza && ramp && x<=ramp.maxX+5*radius){
      const edge=ramp.maxX+radius;
      if(x<edge || x<edge+2*radius && (body.vx>=0 || z>plaza.minZ+3*radius))return walkToward(1,0);
      if(z>plaza.minZ+3*radius)return walkToward(0,-1);
      const jump=canJump && x<=edge+radius && body.vx<0;
      if(jump)body.tourJump=true;
      return walkToward(-1,0,false,jump);
    }
    if(p.id==='newsroom-canopy'){
      if(canJump)body.tourJump=true;
      return walkToward(0,1,false,canJump);
    }
    // The two Hollow Soul passages have a narrow gap at the vault and
    // a low outer bank. Cross on the center line between the props.
    if(p.id==='creator-souls-approach' && west && east && z>west.minZ-2*radius && z<east.maxZ+4*radius){
      const dx=(west.maxX+east.minX)/2-x;
      if(Math.abs(dx)>(east.minX-west.maxX)/2-radius)return walkToward(dx,0,true);
      return walkToward(0,-1);
    }
    if(bank && inlet && (p.id==='creator-souls-approach' || p===bank || p.id==='hollow-D2-land-tide-line') &&
        z>=inlet.minZ-radius && z<bank.maxZ+6*radius){
      const dx=inlet.minX-x;
      if(Math.abs(dx)>2)return walkToward(dx,0,true);
      const jump=canJump && z>=bank.minZ && z<=bank.maxZ+2*radius;
      if(jump)body.tourJump=true;
      return walkToward(0,-1,false,jump);
    }
    if(hollow && arch && x<=arch.maxX+2*radius && x>=hollow.minX-radius &&
        (p===hollow || p.id==='creator-hollow' || p.id==='creator-souls-approach' && z<=arch.maxZ+2*radius ||
          p.id.startsWith('hollow-C0-') && z<=arch.maxZ+2*radius)){
      const dz=(hollow.minZ+hollow.maxZ)/2-z;
      return Math.abs(dz)>radius?walkToward(0,dz):walkToward(1,0);
    }
    // The sloped stair overlaps the dock. Only its lower edge is flush.
    if(p.id==='east-dock-stair')return walkToward(1,0);
    if(p.id==='east-dock-low-roof' && stair)return walkToward(stair.minX-x,(stair.minZ+stair.maxZ)/2-z);
    if(p.id==='basin-east-return-grade' && eastRoof){
      // The upper approach descends into the runner's headroom before
      // the shelf. Cross the grade outside the roof, then walk up.
      const r=radius;
      if(x<eastRoof.minX-r || x>eastRoof.maxX+r)return walkToward(0,1);
      return walkToward(x<=(eastRoof.minX+eastRoof.maxX)/2?-1:1,0);
    }
    if(p.basinReturn)return climbBasin(p,x,z,radius,connected);
    if(p.id==='basin-floor-return')return walkToward((p.minX+p.maxX)/2-x,p.maxZ+radius-z);
  }

  let routes;
  return function ascend(body,x,z,blocked,canJump){
    if(!body.grounded && body.tourJump && ramp && plaza && z>=plaza.minZ && z<=plaza.maxZ &&
        x>=ramp.minX && x<=ramp.maxX-radius && body.lookX<0)return {forward:true};
    if(!body.grounded && !body.boardExit)return;
    let basin=false,board=null;
    for(const p of platesAtFixed(map,body.x,body.z,scale)){
      if(!body.grounded){
        if(p.id===body.boardExit && p.nookTrack){board=p;break;}
        continue;
      }
      if(plateFloorAtFixed(p,body.x,body.z,scale)!==body.y)continue;
      if(p.nookTrack){board=p;basin=false;break;}
      const crossing=crossDeck(p,body,x,z,canJump);
      if(crossing)return crossing;
      if(p.region==='basin-skin')basin=true;
    }
    if(!basin && body.detour)delete body.detour;
    if(!board && !basin)return;
    if(routes?.plates!==map.space.plates)routes=boardRoutes(map,connected);
    if(basin){
      board=nearestRunout(routes.ends,x,z);
      if(!board)return;
      const around=passLip(routes.closed,board,x,z,radius);
      if(around)return around;
    }
    const t=board.nookTrack;
    if(routes.down.has(board.id))return descendBoard(board,routes.tracks.get(t.next[0]),x,z,radius);
    const prior=routes.previous.get(board.id);
    const [left,right]=t.rejoin && prior?[prior.corners[1],prior.corners[2]]:[board.corners[0],board.corners[3]];
    let gx=(left[0]+right[0])/2,gz=(left[1]+right[1])/2;
    if(!prior){
      // The propeller cabinet leaves only one end of the gallery lip clear.
      // Use the same open segment test as the ordinary court approach.
      const r=radius/Math.hypot(gx-t.to[0],gz-t.to[2]);
      const dx=(gx-t.to[0])*r,dz=(gz-t.to[2])*r;
      for(const f of [.5,.25,.75,.125,.875]){
        const a={x:left[0]+(right[0]-left[0])*f,y:t.from[1],z:left[1]+(right[1]-left[1])*f};
        if(residentPathBlocked(a,{x:a.x+dx,y:a.y,z:a.z+dz},map.space.solids??[]))continue;
        gx=a.x;gz=a.z;break;
      }
    }
    if(basin){
      // A cellar or a roof can close the straight line from the bowl.
      // After a full stop, slide along the face. Keep the turn through
      // a restart and re-evaluate the nearest runout on the far side.
      if(blocked && blocked%PLATE_HZ===0){
        const {lookX,lookZ}=body;
        body.detour={x:body.x,z:body.z,
          dx:-Math.sign(lookX||1)*Math.abs(lookZ),dz:Math.sign(lookZ||-1)*Math.abs(lookX)};
      }
      const turn=body.detour;
      if(turn && Math.hypot(x-turn.x/scale,z-turn.z/scale)<t.width*4)return walkToward(turn.dx,turn.dz);
      if(turn)delete body.detour;
      // Line up outside the runout before turning uphill. A floor start
      // beside or beneath a sloping board cannot climb through its side.
      const [,a,b]=board.corners,ex=b[0]-a[0],ez=b[1]-a[1];
      const ox=x-t.to[0],oz=z-t.to[2];
      const len=Math.hypot(ex,ez),side=Math.sign(ex*(gz-t.to[2])-ez*(gx-t.to[0]));
      const inside=(ex*oz-ez*ox)*side>0,across=(ox*ex+oz*ez)/len;
      if(inside || Math.abs(across)>len/4){
        const clearance=2*radius;
        const offset=inside?(across<0?-1:1)*(len/2+clearance):0;
        gx=t.to[0]+(side*ez*clearance+offset*ex)/len;
        gz=t.to[2]+(offset*ez-side*ex*clearance)/len;
      }else if(Math.hypot(ox,oz)>radius){
        gx=t.to[0];gz=t.to[2];
      }
    }else if(Math.hypot(gx-x,gz-z)<radius){
      const vx=prior?prior.nookTrack.from[0]-gx:t.from[0]-t.to[0];
      const vz=prior?prior.nookTrack.from[2]-gz:t.from[2]-t.to[2];
      const len=Math.hypot(vx,vz);
      gx+=radius*vx/len;
      gz+=radius*vz/len;
    }
    const nearLip=Math.hypot(x-t.from[0],z-t.from[2])<radius*2 ||
      Math.hypot(x-t.to[0],z-t.to[2])<radius*2;
    const jump=blocked>=PLATE_HZ && canJump && body.grounded && !basin;
    if(jump)body.boardExit=board.id;
    return walkToward(gx-x,gz-z,nearLip&&body.grounded,jump);
  };
}
