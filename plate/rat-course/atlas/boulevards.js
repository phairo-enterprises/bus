// A compound route reuses existing faces. Only a new leg creates a new
// plate. A detour can therefore leave one survey and re-enter another.
import {pt} from './block.js';
export const key=p=>typeof p==='string'?p:p[0];
export const mark=(id,x,h,z,w=1120,color='slate',d=w,role='landing')=>pt(id,Math.round(1000*x),h,Math.round(1000*z),w,d,color,90,role);
export function connectWalk(b,id,road,{note,role='alternative',width=520,tint='slate',open=[]}={}){
 const edges=new Map();
 for(const p of b.routes)for(const e of p.transitions)edges.set(e.from+' '+e.to,e);
 const steps={},saved=[];
 for(let i=1;i<road.length;i++){
  const a=b.id+'/'+key(road[i-1]),z=b.id+'/'+key(road[i]);
  const old=edges.get(a+' '+z)??edges.get(z+' '+a);
  if(old){
   steps[i]='shared';saved.push([i-1,{...old,from:a,to:z}]);
  }else if(open.includes(i))steps[i]='jump';
  else if(typeof tint==='function')steps[i]={kind:'walk',tint:tint(i)};
 }
 b.path(id,road,{note,steps,width,tint,role});
 const path=b.routes.at(-1);
 for(const [i,e] of saved)path.transitions[i]=e;
 return path;
}
export function primary(b,id,road,options){
 const first=b.entry,last=b.terminal;
 const old=b.routes.find(r=>r.role==='primary');
 old.role='local';
 const path=connectWalk(b,id,road,{...options,role:'primary'});
 if(path.sites[0]!==first||path.sites.at(-1)!==last)throw Error('Changed assignment '+id);
 return path;
}
export function streets(b){
 const local=p=>[p.x-b.origin[0],b.origin[1]-p.y,p.z-b.origin[2]];
 return {
  // Alongside a road, not across it. Exit and turn sightlines stay open.
  terrace(site,axis,side,blocks,color,high,offset=1650,step=1490,width=1080){
   const [x,h,z]=local(b.axis(site));
   for(let i=0;i<blocks;i++){
    const tower=high[i%high.length],shift=step*(i-(blocks-1)/2);
    const u=x+(axis==='x'?shift:offset*side),v=z+(axis==='x'?offset*side:shift);
    b.box(site+'-front-'+i,u,h+tower,v,width,width*.8,tower+195,color,'frontage');
    b.box(site+'-top-'+i,u,h+tower+72,v,width+80,width*.8+60,72,'sun','frontage');
   }
  },
  wall(site,axis,side,length,height,tint,offset=1780,thickness=420){
   const [x,h,z]=local(b.axis(site)),along=axis==='x';
   b.box(site+'-edge-'+(side>0?'east':'west'),x+(along?0:side*offset),h+height,
    z+(along?side*offset:0),along?length:thickness,along?thickness:length,height+450,tint,'wall');
  },
  crown(site,axis,span,color,height=850){
   b.arch(site+'-frame',site,axis,span,height,100,color,0,116);
  }
 };
}
