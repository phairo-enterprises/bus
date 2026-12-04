import {centerRasterPitch} from './plate-display.js';

// Every destination pixel centre still selects the same integer source
// texel if the two grids drift by less than half a cell over the viewport.
export function sameNearestGrid(sx,sy,outX,outY,width,height){
  return Math.abs(sx-outX)*width<.5 && Math.abs(sy-outY)*height<.5;
}

// Straight-alpha ImageData must be averaged in premultiplied space; invisible
// source RGB must not tint the four low-resolution cells around a small sphere.
export function integrateBillboardCells(high,integrated,samples){
  const {width,height,data}=integrated,stride=width*samples;
  for(let row=0;row<height;row++)for(let col=0;col<width;col++){
    let r=0,g=0,b=0,alpha=0;
    for(let j=0;j<samples;j++){
      let i=((row*samples+j)*stride+col*samples)*4;
      for(let k=0;k<samples;k++,i+=4){
        const a=high[i+3];alpha+=a;r+=high[i]*a;g+=high[i+1]*a;b+=high[i+2]*a;
      }
    }
    if(!alpha)continue;
    const at=(row*width+col)*4;
    data[at]=r/alpha;data[at+1]=g/alpha;data[at+2]=b/alpha;
    data[at+3]=alpha/(samples*samples);
  }
}

// The projected intersection of a plane and a sphere is a conic. Intersect
// one display scanline at a time to partition it without antialiasing a new
// seam between translucent draws. Visible triangles keep their own masks.
function surfaceMasks(normal,point,origin,radii,pitches,view,width,height,scaleX,scaleY){
  const {eye,forward,right,up,fov}=view;
  const focal=height/(2*Math.tan(fov*Math.PI/360));
  const dot=(v,w)=>v.x*w.x+v.y*w.y+v.z*w.z;
  const offset={x:eye.x-origin.x,y:eye.y-origin.y,z:eye.z-origin.z};
  const ox=dot(offset,right),oy=dot(offset,up),oz=dot(offset,forward);
  const nx=dot(normal,right),ny=dot(normal,up),nz=dot(normal,forward);
  const k=(point.x-eye.x)*normal.x+(point.y-eye.y)*normal.y+(point.z-eye.z)*normal.z;
  // An optical ray (x,y,1) meets the face at depth k/(nx*x+ny*y+nz).
  // Multiplying the sphere equation by this denominator squared gives
  // a*x*x + 2*b*x + c = 0 for each radius on this scanline.
  const ax=ox*nx+k,ay=oy*nx,az=oz*nx;
  const widthPx=Math.round(width*scaleX),heightPx=Math.round(height*scaleY);
  const bands=pitches.map(pitch=>({pitch,clip:new Path2D()}));
  const roots=[],last=[];
  function boundary(x){
    const pixel=Math.ceil((width/2+x*focal)*scaleX-.5);
    if(pixel>0 && pixel<widthPx)roots.push(pixel);
  }
  function close(row){
    for(const span of last)
      bands[span.band].clip.rect(span.x/scaleX,span.start/scaleY,(span.end-span.x)/scaleX,(row-span.start)/scaleY);
    last.length=0;
  }
  for(let row=0;row<heightPx;row++){
    const y=(height/2-(row+.5)/scaleY)/focal,d=ny*y+nz;
    const bx=ox*d,by=oy*d+k*y,bz=oz*d+k;
    roots.length=0;roots.push(0,widthPx);
    for(const radius of radii){
      const r2=radius*radius;
      const a=ax*ax+ay*ay+az*az-r2*nx*nx;
      const b=ax*bx+ay*by+az*bz-r2*nx*d;
      const c=bx*bx+by*by+bz*bz-r2*d*d;
      if(Math.abs(a)<1e-12){if(b)boundary(-c/(2*b));continue;}
      const disc=b*b-a*c;
      if(disc>0){const s=Math.sqrt(disc);boundary((-b-s)/a);boundary((-b+s)/a);}
    }
    roots.sort((a,b)=>a-b);
    const spans=[];
    for(let i=1;i<roots.length;i++){
      const left=roots[i-1],end=roots[i];if(end===left)continue;
      const x=((left+end)/(2*scaleX)-width/2)/focal,depth=k/(nx*x+d);
      const dx=ox+x*depth,dy=oy+y*depth,dz=oz+depth;
      const distance=dx*dx+dy*dy+dz*dz;
      let band=0;while(band<radii.length && distance>=radii[band]**2)band++;
      spans.push({x:left,end,band,start:row});
    }
    if(last.length===spans.length && last.every((s,i)=>s.x===spans[i].x && s.end===spans[i].end && s.band===spans[i].band))continue;
    close(row);last.push(...spans);
  }
  close(heightPx);
  return bands;
}

export function createCanvasCenterSampler(T,origin,radius,core,view,w,h,sx,sy){
  const planes=new Map(),tri=new T.Triangle(),point=new T.Vector3(),normal=new T.Vector3(),line=new T.Line3();
  // Invert the same display-pitch selector used by the other Canvas objects.
  // The cuts only depend on the lens and the physical observer for this frame.
  const radii=[],pitches=[centerRasterPitch(core,0)];
  let pitch=pitches[0];
  while(pitch!==1){
    let lo=0,hi=1;
    for(let i=0;i<20;i++){
      const mid=(lo+hi)/2;
      if(centerRasterPitch(core,mid)>=pitch)lo=mid;else hi=mid;
    }
    radii.push(radius*(lo+hi)/2);
    pitch=centerRasterPitch(core,hi);
    pitches.push(pitch);
  }
  const set=(v,p)=>v.set(p.wx,p.wy,p.wz);
  const band=d=>{let i=0;while(i<radii.length && d>=radii[i]**2)i++;return i;};
  return f=>{
    if(!f.p || !Number.isFinite(f.p.wx) || !radii.length)return;
    const a=set(tri.a,f.p),b=set(tri.b,f.q),c=set(tri.c,f.r??f.q);
    const max=Math.max(a.distanceToSquared(origin),b.distanceToSquared(origin),c.distanceToSquared(origin));
    const outer=band(max);if(!outer){f.surfacePitch=pitches[0];return;}
    if(f.r)tri.closestPointToPoint(origin,point);
    else line.set(a,b).closestPointToPoint(origin,true,point);
    const inner=band(point.distanceToSquared(origin));
    if(outer===inner){f.surfacePitch=pitches[inner];return;}
    // Tiny cuts along a curved mesh can use one local sample. A slab
    // crossing the whole taper needs separate pitches within its triangle.
    const crossesTransition=point.distanceToSquared(origin)<=(.75*radius)**2 && max>=radius**2;
    if(!crossesTransition && Math.max(a.distanceToSquared(b),a.distanceToSquared(c),b.distanceToSquared(c))<radius*radius){
      if(f.r)tri.getMidpoint(point);else line.getCenter(point);
      f.surfacePitch=pitches[band(point.distanceToSquared(origin))];return;
    }
    if(f.r)tri.getNormal(normal);
    else{
      // Use the plane through this wire facing the camera. Every point
      // of the segment lies in it, including clipped endpoints.
      line.delta(normal).normalize();
      point.copy(view.eye).sub(a);point.addScaledVector(normal,-point.dot(normal));
      normal.copy(point).normalize();
    }
    if(!normal.lengthSq())return;
    if((Math.abs(normal.x)>.5?normal.x:Math.abs(normal.y)>.5?normal.y:normal.z)<0)normal.negate();
    const key=[normal.x.toFixed(7),normal.y.toFixed(7),normal.z.toFixed(7),a.dot(normal).toFixed(3)].join('/');
    let masks=planes.get(key);
    if(!masks){
      masks=surfaceMasks(normal,a,origin,radii,pitches,view,w,h,sx,sy);
      planes.set(key,masks);
    }
    f.surfaceBands=masks.slice(inner,outer+1);
    f.surfacePlane=masks;
  };
}
