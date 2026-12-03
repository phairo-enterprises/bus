// Mesh vertices use the workshop's integer X, height, Z coordinates.
const meshLimit=512;
export const defaultPlateBudget=4096;
export const validPlateBudget=n=>Number.isInteger(n)&&n>=3&&n<=65536;
const point=v=>Array.isArray(v)&&v.length===3&&v.every(n=>Number.isInteger(n)&&Math.abs(n)<=65536);
export function normalizeMesh(mesh){
  if(!Array.isArray(mesh?.vertices)||mesh.vertices.length<3||mesh.vertices.length>meshLimit||
      !mesh.vertices.every(point)||!Array.isArray(mesh.faces)||!mesh.faces.length||mesh.faces.length>meshLimit)return null;
  const {vertices,faces}=mesh,used=new Set();
  for(const face of faces){
    if(!Array.isArray(face)||face.length!==3||!face.every(i=>Number.isInteger(i)&&i>=0&&i<vertices.length))return null;
    const [a,b,c]=face.map(i=>vertices[i]),u=b.map((v,i)=>v-a[i]),v=c.map((n,i)=>n-a[i]);
    if(u[1]*v[2]===u[2]*v[1]&&u[2]*v[0]===u[0]*v[2]&&u[0]*v[1]===u[1]*v[0])return null;
    face.forEach(i=>used.add(i));
  }
  if(used.size!==vertices.length)return null;
  return {vertices:vertices.map(v=>v.slice()),faces:faces.map(f=>f.slice())};
}
export function meshExtents(vertices){
  return [0,1,2].flatMap(axis=>{const values=vertices.map(v=>v[axis]);return [Math.min(...values),Math.max(...values)];});
}
export function alignedMeshes(base,detail){
  const bounds=meshExtents(base.vertices);
  return meshExtents(detail.vertices).every((n,i)=>n===bounds[i]);
}
export function plateCost(doc){
  const costs=new Map();
  for(const item of doc.items){
    let vertices=0,polygons=0,detailVertices=0;
    for(const p of item.parts){
      // Prefabs reserve a box envelope. Sphere and column costs reflect the
      // physical 12-sector profiles, independent of their painted surfaces.
      const [v,f]=p.mesh?[p.mesh.vertices.length,p.mesh.faces.length]:
        p.asset==='shape/sphere'?[86,96]:p.asset==='shape/column'?[24,14]:[8,6];
      vertices+=v;polygons+=f;detailVertices+=p.detail?.vertices.length??0;
    }
    costs.set(item.id,[vertices,polygons,detailVertices]);
  }
  let vertices=0,polygons=0,detailVertices=0;
  for(const placement of doc.placements){
    const [v,f,d]=costs.get(placement.item);vertices+=v;polygons+=f;detailVertices+=d;
  }
  return {vertices,polygons,detailVertices,limit:doc.vertexBudget??defaultPlateBudget,polygonLimit:doc.polygonBudget??defaultPlateBudget};
}

// Join only equal-finish boxes sharing one entire face. A partial overlap, a
// corner touch, or a gap may define a doorway or ledge and must survive.
export function joinBoxes(parts,rotate,defaultSize){
  const boxes=[],other=[];
  for(const part of parts){
    if(part.asset!=='shape/box'){other.push(part);continue;}
    const [w,h,d]=part.size??defaultSize,[dx,dz]=rotate(w,d,part.turn);
    boxes.push({...part,x:part.x+Math.min(dx,0),z:part.z+Math.min(dz,0),turn:0,size:[Math.abs(dx),h,Math.abs(dz)]});
  }
  let removed=0;
  for(let i=0;i<boxes.length;i++){
    const a=boxes[i];
    for(let j=i+1;j<boxes.length;j++){
      const b=boxes[j];
      if(a.color!==b.color||a.baseColor!==b.baseColor)continue;
      const lo=[a.x,a.y-a.size[1],a.z],lb=[b.x,b.y-b.size[1],b.z];
      const axis=[0,1,2].find(k=>
        [0,1,2].every(q=>q===k||lo[q]===lb[q]&&a.size[q]===b.size[q])&&
        (lo[k]+a.size[k]===lb[k]||lb[k]+b.size[k]===lo[k])&&a.size[k]+b.size[k]<=65536);
      if(axis===undefined)continue;
      // Return to the start after a union, so earlier nonmatches are reconsidered.
      const size=a.size.slice();size[axis]+=b.size[axis];
      boxes.splice(j,1);boxes.splice(i,1);
      boxes.push({...a,x:Math.min(a.x,b.x),y:Math.max(a.y,b.y),z:Math.min(a.z,b.z),size});
      removed++;i=-1;break;
    }
  }
  return {parts:[...other,...boxes],removed};
}

export function weldMeshes(parts,rotate){
  const groups=new Map(),other=[];
  for(const p of parts){
    if(!p.mesh||p.detail){other.push(p);continue;}
    const key=JSON.stringify([p.color??null,p.baseColor??null,Object.hasOwn(p,'baseColor')]);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(p);
  }
  let removed=0;
  for(const group of groups.values()){
    const origin=group[0],vertices=[],faces=[],indices=new Map();
    let total=0;
    for(const p of group){
      const remap=p.mesh.vertices.map(([x,y,z])=>{
        const [dx,dz]=rotate(x,z,p.turn),v=[p.x-origin.x+dx,p.y-origin.y+y,p.z-origin.z+dz],key=v.join(',');
        if(!indices.has(key)){indices.set(key,vertices.length);vertices.push(v);}
        return indices.get(key);
      });
      total+=remap.length;
      for(const f of p.mesh.faces)faces.push(f.map(i=>remap[i]));
    }
    const mesh=vertices.length<total&&normalizeMesh({vertices,faces});
    if(!mesh){other.push(...group);continue;}
    other.push({...origin,turn:0,mesh});removed+=total-vertices.length;
  }
  return {parts:other,removed};
}
