import {worldPixelRatio} from './plate-display.js';

// Match only the registered contact faces. The same survey mesh can also contain
// unrelated walls, and a single support box has sides and an underside.
export function indexStartingFaces(T,items,course){
  const marks=items.find(item=>item.object.userData.startingEnds);
  if(!marks)return;
  const seats=course.lineup.seats,owners=new Map();
  let first=0;
  marks.startingFaces=new Int16Array(marks.indices.length/3);
  for(const [i,seat] of seats.entries()){
    let entry=owners.get(seat.support);
    if(!entry)owners.set(seat.support,entry={key:owners.size+1,samples:[]});
    entry.samples.push({point:new T.Vector3(...seat.surface),normal:new T.Vector3(...seat.normal)});
    const end=marks.object.userData.startingEnds[i];
    marks.startingFaces.fill(entry.key,first,end);first=end;
  }
  const heads=new Map(),plane=new T.Plane(),delta=new T.Vector3();
  for(const {owner,vertices} of course.space.roundSolids){
    const entry=owners.get(owner);
    if(!entry || !vertices)continue;
    const face=new T.Triangle(...vertices.map(v=>new T.Vector3(...v)));
    // Both halves of a coplanar deck qualify. Survey coordinates and normals
    // use eight decimal places. Converting axes reverses the face winding.
    face.getPlane(plane);
    if(!entry.samples.some(({point,normal})=>Math.abs(plane.distanceToPoint(point))<1e-8 &&
      delta.addVectors(normal,plane.normal).lengthSq()<1e-16))continue;
    const x=face.a.x;
    if(!heads.has(x))heads.set(x,[]);
    heads.get(x).push({face,key:entry.key});
  }
  function same(a,b){return a.x===b.x && a.y===-b.y && a.z===b.z;}
  for(const item of items){
    const {userData:data,material:m}=item.object;
    if(data.surveySurface!==true || !item.indices)continue;
    const {points,indices}=item;
    item.startingFaces?.fill(0);
    const contact=data.staticGround===true && !item.mirrored && m?.side===T.FrontSide && m.depthTest;
    const base=contact && !data.walkGlass && !m.transparent && m.depthWrite && m.opacity===1;
    const sheet=contact && data.walkGlass===true && m.isMeshBasicMaterial && m.vertexColors &&
      m.transparent && m.opacity===.44 && !m.depthWrite && !m.map && !m.alphaMap && !m.alphaTest && !m.wireframe;
    for(let i=0;i<indices.length;i+=3){
      const a=points[indices[i]],possible=heads.get(a.x);
      if(!possible)continue;
      for(const match of possible){
        const {face}=match;
        if(!same(a,face.a) || !same(points[indices[i+1]],face.b) || !same(points[indices[i+2]],face.c))continue;
        // Accept one opaque contact followed by at most one exact walk sheet.
        // Foreign or ambiguous faces retain the ordinary painter order.
        if(base && !match.base)match.base={item,index:i/3};
        else if(sheet && match.base && !match.sheet)match.sheet={item,index:i/3};
        else match.ambiguous=true;
      }
    }
  }
  for(const list of heads.values())for(const {base,sheet,key,ambiguous} of list){
    if(!base || ambiguous)continue;
    for(const {item,index} of sheet?[base,sheet]:[base]){
      (item.startingFaces??=new Int16Array(item.indices.length/3))[index]=-key;
    }
  }
}

function box(f){
  const {p,q,r}=f;
  if(!p || !q || !r || !Number.isFinite(r.x))return;
  return [Math.min(p.x,q.x,r.x),Math.min(p.y,q.y,r.y),Math.max(p.x,q.x,r.x),Math.max(p.y,q.y,r.y)];
}
function nativePitch(f){
  return !f.surfaceBands && (f.surfacePitch??(f.item?.centerField?f.item.centerPitch:1))===1;
}

// A native peer portrait paints inside the same 36/32 square used by queueBillboard.
// Its clip can only shrink the image. Include the outline and a whole shared
// output cell before declaring a projected triangle disjoint.
function nativePeer(f){
  const {point,r,item}=f;
  return point && item?.ball && item.peer && !item.ghost && f.sphere && !f.kind &&
    !f.shell && !f.picture && !f.tile && !f.border && nativePitch(f) &&
    Number.isFinite(point.x) && Number.isFinite(point.y) && Number.isFinite(r) && r>0;
}
function intersects(a,b){
  return !a || !b || a[0]<b[2] && a[2]>b[0] && a[1]<b[3] && a[3]>b[1];
}

function outside(a,b,c,f){
  const dx=b.x-a.x,dy=b.y-a.y;
  const side=v=>dx*(v.y-a.y)-dy*(v.x-a.x);
  if(side(c)>0)return side(f.p)<=0 && side(f.q)<=0 && side(f.r)<=0;
  return side(f.p)>=0 && side(f.q)>=0 && side(f.r)>=0;
}
function apart(a,b){
  return outside(a.p,a.q,a.r,b) || outside(a.q,a.r,a.p,b) || outside(a.r,a.p,a.q,b);
}
function overlap(a,b){return !apart(a,b) && !apart(b,a);}

// Original field projections carry volume and inside. Near or eye cut
// intersections lack those fields. Preserve their order and all masks.
function intact(p,w,h){
  return p.volume && p.inside===true && p.near>0 && p.d>p.near && Number.isFinite(p.d) &&
    p.x>0 && p.y>0 && p.x<w && p.y<h;
}
function whole(f,w,h){
  const {p,q,r}=f;
  return nativePitch(f) && !f.clip && !f.masks && !f.tile && !f.point &&
    p.volume===q.volume && q.volume===r.volume && p.near===q.near && q.near===r.near &&
    intact(p,w,h) && intact(q,w,h) && intact(r,w,h) &&
    (q.x-p.x)*(r.y-p.y)!==(q.y-p.y)*(r.x-p.x);
}

// Project one full output pixel onto the edge normal. A strict gap keeps
// touching triangles and even disjoint faces sharing a raster cell in order.
function side(a,dx,dy,p){return dx*(p.y-a.y)-dy*(p.x-a.x);}
function clearEdge(a,b,c,f,px,py){
  const dx=b.x-a.x,dy=b.y-a.y;
  const sign=Math.sign(side(a,dx,dy,c)),room=Math.abs(dx)*py+Math.abs(dy)*px;
  return sign*side(a,dx,dy,f.p)<-room && sign*side(a,dx,dy,f.q)<-room &&
    sign*side(a,dx,dy,f.r)<-room;
}
function clearAxis(a,b,px,py){
  return clearEdge(a.p,a.q,a.r,b,px,py) || clearEdge(a.q,a.r,a.p,b,px,py) ||
    clearEdge(a.r,a.p,a.q,b,px,py);
}
function separateGround(mark,f,w,h,px,py){
  const object=f.item?.object,data=object?.userData,m=object?.material;
  return data?.surveySurface===true && data.staticGround===true && !data.walkGlass && !f.item.mirrored &&
    m?.depthWrite && m.depthTest && !m.transparent && m.opacity===1 && f.opacity===1 && !m.map && !m.alphaMap &&
    !m.alphaTest && !m.wireframe && mark.p.volume===f.p.volume && mark.p.near===f.p.near &&
    whole(mark,w,h) && whole(f,w,h) &&
    (clearAxis(f,mark,px,py) || clearAxis(mark,f,px,py));
}

// Carry the indexed contacts into Canvas's packed near and middle meshes.
// Only the first block changes with the reservation. Its two rim bands
// occupy the first 16 triangles. Leave every other mark in painter order.
export function localStartingFaces(items){
  const sources=new WeakMap();
  for(const {object,startingFaces} of items){
    if(!startingFaces)continue;
    const ends=object.userData.startingEnds;
    sources.set(object,ends?startingFaces.slice(0,ends[0]).fill(0,0,16):startingFaces);
  }
  return (ids,records)=>{
    let i=0,faces;
    // Both records and the selected triangles retain source order.
    for(const {start,count,object} of records){
      if(i===ids.length)break;
      const keys=sources.get(object);
      for(const end=start+count;i<ids.length && ids[i]<end;i+=3){
        const key=keys?.[(ids[i]-start)/3];
        if(key)(faces??=new Int16Array(ids.length/3))[i/3]=key;
      }
    }
    return faces;
  };
}

// Forward map ink can include the back of a slab. Only pass overlapping
// ink if both viewpoints and the entire digit are strictly on one side
// of its original survey plane. A cut or mask cannot expand a triangle.
function clearOfDigit(mark,f,eye,lens,w,h){
  const planes=f.groundPlanes;
  if(!planes || !eye || !lens || !mark.item?.local || mark.masks || mark.clip || mark.surfaceBands ||
     f.startingFace<0 || f.tile || f.clip || !intact(mark.p,w,h) || !intact(mark.q,w,h) || !intact(mark.r,w,h))return false;
  if(!f.item.local){
    const k=f.groundIndex,x=planes[k],y=planes[k+1],z=planes[k+2],d=planes[k+3];
    const sign=Math.sign(x*eye.x+y*eye.y+z*eye.z+d);
    const clear=p=>sign*(x*p.wx+y*p.wy+z*p.wz+d)>0;
    if(sign*(x*lens.x+y*lens.y+z*lens.z+d)>0 && clear(mark.p) && clear(mark.q) && clear(mark.r))return true;
  }
  // Regular stone, walk glass and any remaining ink must clear both
  // raster footprints. Use paintAtPitch's two source cells on each side.
  // Each band's coarsest pitch comes first.
  const pitch=a=>a.surfaceBands?.[0].pitch??a.surfacePitch??(a.item.centerField?a.item.centerPitch:1);
  const pad=2*(pitch(mark)+pitch(f))/worldPixelRatio(w,h,globalThis.devicePixelRatio);
  return clearAxis(mark,f,pad,pad) || clearAxis(f,mark,pad,pad);
}

// Mean depths can sort a long, receding floor over attached markings.
// Move only a mark with a later overlapping support, and only past empty
// space or the registered support. Preserve all cut paths and the ordinary depth.
export function orderStartingFaces(queue,width,height,eye,lens){
  const start=queue.findIndex(f=>f.startingFace>0);
  if(start<0)return queue;
  let end=queue.length-1;
  // Packed marks contain only the first numeral. Limit the blocker pass
  // to the last support fragment that can actually receive a stroke.
  if(queue[start].item?.local){
    const strokes=[];
    for(let i=start;i<=end;i++)if(queue[i].startingFace>0)strokes.push(queue[i]);
    while(end>start){
      const f=queue[end];
      if(f.startingFace<0 && strokes.some(s=>s.startingFace===-f.startingFace && overlap(s,f)))break;
      end--;
    }
  }else while(end>start && !(queue[end].startingFace<0))end--;
  if(end<=start)return queue;
  const supports=[],after=[],bounds=[],bins=[],portraits=[],moves=new Uint32Array(queue.length);
  const cell=(x,span)=>Math.max(0,Math.min(63,Math.floor(x*(64/span))));
  let barrier=queue.length,peer=queue.length,first=queue.length,last=0;
  let pixelX,pixelY,halfStroke;
  const ranges=[],spans=new Uint32Array(queue.length);
  function readPixels(){
    const ratio=worldPixelRatio(width,height,globalThis.devicePixelRatio);
    pixelX=width/Math.max(1,Math.round(width*ratio));
    pixelY=height/Math.max(1,Math.round(height*ratio));
    halfStroke=.5/ratio;
  }
  // Resolve the contact and portrait tests first. Only surviving marks
  // can inspect intervening triangles, and only inside their own bins.
  for(let i=end;i>=start;i--){
    const key=queue[i].startingFace;
    if(key<0)(supports[-key]??=[]).push(i);
    let rect=bounds[i]=box(queue[i]);
    if(!rect){
      if(!nativePeer(queue[i]) || !(width>0 && height>0)){barrier=i;continue;}
      if(!pixelX)readPixels();
      const {point:{x,y},r}=queue[i],half=Math.max(r*1.125,halfStroke);
      rect=bounds[i]=[x-half-pixelX,y-half-pixelY,x+half+pixelX,y+half+pixelY];
      peer=i;
    }else if(!(key>0))continue;
    const target=key>0 && supports[key]?.find(j=>intersects(rect,bounds[j]) && overlap(queue[i],queue[j]));
    if(i!==peer && (!target || target>=barrier || (target>peer && !nativePitch(queue[i]))))continue;
    const left=cell(rect[0],width),right=cell(rect[2],width);
    const top=cell(rect[1],height),bottom=cell(rect[3],height);
    if(i===peer){
      // Strict interior cells lie completely inside the portrait. Only
      // boundary cells need to keep the actual rectangle candidates.
      for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
        const row=portraits[y*64+x]??=[];
        if(x>left && x<right && y>top && y<bottom)row.cover=i;
        else row.push(i);
      }
      continue;
    }
    // Reuse the four six-bit screen coordinates in the blocker pass,
    // including marks rejected by a peer. Cell zero can be recomputed.
    if(left<=right && top<=bottom)spans[i]=(left<<18)|(right<<12)|(top<<6)|bottom;
    let safe=true;
    if(target>peer)for(let y=top;y<=bottom && safe;y++)for(let x=left;x<=right && safe;x++){
      const row=portraits[y*64+x];
      if(!row)continue;
      if(row.cover<target){safe=false;break;}
      for(let k=row.length-1;k>=0 && row[k]<target;k--){
        if(intersects(rect,bounds[row[k]])){safe=false;break;}
      }
    }
    if(!safe)continue;
    first=i;last=Math.max(last,target);moves[i]=target;
    for(let y=top;y<=bottom;y++){
      const range=ranges[y]??={left,right};
      if(left<range.left)range.left=left;
      if(right>range.right)range.right=right;
      for(let x=left;x<=right;x++){
        const bin=bins[y*64+x]??={key,last:target};
        if(bin.key!==key)bin.key=0;
        bin.first=i;
        if(bin.last<target)bin.last=target;
      }
    }
  }
  // Reverse order commits later moves first. Each bin covers only the
  // open interval between the earliest candidate and its furthest possible
  // support. A move reaching that limit cannot block an earlier candidate.
  for(let i=last-1;i>=first;i--){
    const rect=bounds[i];
    if(!rect || !Number.isFinite(queue[i].r?.x))continue;
    const key=queue[i].startingFace,target=moves[i];
    const span=spans[i];
    const left=span?span>>>18:cell(rect[0],width),right=span?(span>>>12)&63:cell(rect[2],width);
    const top=span?(span>>>6)&63:cell(rect[1],height),bottom=span?span&63:cell(rect[3],height);
    if(target){
      let safe=true;
      for(let y=top;y<=bottom && safe;y++)for(let x=left;x<=right && safe;x++){
        const row=bins[y*64+x].items;
        if(!row)continue;
        for(let k=row.length-1;k>=0 && row[k]<target;k--){
          const j=row[k];
          if(moves[j]>=target || queue[j].startingFace===-key)continue;
          if(!intersects(rect,bounds[j]))continue;
          if(queue[j].startingFace===key && !overlap(queue[i],queue[j]))continue;
          if(queue[j].startingFace===0){
            if(!pixelX)readPixels();
            if(separateGround(queue[i],queue[j],width,height,pixelX,pixelY))continue;
          }
          if(clearOfDigit(queue[i],queue[j],eye,lens,width,height))continue;
          safe=false;break;
        }
      }
      if(safe)(after[target]??=[]).push(queue[i]);
      else moves[i]=0;
    }
    for(let y=top;y<=bottom;y++){
      const range=ranges[y];if(!range)continue;
      const stop=Math.min(range.right,right);
      for(let x=Math.max(range.left,left);x<=stop;x++){
        const bin=bins[y*64+x];
        if(!bin || i<=bin.first || i>=bin.last || moves[i]>=bin.last)continue;
        if(key<0 && bin.key===-key)continue; // Sole contact throughout the bin.
        (bin.items??=[]).push(i);
      }
    }
  }
  if(!after.length)return queue;
  const ordered=[];
  for(let i=0;i<queue.length;i++){
    if(!moves[i])ordered.push(queue[i]);
    const list=after[i];
    if(list)for(let j=list.length-1;j>=0;j--)ordered.push(list[j]);
  }
  return ordered;
}
