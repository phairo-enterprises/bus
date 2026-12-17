// The gold line is advice, never a gate receipt. Every transfer between
// routes uses an actual common landing. Main roads can be driven either way.
import {walks} from './approaches.js';
import {distance} from './atlas.js';
const cache=new WeakMap();
const byNumber=n=>'rat-'+String(n).padStart(3,'0')+'/';
const area=p=>+p.id.slice(4,7);
function closest(points,spot,support){
 let best=Infinity,index=0;
 for(const [i,p] of points.entries()){
  const d=distance(p,spot)+(support&&support!==p.support?90:0);
  if(d<best){index=i;best=d;}
 }
 return {index,d:best};
}
function network(model){
 if(cache.has(model))return cache.get(model);
 const {table}=model.atlas,road=table[86].path.slice(0,-1);
 const landing=new Map(road.map((p,i)=>[p.sharedWith,i]));
 const lanes=new Map();
 function resolve(n,list){
  return list.split(' ').map(key=>{
   const id=byNumber(n)+key;
   if(n===1&&key.startsWith('seat-'))return {...model.lineup.seats[+key.slice(5)-1],id};
   const p=model.ctx.sites.get(id);
   if(!p)throw Error('Unmapped approach '+id);
   return p;
  });
 }
 for(const q of table){
  if(q.number===87)continue;
  const [enter,exit]=q.number===1&&model.surveyLine?
   [[q.points.find(p=>p.id==='rat-001/canopy-return'),...q.path.slice(0,-1).reverse()],
    resolve(1,'finish gate-3 canopy-return')]:walks[q.number].map(v=>resolve(q.number,v));
  if(q.number===1&&model.raceLine){
   // The old audience walk ends at the gallery. On this registration the
   // entry is the starting line. Reverse the actual board path at the common
   // hook, retaining the same street landing, exit and endpoint validation.
   const hook=enter.findIndex(p=>p.id==='rat-001/hook');
   const opening=q.path.indexOf(enter[hook]);
   if(hook<0||opening<1)throw Error('Missing Jungle approach');
   enter.splice(hook+1,enter.length-hook-1,...q.path.slice(0,opening).reverse());
  }
  const on=landing.get(exit.at(-1).id),off=landing.get(enter[0].id);
  if(enter.at(-1)!==q.entry||exit[0]!==q.terminal||on==null||off==null)
   throw Error('Unknown transfer '+q.title);
  lanes.set(q.number,{enter,exit,on,off});
 }
 const result={road,lanes};
 cache.set(model,result);return result;
}
function street(road,i,j,sign){
 const path=[road[i]];
 let length=0;
 while(i!==j){
  const next=(i+sign+road.length)%road.length;
  length+=distance(road[i],road[next]);i=next;
  path.push(road[i]);
 }
 return {path,length};
}
export function exchange(model,n){
 return network(model).lanes.get(n);
}
export function passage(model,n,m,{direction=0,at=null}={}){
 const {road,lanes}=network(model);
 const a=lanes.get(n),b=lanes.get(m);
 const start=at??a?.on??0,end=b?.off??0;
 const left=street(road,start,end,-1),right=street(road,start,end,1);
 const onward=direction?direction>0:right.length<=left.length;
 const span=onward?right:left;
 const exit=at==null&&a?a.exit:[],enter=b?.enter??[];
 const path=[...exit,...span.path.slice(exit.length?1:0)];
 if(enter.length){
  // Keep the destination's own name on a single-contact exit. A borrowed
  // street ID is correct on the road but misleading at the local start.
  if(path.at(-1)?.sharedWith===enter[0].id)path.pop();
  path.push(...enter);
 }
 return {exit,span:span.path,enter,direction:onward?1:-1,path};
}
function through(model,n,goal,spot,support){
 const {table}=model.atlas;
 const local=table[n-1].path;
 const {road}=network(model);
 // At a real intersection the shoulder can belong to the neighboring
 // district. Selecting a destination must not return us to the last start.
 const roadHere=closest(road,spot,support);
 if(n===87||roadHere.d<88){
  return passage(model,87,goal,{at:roadHere.index}).path;
 }
 const {exit,enter}=exchange(model,n);
 const out=passage(model,n,goal).path,base=closest(local,spot,support);
 const x=closest(exit,spot,support),e=closest(enter,spot,support);
 if(x.d<=base.d&&x.d<=e.d)return out.slice(x.index);
 if(e.d<base.d)return [...enter.slice(e.index),...local.slice(1,-1),...out];
 return [...local.slice(base.index,-1),...out];
}
// Four outward stops. Return along the same street without repeating
// the three local circuits. The path is also the recorded movement witness.
export const jungleStops=[1,25,99,3,37,1];
export function jungleCircuit(model){
 const {table}=model.atlas,plan=table[0].path.slice();
 function add(path){
  for(const p of path){
   const a=plan.at(-1);
   if(a.support===p.support&&a.x===p.x&&a.y===p.y&&a.z===p.z)continue;
   plan.push(p);
  }
 }
 for(let i=1;i<jungleStops.length;i++){
  const n=jungleStops[i],trip=passage(model,jungleStops[i-1],n);
  add(trip.exit);add(trip.span);add(trip.enter);
  if(n!==1)add(table[n-1].path);
 }
 return plan;
}
export function directions(model,n,{spot=null,support=null,physical=null,reverse=false,tour=false,via=null}={}){
 const main=model.atlas.table[n-1].path;
 let plan=tour?jungleCircuit(model):reverse&&n===87?[...main].reverse():main;
 if(via)plan=via;
 else if(spot&&!tour){
  const i=closest(plan,spot,support);
  if(i.d<98||!physical||n===physical)plan=plan.slice(i.index);
  else{
   const walk=through(model,physical,n,spot,support);
   plan=walk.concat(plan.slice(1));
  }
 }
 let next=0;
 function follow(body,foot){
  const radius=85;
  // Do not skip over a C bend just because its return is physically nearby.
  // Catch up on a missed mark only after reaching a different named support.
  while(next<plan.length&&distance(body,plan[next])<=radius)next++;
  if(!tour&&foot&&next<plan.length&&foot!==plan[next].support&&foot!==plan[next-1]?.support){
   for(let i=next+1;i<Math.min(next+9,plan.length);i++){
    if(foot===plan[i].support&&distance(body,plan[i])<=radius){
     next=i+1;break;
    }
   }
  }
  return plan[next]??null;
 }
 return {plan,follow,get target(){return plan[next]??null;},get index(){return next;},
  get region(){return plan[next]?area(plan[next]):n;}};
}
