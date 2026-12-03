import {courseColors} from './arcade-palette.js';
import {hollowSoulRooms} from './hollow-soul-native-geometry.js';
import {hollowSoulRooms as districtRooms} from './hollow-soul-rooms.js';
import {hollowSoulScenery} from './hollow-soul-scenery.js';
import {hollowSoulFixtures} from './hollow-soul-native-fixtures.js';
import {addHollowFixtures} from './hollow-soul-fixture-view.js';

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
export function projectHollowSoulFloor(id,bounds,scale,floor) {
  const source=hollowSoulRooms[id]??earlyChart(id,bounds);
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

export function hollowSoulEntrance(scale,floor) {
  const id='starter:K0', {bounds}=hollowSoulRooms[id];
  const room={floor,width:(bounds.maxX-bounds.minX)*scale,depth:(bounds.maxY-bounds.minY)*scale,
    floorMesh:projectHollowSoulFloor(id,bounds,scale,floor),scenery:projectHollowSoulScenery(id,bounds,scale),
    fixtures:(hollowSoulFixtures[id]??[]).map(p=>({x:(p.x-bounds.minX)*scale,z:(bounds.maxY-p.y)*scale,style:p.style}))};
  return {map:{id:'hollow-soul:'+id,room}};
}

export function addHollowSoulFloor(T,parent,own,room,material) {
  const floor=room.floorMesh;
  if (!floor) return false;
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
  if(room.scenery?.length){
    const box=own(new T.BoxGeometry(1,1,1));
    for(const part of room.scenery){
      const prop=new T.Mesh(box,material(part.color,'platform'));
      prop.position.set(part.x,-room.floor+part.height,part.z);
      prop.scale.set(part.width,part.tall,part.depth);
      parent.add(prop);
    }
  }
  addHollowFixtures(T,parent,own,room.fixtures,room.floor,material);
  return true;
}
