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

// One indexed mesh per supporting floor. The caps follow the original
// footprints. Separate side vertices keep the raised profile readable at
// a grazing angle without textures, outline passes or extra light sources.
export function raisedMarkers(T){
  const positions=[],colors=[],indices=[],ink=new T.Color();
  function face(points,shade,faces){
    const base=positions.length/3;
    for(const [x,y,z] of points){
      positions.push(x,y,z);
      colors.push(ink.r*shade,ink.g*shade,ink.b*shade);
    }
    for(const i of faces)indices.push(base+i);
  }
  const quad=[0,1,2,0,2,3];
  function cast(color,outline,rise,cap){
    ink.setHex(color);
    const base=outline.map(([x,z])=>[x,0,z]),top=outline.map(([x,z])=>[x,rise,z]);
    face(top,1,cap);
    face(base,.48,cap.slice().reverse());
    for(let i=0;i<base.length;i++){
      const j=(i+1)%base.length;
      face([top[i],base[i],base[j],top[j]],i%2?.58:.75,quad);
    }
  }
  function bar(color,x,z,w,d,height){
    const l=x-w/2,r=x+w/2,a=z-d/2,b=z+d/2;
    cast(color,[[l,a],[l,b],[r,b],[r,a]],height,quad);
  }
  function arrow(color){
    cast(color,[[-12,-6],[-12,0],[0,10],[12,0],[12,-6],[0,4]],3,
      [0,1,2,0,2,5,5,2,3,5,3,4]);
  }
  function build(){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }
  return {bar,arrow,build};
}
