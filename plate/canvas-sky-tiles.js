import {canvasCubeAxes,textureTriangle,visiblePrimitive} from './canvas-panorama.js';
import {createTileField,SKY_DIVISIONS} from './sky-tiles.js';
import {NEAR_FIELD_LAYER} from './near-field-pass.js';

// Leave room for the same subpixel overlap at a cube edge as between the
// triangles inside a face. Only the display image has a border. Preserve
// the captured rays, depth grid and alpha, including empty sky.
const border=2;
function extendEdges(image){
  const width=image.width,end=width-border;
  const rgba=new Uint32Array(image.data.buffer,image.data.byteOffset,width*width);
  for(let row=border*width;row<end*width;row+=width){
    rgba.fill(rgba[row+border],row,row+border);
    rgba.fill(rgba[row+end-1],row+end,row+width);
  }
  for(let i=0;i<border;i++){
    rgba.copyWithin(i*width,border*width,(border+1)*width);
    rgba.copyWithin((end+i)*width,(end-1)*width,end*width);
  }
}

// A single reusable depth buffer is enough. Store the six completed color
// faces only. Use perspective-correct reciprocal depth so a long ramp cannot
// paint over a closer edge just because its centroid is farther away.
function raster(a,b,c,side,z,rgba,ink,opacity){
  const x0=Math.max(0,Math.ceil(Math.min(a.x,b.x,c.x)-.5));
  const y0=Math.max(0,Math.ceil(Math.min(a.y,b.y,c.y)-.5));
  const x1=Math.min(side-1,Math.floor(Math.max(a.x,b.x,c.x)-.5));
  const y1=Math.min(side-1,Math.floor(Math.max(a.y,b.y,c.y)-.5));
  if(x1<x0 || y1<y0)return;
  const bx=b.x-a.x,by=b.y-a.y,cx=c.x-a.x,cy=c.y-a.y,area=bx*cy-by*cx;
  if(Math.abs(area)<1e-8)return;
  const ux=cy/area,uy=-cx/area,vx=-by/area,vy=bx/area;
  const base=1/a.d,du=1/b.d-base,dv=1/c.d-base;
  const px=x0+.5-a.x,dx=ux*du+vx*dv;
  for(let y=y0;y<=y1;y++){
    const py=y+.5-a.y;
    const u=ux*px+uy*py,v=vx*px+vy*py;
    // Solve the three edge inequalities once per scanline. A long thin
    // rail can otherwise test a whole screen for just a handful of pixels.
    let lo=0,hi=x1-x0;
    if(ux>0)lo=Math.max(lo,(-u-1e-6)/ux);
    else if(ux<0)hi=Math.min(hi,(-u-1e-6)/ux);
    else if(u<0)continue;
    if(vx>0)lo=Math.max(lo,(-v-1e-6)/vx);
    else if(vx<0)hi=Math.min(hi,(-v-1e-6)/vx);
    else if(v<0)continue;
    if(ux+vx>0)hi=Math.min(hi,(1.000001-u-v)/(ux+vx));
    else if(ux+vx<0)lo=Math.max(lo,(1.000001-u-v)/(ux+vx));
    else if(u+v>1.000001)continue;
    const first=Math.ceil(lo);
    let depth=base+u*du+v*dv+dx*first;
    let j=((y+border)*(side+2*border)+x0+first+border)*4;
    for(let i=y*side+x0+first,end=y*side+x0+Math.floor(hi);i<=end;i++,j+=4,depth+=dx){
      if(depth<=z[i])continue;
      if(opacity===1 || !rgba[j+3]){
        rgba[j]=ink[0];rgba[j+1]=ink[1];rgba[j+2]=ink[2];rgba[j+3]=255*opacity;
      }else for(let k=0;k<3;k++)rgba[j+k]+=opacity*(ink[k]-rgba[j+k]);
      z[i]=depth;
    }
  }
}

export function createCanvasSkyTiles(T,doc,stage,roots){
  return createTileField(T,stage,roots,NEAR_FIELD_LAYER,casts=>{
    const screen=new T.Object3D(),n=SKY_DIVISIONS,point=new T.Vector3();
    const faces=canvasCubeAxes.map(([axis,up])=>{
      const forward=new T.Vector3(...axis),vertical=new T.Vector3(...up);
      const right=new T.Vector3().crossVectors(forward,vertical),directions=[];
      for(let y=0;y<=n;y++)for(let x=0;x<=n;x++)directions.push(
        forward.clone().addScaledVector(right,2*x/n-1).addScaledVector(vertical,1-2*y/n).normalize());
      return {image:doc.createElement('canvas'),back:doc.createElement('canvas'),directions,forward,vertical,right,
        occupied:new Uint8Array(n*n),coverage:new Uint8Array(n*n)};
    });
    let depth,pixels;
    function* capture(eye,size,outer){
      const ink=[0,0,0],triangle=[{},{},{}];
      const width=size+2*border;
      let until=performance.now()+4;
      for(const [faceIndex,face] of faces.entries()){
        const {back:image,forward,right,vertical,coverage:occupied}=face;
        if(image.width!==width || image.height!==width)image.width=image.height=width;
        const ctx=image.getContext('2d');
        if(!pixels || pixels.width!==width){
          pixels=ctx.createImageData(width,width);depth=new Float32Array(size*size);
        }
        pixels.data.fill(0);depth.fill(0);occupied.fill(0);
        const near=outer*.25;
        for(const {family,faces:indices} of casts){
          const ids=indices[faceIndex],{positions,colors}=family;
          if(!ids.length)continue;
          const opacity=family.kind==='marks'?family.material.opacity:1;
          const paint=(a,b,c)=>raster(a,b,c,size,depth,pixels.data,ink,opacity);
          for(let k=0;k<ids.length;k+=3){
            if(!(k%384) && performance.now()>=until){yield;until=performance.now()+4;}
            const offset=ids[k]*3;
            for(let j=0;j<3;j++){
              const v=ids[k+j]*3,p=triangle[j];
              const x=positions[v]-eye.x,y=positions[v+1]-eye.y,z=positions[v+2]-eye.z;
              const d=forward.x*x+forward.y*y+forward.z*z;
              p.near=near;p.d=d;
              p.hx=(d+right.x*x+right.y*y+right.z*z)*.5*size;
              p.hy=(d-vertical.x*x-vertical.y*y-vertical.z*z)*.5*size;
              p.x=p.hx/d;p.y=p.hy/d;
            }
            ink[0]=colors[offset]*255;ink[1]=colors[offset+1]*255;ink[2]=colors[offset+2]*255;
            visiblePrimitive(triangle[0],triangle[1],triangle[2],size,size,paint);
          }
        }
        extendEdges(pixels);
        ctx.putImageData(pixels,0,0);
        // Keep whole occupied patches. A single thin railing counts.
        const step=size/n;
        for(let y=0;y<n;y++)for(let x=0;x<n;x++){
          const end=(x+1)*step;
          scan:for(let row=y*step;row<(y+1)*step;row++)for(let col=x*step;col<end;col++){
            if(depth[row*size+col]){occupied[y*n+x]=1;break scan;}
          }
        }
      }
      for(const face of faces){
        [face.image,face.back]=[face.back,face.image];
        [face.occupied,face.coverage]=[face.coverage,face.occupied];
      }
    }
    function draw(ctx,project,w,h){
      for(const {image,directions,occupied} of faces){
        const projected=[],step=(image.width-2*border)/n;
        const paint=(a,b,c)=>textureTriangle(ctx,image,a,b,c,true);
        function vertex(i){
          if(projected[i])return projected[i];
          const v=project(point.copy(screen.position).addScaledVector(directions[i],screen.scale.x));
          v.u=border+i%(n+1)*step;v.v=border+Math.floor(i/(n+1))*step;
          return projected[i]=v;
        }
        for(let y=0;y<n;y++)for(let x=0;x<n;x++){
          if(!occupied[y*n+x])continue;
          const i=y*(n+1)+x,j=i+n+1;
          const a=vertex(i),b=vertex(i+1),c=vertex(j+1),d=vertex(j);
          visiblePrimitive(a,b,c,w,h,paint);visiblePrimitive(a,c,d,w,h,paint);
        }
      }
    }
    return {screen,limit:512,affine:true,capture,draw,
      allocations(visit){
        for(const f of faces){visit.image('panoramas',f.image);visit.image('panoramas',f.back);}
        if(depth){visit.buffer('panoramas',depth);visit.buffer('panoramas',pixels.data);}
      },
      dispose(){
        for(const f of faces)f.back.width=f.back.height=f.image.width=f.image.height=0;
        depth=pixels=null;
      }};
  });
}
