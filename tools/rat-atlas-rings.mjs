// Geometric audit only. A manuscript relationship alone is never walked.
import {world} from './rat-atlas-walk.mjs';
import {chart,outwardRings,distance} from '../plate/rat-course/atlas/atlas.js';
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const bearing=(p,q)=>Math.atan2(q.x-p.x,p.z-q.z);
const degrees=x=>(Math.round(180*x/Math.PI)+360)%360;
const delta=(p,q)=>Math.atan2(Math.sin(q-p),Math.cos(q-p));
const round=x=>Math.round(x*1e3)/1e3;
const native=p=>[p.id,round(p.x),round(p.y),round(p.z)];
const short=id=>id.slice(8);
const planar=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const quantize=x=>Math.round(x/5)*5;
const fixed=p=>Math.max(0,Math.min(1,p));
function curve(points){
 const a=points[0],b=points.at(-1),angles=[],segments=[];
 let length=0,run=0,rise=0,fall=0;
 for(let i=1;i<points.length;i++){
  const p=points[i-1],q=points[i],d=planar(p,q),h=p.y-q.y;
  length+=distance(p,q);
  if(d>0){angles.push(bearing(p,q));segments.push({p,q,d,at:run});run+=d;}
  if(h>0)rise+=h;
  else fall-=h;
 }
 if(!angles.length)throw Error('No horizontal length for '+a.id);
 const turns=angles.slice(1).map((h,i)=>delta(angles[i],h));
 const bends=turns.filter(q=>Math.abs(q)>Math.PI/7);
 const turn=turns.reduce((v,q)=>v+q,0),compact=planar(a,b)/run;
 const left=bends.filter(t=>t<0).length,right=bends.length-left;
 const loops=[],seen=new Map();
 // Only a repeated 3D contact closes a literal cycle. Return to the
 // same overhead position with a different floor is an overpass.
 for(const [index,p]of points.entries()){
  const key=[p.x,p.z].join(',');
  const prior=seen.get(key);
  if(prior!==undefined&&index>prior+1){
   const dy=points[prior].y-p.y;
   loops.push({first:prior,second:index,site:p.id,rise:round(dy),kind:dy?'overpass':'cycle'});
  }
  seen.set(key,index);
 }
 const shape=loops.some(p=>p.kind==='cycle')?'closed loop':
  Math.abs(turn)>Math.PI*1.52&&compact<.48?'returning curve':
  compact<.69&&Math.abs(turn)>2.4&&Math.min(left,right)<=1?'open C':
  compact>.985?'straight':bends.length>7?'many turns':Math.min(left,right)>0?'switchback':'open arc';
 const kind={departure:degrees(angles[0]),arrival:degrees(angles.at(-1)),rise:Math.round(rise),fall:Math.round(fall),
  altitudeRange:[Math.round(Math.min(...points.map(p=>-p.y))),Math.round(Math.max(...points.map(p=>-p.y)))],
  length:Math.round(length),run:Math.round(run),net:Math.round(a.y-b.y),left,right,shape,
  angles:bends.map(q=>quantize(q*180/Math.PI)),loops,closureRatio:round(compact)};
 const m=65,samples=[];let k=0;
 for(let j=0;j<m;j++){
  const s=run*j/(m-1);
  while(k+1<segments.length&&s>segments[k].at+segments[k].d)k++;
  const {p,q,d,at}=segments[k],f=fixed((s-at)/d);
  samples.push([p.x+f*(q.x-p.x),p.z+f*(q.z-p.z),p.y+f*(q.y-p.y)]);
 }
 const means=[0,1,2].map(i=>samples.reduce((v,row)=>v+row[i],0)/m);
 const c=samples.map(row=>row.map((u,i)=>u-means[i]));
 const r=Math.sqrt(c.reduce((s,[x,z])=>s+x*x+z*z,0));
 return {kind,samples:c.map(v=>v.map(u=>u/r))};
}
// Normalized Procrustes residual after translation and resampling on a
// constant horizontal arc. Test reflection and reverse travel separately.
export function match(a,b){
 let best;
 for(const reverse of [false,true])for(const reflect of [false,true]){
  let dot=0,cross=0,height=0;
  for(let i=0;i<a.length;i++){
   const [x,z,y]=a[i],[u,w,v]=b[reverse?a.length-1-i:i],d=reflect?-w:w;
   dot+=x*u+z*d;cross+=x*d-z*u;height+=(y-v)**2;
  }
  const residual=Math.sqrt(Math.max(0,2-2*Math.hypot(dot,cross)));
  const full=Math.hypot(residual,Math.sqrt(height));
  if(!best||residual<best.residual-1e-6||Math.abs(residual-best.residual)<1e-6&&full<best.full)
   best={residual,full,reflect,reverse,angle:degrees(Math.atan2(cross,dot))};
 }
 return {...best,residual:round(best.residual),full:round(best.full)};
}
export function regions(model){
 const {table,stops,districts}=chart(model);
 const rows=table.map(t=>{
  const n=t.number,c=model.courses[n-1],main=curve(t.path);
  const cross=stops.find(p=>p.n===n);
  const classify=r=>({route:short(r.id),role:r.role,from:short(r.sites[0]),to:short(r.sites.at(-1)),
   points:r.sites.map(short),moves:r.transitions.map(e=>e.mode),note:r.note});
  const used=n===1?['bank-line','first-out','long-way','rock-turn']:n===99?['way-up']:
   c.routes.filter(p=>p.role==='primary'||n===92&&p.role==='final').map(p=>short(p.id));
  return {n,title:t.title,design:c.design,paragraphs:[c.reference.first,c.reference.last],parent:c.parent,
   sourceAndAdaptation:c.known,open:c.open,entry:native(t.entry),terminal:native(t.terminal),
   main:used,courseLine:t.path.map(native),progress:c.format+' / '+c.endpoint,plan:main.kind,samples:main.samples,
   routes:c.routes.map(classify),gaps:c.exclusions,
   local:cross?native(model.ctx.sites.get(cross.local)):null,neighbors:t.adjacent,
   walk:outwardRings(model,n),extras:c.links.filter(l=>l.course!=='rat-087')};
 });
 const pairs=[],comparisons=[],known=new Map();
 for(let j=0;j<100;j++)for(let i=0;i<j;i++){
  const a=rows[i],b=rows[j],k=match(a.samples,b.samples);
  if(k.residual<.14)pairs.push({a:i+1,b:j+1,...k,parent:b.parent===model.courses[i].id||a.parent===model.courses[j].id});
  known.set((i+1)+'-'+(j+1),k);
 }
 const seen=new Set();
 for(const row of rows){
  delete row.samples;
  for(const e of [...row.walk.rings.flat(),...row.walk.closures]){
   const x=Math.min(e.from,e.to),y=Math.max(e.from,e.to),key=x+'-'+y;
   if(seen.has(key))continue;
   const link=districts.find(d=>d.a===x&&d.b===y||d.a===y&&d.b===x);
   const a=rows[(link?.a??x)-1],b=rows[(link?.b??y)-1];
   const bearingDelta=Math.round(delta(a.plan.arrival*Math.PI/180,b.plan.departure*Math.PI/180)*180/Math.PI);
   comparisons.push({from:a.n,to:b.n,kind:link?'87 street':x===87||y===87?'87 exchange':'shared neighborhood',
    separator:link?.divider,crossing:link?.through.map(native),length:link?Math.round(link.length):null,
    headingDifference:bearingDelta,change:a.plan.shape+' → '+b.plan.shape,
    comparison:known.get(key),heightChange:link?Math.round(link.through[0].y-link.through.at(-1).y):null,
    payoff:a.progress+' → '+b.progress});
   seen.add(key);
  }
 }
 pairs.sort((a,b)=>a.residual-b.residual);
 return {comparisons,pairs,rows};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const data=regions(world().ratWorld);
 const {rows,pairs,comparisons}=data;
 const close=comparisons.filter(p=>p.comparison.residual<.14&&p.kind!=='87 exchange');
 console.log(JSON.stringify({courses:rows.length,contacts:comparisons.length,
  streets:comparisons.filter(p=>p.kind==='87 street').length,replicas:pairs.filter(p=>p.residual<=.001).length,
  similar:pairs.length,neighbors:close.length,remixes:pairs.filter(q=>q.parent).length,
  curves:rows.filter(q=>q.plan.shape==='open C').map(q=>q.n),
  first:rows[0].walk.rings.map(r=>r.map(q=>q.to)),closures:rows[0].walk.closures}));
 if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(data)+'\n');
}
