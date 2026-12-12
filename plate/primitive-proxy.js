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
  if(!a || !b || a.itemSize!==b.itemSize || a.normalized!==b.normalized ||
      a.array?.length!==b.array.length)return false;
  const x=a.array,y=b.array;
  for(let i=0;i<y.length;i++)if(x[i]!==y[i])return false;
  return true;
}

// Preserve the poles, equator and ring opening at low map detail. Use the
// original vertex indices so material colors, transforms and UVs stay aligned.
const surveyShapes=new WeakMap();
export function surveyExtrema(position,indices){
  const values=[],offsets=[];
  for(const read of ['getX','getY','getZ']){
    let min=Infinity,max=-Infinity,first=0,last=0;
    for(let i=0;i<indices.length;i++){
      const v=position[read](indices[i]);
      if(v<min){min=v;first=i;}
      if(v>max){max=v;last=i;}
    }
    values.push(min,max);offsets.push(first,last);
  }
  return {values,offsets};
}

function surveyGrid(T,geometry){
  const position=geometry.attributes.position,index=geometry.index,cached=surveyShapes.get(geometry);
  if(cached && cached.position===position && cached.index===index && cached.pv===position.version && cached.iv===index?.version)
    return cached.grid;
  let grid=null;
  const shape=recipe(T,geometry);
  if(shape && Number.isInteger(shape.width) && shape.width>=3 && Number.isInteger(shape.height) && shape.height>=2 &&
      position.itemSize===3 && !position.isInterleavedBufferAttribute && position.array &&
      position.count===(shape.width+1)*(shape.height+1)){
    const original=shape.make(shape.width,shape.height);
    if(sameAttribute(index,original.index))grid={...shape,extrema:surveyExtrema(position,index.array)};
    original.dispose();
  }
  surveyShapes.set(geometry,{position,index,pv:position.version,iv:index?.version,grid});
  return grid;
}

// Keep the required extrema, then remove the least widely spaced optional
// samples until the grid fits the selected level of detail.
function supportAxis(samples,required){
  const result=Array.from(new Set([...samples,...required])).sort((a,b)=>a-b);
  while(result.length>samples.length){
    let remove=-1,gap=Infinity;
    for(let i=1;i<result.length-1;i++){
      const combined=result[i+1]-result[i-1];
      if(!required.has(result[i]) && combined<=gap){remove=i;gap=combined;}
    }
    if(remove<0)break;
    result.splice(remove,1);
  }
  return result;
}

export function surveyPrimitiveIndices(T,geometry,limit){
  if(geometry.drawRange.start!==0 || geometry.drawRange.count<geometry.index?.count)return null;
  const shape=surveyGrid(T,geometry);
  if(!shape)return null;
  const p=geometry.parameters,torus=geometry.type==='TorusGeometry';
  const minRows=torus?4:2;
  const aspect=torus?Math.max(1,p.radius/p.tube):2;
  const rows=Math.min(shape.height,Math.max(minRows,minRows*Math.floor(Math.sqrt(limit/(2*aspect))/minRows)));
  const poles=torus?0:Number(p.thetaStart===0)+Number(p.thetaStart+p.thetaLength===Math.PI);
  // Four sectors around each ring retain the opening and the tube thickness.
  const columnsFor=rowCount=>Math.min(shape.width,Math.max(4,4*Math.floor(limit/((2*rowCount-poles)*4))));
  const columnSamples=count=>Array.from({length:count+1},(_,x)=>Math.round(x*shape.width/count));
  const xs=columnSamples(columnsFor(rows));
  const ys=Array.from({length:rows+1},(_,y)=>Math.round(y*shape.height/rows));
  function indices(xGrid,yGrid){
    const coarse=shape.make(xGrid.length-1,yGrid.length-1);
    const result=Array.from(coarse.index.array,id=>
      yGrid[Math.floor(id/xGrid.length)]*(shape.width+1)+xGrid[id%xGrid.length]);
    coarse.dispose();
    return result;
  }
  const source=indices(xs,ys);
  const sampled=surveyExtrema(geometry.attributes.position,source),full=shape.extrema;
  if(full.values.every((value,i)=>value===sampled.values[i]))return source;
  const requiredX=new Set(),requiredY=new Set();
  for(let i=0;i<6;i++){
    // Prefer an existing sample when several vertices attain the same bound.
    const id=full.values[i]===sampled.values[i]?source[sampled.offsets[i]]:geometry.index.array[full.offsets[i]];
    requiredX.add(id%(shape.width+1));
    requiredY.add(Math.floor(id/(shape.width+1)));
  }
  const rings=supportAxis(ys,requiredY);
  return indices(supportAxis(columnSamples(columnsFor(rings.length-1)),requiredX),rings);
}

export function bakePrimitiveGeometry(T,g){
  return primitiveSlices(T,g,false).next().value;
}

export function* primitiveSlices(T,g,incremental=true){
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
  // Checking a reference mesh and building the reduced mesh can occupy
  // different idle slices. The live path still performs both synchronously.
  if(incremental)yield;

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
