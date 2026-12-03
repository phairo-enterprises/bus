import {buildPaving} from './world-landmarks.js?v=void-20261202-1';
import {plateSurfaceAt} from './tectonic-plates.js?v=void-20261202-1';
import {worldToPlate} from './world-coordinates.js';

// The same 3D colliders keep their exact shapes in every room. Render them as
// local architecture, independently of the courtyard cabinet and activity art.
export function buildWaitRoomScene(T,stage,own,box,map){
  const waiting=Boolean(map.waitRoom.waitingRoomFor),space=map.space;
  if(space?.plates)buildPaving(T,stage,own,{...space,paving:waiting?[0x31313f,0x41404a,0x4a4545,0x564c49]:
    [0x172f37,0x223e44,0x24363f,0x30444c]});
  const surface=own(new T.MeshStandardMaterial({color:waiting?0x685643:0x304e55,roughness:.85}));
  const trim=own(new T.MeshBasicMaterial({color:waiting?0xffc78c:0x84ede1}));
  function block(material,x,y,z,w,h,d){
    const mesh=new T.Mesh(box,material);
    mesh.position.set(x,y,z);mesh.scale.set(w,h,d);stage.add(mesh);return mesh;
  }
  for(const solid of space?.solids??[]){
    const floor=plateSurfaceAt(map,solid.x,solid.z)??space.floor;
    const height=Math.max(1,floor-solid.top);
    block(surface,solid.x,-solid.top-height/2,solid.z,2*solid.halfWidth,height,2*solid.halfDepth);
  }
  // The physical threshold identifies this interior's link to the parent.
  const at=map.waitRoom.anchor,p=worldToPlate(at.x/1000,at.y/1000,at.z/1000);
  for(const side of [-1,1])block(trim,p.x+27*side,-p.y+30,p.z,2,60,2);
  block(trim,p.x,-p.y+60,p.z,56,2,2);
}
