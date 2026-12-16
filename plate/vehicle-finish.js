import {arcadeColors as ink} from './arcade-palette.js';
import {distanceGlass} from './plate-materials.js';

// Draw with the courtyard's actual register. No channel multiplication,
// continuous shading, or generated paint is allowed on a vehicle face.
const legal=new Set(Object.values(ink));
export function vehicleSurface(T,own){
  const vertices=[],colors=[],indices=[],corners=new Map();
  const a=new T.Vector3(),b=new T.Vector3();
  function face(points,color,normal){
    if(!legal.has(color))throw new Error('Unregistered vehicle ink');
    const ids=points.map(([x,y,z])=>{
      const key=[x,y,z,color].join('/');
      if(!corners.has(key)){
        corners.set(key,vertices.length/3);
        vertices.push(x,y,z);
        colors.push((color>>16)/255,((color>>8)&255)/255,(color&255)/255);
      }
      return corners.get(key);
    });
    for(let i=2;i<ids.length;i++){
      a.fromArray(points[i-1]);b.fromArray(points[i]);
      const [x,y,z]=points[0];
      a.x-=x;a.y-=y;a.z-=z;b.x-=x;b.y-=y;b.z-=z;
      a.cross(b);
      const sign=a.x*normal[0]+a.y*normal[1]+a.z*normal[2];
      if(!sign)throw new Error('Degenerate vehicle face');
      if(sign>0)indices.push(ids[0],ids[i-1],ids[i]);
      else indices.push(ids[0],ids[i],ids[i-1]);
    }
  }
  function finish(){
    const g=own(new T.BufferGeometry());
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    // Unlit enamel needs only position and ink. MAX computes eye-facing
    // tests from projected edges, so these buffers need no shading normals.
    g.setIndex(indices);g.computeBoundingBox();
    return g;
  }
  return {face,finish};
}

// Coverage instead of source-over blending. Both mouths of a window consult
// the same 4x4 raster. Open cells keep the original world sample unchanged.
// The other cells write one named ink with full alpha, even over another ride.
function rank(x,y){return 2*x+3*y-4*x*y;}
export function glassCell(x,y,opacity){
  return 4*rank(x&1,y&1)+rank((x>>1)&1,(y>>1)&1)+.5<16*opacity;
}
function glassProgram(shader){
  shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',`
    #include <alphatest_fragment>
    vec2 pixel=floor(gl_FragCoord.xy);
    vec2 lo=mod(pixel,2.);
    vec2 hi=mod(floor(pixel*.5),2.);
    float rank=4.*(2.*lo.x+3.*lo.y-4.*lo.x*lo.y)+2.*hi.x+3.*hi.y-4.*hi.x*hi.y;
    if(rank+.5>=opacity*16.)discard;
    diffuseColor.a=1.;
  `);
}
export function vehicleFinish(T,own){
  const base=own(new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,
    fog:false,blending:T.NoBlending}));
  const glass=distanceGlass(base,.52,own);
  for(const pane of glass.slice(0,-1)){
    pane.onBeforeCompile=glassProgram;
    pane.customProgramCacheKey=()=>'comma-window-coverage';
    pane.userData.vehicleGlass=true;
  }
  return {base,glass};
}

// The existing small dock resolves reciprocal depth at pixel centres. Reuse
// that same test on clipped vehicle faces in the full Canvas view. A handle,
// hub or glass opening can cross the average depth of a much larger facet.
export function resolveDepthFace(f,buffer,owner){
  const {p,q,r}=f,{left,top,w,h,sx,sy,depths,data,owners}=buffer;
  const x0=Math.max(left,Math.ceil(Math.min(p.x,q.x,r.x)*sx-.5));
  const x1=Math.min(left+w-1,Math.max(p.x,q.x,r.x)*sx-.5);
  const y0=Math.max(top,Math.ceil(Math.min(p.y,q.y,r.y)*sy-.5));
  const y1=Math.min(top+h-1,Math.max(p.y,q.y,r.y)*sy-.5);
  if(x1<x0 || y1<y0)return;
  const ax=(q.x-p.x)*sx,ay=(q.y-p.y)*sy,bx=(r.x-p.x)*sx,by=(r.y-p.y)*sy,det=ax*by-ay*bx;
  if(!det)return;
  const d=1/p.d,da=1/q.d-d,db=1/r.d-d;
  const color=data && parseInt(f.color.slice(1),16);
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const dx=x+.5-p.x*sx,dy=y+.5-p.y*sy,u=(dx*by-dy*bx)/det,v=(dy*ax-dx*ay)/det;
    if(u<0 || v<0 || u+v>1)continue;
    const index=x-left+(y-top)*w,depth=d+u*da+v*db;
    if(depth<depths[index] || f.vehicleGlass && !glassCell(x,buffer.height-y-1,f.opacity))continue;
    depths[index]=depth;
    if(owners)owners[index]=owner;
    if(data){
      const i=index*4;
      data[i]=color>>16;data[i+1]=(color>>8)&255;data[i+2]=color&255;data[i+3]=255;
    }
  }
}

// Keep each visible face in its own slot in MAX's paint queue, retaining
// world masks, depth order against people and the centre field's chosen grid.
// A shared tile bounds temporary storage even when a pane fills the screen.
export function createVehicleRaster(){
  const size=192;
  let buffer;
  function resolve(queue,first,width,height,sx,sy){
    if(queue.length===first)return;
    const endX=Math.ceil(width*sx),endY=Math.ceil(height*sy);
    let x0=endX,y0=endY,x1=0,y1=0;
    for(let i=first;i<queue.length;i++){
      const {p,q,r}=queue[i];
      x0=Math.min(x0,p.x*sx,q.x*sx,r.x*sx);x1=Math.max(x1,p.x*sx,q.x*sx,r.x*sx);
      y0=Math.min(y0,p.y*sy,q.y*sy,r.y*sy);y1=Math.max(y1,p.y*sy,q.y*sy,r.y*sy);
    }
    x0=Math.max(0,Math.floor(x0));x1=Math.min(endX,Math.ceil(x1));
    y0=Math.max(0,Math.floor(y0));y1=Math.min(endY,Math.ceil(y1));
    buffer??={depths:new Float32Array(size*size),owners:new Uint16Array(size*size)};
    const {owners,depths}=buffer;
    for(let top=y0;top<y1;top+=size)for(let left=x0;left<x1;left+=size){
      const w=Math.min(size,x1-left),h=Math.min(size,y1-top);
      Object.assign(buffer,{left,top,w,h,sx,sy,height:endY});
      owners.fill(0,0,w*h);depths.fill(0,0,w*h);
      for(let i=first;i<queue.length;i++)resolveDepthFace(queue[i],buffer,i-first+1);
      for(let y=0;y<h;y++)for(let x=0;x<w;){
        const index=x+y*w,owner=owners[index];
        if(!owner){x++;continue;}
        const f=queue[first+owner-1],start=x++;
        while(x<w && owners[x+y*w]===owner)x++;
        const path=f.vehicleRuns??=new Path2D();
        path.rect((left+start)/sx,(top+y)/sy,(x-start)/sx,1/sy);
      }
    }
    let kept=first;
    for(let i=first;i<queue.length;i++)if(queue[i].vehicleRuns)queue[kept++]=queue[i];
    queue.length=kept;
  }
  return {resolve,allocations(visit){if(buffer)for(const a of [buffer.depths,buffer.owners])visit.buffer('surfaces',a);}};
}

// A receding survey deck can have an earlier mean depth than the focused
// car above it. Compare the whole face against the deck's inverse-depth
// plane. Change only the local paint key and never cross another actor,
// wall or unrecognised surface. Projected vertices keep their actual depth.
export function positionSeat(queue,first){
  if(queue.length===first)return;
  let far=0;
  for(let i=first;i<queue.length;i++)far=Math.max(far,queue[i].d);
  const decks=[],others=[];
  for(let i=0;i<first;i++){
    const f=queue[i],data=f.item?.object?.userData;
    if(f.d>far)continue;
    const {p,q,r}=f;
    if(!p || !q || !r || !data?.staticGround || !data.surveySurface || f.masks || f.clip || f.tile){
      others.push(f);continue;
    }
    const ax=q.x-p.x,ay=q.y-p.y,bx=r.x-p.x,by=r.y-p.y,det=ax*by-ay*bx;
    if(!det)continue;
    const d=1/p.d,da=1/q.d-d,db=1/r.d-d;
    const dx=(da*by-db*ay)/det,dy=(db*ax-da*bx)/det;
    const before=v=>1/v.d>d+(v.x-p.x)*dx+(v.y-p.y)*dy;
    const left=Math.min(p.x,q.x,r.x),right=Math.max(p.x,q.x,r.x);
    const top=Math.min(p.y,q.y,r.y),bottom=Math.max(p.y,q.y,r.y);
    decks.push({f,before,left,right,top,bottom});
  }
  for(let i=first;i<queue.length;i++){
    const face=queue[i],{p,q,r}=face;
    const left=Math.min(p.x,q.x,r.x),right=Math.max(p.x,q.x,r.x);
    const top=Math.min(p.y,q.y,r.y),bottom=Math.max(p.y,q.y,r.y);
    let key=face.d,stop=0;
    for(const b of decks){
      if(b.f.d>=face.d || b.left>=right || b.right<=left || b.top>=bottom || b.bottom<=top)continue;
      if(b.before(p) && b.before(q) && b.before(r))key=Math.min(key,b.f.d);
      else stop=Math.max(stop,b.f.d);
    }
    if(key<face.d && key>stop && !others.some(other=>other.d>=key && other.d<face.d))face.d=key;
  }
}
