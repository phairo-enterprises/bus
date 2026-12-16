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
function surfaceMasks(first,origin,radii,paths,view,width,height,scaleX,scaleY){
  const [x,y,z,px,py,pz]=first,normal={x,y,z};
  const {eye,forward,right,up,fov}=view;
  const focal=height/(2*Math.tan(fov*Math.PI/360));
  const dot=(v,w)=>v.x*w.x+v.y*w.y+v.z*w.z;
  const offset={x:eye.x-origin.x,y:eye.y-origin.y,z:eye.z-origin.z};
  const ox=dot(offset,right),oy=dot(offset,up),oz=dot(offset,forward);
  const nx=dot(normal,right),ny=dot(normal,up),nz=dot(normal,forward);
  const k=(px-eye.x)*x+(py-eye.y)*y+(pz-eye.z)*z;
  // An optical ray (x,y,1) meets the face at depth k/(nx*x+ny*y+nz).
  // Multiplying the sphere equation by this denominator squared gives
  // a*x*x + 2*b*x + c = 0 for each radius on this scanline.
  const ax=ox*nx+k,ay=oy*nx,az=oz*nx;
  const widthPx=Math.round(width*scaleX),heightPx=Math.round(height*scaleY);
  const squared=radii.map(r=>r*r),quadratic=squared.map(r2=>ax*ax+ay*ay+az*az-r2*nx*nx);
  // Two conic intersections per radius, plus the outside span. Reuse the
  // integer endpoints and band numbers across all display scanlines.
  if(!widthPx)return;
  const roots=new Float64Array(2*radii.length+2);
  let count=0,lastCount=0,start=0;
  let spans=new Float64Array(2*roots.length),last=new Float64Array(spans.length);
  function boundary(x){
    const pixel=Math.ceil((width/2+x*focal)*scaleX-.5);
    if(!(pixel>0 && pixel<widthPx))return;
    let index=count;
    while(roots[index-1]>pixel)index--;
    if(roots[index-1]===pixel)return;
    for(let i=count;i>index;i--)roots[i]=roots[i-1];
    roots[index]=pixel;count++;
  }
  function close(row){
    let x=0;
    for(let i=0;i<lastCount;i++){
      const end=last[2*i],band=last[2*i+1];
      paths[band]?.rect(x/scaleX,start/scaleY,(end-x)/scaleX,(row-start)/scaleY);
      x=end;
    }
  }
  for(let row=0;row<heightPx;row++){
    const y=(height/2-(row+.5)/scaleY)/focal,d=ny*y+nz;
    const bx=ox*d,by=oy*d+k*y,bz=oz*d+k;
    count=1;
    const linear=ax*bx+ay*by+az*bz,constant=bx*bx+by*by+bz*bz;
    for(let i=0;i<squared.length;i++){
      const r2=squared[i],a=quadratic[i];
      const b=linear-r2*nx*d;
      const c=constant-r2*d*d;
      if(Math.abs(a)<1e-12){if(b)boundary(-c/(2*b));continue;}
      const disc=b*b-a*c;
      if(disc>0){const s=Math.sqrt(disc);boundary((-b-s)/a);boundary((-b+s)/a);}
    }
    roots[count]=widthPx;
    let identical=lastCount===count;
    for(let i=0;i<count;i++){
      const left=roots[i],end=roots[i+1];
      const x=((left+end)/(2*scaleX)-width/2)/focal,depth=k/(nx*x+d);
      const dx=ox+x*depth,dy=oy+y*depth,dz=oz+depth;
      const distance=dx*dx+dy*dy+dz*dz;
      let band=0;while(band<squared.length && distance>=squared[band])band++;
      spans[2*i]=end;spans[2*i+1]=band;
      if(identical && (last[2*i]!==end || last[2*i+1]!==band))identical=false;
    }
    if(identical)continue;
    close(row);start=row;lastCount=count;
    const previous=last;last=spans;spans=previous;
  }
  close(heightPx);
}

function sameInputs(previous,current){
  return previous && previous.length===current.length && current.every((v,i)=>Object.is(v,previous[i]));
}

export function createCanvasCenterSampler(T,origin,radius,core,view,w,h,sx,sy,history,profile){
  // A renderer owns one previous projection per observer. Never keep a
  // native path alive beyond its normal queue or picking lifetime.
  let previous,next;
  if(history && typeof WeakRef==='function' && typeof Path2D==='function'){
    const stamp=[Path2D,radius,core,w,h,sx,sy,view.fov,Boolean(profile)];
    for(const p of [origin,view.eye,view.forward,view.right,view.up])stamp.push(p.x,p.y,p.z);
    if(sameInputs(history.stamp,stamp))previous=history.planes;
    history.stamp=stamp;history.planes=next=new Map();
  }
  const planes=new Map(),tri=new T.Triangle(),point=new T.Vector3(),normal=new T.Vector3(),line=new T.Line3();
  // Invert the same display-pitch selector used by the other Canvas objects.
  // The cuts only depend on the lens and the physical observer for this frame.
  const radii=[],pitches=[centerRasterPitch(core,0)];
  let pitch=pitches[0];
  while(pitch!==1){
    let lo=0,hi=1;
    for(let i=0;i<20;i++){
      const mid=(lo+hi)/2;
      if(centerRasterPitch(core,mid,profile)>=pitch)lo=mid;else hi=mid;
    }
    radii.push(radius*(lo+hi)/2);
    pitch=centerRasterPitch(core,hi,profile);
    pitches.push(pitch);
  }
  const set=(v,p)=>v.set(p.wx,p.wy,p.wz);
  const band=d=>{let i=0;while(i<radii.length && d>=radii[i]**2)i++;return i;};
  function resolve(entry){
    const {pending,masks,first}=entry;
    if(!pending)return;
    // Publish after all rows succeed. A partial path must never be reused.
    const paths=pending.map(()=>new Path2D());
    surfaceMasks(first,origin,radii,paths,view,w,h,sx,sy);
    for(let i=0;i<paths.length;i++)if(paths[i])masks[i].clip=paths[i];
    entry.pending=null;
  }
  function classify(f,defer){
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
    if(outer===inner+1 && Math.max(a.distanceToSquared(b),a.distanceToSquared(c),b.distanceToSquared(c))<radius*radius*.0025){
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
    let entry=planes.get(key);
    if(!entry){
      // Rounding identifies coplanar siblings inside one frame only.
      // The first triangle can change between frames, even for the same key.
      const first=[normal.x,normal.y,normal.z,a.x,a.y,a.z];
      let prior=previous?.get(key),masks;
      if(prior && sameInputs(prior.first,first))masks=prior.paths.deref();
      if(!masks){
        masks=pitches.map(pitch=>({pitch,clip:null}));
        if(next)prior={first,paths:new WeakRef(masks)};
      }
      if(next)next.set(key,prior);
      entry={first,masks,pending:null};
      planes.set(key,entry);
    }
    // Adjacent triangles may use disjoint bands on the same plane. Keep
    // the first face's exact conic and union the requested bands before paint.
    const {masks}=entry,limit=defer?outer+1:masks.length;
    for(let i=defer?inner:0;i<limit;i++){
      if(masks[i].clip)continue;
      entry.pending??=[];
      entry.pending[i]=true;
    }
    if(!defer)resolve(entry);
    f.surfaceBands=masks.slice(inner,outer+1);
    f.surfacePlane=masks;
  }
  const sample=f=>classify(f,false);
  sample.defer=f=>classify(f,true);
  sample.resolve=()=>{for(const entry of planes.values())resolve(entry);};
  return sample;
}
