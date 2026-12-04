// The workshop supplies selected component projections relative to a docking
// edge. Keep the walkable city foundation independent of these contact boxes.
export function validateAttachments(parts){
  if(parts==null)return;
  if(![-1,1].includes(parts.side)||!Array.isArray(parts.boxes)||!parts.boxes.every(r=>r&&
    [r.minX,r.maxX,r.minZ,r.maxZ].every(n=>Number.isSafeInteger(n)&&Math.abs(n)<=2**30)&&
    r.minX<=r.maxX&&r.minZ<=r.maxZ))throw Error('Invalid city attachment footprint.');
}

// Rectilinear union area counts stacked/overlapping physical projections once;
// empty gaps within their overall extents do not increase the mass.
function unionArea(boxes){
  if(boxes.length===1){const b=boxes[0];return (b.maxX-b.minX)*(b.maxZ-b.minZ);}
  const edges=[];
  for(const b of boxes)if(b.minX<b.maxX&&b.minZ<b.maxZ)edges.push([b.minX,1,b],[b.maxX,-1,b]);
  edges.sort((a,b)=>a[0]-b[0]);
  let x=edges[0]?.[0]??0,area=0;
  const active=new Set();
  for(const [edge,sign,box] of edges){
    if(edge>x){
      const spans=[...active].sort((a,b)=>a.minZ-b.minZ);
      let high=-Infinity,total=0;
      for(const b of spans){total+=Math.max(0,b.maxZ-Math.max(high,b.minZ));high=Math.max(high,b.maxZ);}
      area+=(edge-x)*total;x=edge;
    }
    if(sign===1)active.add(box);else active.delete(box);
  }
  if(!Number.isSafeInteger(area))throw Error('City footprint exceeds supported integer area.');
  return area;
}
export function physicalFootprint(halfWidth,halfDepth,attachments){
  const foundation={minX:-halfWidth,maxX:halfWidth,minZ:-halfDepth,maxZ:halfDepth};
  const bounds={...foundation},footprint=[foundation];
  if(attachments)for(const b of attachments.boxes){
    const dx=attachments.side*halfWidth;
    const r={minX:b.minX+dx,maxX:b.maxX+dx,minZ:b.minZ,maxZ:b.maxZ};
    bounds.minX=Math.min(bounds.minX,r.minX);bounds.maxX=Math.max(bounds.maxX,r.maxX);
    bounds.minZ=Math.min(bounds.minZ,r.minZ);bounds.maxZ=Math.max(bounds.maxZ,r.maxZ);
    footprint.push(r);
  }
  return {bounds:Object.freeze(bounds),footprint:Object.freeze(footprint.map(Object.freeze)),mass:unionArea(footprint)};
}

const trees=new WeakMap(),sections=new WeakMap();
// Reuse each rigid assembly's local spatial index throughout its route.
function index(rects){
  let root=trees.get(rects);
  if(root)return root;
  function branch(items){
    const bounds={...items[0]};
    for(const r of items){
      bounds.minX=Math.min(bounds.minX,r.minX);bounds.maxX=Math.max(bounds.maxX,r.maxX);
      bounds.minZ=Math.min(bounds.minZ,r.minZ);bounds.maxZ=Math.max(bounds.maxZ,r.maxZ);
    }
    const node={bounds,count:items.length};
    if(items.length<=6)node.items=items;
    else{
      const x=(bounds.maxX-bounds.minX)>=(bounds.maxZ-bounds.minZ);
      items.sort(x?(a,b)=>a.minX+a.maxX-b.minX-b.maxX:(a,b)=>a.minZ+a.maxZ-b.minZ-b.maxZ);
      const mid=Math.floor(items.length/2);
      node.left=branch(items.slice(0,mid));node.right=branch(items.slice(mid));
    }
    return node;
  }
  root=branch(rects.slice());trees.set(rects,root);return root;
}
function visitPairs(a,b,mayMeet,visit){
  if(!mayMeet(a.bounds,b.bounds))return false;
  if(a.items&&b.items){
    for(const p of a.items)for(const q of b.items)if(mayMeet(p,q)&&visit(p,q))return true;
    return false;
  }
  if(!a.items&&(b.items||a.count>=b.count))return visitPairs(a.left,b,mayMeet,visit)||visitPairs(a.right,b,mayMeet,visit);
  return visitPairs(a,b.left,mayMeet,visit)||visitPairs(a,b.right,mayMeet,visit);
}

function overlap(a,b,x,z,touch){
  const gap=Math.max(a.minX-b.maxX-x,x-a.maxX+b.minX,a.minZ-b.maxZ-z,z-a.maxZ+b.minZ);
  return touch?gap<=0:gap<0;
}
export function cityOverlap(a,b,x,z,touch=false){
  if(!overlap(a.bounds,b.bounds,x,z,touch))return false;
  if(a.footprint.length===1&&b.footprint.length===1)return true;
  return visitPairs(index(a.footprint),index(b.footprint),(p,q)=>overlap(p,q,x,z,touch),()=>true);
}
// At the fixed cross-axis coordinate, merge forbidden intervals of all
// physical components. The spaces between selected pieces remain open.
export function contactIntervals(a,b,axis,cross){
  let others=sections.get(a.footprint);
  if(!others){others=new WeakMap();sections.set(a.footprint,others);}
  let pair=others.get(b.footprint);
  if(!pair){pair={};others.set(b.footprint,pair);}
  if(pair[axis]?.cross===cross)return pair[axis].merged;
  const starts=new Map();
  const min=axis==='x'?'minZ':'minX',max=axis==='x'?'maxZ':'maxX';
  const mayMeet=(p,q)=>p[min]-q[max]<cross&&cross<p[max]-q[min];
  const collect=(p,q)=>{
    const lo=axis==='x'?p.minX-q.maxX:p.minZ-q.maxZ;
    const hi=axis==='x'?p.maxX-q.minX:p.maxZ-q.minZ;
    if(hi>(starts.get(lo)??-Infinity))starts.set(lo,hi);
    return false;
  };
  if(mayMeet(a.bounds,b.bounds)){
    if(a.footprint.length===1&&b.footprint.length===1)collect(a.footprint[0],b.footprint[0]);
    else visitPairs(index(a.footprint),index(b.footprint),mayMeet,collect);
  }
  const spans=[...starts];
  spans.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const merged=[];
  for(const pair of spans){
    const last=merged.at(-1);
    if(last&&pair[0]<last[1])last[1]=Math.max(last[1],pair[1]);
    else merged.push(pair);
  }
  pair[axis]={cross,merged};
  return merged;
}
export function contactEscape(a,b,axis,start,end,cross,sweep){
  const spans=contactIntervals(a,b,axis,cross);
  if(sweep&&start<end){
    const hit=spans.find(([lo])=>start<=lo&&lo<end);
    if(hit)return {value:hit[0],entered:true};
  }
  if(sweep&&start>end){
    for(let i=spans.length-1;i>=0;i--)if(end<spans[i][1]&&spans[i][1]<=start)return {value:spans[i][1],entered:true};
  }
  const hit=spans.find(([lo,hi])=>lo<end&&end<hi);
  if(!hit)return null;
  if(start<=hit[0])return {value:hit[0],entered:true};
  if(start>=hit[1])return {value:hit[1],entered:true};
  return {value:end-hit[0]<hit[1]-end?hit[0]:hit[1],entered:false};
}

// Return the first integer tick inside a diagonal contact. Component bounds
// predict a candidate interval; only an actual subpixel overlap earns damage.
export function diagonalContactTick(a,b,x,z,dx,dz,duration,position){
  if(duration<=1)return duration;
  let first=duration;
  function inspect(p,q){
    let enter=0,leave=1;
    for(const [origin,velocity,lo,hi] of [[x,dx,p.minX-q.maxX,p.maxX-q.minX],[z,dz,p.minZ-q.maxZ,p.maxZ-q.minZ]]){
      if(!velocity){if(origin<=lo||origin>=hi)return;continue;}
      const s=(lo-origin)/velocity,t=(hi-origin)/velocity;
      enter=Math.max(enter,Math.min(s,t));leave=Math.min(leave,Math.max(s,t));
    }
    if(enter>=leave||enter*duration>=first||overlap(p,q,x,z,false))return;
    let high=Math.min(duration,Math.ceil((enter+leave)*duration/2)),low=0;
    const occupied=t=>{const r=position(t);return overlap(p,q,r.x,r.z,false);};
    if(!occupied(high))return;
    while(high-low>1){const mid=Math.floor((low+high)/2);if(occupied(mid))high=mid;else low=mid;}
    first=Math.min(first,high);
  }
  const x0=Math.min(x,x+dx),x1=Math.max(x,x+dx),z0=Math.min(z,z+dz),z1=Math.max(z,z+dz);
  if(x0>a.bounds.maxX-b.bounds.minX||x1<a.bounds.minX-b.bounds.maxX||
    z0>a.bounds.maxZ-b.bounds.minZ||z1<a.bounds.minZ-b.bounds.maxZ)return first;
  const mayMeet=(p,q)=>x0<p.maxX-q.minX&&x1>p.minX-q.maxX&&z0<p.maxZ-q.minZ&&z1>p.minZ-q.maxZ;
  if(a.footprint.length===1&&b.footprint.length===1)inspect(a.footprint[0],b.footprint[0]);
  else visitPairs(index(a.footprint),index(b.footprint),mayMeet,(p,q)=>{inspect(p,q);return first===1;});
  return first;
}
