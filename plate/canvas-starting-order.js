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

// Mean depths can sort a long, receding floor over attached markings.
// Move only a mark with a later overlapping support, and only past empty
// space or the registered support. Preserve all cut paths and the ordinary depth.
export function orderStartingFaces(queue,width,height){
  if(!queue.some(f=>f.startingFace>0))return queue;
  const supports=[],after=[],bounds=[],bins=[],moves=new Uint32Array(queue.length);
  // Fixed screen bins bound storage even when a clipped corner projects far offscreen.
  const cell=(x,span)=>Math.max(0,Math.min(63,Math.floor(x*(64/span))));
  let barrier=queue.length,active=false;
  for(let i=queue.length-1;i>=0;i--){
    const key=queue[i].startingFace;
    if(key<0){(supports[-key]??=[]).push(i);active=true;}
    if(!active)continue;
    const rect=bounds[i]=box(queue[i]);
    if(!rect){barrier=i;continue;}
    const left=cell(rect[0],width),right=cell(rect[2],width);
    const top=cell(rect[1],height),bottom=cell(rect[3],height);
    const target=key>0 && supports[key]?.find(j=>intersects(rect,bounds[j]) && overlap(queue[i],queue[j]));
    if(target && target<barrier){
      let safe=true;
      for(let y=top;y<=bottom && safe;y++)for(let x=left;x<=right && safe;x++){
        const row=bins[y*64+x];
        if(!row)continue;
        for(let k=row.length-1;k>=0 && row[k]<target;k--){
          const j=row[k];
          if(moves[j]>=target || queue[j].startingFace===-key)continue;
          if(intersects(rect,bounds[j]) && (queue[j].startingFace!==key || overlap(queue[i],queue[j]))){safe=false;break;}
        }
      }
      if(safe){moves[i]=target;(after[target]??=[]).push(queue[i]);}
    }
    for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++)(bins[y*64+x]??=[]).push(i);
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
