import {FOOT_CLEARANCE_RADIUS} from './vision-volume.js';

// In each octant a ray through (x,y,z) maps to (|x|,|y|)/(|x|+|y|+|z|).
// Straight edges remain straight. The grid only selects possible blockers.
// Actual visibility uses the original triangle's four world-space planes.
const grid=32,perOctant=grid*grid;
const bias=.0001;

function clipped(poly,axis,sign){
  const out=[];
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length],da=sign*a[axis],db=sign*b[axis];
    if(da>=0)out.push(a);
    if(da*db<0){
      const t=da/(da-db);
      out.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),a[2]+t*(b[2]-a[2])]);
    }
  }
  return out;
}

function visitBins(points,visit){
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(const v of points)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],v[k]);hi[k]=Math.max(hi[k],v[k]);}
  for(let octant=0;octant<8;octant++){
    let poly=points;
    for(let k=0;k<3 && poly.length;k++){
      const positive=Boolean(octant&(1<<k));
      if(positive?hi[k]<0:lo[k]>0){poly=[];break;}
      if(positive?lo[k]<0:hi[k]>0)poly=clipped(poly,k,positive?1:-1);
    }
    if(!poly.length)continue;
    let left=grid,right=-1,top=grid,bottom=-1;
    for(const [x,y,z] of poly){
      const r=Math.abs(x)+Math.abs(y)+Math.abs(z);
      if(r<1e-9){left=top=0;right=bottom=grid-1;break;}
      const u=Math.min(grid-1,Math.floor(grid*Math.abs(x)/r)),v=Math.min(grid-1,Math.floor(grid*Math.abs(y)/r));
      left=Math.min(left,u);right=Math.max(right,u);top=Math.min(top,v);bottom=Math.max(bottom,v);
    }
    for(let v=top;v<=bottom;v++)for(let u=left;u<=right;u++)visit(octant*perOctant+v*grid+u);
  }
}

function normal(a,b,c){
  const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z,dx=c.x-a.x,dy=c.y-a.y,dz=c.z-a.z;
  return {x:y*dz-z*dy,y:z*dx-x*dz,z:x*dy-y*dx};
}
function facing(n,a,eye){return n.x*(eye.x-a.x)+n.y*(eye.y-a.y)+n.z*(eye.z-a.z);}

// The authored boxes and decks use pairs of triangles. Keep a convex,
// coplanar pair as one occluder so an internal diagonal never splits a mask.
export function canvasOccludingFaces(points,indices){
  const faces=[];
  const equal=(i,j)=>i===j || (points[i].x===points[j].x && points[i].y===points[j].y && points[i].z===points[j].z);
  for(let i=0;i<indices.length;i+=3){
    const tri=[indices[i],indices[i+1],indices[i+2]];
    let quad=null;
    if(i+5<indices.length){
      const next=[indices[i+3],indices[i+4],indices[i+5]];
      for(let j=0;j<3 && !quad;j++)for(let k=0;k<3 && !quad;k++){
        if(!equal(tri[j],next[(k+1)%3]) || !equal(tri[(j+1)%3],next[k]))continue;
        const winding=[tri[j],next[(k+2)%3],tri[(j+1)%3],tri[(j+2)%3]];
        const [a,b,c,d]=winding.map(index=>points[index]),n=normal(a,b,c);
        if(Math.abs(facing(n,a,d))>1e-7*Math.hypot(n.x,n.y,n.z))continue;
        const convex=winding.every((id,l)=>{
          const m=normal(points[id],points[winding[(l+1)%4]],points[winding[(l+2)%4]]);
          return m.x*n.x+m.y*n.y+m.z*n.z>0;
        });
        if(convex)quad=winding;
      }
    }
    faces.push(quad??tri);
    if(quad)i+=3;
  }
  return faces;
}

// Both lenses have to see the same surface of double-sided artwork.
// A mirrored object has the same material front as it does in Three.
export function eyeFaceVisible(a,b,c,eye,lens,side,mirrored=false){
  const n=normal(a,b,c),from=facing(n,a,eye),display=facing(n,a,lens);
  if(from*display<=0)return false;
  return side===2 || (side===0)===(mirrored?from<0:from>0);
}

function plane(n,p,toward,offset=0){
  const magnitude=Math.hypot(n.x,n.y,n.z);
  if(!magnitude)return null;
  const scale=(facing(n,p,toward)<0?-1:1)/magnitude;
  const normal={x:n.x*scale,y:n.y*scale,z:n.z*scale};
  return {normal,constant:-normal.x*p.x-normal.y*p.y-normal.z*p.z-offset};
}

export function createCanvasEyeOcclusion(){
  const eye={x:0,y:0,z:0},bins=Array.from({length:8*perOctant},()=>[]);
  const pending=[];
  let serial=0,count=0,clearance=eye;
  function reset(x,y,z,bodyCenter=eye){
    clearance=bodyCenter;
    Object.assign(eye,{x,y,z});count=0;pending.length=0;
    for(const bin of bins)bin.length=0;
  }
  const relative=p=>[p.x-eye.x,p.y-eye.y,p.z-eye.z];
  const boxSides=['x','y','z'].flatMap(axis=>[
    p=>p[axis]-clearance[axis]-FOOT_CLEARANCE_RADIUS,
    p=>clearance[axis]-p[axis]-FOOT_CLEARANCE_RADIUS
  ]);
  function add(a,b,c,side,mirrored,d,near){
    let polygon=d?[a,b,c,d]:[a,b,c];
    if(!near || polygon.every(p=>near.distanceToPoint(p)>=0) || boxSides.some(dist=>polygon.every(p=>dist(p)>0))){
      register(polygon,side,mirrored);
      return;
    }
    // Subtract the intersection of the rear half-space and the body's box.
    // Each piece outside a boundary survives as a convex, coplanar blocker.
    for(let k=-1;k<boxSides.length;k++){
      const distances=k<0?polygon.map(p=>near.distanceToPoint(p)):polygon.map(boxSides[k]);
      if(distances.every(v=>v<=0))continue;
      if(distances.every(v=>v>=0)){register(polygon,side,mirrored);return;}
      const inside=[],outside=[];
      for(let i=0;i<polygon.length;i++){
        const j=(i+1)%polygon.length,p=polygon[i],q=polygon[j],di=distances[i],dj=distances[j];
        if(di<=0)inside.push(p);
        if(di>=0)outside.push(p);
        if(di*dj<0){
          const t=di/(di-dj);
          const hit={x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t,z:p.z+(q.z-p.z)*t};
          outside.push(hit);inside.push(hit);
        }
      }
      register(outside,side,mirrored);
      polygon=inside;
    }
  }
  function register(vertices,side,mirrored){
    const [a,b,c]=vertices;
    const n=normal(a,b,c),dist=facing(n,a,eye);
    if(Math.abs(dist)<1e-7 || (side!==2 && (side===0)!==(mirrored?dist<0:dist>0)))return;
    // The base plane faces away from the eye. Its small world-space bias
    // preserves an object's own face, painted edges and coplanar seams.
    const behind={x:2*a.x-eye.x,y:2*a.y-eye.y,z:2*a.z-eye.z};
    const cap=plane(n,a,behind,bias);
    const ax=(a.x+b.x+c.x)/3-eye.x,ay=(a.y+b.y+c.y)/3-eye.y,az=(a.z+b.z+c.z)/3-eye.z;
    const sides=vertices.map((p,i)=>plane(normal(eye,p,vertices[(i+1)%vertices.length]),eye,vertices[(i+2)%vertices.length]));
    if(sides.some(p=>!p))return;
    const blocker={vertices,cap,sides,planes:[cap,...sides],seen:0,depth:ax*ax+ay*ay+az*az};
    pending.push(blocker);
  }
  function finish(){
    if(!pending.length)return;
    pending.sort((a,b)=>a.depth-b.depth);
    for(const blocker of pending){
      const v=blocker.vertices.map(p=>({wx:p.x,wy:p.y,wz:p.z}));
      // A wholly covered face can never be the eye's first hit, from any
      // display lens. Leave its shadows out of every subsequent query.
      let hidden=true;
      for(let i=1;i+1<v.length && hidden;i++)hidden=query(v[0],v[i],v[i+1],true)===null;
      if(hidden)continue;
      visitBins(blocker.vertices.map(relative),index=>bins[index].push(blocker));
      count++;
    }
    pending.length=0;
  }
  function query(a,b,c,onlyFull=false){
    if(!count)return [];
    const hits=[],stamp=++serial,points=c?[a,b,c]:[a,b];
    let covered=false;
    function side(plane){
      const n=plane.normal;
      const da=n.x*a.wx+n.y*a.wy+n.z*a.wz+plane.constant;
      const db=n.x*b.wx+n.y*b.wy+n.z*b.wz+plane.constant;
      const dc=c?n.x*c.wx+n.y*c.wy+n.z*c.wz+plane.constant:db;
      return da<0 && db<0 && dc<0?-1:da>=0 && db>=0 && dc>=0?1:0;
    }
    const rays=points.map(p=>[p.wx-eye.x,p.wy-eye.y,p.wz-eye.z]);
    visitBins(rays,index=>{
      if(covered)return;
      for(const item of bins[index]){
        if(item.seen===stamp)continue;
        item.seen=stamp;
        const capSide=side(item.cap);
        if(capSide<0)continue;
        let result=capSide;
        for(const plane of item.sides){
          result=plane?Math.min(result,side(plane)):-1;
          if(result<0)break;
        }
        if(result===1){covered=true;return;}
        if(!onlyFull && result===0)hits.push(item);
      }
    });
    return covered?null:hits.sort((a,b)=>a.depth-b.depth).map(item=>item.planes);
  }
  return {eye,reset,add,finish,blockers(a,b,c){finish();return query(a,b,c);},get active(){return count+pending.length>0;}};
}
