import {hollowSoulScenery} from './hollow-soul-scenery.js';

// The room and its permanently docked excerpt use the same staging.
export function addHollowFixtures(T,parent,own,fixtures,floor,material) {
  if(!fixtures?.length)return;
  const box=own(new T.BoxGeometry(1,1,1)),size=.45;
  for(const {x,z,style,turn} of fixtures) {
    for(const [dx,dy,dz,w,h,d,color] of hollowSoulScenery(style)) {
      const part=new T.Mesh(box,material(color));
      part.position.set(x+(turn?-dz:dx)*size,-floor+dy*size,z+(turn?dx:dz)*size);
      if(turn)part.rotation.y=-Math.PI/2;
      part.scale.set(w*size,h*size,d*size);
      parent.add(part);
    }
  }
}
