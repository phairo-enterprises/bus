// Static starting blocks and walk sheets are single, widely spread meshes.
// Keep their original faces and indices. A seat ends at startingEnds[i] and
// a walk sheet contains the two measured triangles of one support.
export function indexSurveyGroups(T,item){
  const {object,worldPose,surveyProjection}=item;
  const {geometry,material,userData}=object,ends=userData.startingEnds;
  if(worldPose || item.jungleLayer!=='ground' || !userData.staticGround ||
     (!ends && !userData.surveyWalkGlass) || !object.isMesh || object.isInstancedMesh ||
     object.previewRange || object.environmentLod || object.workshopLod ||
     !material.transparent || material.depthWrite || geometry.attributes.uv ||
     geometry.attributes.position.usage!==T.StaticDrawUsage)return;
  const {points,indices}=surveyProjection??item;
  const count=ends?ends.length:indices.length/6;
  if(!count || !Number.isInteger(count) || count>indices.length/3)return;
  const bounds=new Float64Array(count*7);
  let i=0;
  for(let g=0;g<count;g++){
    const stop=ends?3*ends[g]:6*(g+1);
    if(!Number.isInteger(stop) || stop%3 || stop<=i || stop>indices.length)return;
    let x=Infinity,y=Infinity,z=Infinity,X=-Infinity,Y=-Infinity,Z=-Infinity;
    for(;i<stop;i++){
      const p=points[indices[i]];
      if(!p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z))return;
      x=Math.min(x,p.x);X=Math.max(X,p.x);
      y=Math.min(y,p.y);Y=Math.max(Y,p.y);
      z=Math.min(z,p.z);Z=Math.max(Z,p.z);
    }
    const k=g*7;
    bounds[k]=x;bounds[k+1]=X;bounds[k+2]=y;bounds[k+3]=Y;
    bounds[k+4]=z;bounds[k+5]=Z;bounds[k+6]=stop;
  }
  if(i!==indices.length)return;
  return {points,indices,geometry,material,indexVersion:geometry.index?.version,positionVersion:geometry.attributes.position.version,
    bounds,ranges:new Uint32Array(count*2),count:0};
}

// Bound each operation of projectAt in source order. Independent minima
// and maxima of depth and screen coordinates can retain a straddling group,
// but cannot reject a triangle accepted by visiblePrimitive. Ties stay in.
function outside(b,k,m,w,h,near){
  const x=b[k],X=b[k+1],y=b[k+2],Y=b[k+3],z=b[k+4],Z=b[k+5];
  const hi=m[3]*(m[3]<0?x:X)+m[7]*(m[7]<0?y:Y)+m[11]*(m[11]<0?z:Z)+m[15];
  if(hi<near)return true;
  const right=(hi+m[0]*(m[0]<0?x:X)+m[4]*(m[4]<0?y:Y)+m[8]*(m[8]<0?z:Z)+m[12])*w/2;
  if(right<0)return true;
  const bottom=(hi-m[1]*(m[1]<0?X:x)-m[5]*(m[5]<0?Y:y)-m[9]*(m[9]<0?Z:z)-m[13])*h/2;
  if(bottom<0)return true;
  const lo=m[3]*(m[3]<0?X:x)+m[7]*(m[7]<0?Y:y)+m[11]*(m[11]<0?Z:z)+m[15];
  const left=(lo+m[0]*(m[0]<0?X:x)+m[4]*(m[4]<0?Y:y)+m[8]*(m[8]<0?Z:z)+m[12])*w/2;
  if(left>w*hi)return true;
  const top=(lo-m[1]*(m[1]<0?x:X)-m[5]*(m[5]<0?y:Y)-m[9]*(m[9]<0?z:Z)-m[13])*h/2;
  return top>h*hi;
}

export function selectSurveyGroups(item,points,indices,m,w,h,near){
  const {surveyGroups:g,object}=item;
  if(!g || g.points!==points || g.indices!==indices || g.geometry!==object.geometry ||
     object.previewRange || g.indexVersion!==g.geometry.index?.version ||
     g.positionVersion!==g.geometry.attributes.position.version ||
     g.material!==object.material || !g.material.transparent || g.material.depthWrite)return;
  const {bounds,ranges}=g;
  let count=0,first=0;
  for(let k=0;k<bounds.length;k+=7){
    const end=bounds[k+6];
    if(!outside(bounds,k,m,w,h,near)){
      if(count && ranges[count-1]===first)ranges[count-1]=end;
      else{ranges[count++]=first;ranges[count++]=end;}
    }
    first=end;
  }
  if(count===2 && !ranges[0] && ranges[1]===indices.length)return;
  g.count=count;
  return g;
}
