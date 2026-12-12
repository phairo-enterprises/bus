import {survey} from './recovered-blocks.js';
import {triangleCollider} from './editor-face-contact.js';
import {court,sharedGameStart} from './arcade-court.js';
import {BASIS_SCALE} from './plate-movement.js';

// The original survey points up. One registration covers every measured
// vertex, starting contact, pickup and finish. Older source tables keep
// the previous registration.
const [sx,sy,sz]=survey.origin;
const [dx,dy,dz]=survey.registration??[sharedGameStart.x-sx+8514,sharedGameStart.y+sy-79,sharedGameStart.z-sz+2150];
export const surveyPoint=([x,y,z])=>[x+dx,dy-y,z+dz];
export const modelPoint=p=>surveyPoint(p.map(q=>Math.round(q*survey.unit)));
export const measuredPoint=([x,y,z])=>[(x-dx)/survey.unit,(dy-y)/survey.unit,(z-dz)/survey.unit];
const bounds=vs=>({
  minX:Math.min(...vs.map(v=>v[0])),maxX:Math.max(...vs.map(v=>v[0])),
  minZ:Math.min(...vs.map(v=>v[2])),maxZ:Math.max(...vs.map(v=>v[2])),
  top:Math.min(...vs.map(v=>v[1])),bottom:Math.max(...vs.map(v=>v[1]))
});

function horizontal(vertices,box){
  const pts=vertices.map(v=>v[1]);
  if(box.top===box.bottom || pts.some(h=>h!==box.top&&h!==box.bottom))return;
  const corners=[3,7,6,2].map(i=>vertices[i]);
  if(!corners.every(v=>v[1]===box.top))return;
  if(!corners.every(([x,,z])=>vertices.some(p=>p[0]===x&&p[1]===box.bottom&&p[2]===z)))return;
  if(box.minX===box.maxX||box.minZ===box.maxZ)return;
  return corners.map(([x,,z])=>[x,z]);
}

let retained;
export function surveyedTerrain(){
  if(retained)return retained;
  const parts=[],plates=[],roundSolids=[],groups=new Map(),footprints=new Map();
  let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity,bottom=-Infinity;
  for(const [assembly,group,boxes] of survey.groups){
    if(!groups.has(group))groups.set(group,[]);
    for(const [i,[ink,v]] of boxes.entries()){
      const points=Array.from({length:8},(_,j)=>surveyPoint(v.slice(3*j,3*j+3)));
      const box=bounds(points),id=assembly+'-'+String(i+1).padStart(3,'0');
      minX=Math.min(minX,box.minX);maxX=Math.max(maxX,box.maxX);
      minZ=Math.min(minZ,box.minZ);maxZ=Math.max(maxZ,box.maxZ);bottom=Math.max(bottom,box.bottom);
      const corners=horizontal(points,box);
      const part={id,points,box,ink,assembly,group};
      parts.push(part);groups.get(group).push(part);footprints.set(id,part);
      if(corners){
        const {top,bottom,...rect}=box;
        const plank={...rect,id,region:group,color:Array.isArray(ink)?ink[0]:ink,floor:top,thickness:bottom-top};
        if(corners.some(([x,z])=>x!==rect.minX&&x!==rect.maxX||z!==rect.minZ&&z!==rect.maxZ))plank.corners=corners;
        plates.push(plank);
      }else{
        for(const face of survey.faces){
          const q=triangleCollider(face.map(k=>points[k]));
          q.owner=id;roundSolids.push(q);
        }
      }
    }
  }
  // Reuse the same indexed arrays across both modes. Keep the render and collision vertices identical.
  const space={minX,width:maxX,minZ,maxZ,floor:court.floor,radius:court.radius,
    plates,roundSolids,solids:[],spawnZ:sharedGameStart.z,gravityFluid:{bottom,traction:BASIS_SCALE}};
  retained={parts,groups,footprints,space,revision:survey.revision,digest:survey.sha256};
  return retained;
}

// The registered foundation and cabinet exhibits share the same vertex colors.
// The archived textured mesh remains available through survey-materials.js.
export function mountSurvey(T,stage,own,showMaterials=false){
  const scene=surveyedTerrain();
  const material=own(new T.MeshStandardMaterial({vertexColors:true,flatShading:true}));
  const paints=new Map();
  for(const [id,parts] of scene.groups){
    const size=parts.length*survey.faces.length*9;
    const positions=new T.Float32BufferAttribute(size,3),colors=new T.Float32BufferAttribute(size,3);
    let vertex=0;
    for(const {ink,points} of parts){
      for(let j=0;j<survey.faces.length;j++){
        const hex=Array.isArray(ink)?ink[j]:ink;
        if(!paints.has(hex))paints.set(hex,new T.Color(hex));
        const color=paints.get(hex);
        for(const k of survey.faces[j]){
          const [x,y,z]=points[k];
          positions.setXYZ(vertex,x,-y,z);colors.setXYZ(vertex,color.r,color.g,color.b);
          vertex++;
        }
      }
    }
    const shape=own(new T.BufferGeometry());
    shape.setAttribute('position',positions);
    shape.setAttribute('color',colors);
    shape.computeVertexNormals();shape.computeBoundingSphere();
    const mesh=new T.Mesh(shape,material);
    mesh.name='Super S9 / '+id;mesh.userData.staticGround=true;mesh.userData.surveySurface=true;
    stage.add(mesh);
  }
}
