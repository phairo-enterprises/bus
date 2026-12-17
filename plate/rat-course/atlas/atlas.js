// Physical neighbors follow a walk, not adjacent numbers in the manuscript.
// Lookouts, named remixes and unassigned portals never become free travel.
const cache=new WeakMap();
const lerp=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
export const distance=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);
export function chart(model){
 if(cache.has(model))return cache.get(model);
 const {ctx,courses,stops}=model;
 const spine=courses[86].routes.find(p=>p.role==='primary');
 const neighbors=new Map(courses.map(c=>[c.number,new Set()]));
 const join=(a,b)=>{neighbors.get(a).add(b);neighbors.get(b).add(a);};
 const districts=stops.map((stop,i)=>{
  const next=stops[(i+1)%stops.length];
  const lo=spine.sites.indexOf(stop.to),hi=spine.sites.indexOf(next.from,lo+1);
  if(lo<0||hi<=lo)throw Error('Disconnected street '+stop.n);
  const through=spine.sites.slice(lo,hi+1).map(k=>ctx.sites.get(k));
  const spans=through.slice(1).map((q,j)=>distance(through[j],q));
  const length=spans.reduce((a,b)=>a+b,0);
  let d=length/2,k=0;
  while(d>spans[k])d-=spans[k++];
  const a=through[k],b=through[k+1],m=lerp(a,b,d/spans[k]);
  const r=Math.hypot(b.x-a.x,b.z-a.z);
  join(stop.n,next.n);
  return {a:stop.n,b:next.n,from:stop.to,to:next.from,length,through,
   divider:{...m,dx:(a.z-b.z)/r,dz:(b.x-a.x)/r}};
 });
 // Add exactly shared places. Do not collapse the 99 exchanges into one
 // zero-length hub in the district walk. The 87 selector can inspect all.
 for(const b of ctx.blocks.values())if(b.number!==87){
  for(const q of Object.values(b.sites))if(q.sharedWith){
   const target=+q.sharedWith.slice(4,7);
   if(target!==87&&target!==b.number)join(b.number,target);
  }
 }
 // The tree and cave stand on the existing western Jungle shelf.
 join(1,23);join(1,24);join(1,25);
 const table=courses.map(c=>{
  const entry=ctx.sites.get(c.entry),terminal=ctx.sites.get(c.terminal);
  const main=c.number===1&&model.surveyLine?[{sites:model.surveyLine}]:c.number===1?['bank-line','first-out','long-way','rock-turn'].map(k=>c.routes.find(r=>r.id===c.id+'/'+k)):
   c.number===99?[c.routes.find(p=>p.id==='rat-099/way-up')]:c.routes.filter(r=>r.role==='primary'||c.number===92&&r.role==='final');
  const path=main.flatMap((r,i)=>r.sites.slice(i?1:0)).map(k=>ctx.sites.get(k));
  // Show the approach on the real audience and bank. Omit the old trial
  // gates. Each ticket still departs from its own registered plate.
  if(c.number===1&&model.raceLine){
   path.splice(0,path.length,...model.raceLine.map(id=>ctx.sites.get(id)));
  }else if(c.number===1&&!model.surveyLine){
   const seats=[25,17,9,1].map(n=>({...model.lineup.seats[n-1],id:c.id+'/seat-'+n}));
   path.unshift(entry,...seats,c.sites['board-3'],c.sites['board-2'],c.sites['pair-3']);
  }
  if(path[0]!==entry||path.at(-1)!==terminal)throw Error('Chart endpoint mismatch '+c.id);
  const points=Object.values(c.sites);
  return {number:c.number,title:c.title,entry,terminal,path,points,area:c.number===1?'Safe Side Jungle':c.title,
   adjacent:c.number===87?stops.map(s=>s.n):[...neighbors.get(c.number)],extent:c.extent};
 });
 const result={districts,neighbors,table,stops};
 cache.set(model,result);return result;
}
export function outwardRings(model,n,limit=4){
 const {table}=chart(model);
 const queue=[n],hops=new Map([[n,0]]),seen=new Set(),rings=Array.from({length:limit},()=>[]),closures=[];
 for(let j=0;j<queue.length;j++){
  const a=queue[j],d=hops.get(a);
  if(d===limit)continue;
  for(const b of table[a-1].adjacent){
   const key=Math.min(a,b)+'/'+Math.max(a,b);
   if(seen.has(key))continue;
   seen.add(key);
   if(hops.has(b)){closures.push({from:a,to:b,depth:d+1});continue;}
   hops.set(b,d+1);queue.push(b);
   rings[d].push({from:a,to:b});
  }
 }
 return {center:n,rings,closures};
}
