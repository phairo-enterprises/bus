import {courseColors} from './arcade-palette.js';
import {hollowSoulRooms} from './hollow-soul-native-geometry.js';
import {addHollowFixtures} from './hollow-soul-fixture-view.js';

// Campaign (u,v) is projected onto MAX (x,-z). Never infer a crossing from
// visible floor geometry. The campaign owner decides its available actions.
export function projectHollowSoulFloor(id,bounds,scale,floor) {
  const source=hollowSoulRooms[id];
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
    floorMesh:projectHollowSoulFloor(id,bounds,scale,floor)};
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
  addHollowFixtures(T,parent,own,room.fixtures,room.floor,material);
  return true;
}
