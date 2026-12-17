import {PLATE_SCALE as S} from './plate-movement.js';
import {workshopVerticalSpan} from './workshop-contacts.js';

// The downhill boards, the underside of the T and the plank overlap in XZ.
// Sample complete foot and head clearance in each column. Keep distinct
// heights. The graph suggests stick aims only. Native contacts decide motion.
export function jungleApproach(map,basin){
  const {space,sharedJungle:{lineup,coins}}=map;
  const {seats,start:[x0,y0,z0]}=lineup;
  const r=space.radius,d=2*r;
  const left=Math.min(...seats.map(p=>p.x))-6*d,right=Math.max(...seats.map(p=>p.x))+6*d;
  const rear=Math.min(...seats.map(p=>p.z))-d,front=basin.minZ+15*d;
  const high=Math.min(...seats.map(p=>p.y))-4*d;
  const stride=Math.ceil((right-left)/d)+6;
  const columns=new Map(),grid=new Map();
  for(const s of space.roundSolids){
    if(s.top>=basin.floor||s.bottom<=high||s.x-s.halfWidth>right+r||s.x+s.halfWidth<left-r||
       s.z-s.halfDepth>front+r||s.z+s.halfDepth<rear-r)continue;
    const i0=Math.ceil((Math.max(left,s.x-s.halfWidth-r)-x0)/d);
    const i1=Math.floor((Math.min(right,s.x+s.halfWidth+r)-x0)/d);
    const j0=Math.ceil((Math.max(rear,s.z-s.halfDepth-r)-z0)/d);
    const j1=Math.floor((Math.min(front,s.z+s.halfDepth+r)-z0)/d);
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
      const x=x0+i*d,z=z0+j*d,hit=workshopVerticalSpan(s,x*S,z*S,r*S,S);
      if(!hit)continue;
      const key=i+j*stride;
      let faces=columns.get(key);
      if(!faces)columns.set(key,faces=new Map());
      const p=faces.get(s.owner);
      if(!p)faces.set(s.owner,{x,z,y:hit.top/S,bottom:hit.bottom/S,id:s.owner});
      else{
        p.y=Math.min(p.y,hit.top/S);
        p.bottom=Math.max(p.bottom,hit.bottom/S);
      }
    }
  }
  const ends=[];
  for(let j=Math.ceil((rear-z0)/d);j<=(front-z0)/d;j++){
    for(let i=Math.ceil((left-x0)/d);i<=(right-x0)/d;i++){
      const key=i+j*stride,x=x0+i*d,z=z0+j*d;
      const spans=[...(columns.get(key)?.values()??[])];
      if(z>=basin.minZ&&x>=basin.minX&&x<=basin.maxX)
        spans.push({x,z,y:basin.floor,id:basin.id,bottom:basin.floor+basin.thickness});
      const clear=spans.filter(p=>!spans.some(s=>s.y<p.y&&s.bottom>p.y-d));
      if(clear.length)grid.set(key,clear);
    }
  }

  // A gap on the approach may require a jump onto a neighboring support.
  // Prefer wide, gradual connections over gaps and steep edges. Descend on
  // the exposed banks. The plate below a board is not a second walkable lip.
  const k=stride,near=[-1,1,-k,k,k-1,k+1,-k-1,-k+1];
  const gaps=[-2,2,2*k,-2*k,2*k-1,2*k+1,1-2*k,-2*k-1,-k-2,2-k,k+2,k-2];
  const steps=[...near,...gaps];
  for(const [key,nodes] of grid)for(const p of nodes){
    p.incoming=[];
    p.covered=nodes.some(a=>a.y>=0&&a.y<p.y);
    if(p.id===basin.id&&p.z>front-d)ends.push(p);
    let flat=0;
    for(const delta of steps)for(const q of grid.get(key+delta)??[]){
      const dy=q.y-p.y,run=Math.hypot(p.x-q.x,p.z-q.z);
      if(run<2*d&&(Math.abs(dy)<=run*.55||p.id===q.id))flat++;
      if((run>=2*d&&p.z>z0)||dy>run*2.75||(dy< -run*3&&p.id!==basin.id))continue;
      const grade=p.id===basin.id?0:Math.abs(dy)*.55+Math.max(0,Math.abs(dy)-run*.4)*2.8;
      p.incoming.push({from:q,cost:run+grade+(run>=2*d?d*3:0)});
    }
    p.edge=3*(near.length-Math.min(near.length,flat));
  }
  // One reverse search serves every starting position. A racer chooses its
  // own connection again from its actual feet after each steering decision.
  function search(queue,goal){
    const down=goal==='descent';
    for(const p of queue)p[goal]={cost:down?Math.hypot(coins[0].x-p.x,coins[0].z-p.z):0};
    for(let i=0;i<queue.length;i++){
      const p=queue[i];
      for(const {from:q,cost:length} of p.incoming){
        if(q.z>p.z||down&&(q.covered||q.z<z0||q.y>=basin.floor-1.5*d&&q.id!==basin.id))continue;
        const cost=p[goal].cost+length+p.edge;
        if(q[goal]&&q[goal].cost<=cost)continue;
        q[goal]={cost,next:p};
        queue.push(q);
      }
    }
  }
  const starts=grid.get(0)?.filter(p=>p.y===y0)??[];
  search(starts,'line');
  search(ends,'descent');
  if(!starts[0]?.descent)throw Error('No connection from the Jungle grid to the course.');
  for(const nodes of grid.values())for(const p of nodes)p.incoming=null;

  const close=[0,...near];
  function nearest(p,goal){
    const center=Math.round((p.x-x0)/d)+k*Math.round((p.z-z0)/d);
    let best=Infinity,chosen;
    for(const delta of close)for(const q of grid.get(center+delta)??[]){
      if(!q[goal])continue;
      const distance=Math.hypot(q.x-p.x,q.z-p.z);
      const cost=distance*1.16+2*Math.abs(p.y-q.y)+q[goal].cost;
      if(cost<best){chosen=q;best=cost;}
    }
    return chosen;
  }
  function approach(racer,p){
    if(!racer.down&&p.z>=z0-r&&Math.abs(p.x-x0)<=2*d)racer.down=true;
    if(racer.down&&p.grounded&&p.y===basin.floor&&p.z>=basin.minZ)return null;
    const goal=racer.down?'descent':'line',from=nearest(p,goal);
    let aim=from;
    if(!aim)aim=racer.down?{x:p.x,z:front}:{x:x0,z:z0};
    else{
      for(let n=0;n<4&&aim[goal].next&&Math.hypot(p.x-aim.x,p.z-aim.z)<d*3;n++)aim=aim[goal].next;
      if(racer.down&&!aim[goal].next&&p.z>=aim.z-d)aim={x:p.x,z:p.z+d};
    }
    return {aim,jump:from&&Math.abs(from.y-p.y)<r&&aim.y<p.y-d*1.12};
  }

  // Read the same reverse searches from the live player's feet. Keep the
  // graph private. A route is a set of aims, never a list of body poses.
  approach.route=(p,seat)=>{
    const points=[];
    let goal=(seat||p.z<z0-r)?'line':'descent';
    let node=nearest(p,goal);
    if(seat&&Math.hypot(p.x-seat.x,p.y-seat.y,p.z-seat.z)<=3*d)return [seat];
    if(!node)return [];
    for(;;){
      if(seat&&Math.hypot(node.x-seat.x,node.y-seat.y,node.z-seat.z)<=2*d){
        points.push(seat);
        return points;
      }
      const next=node[goal].next;
      points.push({x:node.x,y:node.y,z:node.z,jump:!!next&&
        (Math.hypot(node.x-next.x,node.z-next.z)>=2*d||next.y<node.y-d*1.12)});
      if(next)node=next;
      else if(goal==='line'&&!seat&&node.descent?.next){
        goal='descent';
        node=node.descent.next;
      }
      else return seat?[]:points;
    }
  };
  return approach;
}
