// Practice borrows R11's registered solids, meshes and bearings. Never edit
// the source scene or its revision. Only five surveyed boxes are cut for the
// return bank. The remaining joins are separate Looking Glass groups.
import {survey} from '../recovered-blocks.js';
import {surveyedTerrain,surveyPoint,mountSurvey} from '../recovered-terrain.js';
import {insertPaint} from '../survey-paint.js';
import {triangleCollider} from '../editor-face-contact.js';
import {openingGroups,openingDigest,openingPlate} from './stage.js';

const limits=p=>({
 minX:Math.min(...p.map(v=>v[0])),maxX:Math.max(...p.map(v=>v[0])),
 minZ:Math.min(...p.map(v=>v[2])),maxZ:Math.max(...p.map(v=>v[2])),
 top:Math.min(...p.map(v=>v[1])),bottom:Math.max(...p.map(v=>v[1]))
});
function span({box,id,points,ink,group}){
 const {top,bottom,...area}=box;
 const corners=[3,7,6,2].map(i=>[points[i][0],points[i][2]]);
 return {...area,id,region:group,color:ink,floor:top,thickness:bottom-top,corners};
}

export function practiceSurvey(groupsIn=openingGroups(survey),digest=openingDigest,additionalPlate){
 const base=surveyedTerrain(),parts=[],groups=new Map(),footprints=new Map();
 const source=new Map(survey.groups.map(([name,,rows])=>[name,rows]));
 const planks=new Map(base.space.plates.map(p=>[p.id,p])),plates=[],roundSolids=[];
 const triangles=base.space.roundSolids,faces=survey.faces;
 let cursor=0;
 for(const [assembly,group,boxes]of groupsIn){
  const rows=source.get(assembly);
  if(!groups.has(group))groups.set(group,[]);
  for(const [i,[ink,data]]of boxes.entries()){
   const id=assembly+'-'+String(i+1).padStart(3,'0'),stock=base.footprints.get(id);
   const copied=stock&&rows[i][1]===data;
   const part=copied?stock:(()=>{
    const points=Array.from({length:8},(_,j)=>surveyPoint(data.slice(3*j,3*j+3)));
    return {id,points,box:limits(points),ink,assembly,group};
   })();
   parts.push(part);groups.get(group).push(part);footprints.set(id,part);
   const old=planks.get(id);
   if(copied){
    if(old)plates.push(old);
    else for(let j=0;j<faces.length;j++)roundSolids.push(triangles[cursor+j]);
   }else{
    const board=assembly==='s9-lg-span'?span(part):openingPlate(part)??additionalPlate?.(part);
    if(board)plates.push(board);
    else for(const face of faces){
     const q=triangleCollider(face.map(k=>part.points[k]));
     q.owner=id;roundSolids.push(q);
    }
   }
   if(stock&&!old){
    if(triangles[cursor]?.owner!==id)throw Error('Survey order mismatch at '+id);
    cursor+=faces.length;
   }
  }
 }
 if(cursor!==triangles.length)throw Error('Incomplete R11 survey');
 const space={...base.space,plates,roundSolids};
 return {parts,groups,footprints,space,revision:base.revision,digest};
}

// R11 creates a fresh display geometry for each mount. Keep every unchanged
// batch as is. Rewrite only the inserts on that mount and fold the added
// groups into it before the native cap and glass indexes are built.
export function mountPractice(T,stage,own,scene){
 const first=stage.children.length;
 mountSurvey(T,stage,own,false);
 const mounted=new Map(stage.children.slice(first).map(mesh=>[mesh.name,mesh]));
 const base=surveyedTerrain(),material=stage.children[first].material;
 const stride=survey.faces.length*3;
 for(const [group,parts]of scene.groups){
  const name='Super S9 / '+group,prior=mounted.get(name);
  const old=base.groups.get(group);
  const shape=prior?.geometry??own(new T.BufferGeometry());
  if(!prior){
   for(const key of ['position','color'])shape.setAttribute(key,new T.Float32BufferAttribute(stride*parts.length*3,3));
  }
  const position=shape.getAttribute('position'),color=shape.getAttribute('color');
  let changed=false;
  for(const [index,part]of parts.entries()){
   if(old?.[index]===part)continue;
   let v=index*stride;
   const {points,ink}=part;
   changed=true;
   for(const [i,face]of survey.faces.entries()){
    const shade=new T.Color(insertPaint(part,Array.isArray(ink)?ink[i]:ink,false));
    for(const k of face){
     const [x,y,z]=points[k];
     position.setXYZ(v,x,-y,z);color.setXYZ(v++,shade.r,shade.g,shade.b);
    }
   }
  }
  if(changed){
   position.needsUpdate=color.needsUpdate=true;
   shape.computeVertexNormals();shape.computeBoundingSphere();
  }
  if(!prior){
   const mesh=new T.Mesh(shape,material);
   mesh.name=name;mesh.userData.staticGround=true;mesh.userData.surveySurface=true;
   stage.add(mesh);
  }
 }
}
