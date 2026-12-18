// Fit the plan of a measured cap inside an existing landing. MAX uses
// the same four corners for native support, the mesh and the cabinet.
// The host supplies the span and height, including both lips of a grade.
const box=p=>[[p.minX,p.minZ],[p.maxX,p.minZ],[p.maxX,p.maxZ],[p.minX,p.maxZ]];
const lengthSquared=([x,z],[u,v])=>(x-u)**2+(z-v)**2;
function plan(part){
 const q=[3,2,6,7].map(i=>[part.points[i][0],part.points[i][2]]);
 const xs=q.map(p=>p[0]),zs=q.map(p=>p[1]),x=Math.min(...xs),z=Math.min(...zs);
 // Bounds of the walking surface only. Sloped undersides can overhang.
 const width=Math.max(...xs)-x,depth=Math.max(...zs)-z;
 const rim=q.map(([u,v])=>[(u-x)/width,(v-z)/depth]);
 const long=lengthSquared(q[0],q[1])>lengthSquared(q[0],q[3])?q[1]:q[3];
 return {turns:[0,1,2,3].map(t=>rotate(rim,t)),east:Math.abs(long[0]-q[0][0])>=Math.abs(long[1]-q[0][1])};
}
function orient({turns,east},from,to){
 const across=Math.abs(to.x-from.x)>=Math.abs(to.z-from.z);
 const turn=(across===east?0:1)+((across?to.x<from.x:to.z<from.z)?2:0);
 return turns[turn];
}
function rotate(rim,turn){
 const face=rim.map(([x,z])=>{
  for(let i=0;i<turn;i++)[x,z]=[1-z,x];
  return [x,z];
 });
 // Arrange NW, NE, SE, SW before stitching. Rotation preserves handedness.
 face.sort(([x,z],[a,b])=>Math.atan2(z-.5,x-.5)-Math.atan2(b-.5,a-.5));
 const first=face.reduce((k,p,i)=>p[0]+p[1]<face[k][0]+face[k][1]?i:k,0);
 return face.slice(first).concat(face.slice(0,first));
}

// A walk must retain the full shared segment, even at an oblique turn.
// For a subdivided street use the actual end piece rather than its bounds
// at the far side of the district.
function mouths(b,protectedIds){
 const {sites,pieces}=b.context;
 const joins=new Map();
 function join(p,side,lo,hi){
  if(!joins.has(p.id))joins.set(p.id,[]);
  joins.get(p.id).push([side,lo,hi]);
 }
 function edge(a,z,link){
  if(!b.roles[a.support]||protectedIds.has(a.support))return;
  const p=pieces.get(a.support),dx=z.x-a.x,dz=z.z-a.z;
  const sx=dx>0?1:3,sz=dz>0?2:0;
  const axis=Math.abs(dx)>=Math.abs(dz)?0:1,side=axis?sz:sx;
  // A jump or drop has no bridge. Preserve the launch and catch rims
  // reached by the line between the sites. For a diagonal walk on a
  // long pad that can also be the side before the bridge mouth.
  const hitX=Math.abs((dx>0?p.maxX:p.minX)-a.x)*Math.abs(dz);
  const hitZ=Math.abs((dz>0?p.maxZ:p.minZ)-a.z)*Math.abs(dx);
  if(hitX<=hitZ&&(!link||side!==sx))join(p,sx,p.minZ,p.maxZ);
  if(hitZ<=hitX&&(!link||side!==sz))join(p,sz,p.minX,p.maxX);
  if(!link)return;
  const boundary=box(p)[side][axis];
  const points=(link.corners??box(link)).filter(v=>v[axis]===boundary);
  if(points.length!==2){protectedIds.add(p.id);return;}
  const offset=1-axis;
  const u=points.map(v=>v[offset]);
  join(p,side,Math.min(...u),Math.max(...u));
 }
 for(const r of b.routes)for(const step of r.transitions){
  const a=sites.get(step.from),z=sites.get(step.to);
  if(step.mode==='shared'){
   protectedIds.add(a.support);protectedIds.add(z.support);
   continue;
  }
  if(step.mode!=='walk'||!step.via){
   edge(a,z);edge(z,a);
   continue;
  }
  const first=pieces.get(step.via);
  let last=first;
  for(let i=2;pieces.has(step.via+'-span-'+i);i++)last=pieces.get(step.via+'-span-'+i);
  edge(a,z,first);edge(z,a,last);
 }
 return joins;
}
function contact(p,face,links){
 const w=p.maxX-p.minX,d=p.maxZ-p.minZ,rect=box(p);
 const v=face.map(([u,z])=>[p.minX+Math.round(u*w),p.minZ+Math.round(z*d)]);
 for(const [side,lo,hi]of links){
  const i=side,j=(side+1)%4,along=side%2,axis=1-along;
  v[i][axis]=v[j][axis]=rect[i][axis];
  const [left,right]=side<2?[i,j]:[j,i];
  v[left][along]=Math.max(rect[left][along],Math.min(v[left][along],lo));
  v[right][along]=Math.min(rect[right][along],Math.max(v[right][along],hi));
 }
 // A full-width join on each side may already require the entire pad.
 if(v.every(([x,z],i)=>x===rect[i][0]&&z===rect[i][1]))return;
 for(let k=0;k<4;k++){
  const [x,z]=v[k],[a,b]=v[(k+1)%4],[u,t]=v[(k+2)%4];
  if((a-x)*(t-b)<=(b-z)*(u-a))return;
 }
 p.corners=v;
}

// Route order breaks ties only at a common landing. There is still
// exactly one native plate and the adjoining routes use the same edge.
const plans=new WeakMap();
export function fitLandings(b,geometry,assignments,protectedIds){
 const {sites,pieces}=b.context,joins=mouths(b,protectedIds);
 const paths=new Map(b.routes.map(r=>[r.id,r]));
 for(const [id,names]of assignments){
  const part=geometry.footprints.get(id);
  if(!plans.has(part))plans.set(part,plan(part));
  const shape=plans.get(part);
  for(const name of names.split(' ')){
   const route=paths.get(b.id+'/'+name);
   if(!route)continue;
   const points=route.sites.map(k=>sites.get(k));
   for(let i=1;i<points.length-1;i++){
    const place=points[i],p=pieces.get(place.support);
    if(!p||p.corners||p.region!==b.id||b.roles[p.id]!=='landing'||protectedIds.has(p.id))continue;
    if(p.gradeX||p.gradeZ||p.workshop)continue;
    contact(p,orient(shape,points[i-1],points[i+1]),joins.get(p.id)??[]);
   }
  }
 }
}
