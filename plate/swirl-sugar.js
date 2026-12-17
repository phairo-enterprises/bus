import {SWIRL_OUTLINES} from './swirl-outlines.js';

// Outer ridge of the blue spiral, in the row order from marble-surface.
// Each figure spans one row either side of its seat, two for the wordmark.
const seats=[['star',7,1],['heart',12,1],['star',18,1],['max',24,2],['heart',29,1]];
const cache=new WeakMap();

// Split only the filled part of a contour. A hole in the original stays open
// all the way through the feet. Use private vectors for Three's triangulator.
const turn=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
function join(a,b){
  for(let i=0;i<a.length;i++){
    const j=b.indexOf(a[(i+1)%a.length]);
    if(j<0 || b[(j+1)%b.length]!==a[i])continue;
    // Walk each boundary from the end of the shared edge back to its start.
    const first=a.slice(i+1).concat(a.slice(0,i+1));
    const second=b.slice(j+1).concat(b.slice(0,j+1));
    const rim=first.concat(second.slice(1,-1));
    if(new Set(rim).size===rim.length && rim.every((v,k)=>turn(rim.at(k-1),v,rim[(k+1)%rim.length])>=0))return rim;
  }
}

function patches(T,rings){
  const vertices=rings.flat();
  const pieces=T.ShapeUtils.triangulateShape(rings[0],rings.slice(1)).map(ids=>ids.map(i=>vertices[i]));
  for(const piece of pieces)if(T.ShapeUtils.area(piece)<0)piece.reverse();
  // Join the diagonals inside a stroke. Keep concave notches and acute tips.
  for(let i=0;i<pieces.length;i++){
    for(let j=i+1;j<pieces.length;j++){
      const rim=join(pieces[i],pieces[j]);
      if(!rim)continue;
      pieces[i]=rim;
      pieces.splice(j,1);
      j=i;
    }
  }
  return pieces;
}

function split(rim,side){
  const low=[],high=[];
  for(let k=0;k<rim.length;k++){
    const a=rim.at(k-1),b=rim[k],u=side(a),v=side(b);
    if(u*v<0){
      const cut=a.clone().lerp(b,u/(u-v));
      low.push(cut);high.push(cut);
    }
    if(v<=0)low.push(b);
    if(v>=0)high.push(b);
  }
  return [low,high];
}

// The M crosses the A, and the A crosses the X. Pipe each shared patch
// once. Each letter has already had its own holes removed by triangulation.
const apart=(a,b)=>a.some((p,i)=>b.every(q=>turn(a.at(i-1),p,q)<=0));
function subtract(rim,mask){
  if(apart(mask,rim) || apart(rim,mask))return [rim];
  const pieces=[];
  for(let i=0;i<mask.length;i++){
    const a=mask.at(i-1),b=mask[i];
    const [outside,inside]=split(rim,p=>turn(a,b,p));
    if(outside.length>=3)pieces.push(outside);
    if(inside.length<3)break;
    rim=inside;
  }
  return pieces;
}

// Use the short side of an equal-area, equal-perimeter rectangle as the
// stroke width. Broad fields still get at least five drops per unit width.
function spacing(T,rings){
  let area=0,perimeter=0;
  for(const ring of rings){
    area+=T.ShapeUtils.area(ring);
    ring.forEach((v,i)=>{perimeter+=v.distanceTo(ring.at(i-1));});
  }
  return Math.min(.2,4*area/(perimeter+Math.sqrt(Math.max(0,perimeter*perimeter-16*area))));
}

// Equal cuts across a convex stroke share the exact same point on both feet.
function strips(rim,axis,pitch){
  const along=rim.map(p=>p.dot(axis)),lo=Math.min(...along),span=Math.max(...along)-lo;
  const count=Math.max(1,Math.round(span/pitch)),out=[];
  for(let i=1;i<count;i++){
    const at=lo+span*i/count;
    const [left,right]=split(rim,p=>p.dot(axis)-at);
    out.push(left);
    rim=right;
  }
  out.push(rim);
  return out;
}

// Perimeter fraction, inscribed disk fraction, height, pull of the piping
// tip and index into the five existing spiral inks. Every section fits
// inside its own convex foot, including the off-centre curl at the top.
const profile=[
  [1,   0,    0,   0,   0],
  [.44, .55, .08,  0,   4],
  [.12, .88, .19,  0,   4],
  [.04, .95, .34,  0,   3],
  [0,   .91, .49,  0,   3],
  [0,   .76, .64,  0,   1],
  [0,   .55, .76, .01,  1],
  [0,   .31, .84, .03,  1],
  [0,   .16, .90, .07,  2],
  [0,   .08, .98, .13,  2]
];

function pipe(T,foot,stamp){
  const {points,faces}=stamp,center=new T.Vector2();
  for(const p of foot)center.add(p);
  center.multiplyScalar(1/foot.length);
  let radius=Infinity;
  const ring=[];
  for(let i=0;i<foot.length;i++){
    const a=foot.at(i-1),b=foot[i],length=a.distanceTo(b);
    if(!length)continue;
    const twice=turn(center,a,b);
    radius=Math.min(radius,twice/length);
    const start=Math.atan2(a.y-center.y,a.x-center.x);
    const angle=Math.atan2(twice,(a.x-center.x)*(b.x-center.x)+(a.y-center.y)*(b.y-center.y));
    const steps=Math.ceil(angle*8/Math.PI);
    for(let j=0;j<steps;j++){
      const t=start+angle*j/steps,x=Math.cos(t),y=Math.sin(t);
      const d=twice/(x*(b.y-a.y)-y*(b.x-a.x));
      ring.push([j?x*d:a.x-center.x,j?y*d:a.y-center.y,x,y]);
    }
  }
  if(!(radius>0 && ring.length>=3))return;
  const base=points.length,n=ring.length;
  points.push([center.x,center.y,-.06*radius,0]);
  for(const [edge,disk,h,pull,ink] of profile){
    const row=points.length;
    for(const [dx,dy,x,y] of ring){
      points.push([center.x+edge*dx+radius*(disk*x+pull),center.y+edge*dy+radius*disk*y,h*radius,ink]);
    }
    for(let i=0;i<n;i++){
      const a=row+i,b=row+(i+1)%n;
      if(row===base+1)faces.push(base,b,a);
      else faces.push(a-n,b-n,a,a,b-n,b);
    }
  }
  const tip=points.length;
  points.push([center.x+.22*radius,center.y,1.06*radius,2]);
  for(let i=0;i<n;i++)faces.push(tip-n+i,tip-n+(i+1)%n,tip);
}

function mould(T,outline){
  const stamp={points:[],faces:[]},filled=[];
  for(const {outer,holes} of outline){
    const rings=[outer,...holes].map(r=>r.map(([x,y])=>new T.Vector2(x,y)));
    const pitch=spacing(T,rings),letter=patches(T,rings);
    let exposed=letter;
    for(const mask of filled)exposed=exposed.flatMap(piece=>subtract(piece,mask));
    filled.push(...letter);
    for(const patch of exposed){
      const axis=new T.Vector2();
      patch.forEach((p,i)=>{
        const a=patch.at(i-1);
        if(a.distanceToSquared(p)>axis.lengthSq())axis.subVectors(p,a);
      });
      axis.normalize();
      const across=new T.Vector2(-axis.y,axis.x);
      for(const band of strips(patch,across,pitch)){
        for(const foot of strips(band,axis,pitch))pipe(T,foot,stamp);
      }
    }
  }
  return stamp;
}

// Decreasing row index points right as seen from outside. Bend only the
// depth along the authored chords to keep the XY proportions and gaps.
function place(T,rows,inks,row,span,stamp,batch){
  const ridge=i=>new T.Vector3().fromArray(rows[i][2]);
  const center=ridge(row),a=ridge(row-span),b=ridge(row+span);
  const right=a.clone().sub(b).normalize();
  const out=center.clone().sub(a.lerp(b,.5));
  out.addScaledVector(right,-out.dot(right)).normalize();
  const up=new T.Vector3().crossVectors(out,right);
  const knots=[];
  for(let i=row+span;i>=row-span;i--){
    const point=ridge(i).sub(center);
    knots.push([point.dot(right),point.dot(out)]);
  }
  // Leave a tenth of the shorter chord free at either end.
  const width=1.8*Math.min(-knots[0][0],knots.at(-1)[0]);
  const offset=batch.vertex,p=new T.Vector3();
  for(const [u,v,h,ink] of stamp.points){
    const x=width*u;
    let k=1;
    while(k<knots.length-1 && x>knots[k][0])k++;
    const [x0,z0]=knots[k-1],[x1,z1]=knots[k];
    const z=z0+(z1-z0)*(x-x0)/(x1-x0);
    p.copy(center).addScaledVector(right,x).addScaledVector(up,v*width).addScaledVector(out,z+h*width);
    p.multiplyScalar(16).toArray(batch.position,3*batch.vertex);
    inks[ink].toArray(batch.color,3*batch.vertex);
    batch.vertex++;
  }
  for(const id of stamp.faces)batch.index[batch.corner++]=offset+id;
}

// MAX! only. Each closed drop ends at its tip, so walking backwards
// gives its height before the flank rings. The zero-height rim separates
// drops. Steepen the crease and lift the flank by at most 3% of that
// drop's height, without moving its footprint, underside or pulled tip.
function liftMaxFlanks(points){
  let peak=0;
  for(let i=points.length-1;i>=0;i--){
    const point=points[i],h=point[2];
    if(h<=0)peak=0;
    else if(!peak)peak=h;
    else point[2]+=.12*h*(1-h/peak);
  }
}

// Keep only immutable buffers across mounts. Each renderer owns its GPU
// resources and the caller supplies the existing spin and visibility.
function sugarBuffers(T,spiral){
  const stamps=new Map();
  const inks=spiral.colors.map(ink=>new T.Color(ink));
  let vertices=0,corners=0;
  for(const [key] of seats){
    if(!stamps.has(key)){
      const stamp=mould(T,SWIRL_OUTLINES[key]);
      if(key==='max')liftMaxFlanks(stamp.points);
      stamps.set(key,stamp);
    }
    vertices+=stamps.get(key).points.length;
    corners+=stamps.get(key).faces.length;
  }
  const Index=vertices>65535?Uint32Array:Uint16Array;
  const batch={position:new Float32Array(3*vertices),color:new Float32Array(3*vertices),
    index:new Index(corners),vertex:0,corner:0};
  for(const [key,row,span] of seats)place(T,spiral.rows,inks,row,span,stamps.get(key),batch);
  return {position:batch.position,color:batch.color,index:batch.index};
}

export function createSwirlSugar(T,own,spiral){
  let buffers=cache.get(spiral);
  if(!buffers){
    buffers=sugarBuffers(T,spiral);
    cache.set(spiral,buffers);
  }
  const group=new T.Group(),geometry=own(new T.BufferGeometry());
  geometry.setAttribute('position',new T.BufferAttribute(buffers.position,3));
  geometry.setAttribute('color',new T.BufferAttribute(buffers.color,3));
  geometry.setIndex(new T.BufferAttribute(buffers.index,1));
  geometry.computeBoundingSphere();
  const material=own(new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}));
  group.add(new T.Mesh(geometry,material));
  return group;
}
