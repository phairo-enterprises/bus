import {PLATE_SCALE} from './plate-movement.js';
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
export function captureNativeWindow(map,maxX,body){
  const {space}=map,x=center(body.x),z=center(body.z);
  if(space.walls?.length)throw Error('Unsupported chamber walls.');
  const bounds=[x-512,x+512,z-512,z+512];
  const plates=[],housingPlates=[],movingPlates=[];
  for(const p of platesInBounds(map,...bounds)){
    if(space.housingPlates?.includes(p))housingPlates.push(slab(p));
    else if(space.movingPlates?.includes(p))movingPlates.push(slab(p));
    else plates.push(slab(p));
  }
  const solids=Array.from(solidsInBounds(map,...bounds),box);
  const roundSolids=space.roundSolids?Array.from(solidsInBounds(map,...bounds,space.roundSolids),shape):[];
  if([plates,housingPlates,movingPlates,solids,roundSolids].some(list=>list.length>256))
    throw Error('Native collision window exceeds the recording limit.');
  const fluid=space.gravityFluid;
  return JSON.stringify({maxX,bounds,space:{floor:space.floor,radius:space.radius,contact:material(space.contact),
    gravityFluid:fluid && {...material(fluid),bottom:fluid.bottom,acceleration:fluid.acceleration},
    plates,housingPlates,movingPlates,solids,roundSolids}});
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
