// Expand each authored wall by the square body footprint once, retaining its
// actual angle, cap and elevation. Tick sweeps operate on integer vertices.
const compiled=new WeakMap();

function outline(points){
  const ordered=points.sort((a,b)=>a[0]-b[0] || a[1]-b[1]);
  const half=list=>{
    const hull=[];
    for(const p of list){
      while(hull.length>1){
        const a=hull.at(-2),b=hull.at(-1);
        if((b[0]-a[0])*(p[1]-a[1])>(b[1]-a[1])*(p[0]-a[0]))break;
        hull.pop();
      }
      hull.push(p);
    }
    hull.pop();return hull;
  };
  return [...half(ordered),...half([...ordered].reverse())];
}
export function wallProfiles(space,scale) {
  if(!space?.walls)return null;
  const saved=compiled.get(space);
  if(saved)return saved;
  const r=space.radius*scale;
  const profiles=space.walls.map(w=>{
    const c=Math.cos(w.angle),s=Math.sin(w.angle),points=[];
    for(const u of [-w.width/2,w.width/2])for(const v of [-w.depth/2,w.depth/2]){
      const x=Math.round((w.x+c*u+s*v)*scale),z=Math.round((w.z-s*u+c*v)*scale);
      for(const dx of [-r,r])for(const dz of [-r,r])points.push([x+dx,z+dz]);
    }
    const hull=outline(points);
    return {hull,top:Math.round(w.top*scale),bottom:Math.round(w.bottom*scale),
      min:[Math.min(...hull.map(p=>p[0])),Math.min(...hull.map(p=>p[1]))],
      max:[Math.max(...hull.map(p=>p[0])),Math.max(...hull.map(p=>p[1]))]};
  });
  compiled.set(space,profiles);return profiles;
}

// Intersect the convex footprint with a line on one simulation axis.
function rangeAt(wall,axis,cross){
  const other=1-axis;
  if(cross<=wall.min[other] || cross>=wall.max[other])return null;
  let lo=Infinity,hi=-Infinity;
  for(let i=0;i<wall.hull.length;i++){
    const a=wall.hull[i],b=wall.hull[(i+1)%wall.hull.length];
    if((a[other]>cross)===(b[other]>cross))continue;
    const along=a[axis]+(b[axis]-a[axis])*(cross-a[other])/(b[other]-a[other]);
    lo=Math.min(lo,along);hi=Math.max(hi,along);
  }
  return [lo,hi];
}
export function slideWalls(from,to,cross,axis,walls,y,height){
  if(from===to)return to;
  for(const w of walls){
    if(y<=w.top || y-height>=w.bottom || Math.max(from,to)<w.min[axis] || Math.min(from,to)>w.max[axis])continue;
    const interval=rangeAt(w,axis,cross);
    if(!interval)continue;
    const [lo,hi]=interval;
    if(from<=lo && to>lo)to=Math.floor(lo);
    else if(from>=hi && to<hi)to=Math.ceil(hi);
  }
  return to;
}
export function* wallsAt(walls,x,z){
  for(const w of walls){
    if(x<=w.min[0] || x>=w.max[0])continue;
    const span=rangeAt(w,0,z);
    if(span && x>span[0] && x<span[1])yield w;
  }
}

