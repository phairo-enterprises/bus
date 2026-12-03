import {courseColors} from './arcade-palette.js';

// Authored starter:K0 display mesh from Kilnreach_Forecourt_Source.json.
// Attachment SHA-256: 4e005957431008537655bf3273c12152fb0e308916d1648ffecdfdea36a6b6df.
// Original asset: art/original-starter-floor-meshes.json, floorSets.A, floor-starter:K0.
// Source SHA-256: 9c140b545d4602a2def6dd8b7a6d65983e57ba3b20ec8cc100b7e56e77d837bc.
// Display (x,z) = campaign (u,v) + (-200,-30). Geometry is presentation only;
// current campaign bounds, movement, landmarks, accepted actions and saves remain authoritative.
const vertices = [
  [22,0,86], [42,0,86], [42,0,106], [22,0,106],
  [22,-.25,86], [42,-.25,86], [42,-.25,106], [22,-.25,106]
];
const triangles = [0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,
  1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7];

// Before a guest opens a save, the cabinet can look into the authored entrance
// without allocating a campaign session. Frame the floor by its own extents.
export function hollowSoulEntrance(scale,floor) {
  const x=vertices.map(p=>p[0]+200),z=vertices.map(p=>p[2]+30);
  const minX=Math.min(...x),maxY=Math.max(...z);
  const room={floor,width:(Math.max(...x)-minX)*scale,depth:(maxY-Math.min(...z))*scale,
    floorMesh:projectHollowSoulFloor('starter:K0',{minX,maxY},scale,floor)};
  return {map:{id:'hollow-soul:starter:K0',room}};
}

export function projectHollowSoulFloor(room, bounds, scale, floor) {
  if (room !== 'starter:K0') return null;
  return {
    id:'floor-starter:K0',
    // Render coordinates use positive height; the plate's actor y points down.
    vertices:vertices.map(([x,y,z])=>[
      (x+200-bounds.minX)*scale, -floor+y*scale, (bounds.maxY-z-30)*scale
    ]),
    // Campaign +v becomes plate -z. Reflecting z reverses the original winding.
    triangles:triangles.flatMap((a,i)=>i%3===0 ? [a,triangles[i+2],triangles[i+1]] : [])
  };
}

// WebGL and the software renderer consume the same projected indexed mesh.
export function addHollowSoulFloor(T, parent, own, room, material) {
  const floor = room.floorMesh;
  if (!floor) return false;
  const geometry = own(new T.BufferGeometry());
  geometry.setAttribute('position',new T.Float32BufferAttribute(floor.vertices.flat(),3));
  geometry.setIndex(floor.triangles);
  geometry.computeVertexNormals();
  const mesh = new T.Mesh(geometry,material(courseColors.roomFloor,'platform'));
  mesh.name=floor.id;
  mesh.userData.staticGround=true;
  parent.add(mesh);
  return true;
}
