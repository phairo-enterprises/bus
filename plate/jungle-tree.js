import {stageStone} from './arcade-palette.js';

export function mountJungleTree(T,stage,own,map){
  const tree=map.jungleTree;
  if(!tree)return;
  const bark=own(new T.MeshStandardMaterial({color:stageStone(0x705640,'canopy'),flatShading:true}));
  const leaves=own(new T.MeshStandardMaterial({color:stageStone(0x72945b,'canopy'),flatShading:true}));
  function piece(shape,material,x,y,z,sx=1,sy=1,sz=1){
    const mesh=new T.Mesh(shape,material);
    mesh.position.set(x,-y,z);mesh.scale.set(sx,sy,sz);
    mesh.userData.staticGround=true;stage.add(mesh);
  }
  const {x,z,base,crown}=tree;
  const barkHeight=base-crown;
  piece(own(new T.CylinderGeometry(5,13,barkHeight,7)),bark,x,(base+crown)/2,z);
  const foliage=own(new T.IcosahedronGeometry(1));
  for(const [dx,dz,y] of [[-32,-8,crown+15],[31,5,crown+20],[4,-28,crown+24]])
    piece(foliage,leaves,x+dx,y,z+dz,27,12,29);
  return piece;
}
