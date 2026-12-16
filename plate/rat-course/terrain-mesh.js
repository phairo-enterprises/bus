// The collision quadrilateral, including its signed grade, is also the visible
// polygon. MAX owns the light, palette, materials, pools and view frustum.
import {plateFloorAt} from '../tectonic-plates.js';
export function quadrilateral(p){
 const corners=p.corners??[[p.minX,p.minZ],[p.maxX,p.minZ],[p.maxX,p.maxZ],[p.minX,p.maxZ]];
 const points=corners.map(([x,z])=>[x,plateFloorAt(p,x,z),z]);
 const [a,b,c]=points;
 if((b[0]-a[0])*(c[2]-a[2])>(b[2]-a[2])*(c[0]-a[0]))points.reverse();
 return points;
}
const cap=[0,1,2,0,2,3],faces=[...cap,6,5,4,7,6,4];
for(let i=0;i<4;i++){
 const j=(i+1)%4;
 faces.push(i,i+4,j,j,i+4,j+4);
}
export function mountRatTerrain(T,stage,own,model){
 if(!model)return;
 const bins=new Map(),inks=new Map();
 const opaque=own(new T.MeshStandardMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide}));
 const glass=own(new T.MeshStandardMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide,
  transparent:true,opacity:.4,depthWrite:false}));
 for(const p of model.pieces){
  // The winner’s balcony looks down through the blue observation deck.
  const transparent=p.id==='rat-001-winner-window';
  const id=p.region+'/'+Math.floor((p.minX+p.maxX)/32768)+'/'+Math.floor((p.minZ+p.maxZ)/32768)+(transparent?'/window':'');
  if(!bins.has(id))bins.set(id,{parts:[],transparent});
  bins.get(id).parts.push(p);
 }
 for(const [id,{parts,transparent}]of bins){
  const length=parts.length*faces.length*3;
  const positions=new T.Float32BufferAttribute(length,3),colors=new T.Float32BufferAttribute(length,3);
  let i=0;
  for(const p of parts){
   if(!inks.has(p.color))inks.set(p.color,new T.Color(p.color));
   const color=inks.get(p.color),top=quadrilateral(p);
   for(const index of faces){
    const [x,y,z]=top[index%4];
    positions.setXYZ(i,x,-y-(index>3?p.thickness:0),z);
    colors.setXYZ(i++,color.r,color.g,color.b);
   }
  }
  const geometry=own(new T.BufferGeometry());
  geometry.setAttribute('position',positions);geometry.setAttribute('color',colors);
  geometry.computeVertexNormals();geometry.computeBoundingSphere();
  const mesh=new T.Mesh(geometry,transparent?glass:opaque);
  mesh.name='Rat Race / '+id;
  mesh.userData.staticGround=true;mesh.userData.ratSurface=true;
  stage.add(mesh);
 }
 return {batches:bins.size,faces:model.pieces.length*faces.length/3};
}
