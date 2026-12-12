// Horizontal, clipped-corner profiles. A separate vertex set per face keeps
// the reflections on the bevels sharp in WebGL and the software renderer.
// Each row gives height, half spans, corner cuts, then paint on the band
// running down to the next row. Reuse a profile for all matching fixtures.
export function enamelGeometry(T,rows,top,bottom){
  const positions=[],colors=[],indices=[],color=new T.Color();
  function face(points,paint,light=1){
    const index=positions.length/3;
    color.setHex(paint).multiplyScalar(light);
    for(const point of points){
      positions.push(...point);
      colors.push(color.r,color.g,color.b);
    }
    for(let j=2;j<points.length;j++)indices.push(index,index+j-1,index+j);
  }
  function rim([y,w,d,x,z]){
    if(!x && !z)return [[-w,y,-d],[-w,y,d],[w,y,d],[w,y,-d]];
    return [[-w,y,z-d],[-w,y,d-z],[x-w,y,d],[w-x,y,d],
      [w,y,d-z],[w,y,z-d],[w-x,y,-d],[x-w,y,-d]];
  }
  let high=rim(rows[0]);
  face(high,top);
  for(let i=1;i<rows.length;i++){
    const low=rim(rows[i]),paint=rows[i-1][5];
    for(let j=0;j<high.length;j++){
      const k=(j+1)%high.length;
      face([high[j],low[j],low[k],high[k]],paint,high.length===8 && j%2?.86:1);
    }
    high=low;
  }
  face(high.reverse(),bottom);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
