import {telepadColors} from './zero-cast.js';

const dots=[[[0,0]],[[-3,-3],[3,3]],[[-4,-4],[0,0],[4,4]],[[-4,-4],[-4,4],[4,-4],[4,4]],[[-4,-4],[-4,4],[0,0],[4,-4],[4,4]]];

function pipGeometry(T,chip,offsets){
  const {position,normal,uv}=chip.attributes;
  const points=[],normals=[],uvs=[],indices=[];
  for(const [x,z] of offsets){
    const first=points.length/3;
    for(let i=0;i<position.count;i++)points.push(x+position.getX(i),position.getY(i),z+position.getZ(i));
    normals.push(...normal.array);uvs.push(...uv.array);
    for(const index of chip.index.array)indices.push(first+index);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);
  geometry.userData.surveyPrimitiveGroup=chip.index.count/3;
  return geometry;
}

// A numbered pair shares both its face color and its physical pip pattern.
export function buildTeleportPads(T,stage,own,map,{batchPips=false}={}) {
  if(!map.telepads)return;
  const shape=own(new T.CylinderGeometry(11,12,2,8));
  const chip=own(new T.BoxGeometry(2.2,1,2.2));
  const ivory=own(new T.MeshBasicMaterial({color:0xfff2dc}));
  const colors=telepadColors.map(color=>own(new T.MeshStandardMaterial({color,flatShading:true})));
  const patterns=new Map();
  for(const {group,position:[x,y]} of map.telepads) {
    const base=new T.Mesh(shape,colors[group-1]);base.position.set(x,1-y,0);stage.add(base);
    const pattern=dots[group-1];
    // The minimap budgets 48 triangles per small mesh. Four opaque boxes
    // fit exactly; on the five-pip pad the last box retains its own draw.
    const packed=batchPips && pattern.length>1?Math.min(pattern.length,4):0;
    if(packed){
      if(!patterns.has(group))patterns.set(group,own(pipGeometry(T,chip,pattern.slice(0,packed))));
      const cluster=new T.Mesh(patterns.get(group),ivory);
      cluster.position.y=1.5;base.add(cluster);
    }
    for(let i=packed;i<pattern.length;i++){
      const [dx,dz]=pattern[i];
      const pip=new T.Mesh(chip,ivory);pip.position.set(dx,1.5,dz);base.add(pip);
    }
  }
}
