import {courseColors} from './arcade-palette.js';
import {hollowSoulContacts,hollowSoulRooms} from './hollow-soul-native-geometry.js';
import {platePatches} from './tectonic-plates.js';
import {hollowSoulRooms as districtRooms} from './hollow-soul-rooms.js';
import {hollowSoulScenery} from './hollow-soul-scenery.js';
import {hollowSoulFixtures} from './hollow-soul-native-fixtures.js';
import {addHollowFixtures} from './hollow-soul-fixture-view.js';
import {addPartyProps} from './hollow-soul-assets/tinwater-yard.js';

function nativeRoom(room,bounds){
  const entry=districtRooms.get(room);
  // This encounter is framed around the actual place the rider entered it.
  if(room==='pocket:G1R-bike-site' && Number.isFinite(bounds.maxX) && Number.isFinite(bounds.minY))
    return [entry[0],entry[1],bounds.minX,bounds.minY,bounds.maxX,bounds.maxY];
  return entry;
}

export function projectHollowSoulScenery(room,bounds,scale){
  const entry=nativeRoom(room,bounds);
  if(!entry)return [];
  const [,style,x0,v0,x1,v1]=entry;
  const width=(x1-x0)*scale,depth=(v1-v0)*scale,alongX=width>=depth;
  const length=Math.max(width,depth),size=Math.min(2,length/56);
  const minX=(x0-bounds.minX)*scale,minZ=(bounds.maxY-v1)*scale;
  // Put scenery just outside the traversable polygon. Even the long, narrow
  // roads retain every native contact and their full walkable width.
  return hollowSoulScenery(style).map(([dx,dy,dz,w,h,d,color])=>{
    const along=length/2+dx*size,across=(dz-18)*size;
    return {x:minX+(alongX?along:across),z:minZ+(alongX?across:along),height:dy*size,
      width:(alongX?w:d)*size,depth:(alongX?d:w)*size,tall:h*size,color};
  });
}

// The native archive supplies indexed meshes for 61 rooms. Seven earlier
// opening/encounter charts supply rectangular local boundaries separately.
function earlyChart(id,bounds){
  const entry=nativeRoom(id,bounds);
  if(!entry)return null;
  const [,,x0,v0,x1,v1]=entry,polygon=[[x0,v0],[x1,v0],[x1,v1],[x0,v1]];
  return {polygon,vertices:[0,-.25].flatMap(h=>polygon.map(([x,v])=>[x,h,v])),
    triangles:[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7]};
}

// Campaign (u,v) is projected onto MAX (x,-z). Never infer a crossing from
// visible floor geometry. The campaign owner decides its available actions.
export function projectHollowSoulFloor(id,bounds,scale,floor,packetRoom) {
  const source=packetRoom??hollowSoulRooms[id]??earlyChart(id,bounds);
  if (!source) return null;
  const vertices=source.vertices.map(([u,h,v])=>[
    (u-bounds.minX)*scale, h*scale-floor, (bounds.maxY-v)*scale
  ]);
  const corners=source.polygon.map(([u,v])=>[(u-bounds.minX)*scale,(bounds.maxY-v)*scale]);
  const support={minX:Math.min(...corners.map(p=>p[0])),maxX:Math.max(...corners.map(p=>p[0])),
    minZ:Math.min(...corners.map(p=>p[1])),maxZ:Math.max(...corners.map(p=>p[1])),
    corners,floor,thickness:-floor-Math.min(...vertices.map(p=>p[1]))};
  const triangles=[];
  for(let i=0;i<source.triangles.length;i+=3) {
    triangles.push(source.triangles[i],source.triangles[i+2],source.triangles[i+1]);
  }
  return {id:'floor-'+id,vertices,triangles,support:[support]};
}

const adjoiningRooms=new Map();
for(const {rooms:[a,b]} of hollowSoulContacts){
  for(const [from,to] of [[a,b],[b,a]]){
    if(!adjoiningRooms.has(from))adjoiningRooms.set(from,new Set());
    adjoiningRooms.get(from).add(to);
  }
}

// MAX scenery treatments around the surveyed chart, measured in campaign
// units. Industrial rooms receive taller brick or iron walls, bridges get
// low parapets and open-country routes retain their exposed edges.
const wallTreatments=new Map([
  ...['forge','kiln','pulley','archive','hall','receiver','bench','counter','pump','gauge','valve','weigh','intake','feedBank'].map(style=>[style,{height:3.5,color:0x677781}]),
  ...['bridge','gallery','rail','sluice','channel','quay','grate','cistern'].map(style=>[style,{height:1,color:0x778489}])
]);

function approachWalls(id,bounds,scale,rectangles){
  const style=wallTreatments.get(nativeRoom(id,bounds)?.[1]);
  if(!style)return [];
  const {minX,maxX,minZ,maxZ,floor}=rectangles[0];
  const width=scale/2;
  const strips=[
    [minX-width,minX,minZ,maxZ],[maxX,maxX+width,minZ,maxZ],
    [minX,maxX,minZ-width,minZ],[minX,maxX,maxZ,maxZ+width]
  ].map(([minX,maxX,minZ,maxZ])=>({minX,maxX,minZ,maxZ,floor,thickness:0}));
  // Trim the wall anywhere any visible approach meets the boundary. A door
  // therefore has the native corridor's width, including offset approaches.
  const walls=[];
  for(const p of platePatches([...rectangles,...strips])){
    if(p.id)continue;
    const tall=style.height*scale;
    walls.push({x:(p.minX+p.maxX)/2,z:(p.minZ+p.maxZ)/2,width:p.maxX-p.minX,
      depth:p.maxZ-p.minZ,height:tall/2,tall,color:style.color});
  }
  return walls;
}

// The starter and journal charts share world-space coordinates. Show the next
// landing through its approach. The journal still owns every crossing.
export function projectHollowSoulApproaches(id,bounds,scale,floor){
  const neighbors=adjoiningRooms.get(id);
  if(!neighbors)return null;
  const visible=new Set([id,...neighbors]);
  for(const neighbor of neighbors){
    for(const target of adjoiningRooms.get(neighbor))visible.add(target);
  }
  const rectangles=[...visible].map(roomId=>{
    const b=hollowSoulRooms[roomId].bounds;
    return {id:roomId,minX:(b.minX-bounds.minX)*scale,maxX:(b.maxX-bounds.minX)*scale,
      minZ:(bounds.maxY-b.maxY)*scale,maxZ:(bounds.maxY-b.minY)*scale,floor,thickness:0};
  });
  const vertices=[],triangles=[];
  // Adjacent charts overlap at contact patches. Partition their common plane
  // once, giving the current chart its exact original triangulation.
  for(const p of platePatches(rectangles)){
    if(p.id===id)continue;
    const i=vertices.length;
    vertices.push([p.minX,-floor,p.minZ],[p.minX,-floor,p.maxZ],[p.maxX,-floor,p.maxZ],[p.maxX,-floor,p.minZ]);
    triangles.push(i,i+1,i+2,i,i+2,i+3);
  }
  const fixtures=[];
  for(const roomId of visible){
    if(roomId===id)continue;
    for(const mark of hollowSoulFixtures[roomId]??[]){
      fixtures.push({x:(mark.x-bounds.minX)*scale,z:(bounds.maxY-mark.y)*scale,style:mark.style});
    }
  }
  return {id:'approaches-'+id,vertices,triangles,fixtures,walls:approachWalls(id,bounds,scale,rectangles)};
}

export function hollowSoulEntrance(scale,floor) {
  const id='starter:K0', {bounds}=hollowSoulRooms[id];
  const room={floor,width:(bounds.maxX-bounds.minX)*scale,depth:(bounds.maxY-bounds.minY)*scale,
    floorMesh:projectHollowSoulFloor(id,bounds,scale,floor),approaches:projectHollowSoulApproaches(id,bounds,scale,floor),
    scenery:projectHollowSoulScenery(id,bounds,scale),
    fixtures:(hollowSoulFixtures[id]??[]).map(p=>({x:(p.x-bounds.minX)*scale,z:(bounds.maxY-p.y)*scale,style:p.style}))};
  return {map:{id:'hollow-soul:'+id,room}};
}

function addFloorMesh(T,parent,own,floor,material){
  const geometry=own(new T.BufferGeometry());
  geometry.setAttribute('position',new T.Float32BufferAttribute(floor.vertices.flat(),3));
  geometry.setIndex(floor.triangles);
  geometry.computeVertexNormals();
  let paint=material(floor.colors ? 0xffffff : courseColors.roomFloor,'platform');
  if(floor.colors) {
    geometry.setAttribute('color',new T.Float32BufferAttribute(floor.colors,3));
    paint=own(paint.clone());
    paint.vertexColors=true;
  }
  const mesh=new T.Mesh(geometry,paint);
  mesh.name=floor.id;
  mesh.userData.staticGround=true;
  parent.add(mesh);
}

export function addHollowSoulFloor(T,parent,own,room,material) {
  if(!room.floorMesh)return false;
  if(room.editionYard || room.editionParkedBike || room.occupants?.length)addPartyProps(T,parent,own,room);
  if(room.lightPlates){
    const geometry=new T.Group();
    geometry.userData.plateId=room.lightPlates[0].id;
    parent.add(geometry);parent=geometry;
  }
  addFloorMesh(T,parent,own,room.floorMesh,material);
  if(room.approaches?.vertices.length){
    addFloorMesh(T,parent,own,room.approaches,material);
    addHollowFixtures(T,parent,own,room.approaches.fixtures,room.floor,material);
  }
  const scenery=[...(room.scenery??[]),...(room.approaches?.walls??[])];
  if(scenery.length){
    const box=own(new T.BoxGeometry(1,1,1));
    for(const part of scenery){
      const prop=new T.Mesh(box,material(part.color,'platform'));
      prop.position.set(part.x,-room.floor+part.height,part.z);
      prop.scale.set(part.width,part.tall,part.depth);
      parent.add(prop);
    }
  }
  addHollowFixtures(T,parent,own,room.fixtures,room.floor,material);
  return true;
}
