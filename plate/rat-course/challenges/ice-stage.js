// Existing native movement, before and after every change of floor.
// The manuscript gives the behavior. All trigger values are rehearsal choices.
import {stageGround} from './stage-ground.js';

const wave=(time,period,span)=>{
 const a=(time%period)/period;
 return Math.round(span*(a<.25?4*a:a<.75?2-4*a:4*a-4));
};
export function iceStage(world,n){
 const stage=stageGround(world,n),{b,box,take,place,show}=stage;
 const fields=[],named=new Map(),trace=[];
 const add=(row,options={})=>{
  const f={row,key:row.plate.id.slice(8),weight:0,until:0,bob:0,drift:0,beat:0,prior:new Set(),...options};
  fields.push(f);named.set(row.plate.id,f);return f;
 };
 let drift=null,shut=false,clock=0;
 if(n===12){
  add(take('roll-3'),{limit:318,rest:520});
  add(take('roll-8'),{limit:280,rest:460});
  drift=box('avalanche',-22,3540,-918,112,686,1320,'snow',{open:true});
 }else if(n===13){
  for(const [j,row] of ['west','ice','east'].entries())for(let i=1;i<13;i++){
   // The shared 87 berth and the two shores stay fixed.
   if(j===1&&i===7)continue;
   const phase=137*i+199*j;
   add(take(row+'-'+i),{limit:182,rest:300,phase,direction:i%2?1:-1,cycle:2240+(phase%9)*48,
    next:j===1?1780+phase%685:460+phase%907});
  }
 }else if(n===14){
  const [x,y,z]=b.origin;
  for(let i=0;i<4;i++){
   const hole=b.axis('hole-'+i),rim=b.axis('rim-'+(4*i));
   const dx=hole.x-rim.x,dz=hole.z-rim.z;
   const w=i%2?656:902,d=i%2?902:656;
   const row=box('lip-ice-'+i,hole.x-x-Math.round(dx*.137),y-rim.y,hole.z-z-Math.round(dz*.137),w,d,18,'ice');
   add(row,{limit:68,rest:500,under:hole});
  }
 }else if(n===91){
  // Proposed survival rule. Keep the watch-1 road exchange intact. The
  // other two routes can save a fall. Low shelves cannot support a camp.
  add(take('watch-0'),{limit:660,rest:620});
  for(const sheet of ['ridge','cliff'])add(take(sheet),{limit:246,rest:590});
 }else throw Error('Unknown freezing course');
 const map=stage.map();
 function signal(f,t,why,r,log){
  const record={t,key:f.key,why,racer:r?.owner??null};
  trace.push(record);if(r)log(r,'ice',{surface:f.key,reason:why});
 }
 function front(t){
  if(!drift)return;
  const a=t%1800;
  shut=a>=175&&a<629;
  if(a>628){show(drift,false);return;}
  const h=Math.min(1,a/190);
  place(drift,0,Math.round(2250*h*h),0);
  show(drift,true);
 }
 function advance(t,players,log){
  clock=t;front(t);
  const occupied=new Map();
  for(const r of players.values()){
   if(r.phase!=='running'||!r.body.grounded||!named.has(r.support))continue;
   const f=named.get(r.support);
   if(!occupied.has(f))occupied.set(f,[]);
   occupied.get(f).push(r);
  }
  for(const f of fields){
   const q=occupied.get(f)??[],row=f.row;
   if(f.until){
    if(t>=f.until){
     // Do not materialize through an airborne or partially submerged body.
     const p=row.plate;
     if([...players.values()].some(r=>{
      const a=r.goal?.now;
      return r.phase==='running'&&a&&a.x>=p.minX-16&&a.x<=p.maxX+16&&a.z>=p.minZ-16&&a.z<=p.maxZ+16&&
       a.y>=p.floor-8&&a.y<=p.floor+p.thickness+34;
     }))continue;
     if(n===13)place(row,0,0,0);
     show(row,true);f.until=0;f.weight=f.bob=f.drift=0;f.prior.clear();
     signal(f,t,'reform',null,log);
    }
    continue;
   }
   if(q.length){
    for(const r of q){
     const impact=!f.prior.has(r);
     f.weight+=impact?9:1;
     if(impact&&n===13){
      f.bob=Math.min(16,f.bob+7);f.drift=Math.min(27,f.drift+8);
      signal(f,t,'land',r,log);
     }
    }
   }else if(f.weight)f.weight=Math.max(0,f.weight-2);
   f.prior=new Set(q);
   const natural=f.next&&t>=f.next;
   if(natural||f.weight>=f.limit){
    f.until=t+f.rest;if(f.next)f.next=t+f.cycle;
    show(row,false);signal(f,t,natural?'cycle':'fracture',q[0],log);continue;
   }
   if(n!==13)continue;
   // Back-and-forth changes are bounded to two native units per axis per
   // tick, including the load transferred by another rider arriving.
   const at=t+f.phase;
   const clamp=(a,b)=>a+Math.min(2,Math.max(-2,b-a));
   const dx=wave(at,512,6)+f.direction*f.drift;
   const dy=wave(at,384,4)+f.bob;
   const dz=wave(at,712,9)+f.direction*Math.floor(f.drift/2);
   place(row,clamp(row.x,dx),clamp(row.y,dy),clamp(row.z,dz),players);
   if(t%6===0){if(f.bob>0)f.bob--;if(f.drift>0)f.drift--;}
  }
 }
 function label(r){
  const f=r.body.grounded&&named.get(r.support);
  if(f&&f.weight>f.limit*.6)return 'Ice cracking   Jump now';
  if(n===12){
   if(r.support?.endsWith('pine-basin'))return 'Take the pine bank up to the fourth hill';
   if(r.support?.endsWith('late-basin'))return 'Follow the blue spur into the chute';
   if(shut&&r.goal?.step===1)return 'Avalanche   Take the high cut';
  }
  if(n===91&&f)return f.key==='watch-0'?'Leave the ice at the start':'Thin sheet   Find the hanging path';
  if(n===13&&r.support?.endsWith('-glass'))return 'Lower ice   Jump back onto a floe';
  if(n===14&&f)return 'Thin ice   The inside path is below';
 }
 return {map,advance,trace,named,label,get shut(){return shut;},get clock(){return clock;}};
}
