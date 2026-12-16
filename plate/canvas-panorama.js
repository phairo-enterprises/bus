import {renderingResources} from './rendering-resources.js';
import {radialBand} from './plate-camera.js';
import {FAR_FACE_CAPACITY,FAR_RESOLUTIONS,fitFarBands,farFaceSizes,farPixelBudget,readFarResolution,shellFitsPixel} from './plate-display.js';
import {createPanoramaArchive,createStaticPanoramaArchive} from './panorama-archive.js?v=void-20261202-1';

// The Canvas renderer stores transparent cube faces. Both capture and display
// use the same right/up basis, including the two faces above and below a plate.
const baseSize=192, divisions=8;
const components=['x','y','z'];
export const canvasCubeAxes=[
  [[1,0,0],[0,1,0]],[[-1,0,0],[0,1,0]],[[0,1,0],[0,0,-1]],
  [[0,-1,0],[0,0,1]],[[0,0,1],[0,1,0]],[[0,0,-1],[0,1,0]]
];

export function screenPoint(hx,hy,d,near=1) {
  return {hx,hy,d,near,x:hx/d,y:hy/d};
}

// Clip at the near plane before dividing by depth. Plate edges can span two
// face cameras even when one or more original vertices are behind either lens.
function intersection(a,b) {
  const near=a.near??1, t=(near-a.d)/(b.d-a.d);
  const p=screenPoint(a.hx+(b.hx-a.hx)*t,a.hy+(b.hy-a.hy)*t,near,near);
  if(a.wx!==undefined){
    p.wx=a.wx+(b.wx-a.wx)*t;p.wy=a.wy+(b.wy-a.wy)*t;p.wz=a.wz+(b.wz-a.wz)*t;
  }
  if(a.u!==undefined){p.u=a.u+(b.u-a.u)*t;p.v=a.v+(b.v-a.v)*t;}
  return p;
}

function clipTriangle(a,b,c) {
  const vertices=[a,b,c], polygon=[];
  for(let i=0;i<3;i++) {
    const p=vertices[i], q=vertices[(i+1)%3];
    if(p.d>=p.near) polygon.push(p);
    if((p.d>=p.near)!==(q.d>=q.near)) polygon.push(intersection(p,q));
  }
  return polygon;
}

// Clip the world triangle or line before its optical near plane. Both
// positions and texture coordinates cross each boundary by the same fraction.
function sliceEdge(a,b,da,db){
  const t=da/(da-db),mix=(p,q)=>p+(q-p)*t;
  const p=a.d===undefined?{}:screenPoint(mix(a.hx,b.hx),mix(a.hy,b.hy),mix(a.d,b.d),a.near);
  p.wx=mix(a.wx,b.wx);p.wy=mix(a.wy,b.wy);p.wz=mix(a.wz,b.wz);
  if(a.u!==undefined){p.u=mix(a.u,b.u);p.v=mix(a.v,b.v);}
  return p;
}
function wallDistance(p,plane){
  const n=plane.normal;return n.x*p.wx+n.y*p.wy+n.z*p.wz+plane.constant;
}
// Split a crossing polygon in winding order. A line has no closing edge.
function splitAtPlane(poly,dist,line){
  const positive=[],negative=[];
  for(let i=0;i<poly.length;i++){
    const a=poly[i],da=dist[i],next=(i+1)%poly.length,db=dist[next];
    if(da>=0)positive.push(a);
    if(da<=0)negative.push(a);
    if(line && i===1)break;
    if((da>0 && db<0) || (da<0 && db>0)){
      const intersection=sliceEdge(a,poly[next],da,db);
      positive.push(intersection);negative.push(intersection);
    }
  }
  return {positive,negative};
}

// Emit surviving world-space triangles or lines before applying a display lens.
// Intersections retain world coordinates and any supplied texture coordinates.
export function visibleWorldPrimitive(a,b,c,emit){
  if(!a.volume){emit(a,b,c);return;}
  clipWorldPrimitive(a,b,c,a.eyeOcclusion?.blockers(a,b,c),emit);
}

// Clip only the positive half for an inverse shadow mask. The original
// textured triangle still reaches the painter unchanged. Store world and
// homogeneous coordinates only. Divide new vertices after all planes have
// clipped the polygon and keep original screen positions on unsplit edges.
function emitMaskedTriangle(p,q,r,width,height,blockers,emit){
  const stride=6,source=[0,stride,2*stride],left=[],right=[],dist=[],masks=[];
  const points=[p.wx,p.wy,p.wz,p.hx,p.hy,p.d,
    q.wx,q.wy,q.wz,q.hx,q.hy,q.d,
    r.wx,r.wy,r.wz,r.hx,r.hy,r.d];
  nextShadow: for(const shadow of blockers){
    // Paths copy coordinates immediately. Reuse the same scratch space for
    // every shadow, keeping just the current and next polygon indices.
    let polygon=source,count=3,used=3*stride;
    for(const plane of shadow){
      // Every surviving polygon still has at least three vertices. Keep
      // those distances local and store only the additional cuts in dist.
      const n=plane.normal,nx=n.x,ny=n.y,nz=n.z,offset=plane.constant;
      const a=polygon[0],b=polygon[1],c=polygon[2];
      const da=nx*points[a]+ny*points[a+1]+nz*points[a+2]+offset;
      const db=nx*points[b]+ny*points[b+1]+nz*points[b+2]+offset;
      const dc=nx*points[c]+ny*points[c+1]+nz*points[c+2]+offset;
      let front=!(da<=0 && db<=0 && dc<=0),outside=da<0 || db<0 || dc<0;
      for(let i=3;i<count;i++){
        const k=polygon[i],d=nx*points[k]+ny*points[k+1]+nz*points[k+2]+offset;
        dist[i-3]=d;
        if(!(d<=0))front=true;
        if(d<0)outside=true;
      }
      // Preserve the distinction between grazing and crossing.
      if(!front)continue nextShadow;
      if(!outside)continue;
      const out=polygon===left?right:left;
      let next=0;
      if(da>=0)out[next++]=a;
      if((da>0 && db<0) || (da<0 && db>0)){
        maskIntersection(points,used,a,b,da/(da-db));
        out[next++]=used;used+=stride;
      }
      if(db>=0)out[next++]=b;
      if((db>0 && dc<0) || (db<0 && dc>0)){
        maskIntersection(points,used,b,c,db/(db-dc));
        out[next++]=used;used+=stride;
      }
      // Follow the remaining edges, closing at the original first vertex.
      let from=c,dFrom=dc;
      for(let i=3;i<=count;i++){
        const to=i===count?a:polygon[i],dTo=i===count?da:dist[i-3];
        if(dFrom>=0)out[next++]=from;
        if((dFrom>0 && dTo<0) || (dFrom<0 && dTo>0)){
          maskIntersection(points,used,from,to,dFrom/(dFrom-dTo));
          out[next++]=used;used+=stride;
        }
        from=to;dFrom=dTo;
      }
      if(next<3)continue nextShadow;
      polygon=out;count=next;
    }
    if(polygon===source)return;
    // Intersecting inverse paths subtracts the union of overlapping shadows.
    const mask=new Path2D();mask.rect(-1,-1,width+2,height+2);
    for(let i=0;i<count;i++){
      const k=polygon[i],vertex=k===0?p:k===stride?q:k===2*stride?r:null;
      const x=vertex?vertex.x:points[k+3]/points[k+5];
      const y=vertex?vertex.y:points[k+4]/points[k+5];
      if(i)mask.lineTo(x,y);else mask.moveTo(x,y);
    }
    mask.closePath();masks.push(mask);
  }
  emit(p,q,r,masks.length?masks:null);
}

function maskIntersection(points,used,a,b,t){
  points[used]=points[a]+(points[b]-points[a])*t;
  points[used+1]=points[a+1]+(points[b+1]-points[a+1])*t;
  points[used+2]=points[a+2]+(points[b+2]-points[a+2])*t;
  points[used+3]=points[a+3]+(points[b+3]-points[a+3])*t;
  points[used+4]=points[a+4]+(points[b+4]-points[a+4])*t;
  points[used+5]=points[a+5]+(points[b+5]-points[a+5])*t;
}

export function visiblePrimitive(a,b,c,width,height,emit,allowMasks=false){
  const last=c??b;
  if((a.d<a.near && b.d<b.near && last.d<last.near) ||
     (a.hx<0 && b.hx<0 && last.hx<0) ||
     (a.hy<0 && b.hy<0 && last.hy<0) ||
     (a.hx>width*a.d && b.hx>width*b.d && last.hx>width*last.d) ||
     (a.hy>height*a.d && b.hy>height*b.d && last.hy>height*last.d))return;
  if(!a.volume){screenPrimitive(a,b,c,width,height,emit);return;}
  const blockers=a.eyeOcclusion?.blockers(a,b,c);
  const maskBlockers=allowMasks && c && blockers?.length;
  if(maskBlockers){
    const output=emit;
    emit=(p,q,r)=>emitMaskedTriangle(p,q,r,width,height,blockers,output);
  }
  clipWorldPrimitive(a,b,c,maskBlockers?undefined:blockers,(p,q,r)=>screenPrimitive(p,q,r,width,height,emit));
}

// Reuse the eye's actual blocker polygons. Subtract each shadow once and
// return its interior to the map, including a back-facing surface that
// never reached the regular painter. The rear half is clipped first.
export function shadowPrimitive(a,b,c,width,height,field,rejected,emit){
  if((a.d<a.near && b.d<b.near && c.d<c.near) ||
    (a.hx<0 && b.hx<0 && c.hx<0) || (a.hy<0 && b.hy<0 && c.hy<0) ||
    (a.hx>width*a.d && b.hx>width*b.d && c.hx>width*c.d) ||
    (a.hy>height*a.d && b.hy>height*b.d && c.hy>height*c.d))return;
  const blockers=rejected?null:a.eyeOcclusion?.blockers(a,b,c);
  function ink(p,q,r){screenPrimitive(p,q,r,width,height,emit);}
  const clip={planes:field.planes,floorShadows:blockers===null?[]:field.shadows??a.volume.floorShadows};
  const point=p=>({...p,volume:clip,inside:false,core:false});
  if(blockers===null)clipWorldPrimitive(point(a),point(b),point(c),undefined,ink);
  else if(blockers?.length || clip.floorShadows.length)
    clipWorldPrimitive(point(a),point(b),point(c),blockers,()=>{},ink);
}

function clipWorldPrimitive(a,b,c,blockers,emit,hidden){
  if(blockers===null)return;
  const volume=a.volume,line=!c,insideField=a.inside && b.inside && (line || c.inside);
  const shadows=blockers?.length?volume.floorShadows.concat(blockers):volume.floorShadows;
  // Most nearby triangles clear every underside. Avoid splitting live meshes
  // and panorama patches when their entire primitive is above those planes.
  if(insideField && shadows.every(([cap])=>wallDistance(a,cap)<0 &&
    wallDistance(b,cap)<0 && (line || wallDistance(c,cap)<0))){
    emit(a,b,c);return;
  }
  let poly=line?[a,b]:[a,b,c];
  function draw(points,paint=emit){
    if(line){if(points.length>=2)emit(points[0],points[1],null);return;}
    for(let i=1;i+1<points.length;i++)paint(points[0],points[i],points[i+1]);
  }
  if(!insideField){
    const count=a.core && b.core && (line || c.core)?1:volume.planes.length;
    // A boundary triangle can touch dozens of convex field planes. Keep
    // one distance vector across the entire clip, including split edges.
    const dist=[];
    for(let i=0;i<count;i++){
      const plane=volume.planes[i];
      let outside=0;
      for(let j=0;j<poly.length;j++){
        const d=wallDistance(poly[j],plane);
        dist[j]=d;
        if(d<0)outside++;
      }
      if(!outside)continue;
      if(outside===poly.length)return;
      poly=splitAtPlane(poly,dist,line).positive;
      if(poly.length<(line?2:3))return;
    }
  }
  // A piece escaping one plate may still lie behind its neighbor. Only draw
  // pieces outside every shadow, preserving open space between the plates.
  function subtractShadows(piece,first){
    shadowsToCheck: for(let i=first;i<shadows.length;i++){
      const shadow=shadows[i];
      if(shadow.some(plane=>piece.every(p=>wallDistance(p,plane)<0)))continue;
      // A triangle can miss the corner of a shadow while straddling each
      // of its planes. Avoid fragmenting the entire primitive in this case.
      if(blockers?.length){
        let overlap=piece;
        for(const plane of shadow){
          const dist=overlap.map(p=>wallDistance(p,plane));
          if(dist.every(d=>d<=0))continue shadowsToCheck;
          if(dist.some(d=>d<0))overlap=splitAtPlane(overlap,dist,line).positive;
          if(overlap.length<(line?2:3))continue shadowsToCheck;
        }
      }
      for(const plane of shadow){
        const dist=piece.map(p=>wallDistance(p,plane));
        if(dist.every(d=>d<0))continue shadowsToCheck;
        if(dist.some(d=>d<0)){
          const {positive,negative}=splitAtPlane(piece,dist,line);
          if(negative.length>=(line?2:3))subtractShadows(negative,i+1);
          if(positive.length<(line?2:3))return;
          piece=positive;
        }
      }
      if(hidden)draw(piece,hidden);
      return; // The remaining piece is inside every plane of this shadow.
    }
    draw(piece);
  }
  subtractShadows(poly,0);
}

function screenPrimitive(a,b,c,width,height,emit) {
  function draw(p,q,r) {
    if(Math.max(p.x,q.x,r?.x??q.x)<0 || Math.min(p.x,q.x,r?.x??q.x)>width ||
       Math.max(p.y,q.y,r?.y??q.y)<0 || Math.min(p.y,q.y,r?.y??q.y)>height)return;
    emit(p,q,r);
  }
  if(a.d>=a.near && b.d>=b.near && (!c||c.d>=c.near)){draw(a,b,c);return;}
  if(a.d<a.near && b.d<b.near && (!c||c.d<c.near))return;
  if(!c){draw(a.d<a.near?intersection(a,b):a,b.d<b.near?intersection(a,b):b,null);return;}
  const p=clipTriangle(a,b,c);
  for(let i=1;i+1<p.length;i++)draw(p[0],p[i],p[i+1]);
}

function chartClip(ctx,image,points,area){
  // Canvas anti-aliases each clip independently. Adjacent opaque patches
  // need one pixel of shared coverage. Keep the paper's perimeter exact.
  const sign=Math.sign(area);
  const edges=points.map((p,i)=>{
    const q=points[(i+1)%3],dx=q.x-p.x,dy=q.y-p.y,length=Math.hypot(dx,dy);
    const outside=(p.u===q.u && (p.u===0||p.u===image.width)) ||
      (p.v===q.v && (p.v===0||p.v===image.height));
    return {x:sign*dy/length,y:-sign*dx/length,offset:outside?0:.8};
  });
  for(let i=0;i<3;i++){
    const e=edges[(i+2)%3],f=edges[i],det=e.x*f.y-e.y*f.x;
    const x=points[i].x+(e.offset*f.y-e.y*f.offset)/det;
    const y=points[i].y+(e.x*f.offset-e.offset*f.x)/det;
    if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
  }
}

export function textureTriangle(ctx,image,a,b,c,seal=false) {
  // Affine patches approximate perspective across a projected textured face.
  const u1=b.u-a.u,v1=b.v-a.v,u2=c.u-a.u,v2=c.v-a.v;
  const det=u1*v2-u2*v1;
  if(Math.abs(det)<1e-6)return;
  const x1=b.x-a.x,y1=b.y-a.y,x2=c.x-a.x,y2=c.y-a.y;
  const ax=(x1*v2-x2*v1)/det,ay=(y1*v2-y2*v1)/det;
  const bx=(x2*u1-x1*u2)/det,by=(y2*u1-y1*u2)/det;
  ctx.save();
  ctx.beginPath();
  const area=x1*y2-x2*y1;
  if(seal && Math.abs(area)>1)chartClip(ctx,image,[a,b,c],area);
  else {ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(c.x,c.y);}
  ctx.closePath();ctx.clip();
  ctx.transform(ax,ay,bx,by,a.x-ax*a.u-bx*a.v,a.y-ay*a.u-by*a.v);
  ctx.drawImage(image,0,0);ctx.restore();
}

// Only warp occupied image patches. A finer subdivision reduces edge drift
// without issuing transparent triangle draws across the rest of the sphere.
function occupiedPatches(ctx){
  const size=ctx.canvas.width;
  const mask=new Uint8Array(divisions*divisions);
  try{
    const pixels=ctx.getImageData(0,0,size,size).data, step=size/divisions;
    for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(pixels[(y*size+x)*4+3])
      mask[Math.floor(y/step)*divisions+Math.floor(x/step)]=1;
  }catch{mask.fill(1);}
  return mask;
}

function captureDepths(anchor,items){
  let near=Infinity,far=0,firstCenter=Infinity,lastCenter=0;
  for(const {bounds,center} of items){
    const distance=center.distanceTo(anchor);
    firstCenter=Math.min(firstCenter,distance);lastCenter=Math.max(lastCenter,distance);
    near=Math.min(near,bounds.distanceToPoint(anchor));
    far=Math.max(far,Math.hypot(...components.map(k=>
      Math.max(Math.abs(anchor[k]-bounds.min[k]),Math.abs(anchor[k]-bounds.max[k])))));
  }
  return {near,far,firstCenter,lastCenter};
}

// Each patch is a perspective projection from the capture face to the display.
// Canvas interpolates affinely. For positive projective weights the maximum
// displacement in a triangle is bounded by its diameter times this ratio.
function affineError(a,b,c,w,h){
  const points=[a,b,c];
  if(points.every(p=>p.d<p.near) || points.every(p=>p.hx<0) || points.every(p=>p.hx>w*p.d) ||
    points.every(p=>p.hy<0) || points.every(p=>p.hy>h*p.d))return 0;
  if(points.some(p=>p.d<p.near))return Infinity;
  const weights=points.map(p=>Math.sqrt(p.d/p.captureDepth));
  const lo=Math.min(...weights),hi=Math.max(...weights);
  const diameter=Math.max(Math.hypot(a.x-b.x,a.y-b.y),Math.hypot(a.x-c.x,a.y-c.y),Math.hypot(b.x-c.x,b.y-c.y));
  return diameter*(hi-lo)/(hi+lo);
}

export function createCanvasPanorama(T,doc,cellWidth) {
  const faces=canvasCubeAxes.map(([axis,up])=>{
    const forward=new T.Vector3(...axis), vertical=new T.Vector3(...up);
    const right=new T.Vector3().crossVectors(forward,vertical);
    const directions=[];
    for(let y=0;y<=divisions;y++) for(let x=0;x<=divisions;x++) {
      directions.push(forward.clone().addScaledVector(right,x*2/divisions-1)
        .addScaledVector(vertical,1-y*2/divisions).normalize());
    }
    return {forward,vertical,right,directions,dimension:axis.findIndex(Boolean),sign:axis.find(Boolean)};
  });
  const cache=new Map(), offset=new T.Vector3(), world=new T.Vector3(), gaze=new T.Vector3();
  const frustum=new T.Frustum(), viewProjection=new T.Matrix4();
  const archive=createPanoramaArchive(), loading=new Set(), decodeFailures=new Set();
  const stable=createStaticPanoramaArchive('canvas-raster-cube-192-v1'), checked=new Set();
  let quality=readFarResolution(),residentPixels=0;
  let groups=[], wanted=new Set(), generation=0, captures=0, restores=0, staticRestores=0, evictions=0,
    refreshes=0, lastCapture=-Infinity, cost=2;

  function begin(origins,camera) {
    groups=origins.map(p=>{
      const origin=p.clone().divideScalar(cellWidth).round().multiplyScalar(cellWidth);
      return {origin,eye:p.clone(),baseline:origin.distanceTo(camera.position),key:origin.toArray().join(','),bands:new Map()};
    });
  }

  function include(index,item) {
    const {origin,bands}=groups[index], {min,max}=item.bounds;
    const radius=item.center.distanceTo(origin), level=radialBand(radius);
    if(!bands.has(level))bands.set(level,{items:faces.map(()=>[]),min:Infinity,max:0});
    const band=bands.get(level),items=band.items;
    band.min=Math.min(radius,band.min);band.max=Math.max(radius,band.max);
    const closest=components.map(k=>Math.max(min[k]-origin[k],origin[k]-max[k],0));
    for(let i=0;i<6;i++) {
      const {dimension:d,sign}=faces[i], k=components[d];
      const depth=sign>0?max[k]-origin[k]:origin[k]-min[k];
      if(depth>=Math.max(1,closest[(d+1)%3],closest[(d+2)%3]))items[i].push(item);
    }
  }

  function encode(entry,immutable=false) {
    const positions=immutable ? null : Array.from(entry.positions,([id,p])=>[id,p.toArray()]);
    const {updated,revision,depths}=entry;
    return new Promise((resolve,reject)=>{
      entry.image.toBlob(blob=>blob ? resolve(immutable?{blob}:{blob,positions,updated,revision,depths})
        : reject(new Error('Empty panorama image')));
    });
  }

  function saveStatic(key,entry){
    const copy=renderingResources.encode(entry.image.width*entry.image.height*4,()=>encode(entry,true));
    entry.waiting=!copy;
    if(copy)stable.put(key,copy);
  }
  function remove(key,entry) {
    residentPixels-=entry.image.width*entry.image.height;
    cache.delete(key);evictions++;
    if(entry.stable || entry.archived || entry.privateFeed || typeof createImageBitmap!=='function') {
      entry.image.width=0;
      return;
    }
    // toBlob takes its snapshot at invocation, before completing asynchronously.
    const copy=renderingResources.encode(entry.image.width*entry.image.height*4,()=>encode(entry));
    if(copy)archive.put(key,copy);
    entry.image.width=0;
  }
  function makeRoom(size) {
    for(const [key,entry] of cache){
      if(cache.size<FAR_FACE_CAPACITY && residentPixels+size*size<=farPixelBudget(baseSize,quality))return true;
      if(!wanted.has(key))remove(key,entry);
    }
    return cache.size<FAR_FACE_CAPACITY && residentPixels+size*size<=farPixelBudget(baseSize,quality);
  }

  function restore(job,fromStable=false) {
    const {key}=job;
    const current=generation;
    loading.add(key);
    const lookup=fromStable ? stable.lookup : archive.restore;
    lookup(key,async value=>{
      let bitmap;
      try {
        if(!value || !wanted.has(key) || current!==generation)return;
        bitmap=await createImageBitmap(value.blob);
        if(!wanted.has(key) || current!==generation || cache.has(key))return;
        const size=job.size;
        if(bitmap.width!==size || bitmap.height!==size)throw Error('Panorama dimensions changed');
        if(!makeRoom(size))return;
        const image=doc.createElement('canvas');image.width=image.height=size;
        const ctx=image.getContext('2d');ctx.drawImage(bitmap,0,0);
        const positions=new Map(fromStable ? job.items.map(item=>[item.key,item.center.clone()]) :
          value.positions.map(([id,p])=>[id,new T.Vector3(...p)]));
        residentPixels+=size*size;
        const depths=value.depths??(fromStable || value.revision===job.revision?captureDepths(job.origin,job.items):null);
        cache.set(key,{image,ctx,positions,depths,
          updated:fromStable?performance.now():value.updated,
          revision:fromStable?job.revision:value.revision,archived:true,stable:fromStable});
        if(fromStable)staticRestores++;
        restores++;
      } catch {
        // A browser can reject a corrupt or unsupported image after IDB read
        // succeeds. Permit the renderer to replace that face from the scene.
        if(current===generation)decodeFailures.add(key);
      } finally {
        bitmap?.close();
        if(current===generation)loading.delete(key);
      }
    });
  }

  function capture(job,enqueue,paint,now) {
    const {face,origin,items,key,size}=job;
    let entry=cache.get(key);
    if(!entry) {
      if(!makeRoom(size))return;
      const image=doc.createElement('canvas');image.width=image.height=size;
      entry={image,ctx:image.getContext('2d')};
      residentPixels+=size*size;
    } else refreshes++;
    const project=p=>{
      offset.copy(p).sub(origin);
      const d=offset.dot(face.forward);
      return screenPoint((d+offset.dot(face.right))*size/2,(d-offset.dot(face.vertical))*size/2,d);
    };
    const queue=[];
    for(const item of items)enqueue(item,project,size/2,size,size,queue,true);
    entry.ctx.clearRect(0,0,size,size);
    paint(entry.ctx,queue);
    entry.coverage=null;
    entry.revision=job.revision;
    entry.positions=new Map(items.map(item=>[item.key,item.center.clone()]));
    entry.depths=captureDepths(origin,items);
    entry.updated=now;
    entry.archived=false;
    entry.privateFeed=items.some(item=>item.screenActive);
    entry.stable=job.stable;
    decodeFailures.delete(key);
    cache.set(key,entry);
    entry.waiting=false;
    if(entry.stable)saveStatic(key,entry);
    captures++;lastCapture=now;
  }

  function draw(ctx,camera,project,w,h,focalPixels,now,frameGap,work,enqueue,paint,observed) {
    const jobs=[];
    camera.getWorldDirection(gaze);
    frustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const fitted=fitFarBands(groups.map(group=>group.bands));
    for(const [owner,group] of groups.entries()) {
      for(const [level,band] of fitted[owner])for(const [i,items] of band.items.entries()) {
        if(!items.length)continue;
        const eligible=typeof createImageBitmap==='function' && items.every(item=>item.staticKey);
        const key=JSON.stringify([group.key,i,...items.map(item=>{
          const variant=item.object?.userData?.renderLodVariant;
          if(eligible)return [item.key,item.staticKey,item.revision,variant];
          return variant===undefined?item.key:[item.key,variant];
        })]);
        const face=faces[i];
        jobs.push({band,group,radius:(band.min+band.max)/2,key,items,face,stable:eligible,origin:group.origin,revision:items.map(item=>item.revision).join('|'),
          visible:items.some(item=>frustum.intersectsBox(item.bounds)),priority:face.forward.dot(gaze)});
      }
    }
    const elapsed=performance.now()-now;
    const busy=frameGap>1000/16 || Math.max(work,elapsed)>1000/24*.70;
    jobs.sort((a,b)=>Number(b.visible)-Number(a.visible) || b.priority-a.priority || a.radius-b.radius);
    const sizes=farFaceSizes(jobs,baseSize,quality,focalPixels);
    wanted=new Set();
    for(const job of jobs){
      job.size=sizes.get(job.key);
      if(quality)job.key+='|'+quality+'/'+(job.size??baseSize);
      job.entry=cache.get(job.key);
      if(job.size)wanted.add(job.key);
    }
    if(residentPixels>farPixelBudget(baseSize,quality))for(const [key,entry] of cache) {
      if(!wanted.has(key))remove(key,entry);
      if(residentPixels<=farPixelBudget(baseSize,quality))break;
    }
    for(const key of checked)if(!wanted.has(key) || cache.has(key))checked.delete(key);
    const candidates=jobs.filter(job=>{
      if(!wanted.has(job.key))return false;
      if(job.entry){
        cache.delete(job.key);cache.set(job.key,job.entry);
        if(job.entry.waiting && job.stable && job.revision===job.entry.revision)saveStatic(job.key,job.entry);
      }
      if(job.entry)return job.revision!==job.entry.revision && now-job.entry.updated>(busy?8000:500);
      if(!decodeFailures.has(job.key) && archive.has(job.key)) {
        if(!loading.has(job.key) && loading.size<2)restore(job);
        return false;
      }
      if(job.stable && !checked.has(job.key) && !decodeFailures.has(job.key)) {
        if(!loading.has(job.key) && loading.size<2){checked.add(job.key);restore(job,true);}
        return false;
      }
      return !loading.has(job.key);
    });
    candidates.sort((a,b)=>Number(!!a.entry)-Number(!!b.entry) ||
      (a.entry?.updated??0)-(b.entry?.updated??0));
    const budget=1000/24-Math.max(work,elapsed)-4;
    if(candidates.length && (busy?now-lastCapture>=160:cost<=budget || now-lastCapture>=160)){
      const start=performance.now();
      capture(candidates[0],enqueue,paint,now);
      cost=.8*cost+.2*(performance.now()-start);
    }
    // Composite the scope first, as in the WebGL sphere render order.
    jobs.sort((a,b)=>b.radius-a.radius);
    const lens=camera.projectionMatrix.elements;
    const slope=Math.hypot((1+Math.abs(lens[8]))/lens[0],(1+Math.abs(lens[9]))/lens[5]);
    const displayScale=Math.max(ctx.canvas.width/w,ctx.canvas.height/h);
    const states=new Map();
    for(const job of jobs) {
      let state=states.get(job.band);
      if(!state){state={ready:true,near:Infinity,far:0,firstCenter:Infinity,lastCenter:0};states.set(job.band,state);}
      const entry=cache.get(job.key);
      if(!entry?.depths || entry.image.width<2*focalPixels){state.ready=false;continue;}
      const d=entry.depths;
      state.near=Math.min(state.near,d.near);state.far=Math.max(state.far,d.far);
      state.firstCenter=Math.min(state.firstCenter,d.firstCenter);state.lastCenter=Math.max(state.lastCenter,d.lastCenter);
    }
    for(const job of jobs){
      const state=states.get(job.band);
      if(!state.ready)continue;
      const {origin,group,face}=job,entry=cache.get(job.key),size=entry.image.width;
      const radius=(state.firstCenter+state.lastCenter)/2;
      offset.subVectors(origin,group.eye);
      const offsetSq=offset.lengthSq();
      if(!shellFitsPixel(state.near,state.far,radius,Math.sqrt(offsetSq),group.baseline,slope,2*focalPixels,divisions)){
        state.ready=false;continue;
      }
      entry.coverage??=occupiedPatches(entry.ctx);
      // The capture stays at the cell anchor. Its original rays intersect a
      // common sphere centered on this observer, including across cube seams.
      function vertex(u,v,dir){
        const along=offset.dot(dir);
        const travel=Math.sqrt(radius*radius-offsetSq+along*along)-along;
        const p=project(world.copy(origin).addScaledVector(dir,travel));
        p.u=u;p.v=v;p.captureDepth=travel*dir.dot(face.forward);
        return p;
      }
      const vertices=face.directions.map((dir,i)=>vertex(i%(divisions+1)*size/divisions,Math.floor(i/(divisions+1))*size/divisions,dir));
      const midpoints=new Map();
      function midway(a,b){
        const u=(a.u+b.u)/2,v=(a.v+b.v)/2,key=u+','+v;
        if(!midpoints.has(key)){
          const dir=gaze.copy(face.forward).addScaledVector(face.right,2*u/size-1).addScaledVector(face.vertical,1-2*v/size).normalize();
          midpoints.set(key,vertex(u,v,dir));
        }
        return midpoints.get(key);
      }
      job.triangles=[];
      function tile(a,b,c,depth){
        if(affineError(a,b,c,w,h)*displayScale<=.5){job.triangles.push([a,b,c]);return true;}
        if(depth===2)return false;
        const ab=midway(a,b),bc=midway(b,c),ca=midway(c,a);
        return tile(a,ab,ca,depth+1) && tile(ab,b,bc,depth+1) && tile(ca,bc,c,depth+1) && tile(ab,bc,ca,depth+1);
      }
      for(let y=0;y<divisions && state.ready;y++)for(let x=0;x<divisions;x++) {
        if(!entry.coverage[y*divisions+x])continue;
        const i=y*(divisions+1)+x, j=i+divisions+1;
        if(!tile(vertices[i],vertices[i+1],vertices[j+1],0) || !tile(vertices[i],vertices[j+1],vertices[j],0)){
          state.ready=false;break;
        }
      }
    }
    for(const job of jobs){
      if(!states.get(job.band).ready)continue;
      const entry=cache.get(job.key);
      for(const item of job.items)observed(item,entry.positions.get(item.key));
      const paintTile=(a,b,c)=>textureTriangle(ctx,entry.image,a,b,c);
      for(const triangle of job.triangles)visiblePrimitive(...triangle,w,h,paintTile);
    }
  }
  let layout;
  return {begin,include,draw,baseline:index=>groups[index].baseline,activate(key){layout=key;stable.activate(key);},
    storage:stable.storage,reclaim(){const key=layout;this.clear();this.activate(key);},
    allocations(visit){
      for(const entry of cache.values()){
        visit.image('panoramas',entry.image);visit.buffer('panoramas',entry.coverage);
      }
    },
    farResolution:()=>quality,setFarResolution(size){if(FAR_RESOLUTIONS.includes(size))quality=size;},
    inspect:()=>({baseFaceSize:baseSize,faces:cache.size,residentPixels,archive:archive.inspect(),archived:archive.size,captures,restores,staticRestores,evictions,refreshes}),
    clear(){
      generation++;wanted.clear();loading.clear();checked.clear();decodeFailures.clear();
      archive.clear();stable.close();layout=null;
      for(const entry of cache.values())entry.image.width=0;
      cache.clear();groups=[];lastCapture=-Infinity;residentPixels=0;
    }
  };
}
