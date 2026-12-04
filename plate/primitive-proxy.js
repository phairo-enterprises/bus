// Torus and sphere triangles share a rectangular parameter grid. Halving
// both segment counts keeps every coarse diagonal on original mesh edges.
function recipe(T,g){
  const p=g.parameters;
  if(!p)return null;
  if(g.type==='TorusGeometry'){
    return {width:p.tubularSegments,height:p.radialSegments,
      make:(w,h)=>new T.TorusGeometry(p.radius,p.tube,h,w,p.arc)};
  }
  if(g.type==='SphereGeometry'){
    return {width:p.widthSegments,height:p.heightSegments,
      make:(w,h)=>new T.SphereGeometry(p.radius,w,h,p.phiStart,p.phiLength,p.thetaStart,p.thetaLength)};
  }
  return null;
}

function sameAttribute(a,b){
  return a && b && a.itemSize===b.itemSize && a.normalized===b.normalized &&
    a.array?.length===b.array.length && b.array.every((v,i)=>a.array[i]===v);
}

export function bakePrimitiveGeometry(T,g){
  const shape=recipe(T,g);
  if(!shape || !g.index || Object.keys(g.morphAttributes).length || g.drawRange.start!==0 ||
      g.drawRange.count<g.index.count || Object.keys(g.attributes).some(k=>!['position','normal','uv'].includes(k)))return null;
  const {width,height,make}=shape;
  if(!Number.isInteger(width)||!Number.isInteger(height)||width%2||height%2||
      width<12||height<8||g.attributes.position.count>16384)return null;
  // Geometry parameters survive applyMatrix4, editing or reindexing. Compare
  // the authored buffers before taking a topology-specific shortcut.
  const original=make(width,height);
  const pristine=sameAttribute(g.index,original.index) &&
    ['position','normal','uv'].every(name=>sameAttribute(g.attributes[name],original.attributes[name]));
  original.dispose();
  if(!pristine)return null;

  const w=width/2,h=height/2,coarse=make(w,h);
  for(const name of ['position','normal','uv']){
    const src=g.attributes[name],dst=coarse.attributes[name];
    for(let y=0;y<=h;y++)for(let x=0;x<=w;x++){
      const from=(2*y*(width+1)+2*x)*src.itemSize,to=(y*(w+1)+x)*src.itemSize;
      for(let k=0;k<src.itemSize;k++)dst.array[to+k]=src.array[from+k];
    }
  }
  // Three's torus and sphere both divide each cell along (0,0) -> (1,1).
  // On each fine triangle the position difference is affine, so its norm is
  // bounded by the largest vertex difference. Even vertices are identical.
  // Every omitted vertex is the midpoint of a coarse edge, including the
  // diagonal. Pole duplicates share the same position.
  const position=g.attributes.position.array;
  let worstSquared=0;
  for(let y=0;y<=height;y++)for(let x=0;x<=width;x++){
    const dx=x%2,dy=y%2;
    if(!dx&&!dy)continue;
    const center=(y*(width+1)+x)*3,step=(dy*(width+1)+dx)*3;
    let squared=0;
    for(let k=0;k<3;k++){
      const i=center+k,e=position[i]-(position[i-step]+position[i+step])*.5;
      squared+=e*e;
    }
    worstSquared=Math.max(worstSquared,squared);
  }
  g.computeBoundingBox();g.computeBoundingSphere();
  coarse.boundingBox=g.boundingBox.clone();coarse.boundingSphere=g.boundingSphere.clone();
  return {geometry:coarse,texture:null,error:Math.sqrt(worstSquared),sourceMaterial:true,
    sourceCount:g.index.count/3,proxyCount:coarse.index.count/3};
}
