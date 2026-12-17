import {createResidentNavigation,residentPathBlocked} from './resident-navigation.js';

// The resident visibility graph uses rectangles. Clip the surveyed faces
// to the height of a running ball before forming a conservative outline.
// An overhead truss or the bottom of a bridge must not close the floor.
function obstacles(space,decks,y){
  const r=space.radius,top=y-2*r;
  const left=Math.min(...decks.map(p=>p.minX))-r,right=Math.max(...decks.map(p=>p.maxX))+r;
  const near=Math.min(...decks.map(p=>p.minZ))-r,far=Math.max(...decks.map(p=>p.maxZ))+r;
  const bounds=new Map();
  for(const s of space.roundSolids){
    if(s.top>=y||s.bottom<=top||s.x+s.halfWidth<left||s.x-s.halfWidth>right||
       s.z-s.halfDepth>far||s.z+s.halfDepth<near)continue;
    let box=bounds.get(s.owner);
    if(!box)bounds.set(s.owner,box={x0:Infinity,x1:-Infinity,z0:Infinity,z1:-Infinity});
    function add(x,z){
      box.x0=Math.min(box.x0,x);box.x1=Math.max(box.x1,x);
      box.z0=Math.min(box.z0,z);box.z1=Math.max(box.z1,z);
    }
    if(!s.vertices){
      add(s.x-s.halfWidth,s.z-s.halfDepth);
      add(s.x+s.halfWidth,s.z+s.halfDepth);
      continue;
    }
    for(let i=0;i<s.vertices.length;i++){
      const [x0,y0,z0]=s.vertices[i],[x1,y1,z1]=s.vertices[(i+1)%s.vertices.length];
      if(y0>=top&&y0<=y)add(x0,z0);
      for(const h of [top,y]){
        if(Math.min(y0,y1)>=h||Math.max(y0,y1)<=h)continue;
        const t=(h-y0)/(y1-y0);
        add(x0+(x1-x0)*t,z0+(z1-z0)*t);
      }
    }
  }
  const walls=space.solids.filter(s=>s.top<y&&s.bottom>top);
  for(const {x0,x1,z0,z1} of bounds.values()){
    if(x1<x0||x1<left||x0>right||z1<near||z0>far)continue;
    walls.push({top,x:(x0+x1)/2,z:(z0+z1)/2,halfWidth:(x1-x0)/2,halfDepth:(z1-z0)/2});
  }
  return walls;
}

export function jungleGround(map){
  const {space,sharedJungle:course}=map;
  const y=course.coins[0].y,r=space.radius;
  const decks=space.plates.filter(p=>p.region==='basin'&&p.floor===y).sort((a,b)=>a.minZ-b.minZ);
  const floor=p=>decks.find(d=>p.x>=d.minX&&p.x<=d.maxX&&p.z>=d.minZ&&p.z<=d.maxZ);
  const walls=obstacles(space,decks,y);
  const route=createResidentNavigation(decks,walls,{leaveContact:true});
  // Crossing between adjoining decks is possible along their whole common
  // edge. Keep a clear line when the destination lies straight across it.
  function clear(p,q){
    if(residentPathBlocked(p,q,walls,true))return false;
    const a=decks.indexOf(floor(p)),b=decks.indexOf(floor(q)),step=Math.sign(b-a);
    if(a<0||b<0)return false;
    for(let i=a;i!==b;i+=step){
      const u=decks[i],v=decks[i+step],z=Math.max(u.minZ,v.minZ);
      const x=p.x+(q.x-p.x)*(z-p.z)/(q.z-p.z);
      if(z!==Math.min(u.maxZ,v.maxZ)||x<Math.max(u.minX,v.minX)+r||x>Math.min(u.maxX,v.maxX)-r)return false;
    }
    return true;
  }
  function find(p,q){
    if(clear(p,q))return [q];
    const home=floor(p),there=floor(q);
    if(!home||!there)return [];
    // First try a visible crossing toward the goal. The graph can still
    // find another join when the nearest one falls inside a wall.
    if(home!==there){
      const sign=Math.sign(there.minZ-home.minZ),next=decks[decks.indexOf(home)+sign];
      const near=Math.max(home.minX,next.minX)+2*r,far=Math.min(home.maxX,next.maxX)-2*r;
      const x=Math.min(far,Math.max(near,q.x)),z=Math.max(home.minZ,next.minZ);
      const line={x,y,z},after={x,y,z:z+sign*2*r};
      const leg=route(home,p,home.id,line);
      if(leg&&clear(line,after))return [...leg.map(a=>a.point),after];
    }
    return route(home,p,there.id,q)?.map(a=>a.point)??[];
  }
  return {basin:floor(course.coins[0]),find,clear};
}
