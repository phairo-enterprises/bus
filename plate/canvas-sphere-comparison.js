import {canvasCubeAxes} from './canvas-panorama.js';

// Capture the visible texels of the ordinary six cardinal faces. Canvas draws
// sprites, floor masks and painted labels in optical screen coordinates. Read
// their native source at each face texel's projected center to preserve those
// rules. Only texels reached by this eye need storage for this comparison.
export function createCanvasSphereComparison(T){
  const faces=canvasCubeAxes.map(([axis,up])=>{
    const forward=new T.Vector3(...axis),vertical=new T.Vector3(...up);
    return {forward,vertical,right:new T.Vector3().crossVectors(forward,vertical)};
  });
  const ray=new T.Vector3(),eyeRotation=new T.Quaternion(),inverse=new T.Quaternion();
  const lastRotation=new T.Quaternion(),lastProjection=new T.Matrix4();
  let atlas=null,width=0,height=0,captures=0,ready=false;
  function prepare(camera,w,h){
    const p=camera.projectionMatrix.elements;
    camera.getWorldQuaternion(eyeRotation);
    if(atlas && width===w && height===h && eyeRotation.equals(lastRotation) &&
      lastProjection.equals(camera.projectionMatrix))return;
    inverse.copy(eyeRotation).invert();
    // One texel at the face axis covers one optical pixel. Sparse tiles let
    // a 4K or narrow lens exceed a 2048 face without allocating its exterior.
    const size=Math.max(1,Math.ceil(Math.max(w*Math.abs(p[0]),h*Math.abs(p[5]))));
    const tileSide=32,tilesPerSide=Math.ceil(size/tileSide);
    const tiles=faces.map(()=>[]),sourceOffsets=new Uint32Array(w*h),lookup=new Uint32Array(w*h);
    let count=0;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      ray.set(((2*x+1)/w-1+p[8])/p[0],(1-(2*y+1)/h+p[9])/p[5],-1).applyQuaternion(eyeRotation);
      const ax=Math.abs(ray.x),ay=Math.abs(ray.y),az=Math.abs(ray.z);
      const index=ax>=ay && ax>=az?(ray.x>0?0:1):ay>=az?(ray.y>0?2:3):(ray.z>0?4:5);
      const {forward,right,vertical}=faces[index],depth=ray.dot(forward);
      const u=Math.min(size-1,Math.max(0,Math.floor((1+ray.dot(right)/depth)*size/2)));
      const v=Math.min(size-1,Math.max(0,Math.floor((1-ray.dot(vertical)/depth)*size/2)));
      const tileIndex=(v>>>5)*tilesPerSide+(u>>>5);
      const tile=tiles[index][tileIndex]??=new Uint32Array(tileSide*tileSide);
      const local=(v%tileSide)*tileSide+u%tileSide;
      if(tile[local]===0){
        ray.copy(forward).addScaledVector(right,(2*u+1)/size-1)
          .addScaledVector(vertical,1-(2*v+1)/size).applyQuaternion(inverse);
        const sx=Math.floor(w*(1+p[0]*ray.x/-ray.z-p[8])/2);
        const sy=Math.floor(h*(1-p[5]*ray.y/-ray.z+p[9])/2);
        sourceOffsets[count]=Math.max(0,Math.min(h-1,sy))*w+Math.max(0,Math.min(w-1,sx));
        tile[local]=++count;
      }
      lookup[y*w+x]=tile[local]-1;
    }
    atlas={lookup,sourceOffsets:sourceOffsets.subarray(0,count),colors:new Uint32Array(count),size,faces:tiles.flatMap((face,index)=>face.length?[index]:[])};
    lastRotation.copy(eyeRotation);lastProjection.copy(camera.projectionMatrix);width=w;height=h;
  }
  function draw(source,destination,camera){
    ready=false;
    const {width:w,height:h}=source.canvas;
    if(!w || !h || !camera?.isPerspectiveCamera)return false;
    let pixels;
    try{pixels=source.getImageData(0,0,w,h);}
    catch(error){if(error.name==='SecurityError')return false;throw error;}
    prepare(camera,w,h);
    const input=new Uint32Array(pixels.data.buffer,pixels.data.byteOffset,w*h);
    const {colors,sourceOffsets,lookup}=atlas;
    for(let i=0;i<colors.length;i++)colors[i]=input[sourceOffsets[i]];
    for(let i=0;i<lookup.length;i++)input[i]=colors[lookup[i]];
    destination.putImageData(pixels,0,0);captures++;ready=true;return true;
  }
  return {draw,clear(){atlas=null;ready=false;},allocations(visit){
    if(!atlas)return;
    for(const data of [atlas.colors,atlas.lookup,atlas.sourceOffsets])visit.buffer('comparisons',data);
  },inspect:()=>({ready,captures,faces:atlas?.faces??[],faceSize:atlas?.size??0})};
}
