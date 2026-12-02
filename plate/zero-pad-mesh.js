import {telepadColors} from './zero-cast.js';

// A numbered pair shares both its face color and its physical pip pattern.
export function buildTeleportPads(T,stage,own,map) {
  if(!map.telepads)return;
  const shape=own(new T.CylinderGeometry(11,12,2,8));
  const chip=own(new T.BoxGeometry(2.2,1,2.2));
  const ivory=own(new T.MeshBasicMaterial({color:0xfff2dc}));
  const colors=telepadColors.map(color=>own(new T.MeshStandardMaterial({color,flatShading:true})));
  const dots=[[[0,0]],[[-3,-3],[3,3]],[[-4,-4],[0,0],[4,4]],[[-4,-4],[-4,4],[4,-4],[4,4]],[[-4,-4],[-4,4],[0,0],[4,-4],[4,4]]];
  for(const {group,position:[x,y]} of map.telepads) {
    const base=new T.Mesh(shape,colors[group-1]);base.position.set(x,1-y,0);stage.add(base);
    for(const [dx,dz] of dots[group-1]){
      const pip=new T.Mesh(chip,ivory);pip.position.set(dx,1.5,dz);base.add(pip);
    }
  }
}
