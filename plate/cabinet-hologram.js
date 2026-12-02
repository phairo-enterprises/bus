import {textureTriangle} from './canvas-panorama.js';

const compiled=new WeakMap();
// Cabinet geometry is shared with the courtyard. Store indexed world-space
// vertices once per placed shell. Read the live screen material at paint time.
export function cabinetHologram(root,units) {
  if(compiled.has(root))return compiled.get(root);
  const T=globalThis.THREE,parts=[],color=new T.Color(),point=new T.Vector3();
  let cost=0;
  root.updateWorldMatrix(true,true);
  root.traverse(mesh=>{
    if((!mesh.isMesh && !mesh.isLineSegments) || !mesh.visible)return;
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
    parts.push({vertices,indices,step,paint,base,mesh});
  });
  const model={parts,cost,textureTriangle};
  compiled.set(root,model);
  return model;
}
