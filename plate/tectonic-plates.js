// Simulation coordinates are unscaled pixels, with y increasing downward.
// A layout replacement creates a new plates array, including after a support vote.
const indices = new WeakMap();
const solidRects = new WeakMap();
const cellSize = 512;
const cell = value => Math.floor(value/cellSize);

// Curved board seams are convex quadrilaterals snapped to simulation pixels.
// Subtract before multiplying to keep fixed-point products local to one board.
export function plateContains(plate,x,z,scale=1){
  if(x<plate.minX*scale||x>plate.maxX*scale||z<plate.minZ*scale||z>plate.maxZ*scale)return false;
  if(!plate.corners)return true;
  let side=0;
  for(let i=0;i<plate.corners.length;i++){
    const [ax,az]=plate.corners[i],[bx,bz]=plate.corners[(i+1)%plate.corners.length];
    const cross=(bx-ax)*(z-az*scale)-(bz-az)*(x-ax*scale);
    if(!cross)continue;
    const next=Math.sign(cross);
    if(side && next!==side)return false;
    side=next;
  }
  return true;
}

export function boardEdges(plate,cross,axis,scale){
  const along=axis==='X'?0:1,other=1-along;
  let low=Infinity,high=-Infinity;
  for(let i=0;i<4;i++){
    const a=plate.corners[i],b=plate.corners[(i+1)%4],start=a[other]*scale,end=b[other]*scale;
    if(cross<Math.min(start,end)||cross>Math.max(start,end))continue;
    if(start===end){low=Math.min(low,a[along]*scale,b[along]*scale);high=Math.max(high,a[along]*scale,b[along]*scale);continue;}
    const at=a[along]*scale+Math.round((b[along]-a[along])*(cross-start)/(b[other]-a[other]));
    low=Math.min(low,at);high=Math.max(high,at);
  }
  return low<=high?[low,high]:null;
}

// A plate stores its top at its minimum X/Z corner. Grades are signed total
// height changes across its footprint, in the same downward-positive pixels.
function nookFloorAt(plate,x,z){
  const [a,b,c,d]=plate.corners;
  const cross=(dx,dz,ex,ez)=>dx*ez-dz*ex;
  const acX=c[0]-a[0],acZ=c[1]-a[1],px=x-a[0],pz=z-a[1];
  const onB=cross(acX,acZ,b[0]-a[0],b[1]-a[1]);
  const side=cross(acX,acZ,px,pz);
  // A and D meet the incoming lip. B and C meet the outgoing lip.
  const fraction=side*onB>=0 ?
    1-cross(b[0]-x,b[1]-z,c[0]-x,c[1]-z)/(-onB) :
    cross(px,pz,d[0]-a[0],d[1]-a[1])/cross(acX,acZ,d[0]-a[0],d[1]-a[1]);
  const {from,to}=plate.nookTrack;
  return from[1]+(to[1]-from[1])*Math.max(0,Math.min(1,fraction));
}
export function plateFloorAt(plate,x,z) {
  if(plate.nookTrack && plate.corners)return nookFloorAt(plate,x,z);
  let floor=plate.floor;
  if(plate.gradeX) floor+=plate.gradeX*Math.max(0,Math.min(1,(x-plate.minX)/(plate.maxX-plate.minX)));
  if(plate.gradeZ) floor+=plate.gradeZ*Math.max(0,Math.min(1,(z-plate.minZ)/(plate.maxZ-plate.minZ)));
  return floor;
}

function gradeOffset(grade,position,min,max,scale){
  const start=Math.round(min*scale),width=Math.round(max*scale)-start;
  const delta=Math.round(grade*scale);
  const offset=Math.max(0,Math.min(width,position-start));
  const product=delta*offset;
  if(Number.isSafeInteger(product))return Math.trunc(product/width);
  return Number(BigInt(delta)*BigInt(offset)/BigInt(width));
}

// One division from the local endpoints gives the actual floor this tick.
// The normal terrain spans keep the product exact in a Number; larger future
// spans retain integer precision through the same quotient in BigInt.
export function plateFloorAtFixed(plate,x,z,scale){
  if(plate.nookTrack && plate.corners)return Math.round(nookFloorAt(plate,x/scale,z/scale)*scale);
  let floor=Math.round(plate.floor*scale);
  if(plate.gradeX)floor+=gradeOffset(plate.gradeX,x,plate.minX,plate.maxX,scale);
  if(plate.gradeZ)floor+=gradeOffset(plate.gradeZ,z,plate.minZ,plate.maxZ,scale);
  return floor;
}
export function* platesAtFixed(map,x,z,scale){
  for(const p of map.space?.housingPlates??[])if(x>=p.minX*scale && x<=p.maxX*scale && z>=p.minZ*scale && z<=p.maxZ*scale)yield p;
  for(const p of map.space?.movingPlates??[])if(p.hp && x>=p.minX*scale && x<=p.maxX*scale && z>=p.minZ*scale && z<=p.maxZ*scale)yield p;
  const plates=map.space?.plates;
  if(!plates)return;
  const index=indices.get(plates)??indexPlates(plates);
  for(const p of cellCandidates(index,cell(x/scale),cell(z/scale))){
    if(p.corners?!plateContains(p,x,z,scale):x<Math.round(p.minX*scale)||x>Math.round(p.maxX*scale)||
        z<Math.round(p.minZ*scale)||z>Math.round(p.maxZ*scale))continue;
    yield p;
  }
}
export function plateAtFixed(map,x,z,scale){
  let surface=null,highest=Infinity;
  for(const p of platesAtFixed(map,x,z,scale)){
    const floor=plateFloorAtFixed(p,x,z,scale);
    if(floor<highest){highest=floor;surface=p;}
  }
  return surface;
}

function indexPlates(plates) {
  const rows = new Map();
  rows.large=[];
  for (const plate of plates) {
    // These few bounds change in place without rebuilding the stationary grid.
    if(plate.drifting){rows.large.push(plate);continue;}
    const columns=cell(plate.maxX)-cell(plate.minX)+1,depth=cell(plate.maxZ)-cell(plate.minZ)+1;
    if(columns*depth>256){rows.large.push(plate);continue;}
    for (let z=cell(plate.minZ); z<=cell(plate.maxZ); z++) {
      if (!rows.has(z)) rows.set(z,new Map());
      const row=rows.get(z);
      for (let x=cell(plate.minX); x<=cell(plate.maxX); x++) {
        if (!row.has(x)) row.set(x,[]);
        row.get(x).push(plate);
      }
    }
  }
  indices.set(plates,rows);
  return rows;
}

function* cellCandidates(index,x,z){
  yield* index.get(z)?.get(x)??[];
  yield* index.large;
}

export function plateAt(map,x,z) {
  const plates=map.space?.plates;
  if (!plates) return null;
  const index=indices.get(plates) ?? indexPlates(plates);
  const candidates=cellCandidates(index,cell(x),cell(z));
  let surface=null,highest=Infinity;
  for(const p of map.space?.housingPlates??[]){
    if(x<p.minX || x>p.maxX || z<p.minZ || z>p.maxZ)continue;
    const floor=plateFloorAt(p,x,z);
    if(floor<highest){surface=p;highest=floor;}
  }
  for (const plate of candidates) {
    if(!plateContains(plate,x,z))continue;
    const floor=plateFloorAt(plate,x,z);
    if(floor<highest){surface=plate;highest=floor;}
  }
  return surface;
}

export function plateSurfaceAt(map,x,z) {
  const plate=plateAt(map,x,z);
  return plate?plateFloorAt(plate,x,z):null;
}

// The closest occupied top beneath the actor can also be seen between a
// follow camera and its avatar clip plane. A gap has no supporting plate.
export function supportBelow(map,actor){
  let plate=null,height=Infinity;
  for(const p of platesInBounds(map,actor.x,actor.x,actor.z??0,actor.z??0)){
    if(p.corners && !plateContains(p,actor.x,actor.z??0))continue;
    const floor=plateFloorAt(p,actor.x,actor.z??0);
    if(floor>=actor.y && floor<height){plate=p;height=floor;}
  }
  return plate;
}

const matchesBounds=(box,x0,x1,z0,z1)=>box&&box.x0===x0&&box.x1===x1&&box.z0===z0&&box.z1===z1;

function* intersecting(plates,minX,maxX,minZ,maxZ) {
  if (!plates?.length || minX>maxX || minZ>maxZ) return;
  const x0=cell(minX),x1=cell(maxX),z0=cell(minZ),z1=cell(maxZ);
  let candidates=plates;
  // A very large sweep can span millions of empty cells. Visiting occupied
  // plates then costs less than enumerating the entire search rectangle.
  if ((x1-x0+1)*(z1-z0+1)<plates.length) {
    const index=indices.get(plates) ?? indexPlates(plates);
    // Cell membership and order belong to the indexed array. Reuse only
    // the broad candidates. Every drifting bound is still read below, and
    // housing and mobile plates are read separately on every query.
    // The movement sweep and the proof recorder often alternate windows.
    let query=index.lastBounds;
    if(!matchesBounds(query,x0,x1,z0,z1))query=index.priorBounds;
    if(!matchesBounds(query,x0,x1,z0,z1)){
      const nearby=new Set(index.large);
      for (let z=z0;z<=z1;z++) {
        const row=index.get(z);
        if (!row) continue;
        for (let x=x0;x<=x1;x++) {
          for (const p of row.get(x) ?? []) nearby.add(p);
        }
      }
      index.priorBounds=index.lastBounds;
      index.lastBounds=query={x0,x1,z0,z1,candidates:nearby};
    }
    candidates=query.candidates;
  }
  for (const p of candidates) {
    if (minX<=p.maxX && maxX>=p.minX && minZ<=p.maxZ && maxZ>=p.minZ) yield p;
  }
}

export function* platesInBounds(map,minX,maxX,minZ,maxZ) {
  yield* intersecting(map.space?.plates,minX,maxX,minZ,maxZ);
  for(const p of map.space?.housingPlates??[])if(minX<=p.maxX && maxX>=p.minX && minZ<=p.maxZ && maxZ>=p.minZ)yield p;
  for(const p of map.space?.movingPlates??[])if(p.hp && minX<=p.maxX && maxX>=p.minX && minZ<=p.maxZ && maxZ>=p.minZ)yield p;
}

export function* solidsInBounds(map,minX,maxX,minZ,maxZ,solids=map.space?.solids) {
  if (!solids?.length) return;
  let rects=solidRects.get(solids);
  if (!rects) {
    rects=solids.map(solid=>solid.drifting?{solid,drifting:true,
      get minX(){return solid.x-solid.halfWidth;},get maxX(){return solid.x+solid.halfWidth;},
      get minZ(){return solid.z-solid.halfDepth;},get maxZ(){return solid.z+solid.halfDepth;}
    }:{solid,minX:solid.x-solid.halfWidth,maxX:solid.x+solid.halfWidth,
      minZ:solid.z-solid.halfDepth,maxZ:solid.z+solid.halfDepth});
    solidRects.set(solids,rects);
  }
  for (const rect of intersecting(rects,minX,maxX,minZ,maxZ)) yield rect.solid;
}

// Joined plates can share part of a footprint. Subtract already drawn slabs
// at the same height so neither top faces nor undersides fight for depth.
function uncovered(rect,covered) {
  const x0=Math.max(rect.minX,covered.minX),x1=Math.min(rect.maxX,covered.maxX);
  const z0=Math.max(rect.minZ,covered.minZ),z1=Math.min(rect.maxZ,covered.maxZ);
  if (x0>=x1 || z0>=z1) return [rect];
  const pieces=[];
  if (rect.minX<x0) pieces.push({...rect,maxX:x0});
  if (rect.maxX>x1) pieces.push({...rect,minX:x1});
  if (rect.minZ<z0) pieces.push({...rect,minX:x0,maxX:x1,maxZ:z0});
  if (rect.maxZ>z1) pieces.push({...rect,minX:x0,maxX:x1,minZ:z1});
  return pieces;
}

export function* platePatches(plates) {
  const drawn=new Set();
  for (const plate of plates) {
    let pieces=[plate];
    for (const other of intersecting(plates,plate.minX,plate.maxX,plate.minZ,plate.maxZ)) {
      if (drawn.has(other) && !plate.drifting && !other.drifting && !plate.gradeX && !plate.gradeZ && !other.gradeX && !other.gradeZ &&
          plate.floor===other.floor && plate.thickness===other.thickness) {
        pieces=pieces.flatMap(piece=>uncovered(piece,other));
      }
    }
    yield* pieces;
    drawn.add(plate);
  }
}
