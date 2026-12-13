import {PLATE_SCALE as scale,restsOnSurface,wireSlopeContact} from './plate-movement.js';
import {unitsPerMetre} from './community-geometry.js';
import {plateToWorld} from './world-coordinates.js';
import {solidsInBounds,plateContains,boardEdges} from './tectonic-plates.js';
import {crossSection} from './survey-support.js';

const pitch=unitsPerMetre/1000;
const height=32;

// Restrict the lattice to the exact millimetre recorded by the World encoder.
// Y runs in the opposite direction. A rounded tie belongs to one cell only.
function range(pose,wire,axis){
  const center=Math.round(pose[axis]*scale),half=Math.ceil(pitch*scale/2);
  let low=center-half,high=center+half;
  function contains(n){
    const {x,y,z}={...pose,[axis]:n/scale};
    return Math.round(plateToWorld(x,y,z)[axis]*1000)===wire[axis];
  }
  while(low<=high&&!contains(low))low++;
  while(low<=high&&!contains(high))high--;
  return [low,high];
}

// Each measured box has twelve triangles. The feet must clear the entire
// volume, even at a diagonal or when the body fits between opposite faces.
function section(space,owners,x,z,radius=space.radius){
  const measured=new Map(),other=[];
  for(const face of crossSection(space,x,z,radius)){
    if(!owners.has(face.id)){other.push(face);continue;}
    const box=measured.get(face.id);
    if(!box)measured.set(face.id,face);
    else{
      box.top=Math.min(box.top,face.top);
      box.bottom=Math.max(box.bottom,face.bottom);
    }
  }
  return {measured,other};
}

export function registeredSaveContact(map,pose,wire){
  const ground=map.jungleGround;
  if(!map.worldFoundation||!ground?.roundSolids||wire.grounded!==true||wire.inVoid)return;
  const {space}=map,reach=space.radius+pitch/2;
  const bounds=[pose.x-reach,pose.x+reach,pose.z-reach,pose.z+reach];
  const nearby=[...solidsInBounds(map,...bounds,ground.roundSolids)];
  const [low,high]=range(pose,wire,'y');
  const [lx,hx]=range(pose,wire,'x'),[lz,hz]=range(pose,wire,'z');
  if(low>high||lx>hx||lz>hz)return;
  const cx=Math.round(pose.x*scale),cy=Math.round(pose.y*scale),cz=Math.round(pose.z*scale);
  // Horizontal survey boxes use the native centre test, including turned rims.
  const boards=new Map();
  for(const p of ground.plates){
    if(p.maxX*scale<lx||p.minX*scale>hx||p.maxZ*scale<lz||p.minZ*scale>hz)continue;
    if((p.floor+p.thickness+height)*scale>low&&p.floor*scale<=high)boards.set(p.id,p);
  }
  if(!boards.size&&!nearby.some(f=>f.top*scale<high+1&&f.bottom*scale>=low))return;
  const owners=new Set([...boards.keys(),...nearby.map(f=>f.owner)]);

  const old=wireSlopeContact(map,pose,pitch)??{x:cx,y:cy,z:cz};
  const clear=(face,y)=>face.top>=y||face.bottom<=y-height;
  if(restsOnSurface(map,old)&&
      [...section(space,owners,old.x/scale,old.z/scale).measured.values()].every(f=>clear(f,old.y/scale))){
    return {x:old.x/scale,y:old.y/scale,z:old.z/scale};
  }

  const solids=[...solidsInBounds(map,...bounds)];
  function candidate(x,z){
    const {measured,other}=section(space,owners,x,z);
    for(const {top:y} of measured.values()){
      if(y*scale<low||y*scale>high)continue;
      if([...measured.values(),...other].some(f=>!clear(f,y)))continue;
      if(solids.some(s=>Math.abs(x-s.x)<space.radius+s.halfWidth&&Math.abs(z-s.z)<space.radius+s.halfDepth&&
          s.top<y&&(s.bottom??Infinity)>y-height))continue;
      if(restsOnSurface(map,{x:x*scale,y:y*scale,z:z*scale}))return {x,y,z};
    }
  }
  function boardFloor(x0,x1,z0,z1){
    for(const p of boards.values()){
      if(p.floor*scale<low||p.minZ*scale>z1||p.maxZ*scale<z0)continue;
      const from=Math.max(x0,p.minX*scale),to=Math.min(x1,p.maxX*scale);
      if(!p.corners&&from<=to)return true;
      for(let x=from;x<=to;x++){
        const span=boardEdges(p,x,'Z',scale);
        if(span&&span[0]<=z1&&span[1]>=z0)return true;
      }
    }
    return false;
  }
  // Bound a region of centres by two square footprints. A box through the
  // shared inner footprint blocks every centre. A floor outside the outer
  // footprint cannot support any centre. Only exact lattice contacts count.
  function search(x0,x1,z0,z1){
    const x=Math.floor((x0+x1)/2),z=Math.floor((z0+z1)/2);
    const d=Math.max(x1-x,z1-z)/scale;
    if(d){
      const core=section(space,owners,x/scale,z/scale,space.radius-d);
      for(const f of core.measured.values()){
        if(f.top*scale>=low||(f.bottom+height)*scale<=high)continue;
        const p=boards.get(f.id);
        if(!p||[x0,x1].every(a=>[z0,z1].every(b=>plateContains(p,a,b,scale))))return;
      }
      const outer=section(space,owners,x/scale,z/scale,space.radius+d);
      if(!boardFloor(x0,x1,z0,z1)&&![...outer.measured.values()].some(f=>f.top*scale<=high&&f.bottom*scale>=low))return;
    }
    const hit=candidate(x/scale,z/scale);
    if(hit||!d)return hit;
    if(x1-x0>=z1-z0)return search(x0,x,z0,z1)??search(x+1,x1,z0,z1);
    return search(x0,x1,z0,z)??search(x0,x1,z+1,z1);
  }
  return search(lx,hx,lz,hz);
}
