// Intersect one cardinal cube face with the optical view in homogeneous
// coordinates. Interpolating planar face UVs while clipping includes screen
// corners inside the face and faces that cross the optical camera plane.
export function sphereFaceWindow(T,directions,matrix,fullSize,limit){
  let polygon=directions.map((d,i)=>{
    const p=new T.Vector4(d.x,d.y,d.z,0).applyMatrix4(matrix);
    return {p,u:i===1 || i===2?1:0,v:i>=2?1:0};
  });
  for(const [axis,sign] of [['x',1],['x',-1],['y',1],['y',-1]]){
    if(!polygon.length)return null;
    const clipped=[];
    let first=polygon.at(-1),a=first.p.w+sign*first.p[axis];
    for(const last of polygon){
      const b=last.p.w+sign*last.p[axis];
      if((a<0)!==(b<0)){
        const t=a/(a-b);
        clipped.push({p:first.p.clone().lerp(last.p,t),u:first.u+(last.u-first.u)*t,v:first.v+(last.v-first.v)*t});
      }
      if(b>=0)clipped.push(last);
      first=last;a=b;
    }
    polygon=clipped;
  }
  if(!polygon.length)return null;
  const us=polygon.map(p=>p.u*fullSize),vs=polygon.map(p=>p.v*fullSize);
  // One texel outside the window supplies both taps of the bilinear lookup.
  const left=Math.max(0,Math.floor(Math.min(...us))-1),right=Math.min(fullSize,Math.ceil(Math.max(...us))+1);
  const bottom=Math.max(0,Math.floor(Math.min(...vs))-1),top=Math.min(fullSize,Math.ceil(Math.max(...vs))+1);
  const width=right-left,height=top-bottom;
  if(width<=0 || height<=0)return null;
  return {left,bottom,width,height,textureWidth:Math.min(limit,width),textureHeight:Math.min(limit,height)};
}
