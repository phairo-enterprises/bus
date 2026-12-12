import {PLATE_SCALE} from './plate-movement.js';
import {replayDigest} from './replay-digest.js';
import {platesInBounds,solidsInBounds} from './tectonic-plates.js';

// A diverging body can meet a different cabinet or housing slab. Retain a
// bounded neighborhood of the admitted layout, not only the original hits.
// This window fits within the runtime's 960-unit resident terrain apron.
const center=fixed=>Math.round(fixed/(256*PLATE_SCALE))*256;
const material=m=>m && {traction:m.traction,turnTicks:m.turnTicks};
function slab({id,minX,maxX,minZ,maxZ,floor,thickness,gradeX,gradeZ,corners,nookTrack,contact,drifting}){
  return {id,minX,maxX,minZ,maxZ,floor,thickness,gradeX,gradeZ,corners,
    nookTrack:nookTrack && {from:nookTrack.from,to:nookTrack.to,next:nookTrack.next,entry:nookTrack.entry},contact:material(contact),
    ...(drifting?{drifting:true}:{})};
}
function box({x,z,halfWidth,halfDepth,top,drifting}){
  return {x,z,halfWidth,halfDepth,top,...(drifting?{drifting:true}:{})};
}
function shape(s){
  return {...box(s),bottom:s.bottom,shape:s.shape,...(s.shape==='triangle'?{vertices:s.vertices}:{})};
}
// The retained copy comes from JSON.parse, never from the live object graph.
// Movement can change a slab in place without changing the courtyard revision.
// Check every projected field, membership and order before reusing the text.
const sameMaterial=(a,b)=>a && b?a.traction===b.traction && a.turnTicks===b.turnTicks:a===b;
// Compare each list directly. The per-tick sweep used to dispatch through
// one callback loop for slabs, boxes, rails and every nested vertex.
function sameValues(a,b){
  if(a===b)return true;
  if(!Array.isArray(a) || !Array.isArray(b) || a.length!==b.length)return false;
  for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;
  return true;
}
function sameRows(a,b){
  if(a===b)return true;
  if(!Array.isArray(a) || !Array.isArray(b) || a.length!==b.length)return false;
  for(let i=0;i<a.length;i++)if(!sameValues(a[i],b[i]))return false;
  return true;
}
function sameTrack(a,b){
  return a===b || Boolean(a && b && a.entry===b.entry && sameValues(a.from,b.from) &&
    sameValues(a.to,b.to) && sameValues(a.next,b.next));
}
function sameSlabs(live,saved,fixed){
  if(!Array.isArray(saved) || live.length!==saved.length)return false;
  for(let i=0;i<live.length;i++){
    const p=live[i],r=saved[i];
    // Housing and mobile bounds are recorded separately on every tick.
    if(fixed && (p.minX!==r.minX || p.maxX!==r.maxX || p.minZ!==r.minZ || p.maxZ!==r.maxZ ||
      p.floor!==r.floor))return false;
    if(p.id!==r.id || p.thickness!==r.thickness || p.gradeX!==r.gradeX || p.gradeZ!==r.gradeZ ||
      Boolean(p.drifting)!==Boolean(r.drifting) || !sameMaterial(p.contact,r.contact) ||
      !sameRows(p.corners,r.corners) || !sameTrack(p.nookTrack,r.nookTrack))return false;
  }
  return true;
}
function sameSolids(live,saved,round){
  if(!Array.isArray(saved) || live.length!==saved.length)return false;
  for(let i=0;i<live.length;i++){
    const p=live[i],r=saved[i];
    if(p.x!==r.x || p.z!==r.z || p.halfWidth!==r.halfWidth || p.halfDepth!==r.halfDepth ||
      p.top!==r.top || Boolean(p.drifting)!==Boolean(r.drifting))return false;
    if(round && (p.bottom!==r.bottom || p.shape!==r.shape ||
      (p.shape==='triangle' && !sameRows(p.vertices,r.vertices))))return false;
  }
  return true;
}
function baseSlab(p){
  const copy=slab(p);
  copy.minX=copy.maxX=copy.minZ=copy.maxZ=copy.floor=0;
  return copy;
}
function nativeBounds(body){
  const x=center(body.x),z=center(body.z);
  return [x-512,x+512,z-512,z+512];
}
export function unsupportedNativeDepth(map,body){
  if(!map.depthCourse)return false;
  // A World recording stores the native surfaces in the full replay window.
  // A one-way course branch is absent from that format. Never certify a
  // window touching a branch, even when the original path missed the tree.
  const course=map.sharedJungle;
  if(!course || course.depthCourse!==map.depthCourse || map.jungleGround?.measured!==course.space ||
      !course.surveyRevision || !Array.isArray(course.depthCourse.plates))return true;
  const [left,right,near,far]=nativeBounds(body);
  return course.depthCourse.plates.some(p=>
    !(p.maxX<left || p.minX>right || p.maxZ<near || p.minZ>far));
}
export function captureNativeWindow(map,maxX,body,prior){
  const {space}=map;
  if(space.walls?.length)throw Error('Unsupported chamber walls.');
  const bounds=nativeBounds(body);
  const plates=[],housingPlates=[],movingPlates=[];
  for(const p of platesInBounds(map,...bounds)){
    if(space.housingPlates?.includes(p))housingPlates.push(p);
    else if(space.movingPlates?.includes(p))movingPlates.push(p);
    else plates.push(p);
  }
  const solids=[],roundSolids=[];
  for(const p of solidsInBounds(map,...bounds))solids.push(p);
  if(space.roundSolids)for(const p of solidsInBounds(map,...bounds,space.roundSolids))roundSolids.push(p);
  if([plates,housingPlates,movingPlates,solids,roundSolids].some(list=>list.length>256))
    throw Error('Native collision window exceeds the recording limit.');
  const fluid=space.gravityFluid;
  const positions=[];
  for(const list of [housingPlates,movingPlates])for(const p of list)
    positions.push(p.minX,p.maxX,p.minZ,p.maxZ,p.floor);
  const old=prior?.data,s=old?.space;
  if(s && old.maxX===maxX && old.bounds[0]===bounds[0] && old.bounds[2]===bounds[2] &&
    space.floor===s.floor && space.radius===s.radius && sameMaterial(space.contact,s.contact) &&
    sameMaterial(fluid,s.gravityFluid) && fluid?.bottom===s.gravityFluid?.bottom &&
    fluid?.acceleration===s.gravityFluid?.acceleration &&
    sameSlabs(plates,s.plates,true) && sameSlabs(housingPlates,s.housingPlates,false) &&
    sameSlabs(movingPlates,s.movingPlates,false) && sameSolids(solids,s.solids,false) &&
    sameSolids(roundSolids,s.roundSolids,true))return {layout:prior.raw,positions};
  const layout=JSON.stringify({maxX,bounds,space:{floor:space.floor,radius:space.radius,contact:material(space.contact),
    gravityFluid:fluid && {...material(fluid),bottom:fluid.bottom,acceleration:fluid.acceleration},
    plates:plates.map(slab),housingPlates:housingPlates.map(baseSlab),movingPlates:movingPlates.map(baseSlab),
    solids:solids.map(box),roundSolids:roundSolids.map(shape)}});
  return {layout,positions};
}

const finite=n=>Number.isFinite(n) && Math.abs(n)<1e8;
const vector=(a,n)=>Array.isArray(a) && a.length===n && a.every(finite);
const validMaterial=m=>m==null || ((m.traction===undefined || finite(m.traction)) && (m.turnTicks===undefined || finite(m.turnTicks)));
function validSlab(p){
  const rail=p?.nookTrack;
  return [p?.minX,p?.minZ,p?.maxX,p?.maxZ,p?.floor,p?.thickness,p?.gradeX??0,p?.gradeZ??0].every(finite) &&
    p.minX<=p.maxX && p.minZ<=p.maxZ && validMaterial(p.contact) &&
    (!p.corners || (Array.isArray(p.corners) && p.corners.length===4 && p.corners.every(v=>vector(v,2)))) &&
    (!rail || (vector(rail.from,3) && vector(rail.to,3) && (!rail.next || Array.isArray(rail.next))));
}
function validBox(s){
  return [s?.x,s?.z,s?.halfWidth,s?.halfDepth,s?.top].every(finite) && s.halfWidth>=0 && s.halfDepth>=0;
}
function validShape(s){
  if(!validBox(s) || !finite(s.bottom) || s.bottom<s.top)return false;
  if(s.shape==='triangle')return Array.isArray(s.vertices) && s.vertices.length===3 &&
    s.vertices.every(v=>vector(v,3) && v.every(Number.isSafeInteger));
  return s.shape==='column' || s.shape==='sphere';
}

// Reconstruct physical fields only. Never consult today's world or install
// a recorded layout, workshop source, or component on the controlled body.
export function nativeGeometry(data,mapId){
  const {space,maxX,bounds}=data??{},fluid=space?.gravityFluid;
  if(!Number.isSafeInteger(maxX) || !finite(space?.floor) || !finite(space?.radius) || space.radius<0 ||
     !validMaterial(space.contact) || (fluid!=null && (!validMaterial(fluid) || !finite(fluid.bottom) ||
       (fluid.acceleration!==undefined && !finite(fluid.acceleration)))) ||
     (bounds!==undefined && (!vector(bounds,4) || bounds[1]-bounds[0]!==1024 || bounds[3]-bounds[2]!==1024)) ||
     ![space.plates,space.housingPlates,space.movingPlates,space.solids,space.roundSolids??[]].every(a=>Array.isArray(a) && a.length<=256) ||
     ![...space.plates,...space.housingPlates,...space.movingPlates].every(validSlab) ||
     !space.solids.every(validBox) || !(space.roundSolids??[]).every(validShape))
    throw Error('Invalid native collision geometry.');
  const terrain=space.plates.map(slab),housingPlates=space.housingPlates.map(slab);
  const movingPlates=space.movingPlates.map(p=>({...slab(p),hp:1}));
  const entrances=[];
  for(const p of [...terrain,...housingPlates,...movingPlates]){
    if(p.nookTrack?.entry){entrances.push(p);delete p.nookTrack.entry;}
  }
  return {maxX,bounds,entrances,map:{id:mapId,space:{
    floor:space.floor,radius:space.radius,contact:material(space.contact),
    gravityFluid:fluid && {...material(fluid),bottom:fluid.bottom,acceleration:fluid.acceleration},
    plates:terrain,housingPlates,movingPlates,solids:space.solids.map(box),roundSolids:(space.roundSolids??[]).map(shape)
  }}};
}


// Old windows contain all geometry inline. New moving windows share a
// validated immutable terrain index but receive private dynamic surfaces.
export function nativeLayouts(exact){
  const layouts=new Map();
  if(!Array.isArray(exact?.layouts)||exact.layouts.length>3600)return layouts;
  for(const entry of exact.layouts)if(typeof entry?.digest==='string'){
    const prior=layouts.get(entry.digest);
    if(prior)(prior.conflicts??=[]).push(entry.data);
    else layouts.set(entry.digest,{digest:entry.digest,data:entry.data});
  }
  return layouts;
}

export function readNativeGeometry(data,mapId,layouts){
  if(data?.layout===undefined)return nativeGeometry(data,mapId);
  const entry=layouts.get(data.layout);
  if(!entry)throw Error('Missing collision layout '+data.layout+'.');
  if(entry.conflicts)throw Error('Ambiguous collision layout '+entry.digest+'.');
  if(!entry.resolved){
    const text=JSON.stringify(entry.data);
    if(!text || text.length>65536 || new TextEncoder().encode(text).length>65536 || replayDigest(text)!==entry.digest)
      throw Error('Changed collision layout '+entry.digest+'.');
    entry.resolved=nativeGeometry(entry.data,mapId);
  }
  const source=entry.resolved,space=source.map.space,positions=data.positions;
  if(!vector(positions,5*(space.housingPlates.length+space.movingPlates.length)))
    throw Error('Invalid native slab positions.');
  let i=0;
  const surface=p=>{
    const row={...p,minX:positions[i++],maxX:positions[i++],minZ:positions[i++],maxZ:positions[i++],floor:positions[i++]};
    if(!validSlab(row))throw Error('Invalid native moving slab.');
    return row;
  };
  const housingPlates=space.housingPlates.map(surface),movingPlates=space.movingPlates.map(surface);
  const local={...space,housingPlates,movingPlates};
  const entrances=source.entrances.map(p=>{
    const h=space.housingPlates.indexOf(p),m=space.movingPlates.indexOf(p);
    return h>=0?housingPlates[h]:m>=0?movingPlates[m]:p;
  });
  return {...source,entrances,map:{...source.map,space:local}};
}

export function requireNativeWindow(geometry,body,input,component,trial){
  const {bounds,entrances}=geometry;
  if(!bounds && trial)throw Error('Missing recorded collision coverage for a movement variant.');
  const x=body.x/PLATE_SCALE,z=body.z/PLATE_SCALE;
  // Use the same velocity + blink + safety margin as the courtyard loader.
  const reach=Math.max(Math.abs(body.vx),Math.abs(body.vz))/PLATE_SCALE+(input.teleport?component.blink:0)+176;
  if(bounds && (x-reach<bounds[0] || x+reach>bounds[1] || z-reach<bounds[2] || z+reach>bounds[3]))
    throw Error('Outside the recorded collision window.');
  if(input.nookEngage && entrances.some(p=>x>=p.minX && x<=p.maxX && z>=p.minZ && z<=p.maxZ))
    throw Error('Unsupported rail entrance.');
}
