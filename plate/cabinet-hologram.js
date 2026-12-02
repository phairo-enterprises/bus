import {textureTriangle} from './canvas-panorama.js';

const compiled=new WeakMap();
// Cabinet geometry is shared with the courtyard. Store indexed world-space
// vertices once per placed shell. Read the live screen material at paint time.
export function cabinetHologram(root,units) {
  const cached=compiled.get(root);
  if(cached){cached.refresh();return cached;}
  const T=globalThis.THREE,parts=[],color=new T.Color(),point=new T.Vector3();
  let cost=0;
  root.updateWorldMatrix(true,true);
  function isShown(mesh){
    for(let node=mesh;node;node=node.parent){
      if(!node.visible)return false;
      if(node===root)break;
    }
    return true;
  }
  root.traverse(mesh=>{
    if(!mesh.isMesh && !mesh.isLineSegments)return;
    const geo=mesh.geometry,positions=geo.getAttribute('position'),uv=geo.getAttribute('uv');
    const colors=geo.getAttribute('color'),material=mesh.material;
    if(!positions || !material || Array.isArray(material))return;
    const vertices=Array.from({length:positions.count},(_,i)=>{
      point.fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld).divideScalar(units);
      return {x:point.x,y:point.y,z:point.z,u:uv?.getX(i)??0,v:uv?.getY(i)??0};
    });
    const indices=geo.index?.array??vertices.map((_,i)=>i),step=mesh.isLineSegments?2:3;
    const paint=[],base='#'+(material.color?.getHexString()??'ffffff');
    if(colors && material.vertexColors && material.color)for(let i=0;i<indices.length;i+=step)
      paint.push('#'+color.fromBufferAttribute(colors,indices[i]).multiply(material.color).getHexString());
    cost+=indices.length/step;
    parts.push({vertices,indices,step,paint,base,mesh,visible:isShown(mesh),matrix:mesh.matrixWorld.clone(),positions});
  });
  function refresh(){
    root.updateWorldMatrix(true,true);
    for(const part of parts){
      part.visible=isShown(part.mesh);
      if(!part.visible)continue;
      const world=part.mesh.matrixWorld;
      if(part.matrix.equals(world))continue;
      part.matrix.copy(world);
      for(let i=0;i<part.vertices.length;i++){
        point.fromBufferAttribute(part.positions,i).applyMatrix4(world).divideScalar(units);
        const v=part.vertices[i];v.x=point.x;v.y=point.y;v.z=point.z;
      }
    }
  }
  const model={parts,cost,textureTriangle,refresh};
  compiled.set(root,model);
  return model;
}
