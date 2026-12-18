// The collision quadrilateral, including its signed grade, is also the visible
// polygon. MAX owns the light, palette, materials, pools and view frustum.
import {plateFloorAt} from '../tectonic-plates.js';
import {coursePaint} from '../survey-paint.js';
import {fitMaxPolyTerrain} from './max-poly.js';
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
 const bins=new Map(),inks=new Map(),riding=[];
 const motion=model.movement;
 // Keep Hall passages outside the authored Block palette.
 const courseRoles=new Map();
 if(model.geometry?.registration){
  for(const block of model.ctx?.blocks?.values()??[])courseRoles.set(block.id,block.roles);
 }
 const indexed=!!model.atlas,vertices=indexed?[0,1,2,3,4,5,6,7]:faces;
 const opaque=own(new T.MeshStandardMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide}));
 const glass=own(new T.MeshStandardMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide,
  transparent:true,opacity:.4,depthWrite:false}));
 for(const p of model.pieces){
  // The winner’s balcony looks down through the blue observation deck.
  const transparent=p.id==='rat-001-winner-window'||p.id.includes('-glass-')||p.id.endsWith('-glass');
  const moving=!!motion?.ids.has(p.id);
  // The expanded map groups neighboring colors by spatial tile, even
  // when the road and the local route meet on different bearings.
  const levelOne=p.region==='rat-001'&&courseRoles.get(p.region)?.[p.id]&&
    model.ctx.pieces.get(p.id)===p&&!p.workshop&&!p.id.startsWith('rat-001-park-');
  // Keep the new Level One panels local to the observed bend. All other
  // districts retain their current layout, batch ownership and materials.
  const span=levelOne?4096:32768;
  const id=(moving?(motion.index?p.id+'/':'deck/'):'')+(levelOne?'level-one':indexed?'atlas':p.region)+'/'+Math.floor((p.minX+p.maxX)/span)+'/'+Math.floor((p.minZ+p.maxZ)/span)+(transparent?'/window':'');
  if(!bins.has(id))bins.set(id,{parts:[],transparent,moving,panels:levelOne?[]:null});
  bins.get(id).parts.push(p);
 }
 for(const [id,{parts,transparent,moving,panels}]of bins){
  const length=parts.length*vertices.length*3;
  const indices=indexed?[]:null;
  const positions=new T.Float32BufferAttribute(length,3),colors=new T.Float32BufferAttribute(length,3);
  let i=0;
  for(const p of parts){
   const plaque=model.gallery&&p.id.startsWith('rat-011-bay-');
   const role=courseRoles.get(p.region)?.[p.id];
   const adapted=role&&role!=='gold-window'&&model.ctx.pieces.get(p.id)===p&&
     !p.workshop&&!p.id.startsWith('rat-001-park-');
   const paint=plaque?0x041429:adapted?coursePaint(p.color,transparent):p.color;
   if(!inks.has(paint))inks.set(paint,new T.Color(paint));
   const color=inks.get(paint),top=quadrilateral(p);
   panels?.push({top,thickness:p.thickness,paint});
   // Reuse the eight vertices of a plate across its twelve faces.
   // This also keeps the software renderer's transformed point list small.
   if(indexed)for(const k of faces)indices.push(i+k);
   for(const index of vertices){
    const [x,y,z]=top[index%4];
    positions.setXYZ(i,x,-y-(index>3?p.thickness:0),z);
    colors.setXYZ(i++,color.r,color.g,color.b);
   }
  }
  const geometry=own(new T.BufferGeometry());
  geometry.setAttribute('position',positions);geometry.setAttribute('color',colors);
  if(indexed)geometry.setIndex(indices);
  geometry.computeVertexNormals();geometry.computeBoundingSphere();
  const mesh=new T.Mesh(geometry,transparent?glass:opaque);
  mesh.name='Rat Race / '+id;
  mesh.userData.staticGround=!moving;mesh.userData.ratSurface=true;
  if(moving){
   mesh.userData.translatedActivity=true;
   mesh.userData.surface=parts[0].id;
   riding.push(mesh);
  }
  if(panels)fitMaxPolyTerrain(T,own,mesh,panels);
  stage.add(mesh);
 }
 // The CPU renderer and WebGL share the same transforms, including
 // unwalkable reliefs. The map overlay filters those reliefs separately.
 stage.userData.ratFrame=riding.length?()=>{
  let changed=false;
  for(const mesh of riding){
   const row=motion.index?.get(mesh.userData.surface);
   const x=row?.x??motion.offset,y=-(row?.y??0),z=row?.z??0,show=row?.visible??true;
   if(mesh.position.x===x&&mesh.position.y===y&&mesh.position.z===z&&mesh.visible===show)continue;
   mesh.visible=show;mesh.position.set(x,y,z);mesh.updateWorldMatrix(true,true);changed=true;
  }
  return changed;
 }:null;
 stage.userData.ratFrame?.();
 // The reviewed proposal mounts only in its own Void inspection.
 const result={batches:bins.size,faces:model.pieces.length*faces.length/3};
 if(model.gallery)result.gallery=model.gallery(T,stage,own,model);
 if(model.approach)result.spiralBoards=model.approach(T,stage,own);
 return result;
}
