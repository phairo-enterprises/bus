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
  // Strict signs constrain the endpoint octants. A zero coordinate
  // deliberately leaves both sides eligible, in the same traversal order.
  const first=(lo[0]>0?1:0)|(lo[1]>0?2:0)|(lo[2]>0?4:0);
  const last=(hi[0]<0?0:1)|(hi[1]<0?0:2)|(hi[2]<0?0:4);
  for(let octant=first;octant<=last;octant++){
    let poly=points;
    if(first!==last)for(let k=0;k<3 && poly.length;k++){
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

export function createCanvasEyeOcclusion(){
  const eye={x:0,y:0,z:0},bins=Array.from({length:8*perOctant},()=>[]);
  // One frame of double-precision plane coefficients. A block contains the
  // biased cap first, then the edge planes in the original polygon order.
  // Only partial hits need plane objects for the clipping and picking passes.
  const pending=[],data=[],materialized=[];
  let coefficientCount=0,matching=false,indexedFaces=0;
  let serial=0,count=0,clearance=eye;
  // A stationary eye can reuse the previous complete bin index. Match
  // coefficients during registration and vertices at finish, since callers
  // can move geometry between those steps. Never reuse exported plane objects.
  const maxSnapshot=4*1024*1024/Float64Array.BYTES_PER_ELEMENT;
  let snapshot,recordedFaces=0,stationary=false,lastX,lastY,lastZ;
  // Store the exact vertex stream when a raw record would exceed the cap.
  // Each bit skips one coordinate equal to its predecessor. A leading one
  // preserves vertex counts, including all-zero and repeated coordinates.
  function compactBatch(same){
    let index=0,px,py,pz;
    for(const {probe:vertices,depth} of pending){
      // Up to 17 triples plus the leading bit fit exactly in a Number.
      if(vertices.length>17 || index+2+vertices.length*3>maxSnapshot)return false;
      if(same && !Object.is(snapshot[index],depth))same=false;
      snapshot[index++]=depth;
      const header=index++;
      let bits=1;
      for(const {x,y,z} of vertices){
        bits*=8;
        if(Object.is(x,px))bits+=1;
        else{
          if(same && !Object.is(snapshot[index],x))same=false;
          snapshot[index++]=x;
        }
        if(Object.is(y,py))bits+=2;
        else{
          if(same && !Object.is(snapshot[index],y))same=false;
          snapshot[index++]=y;
        }
        if(Object.is(z,pz))bits+=4;
        else{
          if(same && !Object.is(snapshot[index],z))same=false;
          snapshot[index++]=z;
        }
        px=x;py=y;pz=z;
      }
      if(same && snapshot[header]!==bits)same=false;
      snapshot[header]=bits;
    }
    lastX=eye.x;lastY=eye.y;lastZ=eye.z;recordedFaces=pending.length;
    return same;
  }
  function sameBatch(){
    // Each block stores four coefficients per plane including the cap.
    // Snapshot three coordinates per vertex plus depth and vertex count.
    const size=coefficientCount/4*3-pending.length;
    // Later additions in a frame are sorted separately and invalidate reuse.
    if(count || !stationary || 2*pending.length>maxSnapshot){
      recordedFaces=0;return false;
    }
    let same=matching && recordedFaces===pending.length && coefficientCount===data.length &&
      Object.is(eye.x,lastX) && Object.is(eye.y,lastY) && Object.is(eye.z,lastZ);
    const slots=Math.min(maxSnapshot,size);
    if(!snapshot || snapshot.length<slots)snapshot=new Float64Array(slots);
    if(size>maxSnapshot){
      recordedFaces=0;
      return compactBatch(same);
    }
    let index=0;
    for(const {probe:vertices,depth} of pending){
      if(same && (!Object.is(snapshot[index],depth)||snapshot[index+1]!==vertices.length))same=false;
      snapshot[index++]=depth;snapshot[index++]=vertices.length;
      for(const p of vertices){
        if(same && (!Object.is(snapshot[index],p.x)||!Object.is(snapshot[index+1],p.y)||!Object.is(snapshot[index+2],p.z)))same=false;
        snapshot[index++]=p.x;snapshot[index++]=p.y;snapshot[index++]=p.z;
      }
    }
    lastX=eye.x;lastY=eye.y;lastZ=eye.z;recordedFaces=pending.length;
    return same;
  }
  function reset(x,y,z,bodyCenter=eye){
    stationary=Object.is(x,eye.x) && Object.is(y,eye.y) && Object.is(z,eye.z) && !pending.length;
    matching=stationary && recordedFaces>0 && count>0;
    indexedFaces=matching?count:0;
    if(matching){
      for(const item of materialized)item.planes=null;
    }else{
      data.length=0;snapshot=undefined;
      for(const bin of bins)if(bin.length)bin.length=0;
    }
    materialized.length=0;
    clearance=bodyCenter;
    Object.assign(eye,{x,y,z});count=0;pending.length=0;coefficientCount=0;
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
    const a=vertices[0],b=vertices[1],c=vertices[2];
    const n=normal(a,b,c),dist=facing(n,a,eye);
    if(Math.abs(dist)<1e-7 || (side!==2 && (side===0)!==(mirrored?dist<0:dist>0)))return;
    const ax=(a.x+b.x+c.x)/3-eye.x,ay=(a.y+b.y+c.y)/3-eye.y,az=(a.z+b.z+c.z)/3-eye.z;
    // Keep the original plane orientation and bias, including mirrored faces.
    const start=coefficientCount,behind={x:2*a.x-eye.x,y:2*a.y-eye.y,z:2*a.z-eye.z};
    if(!appendPlane(n,a,behind,bias))return;
    const length=vertices.length;
    for(let i=0;i<length;i++){
      const edge=normal(eye,vertices[i],vertices[(i+1)%length]);
      if(!appendPlane(edge,eye,vertices[(i+2)%length])){
        coefficientCount=start;
        if(!matching)data.length=start;
        return;
      }
    }
    // Before indexing, probe holds the points needed by coveredByOne. Afterward
    // that same slot remembers a plane likely to reject a nearby triangle.
    pending.push({probe:vertices,depth:ax*ax+ay*ay+az*az,start,end:coefficientCount,seen:0,planes:null});
  }
  function appendPlane(n,p,toward,offset=0){
    const magnitude=Math.hypot(n.x,n.y,n.z);
    if(!magnitude)return false;
    const scale=(facing(n,p,toward)<0?-1:1)/magnitude;
    const x=n.x*scale,y=n.y*scale,z=n.z*scale;
    const d=-x*p.x-y*p.y-z*p.z-offset;
    // The first changed plane ends the matching prefix. Keep the earlier
    // coefficients verbatim and append the rest in submission order.
    if(matching){
      if(Object.is(data[coefficientCount],x) && Object.is(data[coefficientCount+1],y) &&
        Object.is(data[coefficientCount+2],z) && Object.is(data[coefficientCount+3],d)){
        coefficientCount+=4;return true;
      }
      data.length=coefficientCount;matching=false;
    }
    coefficientCount=data.push(x,y,z,d);
    return true;
  }
  // Registration asks only about complete coverage by a single blocker.
  // Reject the candidate on the first outside vertex or plane. Keep every
  // original bin, including both sides of an octant boundary.
  function contains(item,x,y,z){
    let i=item.probe;
    for(let left=item.end-item.start;left>0;left-=4){
      if(!(data[i]*x+data[i+1]*y+data[i+2]*z+data[i+3]>=0)){item.probe=i;return false;}
      i=i+4===item.end?item.start:i+4;
    }
    return true;
  }
  function coveredByOne(a,b,c){
    if(!count)return false;
    let covered=false;
    const stamp=++serial;
    visitBins([relative(a),relative(b),relative(c)],index=>{
      if(covered)return;
      const bin=bins[index];
      for(let i=0;i<bin.length;i++){
        const item=bin[i];
        if(item.seen===stamp)continue;
        item.seen=stamp;
        if(contains(item,a.x,a.y,a.z) && contains(item,b.x,b.y,b.z) && contains(item,c.x,c.y,c.z)){
          covered=true;return;
        }
      }
    });
    return covered;
  }
  function finish(){
    if(!pending.length)return;
    const reuse=sameBatch();
    data.length=coefficientCount;
    if(reuse){
      count=indexedFaces;pending.length=0;matching=false;return;
    }
    matching=false;
    if(!count && indexedFaces)for(const bin of bins)if(bin.length)bin.length=0;
    pending.sort((a,b)=>a.depth-b.depth);
    for(const blocker of pending){
      const v=blocker.probe;
      let hidden=true;
      for(let i=1;i+1<v.length && hidden;i++)hidden=coveredByOne(v[0],v[i],v[i+1]);
      if(hidden)continue;
      visitBins(v.map(relative),index=>bins[index].push(blocker));
      blocker.probe=blocker.start;
      count++;
    }
    pending.length=0;
  }
  function clipPlanes(item){
    if(!item.planes){
      const result=[];
      for(let i=item.start;i<item.end;i+=4){
        result.push({normal:{x:data[i],y:data[i+1],z:data[i+2]},constant:data[i+3]});
      }
      item.planes=result;
      if(recordedFaces)materialized.push(item);
    }
    return item.planes;
  }
  // Bin visits already produce ordered runs. Merge adjacent runs stably so
  // equal depths retain the original first-bin order, including late batches.
  const runEnds=[];
  function orderedPlanes(hits){
    const length=hits.length;
    runEnds.length=0;
    for(let i=1;i<length;i++){
      const a=hits[i-1].depth,b=hits[i].depth;
      if(a<=b)continue;
      if(!(a>b)){
        // Preserve the original comparator for unordered values.
        hits.sort((left,right)=>left.depth-right.depth);
        runEnds.length=0;break;
      }
      runEnds.push(i);
    }
    if(!runEnds.length){
      for(let i=0;i<length;i++)hits[i]=clipPlanes(hits[i]);
      return hits;
    }
    runEnds.push(length);
    let input=hits,output=new Array(length);
    while(runEnds.length>1){
      let runs=0,dest=0;
      const last=runEnds.length===2;
      for(let j=0;j<runEnds.length;j+=2){
        const cut=runEnds[j],end=runEnds[j+1]??length;
        let a=dest,b=cut;
        while(dest<end){
          const left=b===end || (a<cut && input[a].depth<=input[b].depth);
          const item=input[left?a++:b++];
          output[dest++]=last?clipPlanes(item):item;
        }
        runEnds[runs++]=end;
      }
      runEnds.length=runs;
      const swap=input;input=output;output=swap;
    }
    return input;
  }
  function query(a,b,c){
    if(!count)return [];
    const hits=[],stamp=++serial;
    let covered=false;
    const ax=a.wx,ay=a.wy,az=a.wz,bx=b.wx,by=b.wy,bz=b.wz;
    const cx=c?c.wx:bx,cy=c?c.wy:by,cz=c?c.wz:bz;
    const rays=[[ax-eye.x,ay-eye.y,az-eye.z],[bx-eye.x,by-eye.y,bz-eye.z]];
    if(c)rays.push([cx-eye.x,cy-eye.y,cz-eye.z]);
    visitBins(rays,index=>{
      if(covered)return;
      const bin=bins[index];
      next: for(let j=0;j<bin.length;j++){
        const item=bin[j];
        if(item.seen===stamp)continue;
        item.seen=stamp;
        // An all-negative plane excludes a hit. Complete containment hides
        // the primitive. Keep partial hits in the same stable depth order.
        let full=true;
        // Visit the last rejecting plane first. The plane array itself stays
        // in registration order for orderedPlanes and the clipping pass.
        let i=item.probe;
        for(let left=item.end-item.start;left>0;left-=4){
          const x=data[i],y=data[i+1],z=data[i+2],d=data[i+3];
          const da=x*ax+y*ay+z*az+d,db=x*bx+y*by+z*bz+d,dc=x*cx+y*cy+z*cz+d;
          if(da<0 && db<0 && dc<0){item.probe=i;continue next;}
          if(!(da>=0 && db>=0 && dc>=0))full=false;
          i=i+4===item.end?item.start:i+4;
        }
        if(full){covered=true;return;}
        hits.push(item);
      }
    });
    return covered?null:orderedPlanes(hits);
  }
  return {eye,reset,add,finish,blockers(a,b,c){finish();return query(a,b,c);},get active(){return count+pending.length>0;}};
}
