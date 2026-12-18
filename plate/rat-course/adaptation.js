// One set of plate-local corners for both contact and drawing. Keep the
// registered competition and the old course archive on their own sources.
import {survey} from '../recovered-blocks.js';
import {surveyPoint} from '../recovered-terrain.js';
import {arcadeColors as palette} from '../arcade-palette.js';
import {expandWorkshopParts} from '../workshop-parts.js';
import {physicalWorkshopPart} from '../community-workshop-geometry.js';
import {court,sharedGameStart} from '../arcade-court.js';
import {BASIS_SCALE} from '../plate-movement.js';
import {apartmentParts,skyboxParts,supportedHouse} from './housing.js';
import {levelOnePoints} from './level-one-points.js';
import {benchmarkInk} from './level-one-paint.js';
import {fitMaxPolySurvey} from './max-poly.js';
import {fitOpening,filmId} from './stage.js';

const {cave,ambient,neutral,wire,cyan,blue,red,green,purple,yellow,orange}=palette;
const colors={
 tee:blue,plank:cyan,basin:green,crown:green,skip:green,
 wrap:green,wood:orange,cup:neutral,roof:blue,shelves:neutral,arc:neutral,
 truss:ambient,arch:neutral,corner:yellow,flank:blue,recess:cyan,high:ambient,
 fall:neutral,return:blue,bend:neutral,repeat:blue,notch:cyan,fin:purple,
 turnback:green,undertail:cyan,crest:neutral,causeway:green,frames:green,crossing:neutral,
};
const face=(top,front,back=cave)=>[top,top,back,back,front,front,front,front,front,front,front,front];
const rail=[green,green,cave,cave,ambient,ambient,ambient,ambient,green,green,green,green];
const screen=[neutral,neutral,cave,cave,wire,wire,wire,wire,neutral,neutral,neutral,neutral];
const families=new Map(Object.entries(colors).map(([k,v])=>[k,face(v,v===ambient?blue:ambient)]));
// The crossbar and overlapping steps have different diagonals. Keep them
// on the existing triangles, including the return faces below the deck.
function assign(group,assembly,id){
 if(assembly==='s9-tee-01'){
  const inks=face(0x000000,0x000000,0x000000);
  for(const f of [[4,9],[1,4],[1,11],[1,8],[1,9],[4,10]][Number(id.slice(-3))-1])inks[f]=red;
  return inks;
 }
 // A single fitted roof with its green underside. Nothing spans the
 // open air between the stage, the rear wall and the sloping chevron.
 if(id==='s9-roof-01-002')return face(neutral,ambient,green);
 if(id==='s9-tee-02-001')return face(wire,neutral);
 // The thin green shelves expose both sides when seen from the lower turn.
 // Keep the adjacent stone and the tower's wooden return on their own inks.
 if(assembly==='s9-shelves-02'){
  if(id.endsWith('-002')||id.endsWith('-003')||id.endsWith('-004')){
   const inks=face(green,ambient,green);
   if(id.endsWith('-002'))inks[4]=inks[5]=green;
   if(id.endsWith('-003'))inks[6]=inks[7]=green;
   return inks;
  }
  if(id.endsWith('-005'))return face(green,ambient);
 }
 if(id==='s9-truss-05-009'||id==='s9-truss-05-013')return face(green,blue);
 if(id==='s9-wood-01-005'||(assembly==='s9-roof-01'&&['005','006','007'].includes(id.slice(-3))))
  return face(green,ambient);
 if(id==='s9-tee-02-009')return screen;
 if(assembly==='s9-tee-02')return rail;
 return families.get(group)??families.get('arch');
}
function limits(points){
 const [x,y,z]=[0,1,2].map(i=>points.map(p=>p[i]));
 return {minX:Math.min(...x),maxX:Math.max(...x),minZ:Math.min(...z),maxZ:Math.max(...z),
  top:Math.min(...y),bottom:Math.max(...y)};
}
const split=values=>Array.from({length:8},(_,i)=>values.slice(3*i,3*i+3));
function slab({id,group,points,ink,box}){
 const {top,bottom,...bounds}=box,corners=[3,7,6,2].map(i=>[points[i][0],points[i][2]]);
 return {...bounds,id,region:group,corners,color:ink[0],floor:top,thickness:bottom-top};
}
// Each local mesh is attached to a physical landing. The Workshop supplies
// the transform, the triangles and their only contact. An inclined solid
// never receives a second plane across its upper rim or a false ceiling.
function attach(host,rows,placement){
 const {id,minX,floor,minZ}=host;
 const parts=rows.map(([name,values,tone])=>({
  name,tone,asset:'shape/box',x:0,y:0,z:0,turn:0,mesh:{vertices:split(values),faces:survey.faces}
 }));
 const document={id,items:[{id,parts}],placements:[{id:placement,item:id,x:minX,y:0,z:minZ,turn:0}]};
 return expandWorkshopParts(document).map(source=>{
  const {roundSolids}=physicalWorkshopPart(source,floor);
  const points=new Array(8);
  for(const [j,f]of roundSolids.entries()){
   f.owner=source.name;f.plateId=source.plateId;
   survey.faces[j].forEach((i,k)=>{points[i]=f.vertices[k];});
  }
  return {source,points,roundSolids};
 });
}

// Both renderers make a fresh World stage before the survey is mounted.
// Fit the existing house in place, retaining its material, text and pin.
function fitDoor(T,group,place,panels){
 const {x,y,z}=place,scale=group.scale.x;
 if(group.position.x!==x||group.position.y!==-y||group.position.z!==z||!(scale>0))return;
 const panes=group.children.filter(o=>o.isMesh),lines=group.children.filter(o=>o.isLineSegments);
 if(panes.length!==1||lines.length!==1)return;
 const solids=[],edges=[];
 for(const {points}of panels){
  const v=points.map(([u,h,w])=>[(u-x)/scale,(y-h)/scale,(w-z)/scale]);
  for(const tri of survey.faces)for(const i of tri)solids.push(...v[i]);
  for(const [a,b]of [[3,7],[7,6],[6,2],[2,3],[0,4],[4,5],[5,1],[1,0],[0,3],[1,2],[4,7],[5,6]])
   edges.push(...v[a],...v[b]);
 }
 for(const [shape,points]of [[panes[0].geometry,solids],[lines[0].geometry,edges]]){
  shape.setAttribute('position',new T.Float32BufferAttribute(points,3));
  if(shape.attributes.normal){
   shape.deleteAttribute('normal');
   shape.computeVertexNormals();
  }
  shape.computeBoundingSphere();
 }
 group.userData.plateId=panels[0].plateId;
}

// Keep the survey cap order and the native vertex colors. Draw one batch
// per registered plate and family. No other survey is mounted or rewritten.
function drawCourse(T,stage,own,scene,standalone){
 const {groups,house,panels}=scene;
 const homes=house?stage.children.filter(g=>g.userData.landmarkId===house.place.id):[];
 if(homes.length===1)fitDoor(T,homes[0],house.place,panels);
 const material=own(new T.MeshStandardMaterial({vertexColors:true,flatShading:true}));
 const paints=new Map();
 function draw(id,parts){
  const size=parts.length*survey.faces.length*9;
  const position=new T.Float32BufferAttribute(size,3),color=new T.Float32BufferAttribute(size,3);
  let i=0;
  for(const {ink,points}of parts)for(const [f,tri]of survey.faces.entries()){
   const hex=Array.isArray(ink)?ink[f]:ink;
   if(!paints.has(hex))paints.set(hex,new T.Color(hex));
   const shade=paints.get(hex);
   for(const k of tri){
    const [x,y,z]=points[k];
    position.setXYZ(i,x,-y,z);color.setXYZ(i++,shade.r,shade.g,shade.b);
   }
  }
  const geometry=own(new T.BufferGeometry());
  geometry.setAttribute('position',position);geometry.setAttribute('color',color);
  geometry.computeVertexNormals();geometry.computeBoundingSphere();
  const mesh=new T.Mesh(geometry,material);
  mesh.name='Super S9 / '+id;
  mesh.userData.staticGround=true;mesh.userData.surveySurface=true;
  mesh.userData.plateId=parts[0].plateId;
  if(!parts[0].design&&id!=='skybox')fitMaxPolySurvey(T,own,mesh,parts,survey.faces);
  stage.add(mesh);
 }
 for(const [id,parts]of groups)draw(id,parts);
 if(standalone&&panels.length&&!homes.length)draw('skybox',panels);
}

// Use the existing chamber format only beneath the surveyed lower solids.
// A rotated box projects to a convex polygon, often with six corners. An
// enclosing rectangle would fill parts of the Void between neighboring arms.
// The crest, shaft and return keep their separately measured World bounds.
function lowerFootprints(parts){
 const side=path=>{
  const rim=[];
  for(const p of path){
   while(rim.length>=2){
    const a=rim.at(-2),b=rim.at(-1);
    if((b[0]-a[0])*(p[1]-a[1])>(b[1]-a[1])*(p[0]-a[0]))break;
    rim.pop();
   }
   rim.push(p);
  }
  rim.pop();
  return rim;
 };
 const regions=[];
 for(const {group,assembly,points,box}of parts){
  if(box.bottom<=court.floor)continue;
  if(group!=='undertail'&&!/^s9-cup-(01|02|05)$/.test(assembly))continue;
  const plan=points.map(([x,,z])=>[x,z]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const corners=side(plan).concat(side(plan.reverse()));
  const {minX,minZ,maxX,maxZ,bottom}=box;
  if(corners.length>=3)regions.push({minX,minZ,maxX,maxZ,bottom,corners});
 }
 return regions;
}

// Use the same seven native landing planes and the same World attachment
// path for both the cabinet and the connected race. Joining by support ID
// matters at the start, where several faces share an X/Z projection.
const foundations=new Set(['s9-basin-01-001','s9-basin-02-001','s9-basin-03-001',
 's9-tee-02-010','s9-tee-02-011','s9-basin-06-010','s9-basin-06-012']);
const lowerWalks=['s9-turnback-01-001','s9-turnback-01-002','s9-undertail-01-001'];
const retained=new WeakMap(),unoccupied={};
export function filmedSurvey(house){
 const key=house?.shell??unoccupied;
 if(retained.has(key))return retained.get(key);
 const parts=[],plates=[],roundSolids=[],groups=new Map(),footprints=new Map(),panels=[];
 let minX=Infinity,width=-Infinity,minZ=Infinity,maxZ=-Infinity,bottom=-Infinity;
 function record(id,points,plateId,placement){
  const group=id.split('-')[1],assembly=id.slice(0,-4);
  // The cabinet diagram has its own high-contrast cap inks. The physical
  // faces and their glass use the original Studio triangle colors together.
  const capInk=assign(group,assembly,id),ink=benchmarkInk(assembly,id)??capInk;
  const box=limits(points),part={id,group,assembly,points,box,plateId,ink};
  if(ink!==capInk)part.capInk=capInk;
  // The return beside the last plank stands on edge. Its wide face,
  // not the narrow end, carries the rider, the glass and the cabinet ink.
  if(id==='s9-tee-02-007')part.walkFace=8;
  minX=Math.min(minX,box.minX);width=Math.max(width,box.maxX);
  minZ=Math.min(minZ,box.minZ);maxZ=Math.max(maxZ,box.maxZ);bottom=Math.max(bottom,box.bottom);
  const key=plateId+'/'+group;
  if(placement==='skybox')panels.push(part);
  else{
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(part);
  }
  parts.push(part);footprints.set(id,part);
  return part;
 }
 const mounted=[];
 for(const [id,values]of levelOnePoints){
  const points=fitOpening(id,split(values).map(surveyPoint));
  if(foundations.has(id))plates.push(slab(record(id,points,id)));
  else mounted.push([id,points]);
 }
 function mount(plateId,rows,placement='course'){
  const host=plates.find(p=>p.id===plateId);
  if(!host)throw Error('Missing native Jungle plate '+plateId);
  for(const body of attach(host,rows,placement)){
   const part=record(body.source.name,body.points,plateId,placement);
   if(body.source.tone!=null){part.ink=face(body.source.tone,body.source.tone);part.design='housing';}
   part.placement=body.source.placement;part.serial=body.source.serial;
   roundSolids.push(...body.roundSolids);
  }
 }
 const [home,bank,anchor]=['01','02','03'].map(n=>plates.find(p=>p.id==='s9-basin-'+n+'-001'));
 // Each district keeps its own plate-local batch. A distant roof never
 // shares a visibility bound with the posts beside the final turn.
 const districts=new Map([[anchor,[]],[bank,[]],[home,[]]]);
 for(const [id,q] of mounted){
  const center=q.reduce((s,p)=>s+p[2],0)/q.length;
  const host=center>=home.minZ?home:center>=bank.minZ?bank:anchor;
  districts.get(host).push([id,q.flatMap(([x,y,z])=>[x-host.minX,host.floor-y,z-host.minZ])]);
 }
 for(const [host,rows] of districts)mount(host.id,rows);
 // Footprint queries cache each array by identity. Keep all construction
 // probes off the contact array until the last wall has been attached.
 const floor=()=>({plates,roundSolids:roundSolids.slice(),radius:court.radius});
 mount(anchor.id,apartmentParts(floor(),anchor),'homes');
 if(house&&!supportedHouse(floor(),anchor,house))house=undefined;
 if(house)mount(anchor.id,skyboxParts(anchor,house),'skybox');
 const space={minX,width,minZ,maxZ,floor:court.floor,radius:court.radius,
  plates,roundSolids,solids:[],spawnZ:sharedGameStart.z,gravityFluid:{bottom,traction:BASIS_SCALE}};
 const walkSupports=lowerWalks.slice();
 const scene={parts,groups,footprints,space,house,panels,walkSupports,depth:lowerFootprints(parts),revision:survey.revision,digest:filmId,registration:filmId};
 scene.draw=(T,stage,own,standalone)=>drawCourse(T,stage,own,scene,standalone);
 retained.set(key,scene);
 return scene;
}
