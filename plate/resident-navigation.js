import {plateFloorAt,platesAtFixed,plateContains} from './tectonic-plates.js?v=void-20261202-1';

const radius=16;
const inside=(p,x,z)=>x>=p.minX && x<=p.maxX && z>=p.minZ && z<=p.maxZ;
const span=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const point=(p,x,z)=>({x,y:Math.round(plateFloorAt(p,x,z)),z});

// Clip the complete center line against the solid expanded by the sphere radius.
export function crosses(a,b,left,right,near,far,leaveContact=false) {
  if((a.x<left && b.x<left) || (a.x>right && b.x>right) ||
     (a.z<near && b.z<near) || (a.z>far && b.z>far))return false;
  let start=0,end=1;
  const dx=b.x-a.x,dz=b.z-a.z;
  if(dx){
    const u=(left-a.x)/dx,v=(right-a.x)/dx;
    start=Math.max(start,Math.min(u,v));end=Math.min(end,Math.max(u,v));
  }
  if(dz){
    const u=(near-a.z)/dz,v=(far-a.z)/dz;
    start=Math.max(start,Math.min(u,v));end=Math.min(end,Math.max(u,v));
  }
  // A body clipped against a face can depart outward. Only an intersection
  // confined to the original point is safe, never an inward or tangent leg.
  return start<=end && (!leaveContact || end>0);
}
export function residentPathBlocked(a,b,solids,leaveContact=false) {
  return solids.some(s=>s.top<=Math.max(a.y,b.y) &&
    crosses(a,b,s.x-s.halfWidth-radius,s.x+s.halfWidth+radius,s.z-s.halfDepth-radius,s.z+s.halfDepth+radius,leaveContact));
}

// A sparse Strawman report supplies motion, not permission to cross a gap.
// Stop at the last supported point on the observed deck. The next actual
// report, including a jump or a change of deck, always wins.
export function supportedForecast(map,peer,goal){
  if(!map?.space?.plates)return {...peer,x:goal.x,z:goal.z,approximate:true};
  const walls=map.space.solids??[],dx=goal.x-peer.x,dz=goal.z-peer.z;
  let best=0,result=peer;
  for(const p of platesAtFixed(map,peer.x,peer.z,1)){
    if(Math.abs(plateFloorAt(p,peer.x,peer.z)-peer.y)>1)continue;
    let lo=0,hi=1;
    for(let i=0;i<12;i++){
      const t=i?(lo+hi)/2:1,x=peer.x+t*dx,z=peer.z+t*dz;
      const y=plateFloorAt(p,x,z);
      if(!plateContains(p,x,z) || residentPathBlocked(peer,{x,y,z},walls)){hi=t;continue;}
      lo=t;
      if(t>best){result={...peer,x,y,z,approximate:true};best=t;}
      if(t===1)return result;
    }
  }
  return result;
}

// Build a shared visibility graph once per layout. An edge belongs to a
// single convex deck. Two decks share a node only at a common floor height.
// No straight-line shortcut between stacked decks or across a missing lip.
export function createResidentNavigation(grounds,solids,{cornerMargin=0,leaveContact=false,trackWalls=false}={}){
  const decks=new Map(),goals=new Map();
  const tracked=[];
  function wallsOn({minX,minZ,maxX,maxZ},obstacles){
    return obstacles.filter(s=>s.x+s.halfWidth+radius>=minX && s.x-s.halfWidth-radius<=maxX &&
      s.z+s.halfDepth+radius>=minZ && s.z-s.halfDepth-radius<=maxZ);
  }
  // Save only graph and destination tests, including rejected connections.
  // A resident's first step is always tested against the current home walls.
  function open(a,b,d){
    const blocked=residentPathBlocked(a,b,d.walls);
    d.tests?.push({a,b,blocked});
    return !blocked;
  }
  function attach(d,n){
    for(const other of d.nodes)if(open(n.p,other.p,d)){
      const cost=span(n.p,other.p);
      n.links.push({to:other,cost,surface:d.surface});
      other.links.push({to:n,cost,surface:d.surface});
    }
    d.nodes.push(n);
  }
  function join(a,b){
    const p=a.surface,q=b.surface;
    const x0=Math.ceil(Math.max(p.minX,q.minX)),x1=Math.floor(Math.min(p.maxX,q.maxX));
    const z0=Math.ceil(Math.max(p.minZ,q.minZ)),z1=Math.floor(Math.min(p.maxZ,q.maxZ));
    if(x1<x0 || z1<z0 || Math.max(x1-x0,z1-z0)<2*radius)return;
    const across=x1-x0>z1-z0;
    for(const f of [.5,.25,.75,.125,.875]){
      const x=Math.round(x0+(x1-x0)*(across?f:.5)),z=Math.round(z0+(z1-z0)*(across?.5:f));
      if(Math.abs(plateFloorAt(p,x,z)-plateFloorAt(q,x,z))>1e-6)continue;
      const anchor=point(p,x,z);
      if(!open(anchor,anchor,a) || !open(anchor,anchor,b))continue;
      const n={p:anchor,links:[]};
      attach(a,n);attach(b,n);return;
    }
  }
  // Sweep only overlapping slabs. Large distant districts must not add a
  // quadratic scan to the first frame at spawn.
  const active=[];
  for(const surface of [...grounds].sort((a,b)=>a.minX-b.minX)){
    if(surface.corners || surface.drifting || surface.workshop || surface.region==='basin-skin' ||
        surface.maxX-surface.minX<radius || surface.maxZ-surface.minZ<radius)continue;
    const {minX,minZ,maxZ}=surface;
    const walls=wallsOn(surface,solids);
    const d={surface,walls,nodes:[]};
    if(trackWalls){
      tracked.push(d);
      if(walls.length){
        d.walls=walls.map(s=>({...s}));
        d.tests=[];
      }
    }
    for(const s of walls){
      for(const x of [Math.floor(s.x-s.halfWidth)-radius-2,Math.ceil(s.x+s.halfWidth)+radius+2])
        for(const z of [Math.floor(s.z-s.halfDepth)-radius-2,Math.ceil(s.z+s.halfDepth)+radius+2]){
          if(!inside(surface,x-cornerMargin,z-cornerMargin) || !inside(surface,x+cornerMargin,z+cornerMargin))continue;
          const corner=point(surface,x,z);
          if(open(corner,corner,d) && !d.nodes.some(n=>n.p.x===x && n.p.z===z))attach(d,{p:corner,links:[]});
        }
    }
    for(let i=active.length-1;i>=0;i--){
      const other=active[i],p=other.surface;
      if(p.maxX<minX){active.splice(i,1);continue;}
      if(p.maxZ>=minZ && p.minZ<=maxZ)join(d,other);
    }
    active.push(d);
    decks.set(surface.id,d);
  }
  // Search backwards so every household visiting a counter shares its tree.
  function paths(d,target){
    const best=new Map(),queue=[];
    for(const n of d.nodes)if(open(n.p,target,d)){
      best.set(n,{cost:span(n.p,target),next:null,surface:d.surface});queue.push(n);
    }
    for(let i=0;i<queue.length;i++){
      const n=queue[i],prefix=best.get(n).cost;
      for(const edge of n.links){
        const cost=prefix+edge.cost;
        if(cost>=(best.get(edge.to)?.cost??Infinity))continue;
        best.set(edge.to,{cost,next:n,surface:edge.surface});queue.push(edge.to);
      }
    }
    return best;
  }
  function destination(placeId,target){
    const key=[placeId,target.x,target.z].join('/');
    if(!goals.has(key))goals.set(key,paths(decks.get(placeId),target));
    return goals.get(key);
  }
  function route(home,start,placeId,target){
    const from=decks.get(home.id),to=decks.get(placeId);
    if(!from || !to || !inside(from.surface,start.x,start.z) || !inside(to.surface,target.x,target.z) ||
      Math.abs(plateFloorAt(to.surface,target.x,target.z)-target.y)>1e-6)return null;
    if(from===to && !residentPathBlocked(start,target,from.walls,leaveContact))return [{point:target,surface:from.surface}];
    const routes=destination(placeId,target);
    let node,cost=Infinity;
    for(const n of from.nodes){
      const path=routes.get(n);
      if(!path)continue;
      const length=span(start,n.p)+path.cost;
      if(length<cost && !residentPathBlocked(start,n.p,from.walls,leaveContact)){node=n;cost=length;}
    }
    if(!node)return null;
    const result=[{point:node.p,surface:from.surface}];
    while(node){
      const {next,surface}=routes.get(node);
      result.push({point:next?.p??target,surface});node=next;
    }
    return result;
  }
  // A deck can have an attached walkway even if its center is inside a
  // cabinet. Check connectivity without assuming a particular starting pose.
  route.connected=(id,placeId,target)=>{
    const from=decks.get(id),to=decks.get(placeId);
    if(!from || !to || !inside(to.surface,target.x,target.z) ||
        Math.abs(plateFloorAt(to.surface,target.x,target.z)-target.y)>1e-6)return false;
    if(from===to)return true;
    const routes=destination(placeId,target);
    return from.nodes.some(n=>routes.has(n));
  };
  // The caller guarantees the same fixed decks. A wall can move within a
  // pixel and still cut a segment, even with identical integer corner nodes.
  if(trackWalls)route.refreshWalls=next=>{
    const updates=[];
    for(const d of tracked){
      const walls=wallsOn(d.surface,next);
      if(walls.length!==d.walls.length)return false;
      let moved=false;
      for(let i=0;i<walls.length;i++){
        const s=walls[i],p=d.walls[i];
        if(s.x===p.x && s.z===p.z && s.halfWidth===p.halfWidth && s.halfDepth===p.halfDepth && s.top===p.top)continue;
        if(Math.floor(s.x-s.halfWidth)!==Math.floor(p.x-p.halfWidth) ||
           Math.ceil(s.x+s.halfWidth)!==Math.ceil(p.x+p.halfWidth) ||
           Math.floor(s.z-s.halfDepth)!==Math.floor(p.z-p.halfDepth) ||
           Math.ceil(s.z+s.halfDepth)!==Math.ceil(p.z+p.halfDepth))return false;
        moved=true;
      }
      if(!moved)continue;
      for(const {a,b,blocked} of d.tests)if(residentPathBlocked(a,b,walls)!==blocked)return false;
      updates.push([d,walls.map(s=>({...s}))]);
    }
    for(const [d,walls] of updates)d.walls=walls;
    return true;
  };
  return route;
}
