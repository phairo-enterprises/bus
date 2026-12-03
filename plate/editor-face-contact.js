const directions=[[1n,0n,0n],[0n,1n,0n],[0n,0n,1n]];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const abs=x=>x<0n?-x:x;
const cached=new WeakMap();
function planes(face){
  const previous=cached.get(face);
  if(previous&&(!face.drifting||previous.x===face.x&&previous.z===face.z))return previous.rows;
  const points=face.vertices.map(v=>v.map(BigInt)),edges=points.map((v,i)=>v.map((n,k)=>points[(i+1)%3][k]-n));
  const axes=[...directions,cross(edges[0],edges[1]),...edges.flatMap(e=>directions.map(a=>cross(e,a)))];
  const rows=[];
  for(const n of axes){
    if(n.every(k=>k===0n))continue;
    const projection=points.map(v=>dot(n,v));
    rows.push({n,min:projection.reduce((a,b)=>a<b?a:b),max:projection.reduce((a,b)=>a>b?a:b)});
  }
  cached.set(face,{rows,x:face.x,z:face.z});return rows;
}
export function triangleCollider(vertices){
  const extent=k=>{const values=vertices.map(v=>v[k]);return [Math.min(...values),Math.max(...values)];};
  const [x0,x1]=extent(0),[top,bottom]=extent(1),[z0,z1]=extent(2);
  return {shape:'triangle',vertices,x:(x1+x0)/2,z:(z1+z0)/2,halfWidth:(x1-x0)/2,halfDepth:(z1-z0)/2,top,bottom};
}
// Separating axes of a triangle and an axis-aligned body. On each axis the
// other two body coordinates are fixed. Intersect the rational intervals
// before rounding the outside contact to a simulation lattice coordinate.
export function triangleSpan(face,axis,position,half,scale){
  const p=position.map(BigInt),h=half.map(BigInt),s=BigInt(scale);
  let lower,upper;
  for(const {n,min,max} of planes(face)){
    const center=dot(n,p),reach=abs(n[0])*h[0]+abs(n[1])*h[1]+abs(n[2])*h[2];
    let lo=min*s-reach-center,hi=max*s+reach-center,den=n[axis];
    if(den===0n){if(lo>0n||hi<0n)return null;continue;}
    if(den<0n){[lo,hi]=[-hi,-lo];den=-den;}
    if(!lower||lo*lower[1]>lower[0]*den)lower=[lo,den];
    if(!upper||hi*upper[1]<upper[0]*den)upper=[hi,den];
    if(lower[0]*upper[1]>upper[0]*lower[1])return null;
  }
  const floor=([n,d])=>n<0n?(n-d+1n)/d:n/d;
  return [Number(floor(lower)),Number(-floor([-upper[0],upper[1]]))];
}
