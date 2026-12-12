import {shapeDefaults,slabSurface} from './community-workshop-geometry.js';
import {rotate} from './workshop-parts.js';
import {normalizeMesh,alignedMeshes} from './editor-mesh.js';

function meshValid(mesh){
  const valid=normalizeMesh(mesh);
  if(!valid)throw Error('Mesh coordinates must be whole numbers within ±65536. Preserve non-degenerate faces.');
  return valid;
}
export function transformMeshes(part,{offset=[0,0,0],turn=0,scale=[1,1,1],divisor=1}={}){
  const triple=values=>Array.isArray(values)&&values.length===3&&values.every(n=>Number.isInteger(n)&&Math.abs(n)<=65536);
  if(!part?.mesh||!triple(offset)||!triple(scale)||scale.includes(0)||!Number.isInteger(divisor)||divisor<1||divisor>65536||
      !Number.isInteger(turn)||turn<0||turn>3)throw Error('Select a mesh, nonzero integer scale factors, positive divisor and turn 0–3.');
  const reflected=scale[0]*scale[1]*scale[2]<0;
  function transform(mesh){
    const vertices=mesh.vertices.map(v=>{
      const [x,h,z]=v.map((n,i)=>n*scale[i]/divisor);
      const [u,w]=rotate(x,z,turn);
      return [u+offset[0],h+offset[1],w+offset[2]];
    });
    return meshValid({vertices,faces:mesh.faces.map(([a,b,c])=>reflected?[a,c,b]:[a,b,c])});
  }
  const mesh=transform(part.mesh),detail=part.detail&&transform(part.detail);
  if(detail&&!alignedMeshes(mesh,detail))throw Error('Detail bounds differ after transformation.');
  return {...part,mesh,...(detail?{detail}:{})};
}

export function primitiveMesh(part){
  if(!['shape/box','shape/ramp'].includes(part?.asset))throw Error('Select one box or ramp.');
  const defaults=shapeDefaults[part.asset.slice(6)];
  const size=part.size??defaults.size,rise=defaults.rise?part.rise??defaults.rise:undefined;
  const surface=slabSurface(size,rise);
  if(!surface)throw Error('Ramp exceeds the supported local mesh height range.');
  return {...part,asset:'shape/mesh',size,rise,y:part.y+surface.shift,color:part.color??defaults.color,mesh:meshValid(surface)};
}
