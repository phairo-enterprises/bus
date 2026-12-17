import {PLATE_SCALE} from './plate-movement.js';
import {replayDigest} from './replay-digest.js';
import {platesInBounds,solidsInBounds} from './tectonic-plates.js';
import {triangleCollider} from './editor-face-contact.js';

// A diverging body can meet a different cabinet or housing slab. Retain a
// bounded neighborhood of the admitted layout, not only the original hits.
// This window fits within the runtime's 960-unit resident terrain apron.
const center=fixed=>Math.round(fixed/(256*PLATE_SCALE))*256;
const material=m=>m && {traction:m.traction,turnTicks:m.turnTicks};
function limits({minX,maxX,minZ,maxZ,bottom}){return {minX,maxX,minZ,maxZ,bottom};}
function chamber(c){
  const region=limits(c);
  if(c.extensions)region.extensions=c.extensions.map(p=>p.corners
    ? {...limits(p),corners:p.corners.map(pair=>pair.slice())}:limits(p));
  return region;
}
function sameLimits(a,b){
  return a.minX===b.minX && a.maxX===b.maxX && a.minZ===b.minZ &&
    a.maxZ===b.maxZ && a.bottom===b.bottom;
}
function sameChamber(a,b){
  if(!a||!b)return a===b;
  if(!sameLimits(a,b))return false;
  if(a.extensions===b.extensions)return true;
  if(!a.extensions||!b.extensions||a.extensions.length!==b.extensions.length)return false;
  for(let i=0;i<a.extensions.length;i++){
    const p=a.extensions[i],q=b.extensions[i];
    if(!sameLimits(p,q)||!sameRows(p.corners,q.corners))return false;
  }
  return true;
}
function fluidRecord(f){
  return f && {...material(f),bottom:f.bottom,acceleration:f.acceleration,
    ...(f.chamber?{chamber:chamber(f.chamber)}:{})};
}
function slab({id,minX,maxX,minZ,maxZ,floor,thickness,gradeX,gradeZ,corners,nookTrack,contact,drifting}){
  return {id,minX,maxX,minZ,maxZ,floor,thickness,gradeX,gradeZ,corners,
    nookTrack:nookTrack && {from:nookTrack.from,to:nookTrack.to,next:nookTrack.next,entry:nookTrack.entry},contact:material(contact),
    ...(drifting?{drifting:true}:{})};
}
function box({x,z,halfWidth,halfDepth,top,drifting}){
  return {x,z,halfWidth,halfDepth,top,...(drifting?{drifting:true}:{})};
}
function shape(s){
  const copy={...box(s),bottom:s.bottom,shape:s.shape};
  if(s.shape==='triangle'){
    copy.vertices=s.vertices;
    if(s.owner!==undefined)copy.owner=s.owner;
  }
  return copy;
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
      (p.shape==='triangle' && (p.owner!==r.owner || !sameRows(p.vertices,r.vertices)))))return false;
  }
  return true;
}
// A measured box contributes up to twelve triangles from the same eight
// vertices. Keep only the faces inside the recorded window, in sweep order.
// Earlier readers reject a non-array roundSolids instead of losing the floor.
const limit=()=>{throw Error('Native collision window exceeds the recording limit.');};
function measuredBoxes(faces){
  const ids=new Map(),boxes=[],order=[];
  for(const f of faces){
    if(typeof f.owner!=='string' || !f.owner.startsWith('s9-') || f.drifting ||
        f.shape!=='triangle' || !validShape(f))limit();
    let part=ids.get(f.owner);
    if(!part){
      if(ids.size===256)limit();
      part={index:boxes.length,vertices:[],count:0};
      ids.set(f.owner,part);boxes.push(part.vertices);
    }
    if(++part.count>12)limit();
    let value=part.index;
    for(const p of f.vertices){
      let i=part.vertices.findIndex(q=>sameValues(p,q));
      if(i<0){
        i=part.vertices.length;
        if(i===8)limit();
        part.vertices.push(p);
      }
      value=8*value+i;
    }
    order.push(value);
  }
  // Older packed owners identified compression groups only. Preserve their
  // original ownerless contacts when reopening those histories.
  const packed={boxes,order,owners:[...ids.keys()],sharedEdges:true};
  // A modified collider can have bounds different from the vertex extents.
  // Never silently substitute a recomputed shape in that case.
  if(!sameSolids(faces,openBoxes(packed),true))limit();
  return packed;
}
function openBoxes(data){
  const {boxes,order,owners}=data??{};
  const invalid=()=>{throw Error('Invalid native collision geometry.');};
  if((data?.sharedEdges!==undefined && data.sharedEdges!==true) ||
      !Array.isArray(boxes) || !boxes.length || boxes.length>256 ||
      !Array.isArray(owners) || owners.length!==boxes.length || new Set(owners).size!==boxes.length ||
      !owners.every(s=>typeof s==='string' && s.startsWith('s9-') && s.length<=100) ||
      !Array.isArray(order) || order.length<=256 || order.length>12*boxes.length)invalid();
  for(const vs of boxes){
    if(!Array.isArray(vs) || vs.length<3 || vs.length>8 ||
        !vs.every(v=>vector(v,3)&&v.every(Number.isSafeInteger)))invalid();
  }
  const counts=new Uint8Array(boxes.length),faces=[];
  for(const n of order){
    if(!Number.isSafeInteger(n) || n<0 || n>=512*boxes.length)invalid();
    // Nine bits address three corners inside an eight-vertex solid.
    const id=n>>9,vs=boxes[id],a=vs[(n>>6)&7],b=vs[(n>>3)&7],c=vs[n&7];
    if(!a||!b||!c||a===b||b===c||a===c||++counts[id]>12)invalid();
    const face=triangleCollider([a,b,c]);
    if(data.sharedEdges)face.owner=owners[id];
    faces.push(face);
  }
  if(counts.includes(0))invalid();
  return faces;
}
// The parsed prior layout belongs to the recorder. Compare every physical
// field with the live list even for a repeated, static survey window.
const retainedFaces=new WeakMap();
function priorFaces(saved){
  if(!saved || Array.isArray(saved))return saved;
  if(!retainedFaces.has(saved))retainedFaces.set(saved,openBoxes(saved));
  return retainedFaces.get(saved);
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
  if([plates,housingPlates,movingPlates,solids].some(list=>list.length>256))limit();
  if(roundSolids.length>256){
    const ground=map.jungleGround;
    if(!ground || !map.sharedJungle?.surveyRevision || ground.measured!==map.sharedJungle.space ||
        ground.measured?.roundSolids!==ground.roundSolids ||
        ground.roundSolids!==space.roundSolids || roundSolids.length>256*12)limit();
  }
  const fluid=space.gravityFluid;
  const positions=[];
  for(const list of [housingPlates,movingPlates])for(const p of list)
    positions.push(p.minX,p.maxX,p.minZ,p.maxZ,p.floor);
  const old=prior?.data,s=old?.space;
  const surveyRevision=map.surveyRevision>=8?map.surveyRevision:undefined;
  if(s && old.surveyRevision===surveyRevision && old.maxX===maxX && old.bounds[0]===bounds[0] && old.bounds[2]===bounds[2] &&
    space.floor===s.floor && space.radius===s.radius && sameMaterial(space.contact,s.contact) &&
    sameMaterial(fluid,s.gravityFluid) && fluid?.bottom===s.gravityFluid?.bottom &&
    fluid?.acceleration===s.gravityFluid?.acceleration &&
    sameChamber(fluid?.chamber,s.gravityFluid?.chamber) &&
    sameSlabs(plates,s.plates,true) && sameSlabs(housingPlates,s.housingPlates,false) &&
    sameSlabs(movingPlates,s.movingPlates,false) && sameSolids(solids,s.solids,false) &&
    sameSolids(roundSolids,priorFaces(s.roundSolids),true))return {layout:prior.raw,positions};
  const layout=JSON.stringify({maxX,bounds,surveyRevision,space:{floor:space.floor,radius:space.radius,contact:material(space.contact),
    gravityFluid:fluidRecord(fluid),
    plates:plates.map(slab),housingPlates:housingPlates.map(baseSlab),movingPlates:movingPlates.map(baseSlab),
    solids:solids.map(box),roundSolids:roundSolids.length>256?measuredBoxes(roundSolids):roundSolids.map(shape)}});
  return {layout,positions};
}

const finite=n=>Number.isFinite(n) && Math.abs(n)<1e8;
function validRegion(p,bottom){
  return p && Object.values(limits(p)).every(v=>finite(v)&&Number.isSafeInteger(v)) &&
    p.minX<p.maxX && p.minZ<p.maxZ && p.bottom>bottom;
}
function validRidge(p){
  const a=p.corners;
  if(!Array.isArray(a)||a.length!==4)return false;
  for(const point of a){
    if(!Array.isArray(point)||point.length!==2||!Number.isSafeInteger(point[0])||
        !Number.isSafeInteger(point[1]))return false;
  }
  const x=a.map(q=>q[0]),z=a.map(q=>q[1]);
  if(p.minX!==Math.min(...x)||p.maxX!==Math.max(...x)||
     p.minZ!==Math.min(...z)||p.maxZ!==Math.max(...z))return false;
  if(!Number.isSafeInteger(2*(p.maxX-p.minX)*(p.maxZ-p.minZ)*PLATE_SCALE))return false;
  let winding=0;
  for(let i=0;i<4;i++){
    const [u,v]=a[i],[r,s]=a[(i+1)%4],[m,n]=a[(i+2)%4];
    const sign=Math.sign((r-u)*(n-v)-(s-v)*(m-u));
    if(!sign || (winding && winding!==sign))return false;
    winding=sign;
  }
  return true;
}
function validChamber(f,revision){
  if(f?.chamber===undefined)return true;
  const c=f.chamber;
  if(!(revision>=9) || !validRegion(c,f.bottom))return false;
  if(revision===9)return c.extensions===undefined;
  const parts=c.extensions;
  return Array.isArray(parts)&&parts.length===2 &&
    validRegion(parts[0],f.bottom)&&parts[0].corners===undefined &&
    validRegion(parts[1],f.bottom)&&validRidge(parts[1]);
}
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
  if(s.shape==='triangle')return (s.owner===undefined ||
    typeof s.owner==='string' && s.owner.startsWith('s9-') && s.owner.length<=100) &&
    Array.isArray(s.vertices) && s.vertices.length===3 &&
    s.vertices.every(v=>vector(v,3) && v.every(Number.isSafeInteger));
  return s.shape==='column' || s.shape==='sphere';
}

// Reconstruct physical fields only. Never consult today's world or install
// a recorded layout, workshop source, or component on the controlled body.
export function nativeGeometry(data,mapId){
  const {space,maxX,bounds,surveyRevision}=data??{},fluid=space?.gravityFluid;
  const solids=space?.roundSolids??[],packed=!Array.isArray(solids);
  if(!Number.isSafeInteger(maxX) || !finite(space?.floor) || !finite(space?.radius) || space.radius<0 ||
     (surveyRevision!==undefined && (!Number.isSafeInteger(surveyRevision) || surveyRevision<8)) ||
     !validChamber(fluid,surveyRevision) ||
     !validMaterial(space.contact) || (fluid!=null && (!validMaterial(fluid) || !finite(fluid.bottom) ||
       (fluid.acceleration!==undefined && !finite(fluid.acceleration)))) ||
     (bounds!==undefined && (!vector(bounds,4) || bounds[1]-bounds[0]!==1024 || bounds[3]-bounds[2]!==1024)) ||
     ![space.plates,space.housingPlates,space.movingPlates,space.solids].every(a=>Array.isArray(a) && a.length<=256) ||
     ![...space.plates,...space.housingPlates,...space.movingPlates].every(validSlab) ||
     !space.solids.every(validBox) || (packed ? !bounds : solids.length>256 || !solids.every(validShape)))
    throw Error('Invalid native collision geometry.');
  const terrain=space.plates.map(slab),housingPlates=space.housingPlates.map(slab);
  const movingPlates=space.movingPlates.map(p=>({...slab(p),hp:1}));
  const entrances=[];
  for(const p of [...terrain,...housingPlates,...movingPlates]){
    if(p.nookTrack?.entry){entrances.push(p);delete p.nookTrack.entry;}
  }
  return {maxX,bounds,entrances,map:{id:mapId,...(surveyRevision===undefined?{}:{surveyRevision}),space:{
    floor:space.floor,radius:space.radius,contact:material(space.contact),
    gravityFluid:fluidRecord(fluid),
    plates:terrain,housingPlates,movingPlates,solids:space.solids.map(box),roundSolids:packed?openBoxes(solids):solids.map(shape)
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
