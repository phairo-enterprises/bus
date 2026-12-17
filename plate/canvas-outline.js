import {outlineWidth} from './geometry-outline.js';

// Join duplicate positions along UV/normal seams as well as indexed edges.
// A shared edge can have several opposite vertices. Cache the topology
// across rigid movement and evaluate silhouette coverage in the current view.
const topology=new WeakMap();
export function outlineNeighbors(points,indices){
  const known=topology.get(points);
  if(known?.indices===indices)return known.next;
  const ids=new Uint32Array(points.length),positions=new Map(),edges=new Map();
  const next=new Int32Array(indices.length).fill(-1);
  for(let i=0;i<points.length;i++){
    const p=points[i],key=p.x+'/'+p.y+'/'+p.z;
    if(!positions.has(key))positions.set(key,positions.size);
    ids[i]=positions.get(key);
  }
  let junctions;
  for(let i=0;i<indices.length;i+=3)for(let j=0;j<3;j++){
    const a=ids[indices[i+j]],b=ids[indices[i+(j+1)%3]];
    const key=Math.min(a,b)*points.length+Math.max(a,b),other=edges.get(key);
    if(other===undefined)edges.set(key,i+j);
    else{
      if(next[other]>=0){
        junctions??=new Map();
        if(!junctions.has(key))junctions.set(key,[]);
      }
      next[other]=indices[i+(j+2)%3];
      next[i+j]=indices[other%3?other-1:other+2];
    }
  }
  // A shared rim can join two top panels and both side walls.
  // Only meshes with such junctions need a second scan. A shared list keeps
  // one opposite corner per incidence, regardless of triangle order.
  if(junctions){
    const shared=next.shared=new Map();
    for(let i=0;i<indices.length;i+=3)for(let j=0;j<3;j++){
      const a=ids[indices[i+j]],b=ids[indices[i+(j+1)%3]];
      const key=Math.min(a,b)*points.length+Math.max(a,b);
      const corners=junctions.get(key);
      if(!corners)continue;
      corners.push(indices[i+(j+2)%3]);
      shared.set(i+j,corners);
    }
  }
  topology.set(points,{indices,next});return next;
}

// Homogeneous coordinates keep the side test valid at the optical near plane.
// Two faces spanning opposite sides of the edge form a continuous surface.
function silhouette(a,b,c,d){
  if(!d)return true;
  const x=a.hy*b.d-a.d*b.hy,y=a.d*b.hx-a.hx*b.d,z=a.hx*b.hy-a.hy*b.hx;
  return (x*c.hx+y*c.hy+z*c.d)*(x*d.hx+y*d.hy+z*d.d)>=0;
}
function spansEdge(shared,key,verts,a,b,c){
  const corners=shared.get(key);
  if(corners)for(const index of corners)if(!silhouette(a,b,c,verts[index]))return true;
  return false;
}
function along(p,a,b){
  const x=b.wx-a.wx,y=b.wy-a.wy,z=b.wz-a.wz;
  const dx=p.wx-a.wx,dy=p.wy-a.wy,dz=p.wz-a.wz;
  const u=y*dz-z*dy,v=z*dx-x*dz,w=x*dy-y*dx;
  return u*u+v*v+w*w<=(x*x+y*y+z*z)*1e-12;
}
export function outlineEdges(next,indices,verts,i,p,q,r,boundaryOnly=false,tileJoins=0){
  const a=verts[indices[i]],b=verts[indices[i+1]],c=verts[indices[i+2]];
  let mask=Number(next[i]<0 || silhouette(a,b,c,verts[next[i]])) |
    (next[i+1]<0 || silhouette(b,c,a,verts[next[i+1]])?2:0) |
    (next[i+2]<0 || silhouette(c,a,b,verts[next[i+2]])?4:0);
  // Only the surface changes representation at this edge. Apply this
  // before remapping any later eye or near-plane intersections.
  mask&=~tileJoins;
  if(boundaryOnly)mask&=Number(next[i]<0)|(next[i+1]<0?2:0)|(next[i+2]<0?4:0);
  // Any opposite face across the projected edge makes the surface continuous.
  if(mask && next.shared){
    if((mask&1) && spansEdge(next.shared,i,verts,a,b,c))mask&=~1;
    if((mask&2) && spansEdge(next.shared,i+1,verts,b,c,a))mask&=~2;
    if((mask&4) && spansEdge(next.shared,i+2,verts,c,a,b))mask&=~4;
  }
  if(!mask || (p===a && q===b && r===c))return mask;
  // A clipped polygon can become several triangles. A segment receives
  // ink only when both endpoints still lie on the same original edge.
  function member(v){
    if(v===a)return 5;
    if(v===b)return 3;
    if(v===c)return 6;
    return Number(along(v,a,b)) | (along(v,b,c)?2:0) | (along(v,c,a)?4:0);
  }
  const u=member(p),v=member(q),w=member(r);
  return (u&v&mask?1:0) | (v&w&mask?2:0) | (w&u&mask?4:0);
}

export function paintOutline(ctx,f,pitch,focal,ratio,masked=false){
  const {p,q,r,edges}=f,width=outlineWidth(pitch,focal,f.d);
  const weight=Math.max(1,width)/ratio;
  ctx.save();
  if(!masked && f.clip)ctx.clip(f.clip);
  ctx.globalAlpha=.72*Math.min(1,width);
  ctx.globalCompositeOperation='source-atop';
  ctx.strokeStyle='#000';
  if(f.sphere){
    ctx.lineWidth=weight;
    ctx.beginPath();ctx.arc(f.point.x,f.point.y,Math.max(0,r-weight*.5),0,Math.PI*2);ctx.stroke();
  }else{
    // Immediate mark strokes follow the same closed triangle's fill.
    // Canvas retains that path across fill and save. Deferred ink rebuilds it.
    if(!masked || !f.markContour){
      ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.lineTo(r.x,r.y);ctx.closePath();
    }
    ctx.clip();
    if(!masked && f.masks)for(const path of f.masks)ctx.clip(path,'evenodd');
    ctx.lineWidth=2*weight;
    if(f.markContour){ctx.stroke(f.markContour.path);ctx.restore();return;}
    ctx.beginPath();
    if(edges&1){ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);}
    if(edges&2){ctx.moveTo(q.x,q.y);ctx.lineTo(r.x,r.y);}
    if(edges&4){ctx.moveTo(r.x,r.y);ctx.lineTo(p.x,p.y);}
    ctx.stroke();
  }
  ctx.restore();
}

// Build visible boundary paths for the separate rim and numeral of each seat.
// Reuse the path inside each face's own clipped paint, including triangles
// within stroke distance of an adjacent physical edge.
export function startingContours(ends){
  let seat=0,key=-1,part;
  return (index,face)=>{
    const pos=index/3;
    while(pos>=ends[seat])seat++;
    const id=seat*2+Number(pos-(ends[seat-1]??0)>=16);
    if(id!==key){key=id;part={};}
    face.markContour=part;
    const {p,q,r,edges}=face;
    if(!edges)return;
    const path=part.path??=new Path2D();
    if(edges&1){path.moveTo(p.x,p.y);path.lineTo(q.x,q.y);}
    if(edges&2){path.moveTo(q.x,q.y);path.lineTo(r.x,r.y);}
    if(edges&4){path.moveTo(r.x,r.y);path.lineTo(p.x,p.y);}
  };
}
