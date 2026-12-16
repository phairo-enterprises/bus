// A level-specific moving support, local to an active, practice heat.
// The common street, quay, switches and survey remain at their fixed points.
// A rider follows the physical deck while supported. A leap releases it.
import {PLATE_SCALE as S,PLATE_HZ as hz} from '../../plate-movement.js';

export const crossings=[500,1210,2040];
export const sailingTime=6*hz;
export const boardingTime=n=>(n===76?40:18)*hz;
const hull=(n,id)=>n===35?/^(stern|deck|bow|board-link-[34]|keel|mast|top-yard|bridge-cabin)$/.test(id):
 /^(coupling|stern|deck|bow|board-link-[678]|car-roof--?[0-1])$/.test(id);
export function voyageStage(base,n,sail){
 if(!sail||![35,76].includes(n))return null;
 const b=base.ratWorld.ctx.blocks.get(n);
 const source=b.plates.filter(p=>hull(n,p.id.slice(b.id.length+1)));
 const ids=new Set(source.map(p=>p.id));
 const local=source.map(p=>({...p,hp:1,corners:p.corners?.map(pair=>pair.slice()),ratCarrier:true}));
 const road=base.space.plates.filter(p=>!ids.has(p.id));
 const space={...base.space,plates:road,movingPlates:[...base.space.movingPlates??[],...local],
  residentSupport:new Map([...road,...local].map(p=>[p.id,p]))};
 const movement={ids,offset:0,level:n,source,local};
 // A changed view rebuilds the case-specific mesh once. Subsequent updates
 // move its origin. Neither the underlying model nor another heat is edited.
 const map={...base,space,sharedJungle:{...base.sharedJungle},
  ratWorld:{...base.ratWorld,movement},worldLayout:{...base.worldLayout,signature:base.worldLayout.signature+';voyage-'+n}};
 sail.departure=boardingTime(n);sail.next=sail.departure+sailingTime;
 sail.arrival=sail.departure;sail.distance=0;
 function advance(t,players){
  if(t<=sail.departure||sail.final!==null||sail.opened===3)return;
  const start=crossings[sail.opened-1]??0;
  const fraction=Math.min(1,Math.max(0,(t-sail.arrival)/sailingTime));
  const offset=start+Math.floor((crossings[sail.opened]-start)*fraction);
  const dx=offset-movement.offset;
  if(dx===0)return;
  if(dx<0||dx>2)throw Error('Invalid vessel increment');
  for(const [i,p] of local.entries()){
   const q=source[i];
   p.minX=q.minX+offset;p.maxX=q.maxX+offset;
   if(p.corners)for(let j=0;j<p.corners.length;j++)p.corners[j][0]=q.corners[j][0]+offset;
  }
  movement.offset=offset;sail.distance=offset;
  for(const r of players.values()){
   if(r.phase!=='running'||!r.body.grounded||!ids.has(r.support))continue;
   r.body.x+=dx*S;r.ridden=(r.ridden??0)+dx;
  }
 }
 return {map,advance,movement};
}
export function standingAboard(n,r){
 const key=r.support?.slice(8);
 return !!r.body.grounded&&(r.support?.startsWith('rat-'+String(n).padStart(3,'0')+'-')&&hull(n,key));
}
